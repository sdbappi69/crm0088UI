import { db, newId, nowIso, type Db } from '../db'
import { accessibleClientIds, audit, bool, firmId, invalid, notFound, notify, num, paged, requirePerm, route, rule, scopedClient, sorted, str, today, user, type Ctx } from '../server'
import { ensureYearFolder, isOverdue, newItem, rollUp, yearSubfolder } from '../domain'
import { portalClient, portalClientIds } from './portalAccess'
import { storeUploads } from './documents'
import type { DocumentRequest, PortalRequest } from '../../api/types'

type ReqRec = Db['requests'][number]

const withName = (r: ReqRec): DocumentRequest => ({ ...r, clientName: db().clients.find((c) => c.id === r.clientId)?.displayName })

function scopedReq(id: string): ReqRec {
  const r = db().requests.find((x) => x.id === id && x.firmId === firmId())
  if (!r || !accessibleClientIds().has(r.clientId)) notFound('Document request')
  return r!
}

function reminderOf(b: Record<string, unknown> | undefined, prev?: ReqRec['reminder']): ReqRec['reminder'] {
  const everyDays = Math.min(30, Math.max(1, num(b?.everyDays) ?? prev?.everyDays ?? 7))
  const afterDueEveryDays = Math.min(30, Math.max(1, num(b?.afterDueEveryDays) ?? prev?.afterDueEveryDays ?? 3))
  const max = Math.min(20, Math.max(0, num(b?.max) ?? prev?.max ?? 6))
  return { enabled: b?.enabled === undefined ? prev?.enabled ?? true : bool(b.enabled), everyDays, afterDueEveryDays, max, sentCount: prev?.sentCount ?? 0, lastSentAt: prev?.lastSentAt ?? null }
}

function itemsOf(list: unknown): ReqRec['items'] {
  const items = Array.isArray(list) ? list : []
  if (!items.length) invalid(['items: add at least one item'])
  return items.map((i: Record<string, unknown>, n) => {
    if (!str(i?.name)) invalid([`items[${n}].name: must not be blank`])
    return newItem({ name: str(i.name), description: str(i.description) || null, docType: str(i.docType) || null, required: i.required === undefined ? true : bool(i.required) })
  })
}

/** R12.3: the email says a request is waiting and links to the portal. No item names, no client details (R13.5). */
function tellClient(r: ReqRec, title: string) {
  const c = db().clients.find((x) => x.id === r.clientId)
  notify(c?.portalUserIds ?? [], 'DOCUMENT_REQUESTED', { title, link: '/portal/requests' }, { firmId: r.firmId })
}

