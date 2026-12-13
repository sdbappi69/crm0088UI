import { db, newId, nowIso, type Db, type UserRec } from '../db'
import { accessibleClientIds, audit, bool, can, firm, firmId, forbidden, invalid, notFound, notify, num, paged, requireAny, requirePerm, route, rule, str, user, userName, type Ctx } from '../server'
import { portalClient, portalClientIds } from './portalAccess'
import type { Conversation, Message } from '../../api/types'

type ConvRec = Db['conversations'][number]
type MsgRec = Db['messages'][number]

const PREVIEW = 120

/** R7.1, R7.6: which conversations a staff user may open. Internal threads never reach clients. */
function staffCanSee(u: UserRec, c: ConvRec): boolean {
  if (c.firmId !== u.firmId) return false
  if (can('MESSAGES_ADMIN_ACCESS')) return true
  const clientOk = !c.clientId || accessibleClientIds().has(c.clientId)
  if (c.kind === 'CLIENT') return clientOk && can('MESSAGES_CLIENT')
  if (!can('MESSAGES_INTERNAL')) return false
  return c.participantUserIds.includes(u.id) || (!!c.clientId && clientOk)
}

function scopedConv(id: string): ConvRec {
  const u = user()
  const c = db().conversations.find((x) => x.id === id)
  if (!c) notFound('Conversation')
  if (u.kind === 'CLIENT') {
    if (c!.kind !== 'CLIENT' || !c!.clientId || !portalClientIds(u).has(c!.clientId)) notFound('Conversation')
  } else if (!staffCanSee(u, c!)) notFound('Conversation')
  return c!
}

const readSet = (userId: string, convId: string) => new Set(db().reads.find((r) => r.userId === userId && r.conversationId === convId)?.messageIds ?? [])

function toConv(c: ConvRec, u: UserRec): Conversation {
  const msgs = db().messages.filter((m) => m.conversationId === c.id)
  const read = readSet(u.id, c.id)
  const last = msgs[msgs.length - 1]
  return {
    ...c,
    clientName: c.clientId ? db().clients.find((x) => x.id === c.clientId)?.displayName ?? null : null,
    lastMessageAt: last?.createdAt ?? c.lastMessageAt,
    lastMessagePreview: last ? last.body.slice(0, PREVIEW) : c.lastMessagePreview,
    unreadCount: msgs.filter((m) => m.senderId !== u.id && !read.has(m.id)).length,
  }
}

const toMsg = (m: MsgRec, u: UserRec): Message => ({ ...m, readByMe: m.senderId === u.id || readSet(u.id, m.conversationId).has(m.id) })

function markRead(u: UserRec, convId: string) {
  const ids = db().messages.filter((m) => m.conversationId === convId).map((m) => m.id)
  const r = db().reads.find((x) => x.userId === u.id && x.conversationId === convId)
  if (r) r.messageIds = ids
  else db().reads.push({ userId: u.id, conversationId: convId, messageIds: ids })
}

/** Attachments: documents of the same client; a client conversation never carries an internal file (R6.7). */
function attachmentsFor(c: ConvRec, ids: unknown): Message['attachments'] {
  const list = Array.isArray(ids) ? ids.map(String) : []
  return list.map((id) => {
    const d = db().documents.find((x) => x.id === id && x.firmId === c.firmId && !x.deletedAt) ?? notFound('Document')
    if (c.clientId && d.clientId !== c.clientId) invalid(['documentIds: attachments must belong to this client'])
    if (c.kind === 'CLIENT' && d.visibility === 'INTERNAL') rule('Internal documents cannot be sent to a client.')
    return { documentId: d.id, name: d.name }
  })
}

function post(c: ConvRec, body: Record<string, unknown> | undefined): Message {
  const u = user()
  const text = str(body?.body)
  const attachments = attachmentsFor(c, body?.documentIds)
  if (!text && !attachments.length) invalid(['body: write a message or attach a file'])
  if (text.length > 10_000) invalid(['body: at most 10,000 characters'])
  const m: MsgRec = { id: newId('m'), firmId: c.firmId, conversationId: c.id, senderId: u.id, senderName: u.name, senderKind: u.kind === 'CLIENT' ? 'CLIENT' : 'STAFF', body: text, attachments, createdAt: nowIso() }
  db().messages.push(m)
  c.lastMessageAt = m.createdAt
  c.lastMessagePreview = text.slice(0, PREVIEW)
  markRead(u, c.id)
  const link = (forClient: boolean) => (forClient ? `/portal/messages?c=${c.id}` : `/messages/${c.id}`)
  if (u.kind === 'CLIENT') {
    // R7.4: the assigned person, else everyone assigned to the client. The email says only that a message arrived.
    const client = db().clients.find((x) => x.id === c.clientId)
    const to = c.assignedUserId ? [c.assignedUserId] : client?.assignedUserIds ?? []
    notify(to, 'CLIENT_MESSAGE', { title: `New message from ${client?.displayName ?? 'a client'}`, link: link(false) }, { firmId: c.firmId })
  } else if (c.kind === 'CLIENT' && c.clientId) {
    const client = db().clients.find((x) => x.id === c.clientId)
    notify(client?.portalUserIds ?? [], 'CLIENT_MESSAGE', { title: `New message from ${firm().name}`, link: link(true) }, { firmId: c.firmId })
  } else {
    notify(c.participantUserIds.filter((id) => id !== u.id), 'CLIENT_MESSAGE', { title: `New internal message: ${c.subject}`, link: link(false) }, { firmId: c.firmId })
  }
  return toMsg(m, u)
}

/* ---------- staff ---------- */

route('GET', '/conversations', ({ query }: Ctx) => {
  requireAny('MESSAGES_CLIENT', 'MESSAGES_INTERNAL', 'MESSAGES_ADMIN_ACCESS')
  const u = user()
  const q = str(query.q).toLowerCase()
  let list = db().conversations.filter((c) => staffCanSee(u, c))
  if (query.kind) list = list.filter((c) => c.kind === query.kind)
  if (query.clientId) list = list.filter((c) => c.clientId === query.clientId)
  if (query.engagementId) list = list.filter((c) => c.engagementId === query.engagementId)
  if (num(query.year)) list = list.filter((c) => c.year === num(query.year))
  let out = list.map((c) => toConv(c, u))
  if (bool(query.unread)) out = out.filter((c) => c.unreadCount > 0)
  if (q) out = out.filter((c) => [c.subject, c.clientName ?? '', c.lastMessagePreview ?? ''].some((s) => s.toLowerCase().includes(q)) || db().messages.some((m) => m.conversationId === c.id && m.body.toLowerCase().includes(q)))
  out.sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? ''))
  return paged(out, query)
})

route('POST', '/conversations', ({ body }: Ctx) => {
  const u = user()
  const kind = body?.kind === 'INTERNAL' ? 'INTERNAL' : 'CLIENT'
  requirePerm(kind === 'CLIENT' ? 'MESSAGES_CLIENT' : 'MESSAGES_INTERNAL')
  const subject = str(body?.subject)
  const errors: string[] = []
  if (!subject) errors.push('subject: must not be blank')
  const clientId = str(body?.clientId) || null
  if (kind === 'CLIENT' && !clientId) errors.push('clientId: pick a client')
  if (errors.length) invalid(errors)
  if (clientId && !accessibleClientIds().has(clientId)) notFound('Client')
  const staff = (Array.isArray(body?.participantUserIds) ? body.participantUserIds : []).map(String)
  for (const id of staff) if (!db().users.some((x) => x.id === id && x.firmId === firmId() && x.kind === 'STAFF')) invalid(['participantUserIds: unknown staff member'])
  const client = clientId ? db().clients.find((c) => c.id === clientId) : null
  const c: ConvRec = {
    id: newId('cv'), firmId: firmId(), kind, clientId, engagementId: str(body?.engagementId) || null, year: num(body?.year) ?? null, subject,
    assignedUserId: kind === 'CLIENT' ? (client?.assignedUserIds[0] ?? u.id) : null,
    participantUserIds: [...new Set([u.id, ...staff])], lastMessageAt: null, lastMessagePreview: null,
  }
  db().conversations.push(c)
  audit('CONVERSATION_CREATED', subject, { entityId: c.id, clientId, detail: kind })
  return toConv(c, u)
})

route('GET', '/conversations/:id', ({ params }) => toConv(scopedConv(params.id), user()))

route('GET', '/conversations/:id/messages', ({ params, query }: Ctx) => {
  const c = scopedConv(params.id)
  const u = user()
  const all = db().messages.filter((m) => m.conversationId === c.id).map((m) => toMsg(m, u))
  return paged(all, { ...query, size: query.size ?? 200 })
})

route('POST', '/conversations/:id/messages', ({ params, body }: Ctx) => {
  const c = scopedConv(params.id)
  requirePerm(c.kind === 'CLIENT' ? 'MESSAGES_CLIENT' : 'MESSAGES_INTERNAL')
  return post(c, body)
})

route('POST', '/conversations/:id/read', ({ params }) => {
  const c = scopedConv(params.id)
  markRead(user(), c.id)
  return toConv(c, user())
})