route('GET', '/document-requests', ({ query }: Ctx) => {
  requirePerm('CLIENTS_VIEW')
  const ids = accessibleClientIds()
  let list = db().requests.filter((r) => r.firmId === firmId() && ids.has(r.clientId))
  if (query.clientId) list = list.filter((r) => r.clientId === query.clientId)
  if (query.engagementId) list = list.filter((r) => r.engagementId === query.engagementId)
  if (query.status) list = list.filter((r) => String(query.status).split(',').includes(r.status))
  if (bool(query.overdue)) list = list.filter((r) => isOverdue(r.dueDate, r.status))
  const q = str(query.q).toLowerCase()
  const out = list.map(withName).filter((r) => !q || r.title.toLowerCase().includes(q) || (r.clientName ?? '').toLowerCase().includes(q))
  return paged(sorted(out, query.sort, (a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')), query)
})

route('POST', '/document-requests', ({ body }: Ctx) => {
  requirePerm('REQUESTS_MANAGE')
  const c = scopedClient(body?.clientId)
  const title = str(body?.title)
  if (!title) invalid(['title: must not be blank'])
  const due = str(body?.dueDate) || null
  if (due && due < today()) invalid(['dueDate: must not be in the past'])
  const r: ReqRec = {
    id: newId('rq'), firmId: c.firmId, clientId: c.id, engagementId: str(body?.engagementId) || null, title,
    instructions: str(body?.instructions) || null, dueDate: due, status: 'OPEN', items: itemsOf(body?.items), reminder: reminderOf(body?.reminder),
    createdBy: user().id, createdAt: nowIso(),
  }
  db().requests.push(r)
  audit('REQUEST_CREATED', title, { entityId: r.id, clientId: c.id, detail: `${r.items.length} items` })
  tellClient(r, 'You have a new document request')
  return withName(r)
})

route('GET', '/document-requests/:id', ({ params }) => withName(scopedReq(params.id)))

route('PUT', '/document-requests/:id', ({ params, body }: Ctx) => {
  requirePerm('REQUESTS_MANAGE')
  const r = scopedReq(params.id)
  if (r.status === 'CANCELLED' || r.status === 'COMPLETE') rule('This request is closed.')
  if (body?.title !== undefined) r.title = str(body.title) || invalid(['title: must not be blank'])
  if (body?.instructions !== undefined) r.instructions = str(body.instructions) || null
  if (body?.dueDate !== undefined) r.dueDate = str(body.dueDate) || null
  if (body?.reminder !== undefined) r.reminder = reminderOf(body.reminder, r.reminder)
  if (Array.isArray(body?.items)) {
    // Existing items keep their status and files; new ones start pending; removing an item with files is refused.
    const next = (body.items as Record<string, unknown>[]).map((i, n) => {
      const old = r.items.find((x) => x.id === i.id)
      if (!str(i.name)) invalid([`items[${n}].name: must not be blank`])
      return old ? { ...old, name: str(i.name), description: str(i.description) || null, docType: str(i.docType) || null, required: bool(i.required ?? old.required) } : newItem({ name: str(i.name), description: str(i.description) || null, docType: str(i.docType) || null, required: i.required === undefined ? true : bool(i.required) })
    })
    if (r.items.some((o) => o.documentIds.length && !next.some((x) => x.id === o.id))) rule('Items that already have files cannot be removed.')
    if (!next.length) invalid(['items: add at least one item'])
    r.items = next
  }
  rollUp(r)
  audit('REQUEST_UPDATED', r.title, { entityId: r.id, clientId: r.clientId })
  return withName(r)
})

route('POST', '/document-requests/:id/items/:itemId/review', ({ params, body }: Ctx) => {
  requirePerm('REQUESTS_MANAGE')
  const r = scopedReq(params.id)
  const it = r.items.find((i) => i.id === params.itemId) ?? notFound('Item')
  if (r.status === 'CANCELLED') rule('This request was cancelled.')
  if (it.status !== 'RECEIVED' && it.status !== 'REJECTED' && it.status !== 'ACCEPTED') rule('Nothing has been uploaded for this item yet.')
  const decision = body?.decision
  if (decision !== 'ACCEPT' && decision !== 'REJECT') invalid(['decision: ACCEPT or REJECT'])
  if (decision === 'REJECT' && !str(body?.reason)) invalid(['reason: tell the client what is wrong'])
  it.status = decision === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED'
  it.rejectionReason = decision === 'REJECT' ? str(body.reason) : null
  it.reviewedBy = user().id
  it.reviewedAt = nowIso()
  rollUp(r)
  audit(decision === 'ACCEPT' ? 'REQUEST_ITEM_ACCEPTED' : 'REQUEST_ITEM_REJECTED', `${r.title}: ${it.name}`, { entityId: r.id, clientId: r.clientId, detail: it.rejectionReason ?? '' })
  if (decision === 'REJECT') tellClient(r, 'A document needs your attention')
  return withName(r)
})

route('POST', '/document-requests/:id/remind', ({ params }) => {
  requirePerm('REQUESTS_MANAGE')
  const r = scopedReq(params.id)
  if (r.status === 'CANCELLED' || r.status === 'COMPLETE') rule('This request is closed.')
  r.reminder.sentCount += 1
  r.reminder.lastSentAt = nowIso()
  tellClient(r, 'Reminder: documents are still needed')
  audit('REQUEST_REMINDED', r.title, { entityId: r.id, clientId: r.clientId, detail: `manual, ${r.reminder.sentCount} sent` })
  return withName(r)
})

route('POST', '/document-requests/:id/cancel', ({ params }) => {
  requirePerm('REQUESTS_MANAGE')
  const r = scopedReq(params.id)
  if (r.status === 'COMPLETE') rule('A completed request cannot be cancelled.')
  r.status = 'CANCELLED'
  audit('REQUEST_CANCELLED', r.title, { entityId: r.id, clientId: r.clientId })
  return withName(r)
})

/* ---------- portal ---------- */

function toPortal(r: ReqRec): PortalRequest {
  return {
    id: r.id, title: r.title, instructions: r.instructions, dueDate: r.dueDate, status: r.status, engagementId: r.engagementId,
    items: r.items.map((i) => ({ id: i.id, name: i.name, description: i.description, required: i.required, status: i.status, rejectionReason: i.rejectionReason, documentNames: i.documentIds.map((id) => db().documents.find((d) => d.id === id)?.name ?? '').filter(Boolean) })),
  }
}

route('GET', '/portal/clients/:clientId/requests', ({ params }) => {
  const c = portalClient(params.clientId)
  return db().requests.filter((r) => r.clientId === c.id && r.status !== 'CANCELLED').sort((a, b) => (a.status === 'COMPLETE' ? 1 : 0) - (b.status === 'COMPLETE' ? 1 : 0) || (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9')).map(toPortal)
}, 'client')

/** R12.4: the client uploads against one item; the file lands in the year's "Source documents" folder. */
route('POST', '/portal/requests/:id/items/:itemId/upload', async ({ params, body }: Ctx) => {
  const u = user()
  const r = db().requests.find((x) => x.id === params.id && portalClientIds(u).has(x.clientId)) ?? notFound('Document request')
  const it = r.items.find((i) => i.id === params.itemId) ?? notFound('Item')
  if (r.status === 'CANCELLED' || r.status === 'COMPLETE') rule('This request is closed.')
  if (it.status === 'ACCEPTED') rule('This item was already accepted.')
  const c = portalClient(r.clientId)
  const year = new Date().getUTCFullYear()
  ensureYearFolder(c.firmId, c.id, year)
  const folder = yearSubfolder(c.firmId, c.id, year, 'Source documents')
  const res = await storeUploads(c, folder, Array.isArray(body?.files) ? body.files : [], { requestItemId: it.id, engagementId: r.engagementId, docType: it.docType, visibility: 'CLIENT' })
  it.documentIds.push(...res.items.map((d) => d.id))
  it.status = 'RECEIVED'
  it.receivedAt = nowIso()
  it.rejectionReason = null
  rollUp(r)
  const staff = [r.createdBy, ...c.assignedUserIds]
  notify(staff, 'REQUESTED_DOCUMENT_RECEIVED', { title: `${c.displayName} uploaded a requested document`, link: `/requests/${r.id}` }, { firmId: c.firmId })
  audit('REQUEST_ITEM_RECEIVED', `${r.title}: ${it.name}`, { entityId: r.id, clientId: c.id, detail: res.items.map((d) => d.name).join(', ') })
  return toPortal(r)
}, 'client')