route('POST', '/conversations/:id/reassign', ({ params, body }: Ctx) => {
  const c = scopedConv(params.id)
  requirePerm('MESSAGES_CLIENT')
  if (c.kind !== 'CLIENT') rule('Only client conversations have an assignee.')
  const to = db().users.find((x) => x.id === body?.toUserId && x.firmId === c.firmId && x.kind === 'STAFF' && x.status === 'ACTIVE') ?? notFound('User')
  const from = c.assignedUserId
  c.assignedUserId = to.id
  if (!c.participantUserIds.includes(to.id)) c.participantUserIds.push(to.id)
  audit('CONVERSATION_REASSIGNED', c.subject, { entityId: c.id, clientId: c.clientId, detail: `${userName(from)} to ${to.name}` })
  notify([to.id], 'CLIENT_MESSAGE', { title: `Conversation assigned to you: ${c.subject}`, link: `/messages/${c.id}` })
  return toConv(c, user())
})

route('GET', '/messages/search', ({ query }: Ctx) => {
  requireAny('MESSAGES_CLIENT', 'MESSAGES_INTERNAL', 'MESSAGES_ADMIN_ACCESS')
  const q = str(query.q).toLowerCase()
  if (q.length < 2) return []
  const u = user()
  const visible = new Map(db().conversations.filter((c) => staffCanSee(u, c)).map((c) => [c.id, c]))
  return db().messages
    .filter((m) => visible.has(m.conversationId) && m.body.toLowerCase().includes(q))
    .slice(-50)
    .reverse()
    .map((m) => ({ ...toMsg(m, u), conversationSubject: visible.get(m.conversationId)!.subject }))
})

/** Fills a message template for one client (R7.3). Placeholders without a value stay visible so staff notice them. */
route('POST', '/settings/message-templates/:id/render', ({ params, body }: Ctx) => {
  requirePerm('MESSAGES_CLIENT')
  const t = db().messageTemplates.find((x) => x.id === params.id && x.firmId === firmId()) ?? notFound('Message template')
  const c = body?.clientId ? db().clients.find((x) => x.id === body.clientId && accessibleClientIds().has(x.id)) ?? notFound('Client') : null
  const e = body?.engagementId ? db().engagements.find((x) => x.id === body.engagementId && x.clientId === c?.id) : null
  const u = user()
  const values: Record<string, string | undefined> = {
    'client.name': c?.displayName,
    'client.firstName': c?.individual?.firstName ?? c?.business?.legalName,
    'client.number': c?.clientNumber,
    'firm.name': firm().name,
    'staff.name': u.name,
    'engagement.title': e?.title,
    'engagement.number': e?.engagementNumber,
    'engagement.year': e ? String(e.year) : undefined,
    'engagement.dueDate': e?.dueDate ?? undefined,
    portalLink: `${location.origin}/portal`,
  }
  return { body: t.body.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (all, k: string) => values[k] ?? all) }
})

/* ---------- portal ---------- */

route('GET', '/portal/clients/:clientId/conversations', ({ params }) => {
  const c = portalClient(params.clientId)
  const u = user()
  return db().conversations
    .filter((x) => x.kind === 'CLIENT' && x.clientId === c.id)
    .map((x) => ({ ...toConv(x, u), participantUserIds: [], assignedUserId: null }))
    .sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? ''))
}, 'client')

route('POST', '/portal/clients/:clientId/conversations', ({ params, body }: Ctx) => {
  const c = portalClient(params.clientId)
  const subject = str(body?.subject)
  if (!subject) invalid(['subject: must not be blank'])
  const conv: ConvRec = { id: newId('cv'), firmId: c.firmId, kind: 'CLIENT', clientId: c.id, engagementId: null, year: null, subject, assignedUserId: c.assignedUserIds[0] ?? null, participantUserIds: [...c.assignedUserIds], lastMessageAt: null, lastMessagePreview: null }
  db().conversations.push(conv)
  if (str(body?.body)) post(conv, body)
  return { ...toConv(conv, user()), participantUserIds: [], assignedUserId: null }
}, 'client')

route('GET', '/portal/conversations/:id/messages', ({ params, query }: Ctx) => {
  const c = scopedConv(params.id)
  const u = user()
  // Clients see first names of staff senders only.
  const all = db().messages.filter((m) => m.conversationId === c.id).map((m) => ({ ...toMsg(m, u), senderName: m.senderKind === 'STAFF' ? m.senderName.split(' ')[0] : m.senderName }))
  return paged(all, { ...query, size: query.size ?? 200 })
}, 'client')

route('POST', '/portal/conversations/:id/messages', ({ params, body }: Ctx) => {
  const c = scopedConv(params.id)
  if (Array.isArray(body?.documentIds) && body.documentIds.length) {
    for (const id of body.documentIds) {
      const d = db().documents.find((x) => x.id === id)
      if (!d || d.clientId !== c.clientId || d.visibility === 'INTERNAL') forbidden('You can only attach your own documents.')
    }
  }
  return post(c, body)
}, 'client')

route('POST', '/portal/conversations/:id/read', ({ params }) => {
  const c = scopedConv(params.id)
  markRead(user(), c.id)
  return { ok: true }
}, 'client')
