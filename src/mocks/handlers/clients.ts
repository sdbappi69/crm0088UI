/**
 * Clients (R2): list with filters, profile CRUD, TIN reveal, relationships, internal notes, timeline, portal users
 * and conflict check. Every call is scoped to the caller's firm and, without CLIENTS_VIEW_ALL, to assigned clients
 * (R1.3); an out-of-scope id answers 404. Full SSN or EIN is write-only and only POST reveal-tin returns it.
 */
import type { Client, ClientNote, ConflictMatch, EntityType, RelationshipType, TimelineEntry } from '../../api/types'
import { db, newId, nowIso, type ClientRec } from '../db'
import { blindIndex, clientNumber, createClientFolders, digits, displayNameOf, formatEin, formatSsn, openTin, sealTin, toClient } from '../domain'
import { accessibleClients, audit, can, conflict, firm, firmId, invalid, notFound, num, paged, requirePerm, route, rule, scopedClient, sorted, str, user, userName } from '../server'

const STATUSES = ['PROSPECTIVE', 'ACTIVE', 'INACTIVE', 'ARCHIVED']
const ENTITY_TYPES: EntityType[] = ['SOLE_PROP', 'SINGLE_MEMBER_LLC', 'LLC', 'S_CORP', 'C_CORP', 'PARTNERSHIP', 'TRUST', 'ESTATE', 'NONPROFIT', 'OTHER']
const REL_TYPES: RelationshipType[] = ['SPOUSE', 'DEPENDENT', 'OWNER', 'OFFICER', 'PARTNER', 'PARENT_COMPANY', 'SUBSIDIARY', 'OTHER']

/** SSN: 9 digits, not 000/666/9xx area, not 00 group, not 0000 serial. EIN: 9 digits with a valid prefix. */
export function ssnError(v: string): string | null {
  const d = digits(v)
  if (d.length !== 9) return 'must be 9 digits'
  if (d.startsWith('000') || d.startsWith('666') || d.startsWith('9') || d.slice(3, 5) === '00' || d.slice(5) === '0000') return 'is not a valid SSN'
  return null
}
export function einError(v: string): string | null {
  const d = digits(v)
  if (d.length !== 9) return 'must be 9 digits'
  if (['00', '07', '08', '09', '17', '18', '19', '28', '29', '49', '69', '70', '78', '79', '89', '96', '97'].includes(d.slice(0, 2))) return 'is not a valid EIN'
  return null
}

const contacts = (v: unknown) =>
  (Array.isArray(v) ? v : [])
    .map((x) => ({ label: str(x?.label) || 'Other', value: str(x?.value), primary: !!x?.primary }))
    .filter((x) => x.value)

/** Applies a create or update body to a record. Returns validation errors. */
export function applyClientFields(c: ClientRec, b: Record<string, any>, creating: boolean): string[] { // eslint-disable-line @typescript-eslint/no-explicit-any
  const errors: string[] = []
  if (c.type === 'INDIVIDUAL') {
    const i = { ...(c.individual ?? { firstName: '', lastName: '' }), ...(b.individual ?? {}) }
    if (!str(i.firstName)) errors.push('individual.firstName: must not be blank')
    if (!str(i.lastName)) errors.push('individual.lastName: must not be blank')
    c.individual = { firstName: str(i.firstName), middleName: str(i.middleName) || null, lastName: str(i.lastName), dateOfBirth: str(i.dateOfBirth) || null, ssnLast4: c.individual?.ssnLast4 ?? null }
    c.business = null
    if (b.ssn !== undefined && str(b.ssn)) {
      const e = ssnError(b.ssn)
      if (e) errors.push(`ssn: ${e}`)
      else {
        c.tinSecret = sealTin(b.ssn)
        c.tinHash = blindIndex(c.firmId, b.ssn)
        c.individual.ssnLast4 = digits(b.ssn).slice(-4)
      }
    }
  } else {
    const x = { ...(c.business ?? { legalName: '', entityType: 'LLC' }), ...(b.business ?? {}) }
    if (!str(x.legalName)) errors.push('business.legalName: must not be blank')
    if (!ENTITY_TYPES.includes(x.entityType)) errors.push('business.entityType: unknown entity type')
    c.business = { legalName: str(x.legalName), dba: str(x.dba) || null, entityType: x.entityType, einLast4: c.business?.einLast4 ?? null, stateOfFormation: str(x.stateOfFormation) || null }
    c.individual = null
    if (b.ein !== undefined && str(b.ein)) {
      const e = einError(b.ein)
      if (e) errors.push(`ein: ${e}`)
      else {
        c.tinSecret = sealTin(b.ein)
        c.tinHash = blindIndex(c.firmId, b.ein)
        c.business.einLast4 = digits(b.ein).slice(-4)
      }
    }
  }
  if (b.emails !== undefined) c.emails = contacts(b.emails)
  for (const e of c.emails) if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.value)) errors.push(`emails: ${e.value} is not a valid email`)
  if (b.phones !== undefined) c.phones = contacts(b.phones)
  if (b.addresses !== undefined)
    c.addresses = (Array.isArray(b.addresses) ? b.addresses : []).filter((a: any) => str(a?.line1)).map((a: any) => ({ label: str(a.label) || 'Home', line1: str(a.line1), line2: str(a.line2) || null, city: str(a.city), state: str(a.state), zip: str(a.zip), country: str(a.country) || 'US' })) // eslint-disable-line @typescript-eslint/no-explicit-any
  if (b.assignedUserIds !== undefined) {
    const staff = new Set(db().users.filter((u) => u.firmId === c.firmId && u.kind === 'STAFF').map((u) => u.id))
    c.assignedUserIds = [...new Set((b.assignedUserIds as string[]).filter((id) => staff.has(id)))]
  }
  if (b.tags !== undefined) c.tags = [...new Set((b.tags as string[]).map((t) => str(t)).filter(Boolean))]
  if (b.serviceTypeKeys !== undefined) c.serviceTypeKeys = [...new Set(b.serviceTypeKeys as string[])]
  if (b.caseNumber !== undefined) c.caseNumber = str(b.caseNumber) || null
  if (b.status !== undefined && creating) {
    if (!STATUSES.includes(b.status)) errors.push('status: unknown status')
    else c.status = b.status
  }
  if (b.customFields !== undefined) {
    const defs = db().customFields.filter((f) => f.firmId === c.firmId && (f.appliesTo === 'ALL' || f.appliesTo === c.type))
    const out: Client['customFields'] = {}
    for (const f of defs) {
      const v = b.customFields?.[f.key]
      if (v === undefined || v === null || v === '') {
        if (f.required) errors.push(`customFields.${f.key}: ${f.label} is required`)
        continue
      }
      if (f.type === 'NUMBER' && Number.isNaN(Number(v))) errors.push(`customFields.${f.key}: must be a number`)
      else if (f.type === 'SELECT' && !f.options.includes(String(v))) errors.push(`customFields.${f.key}: pick one of the options`)
      else out[f.key] = f.type === 'NUMBER' ? Number(v) : f.type === 'BOOLEAN' ? v === true || v === 'true' : String(v)
    }
    c.customFields = out
  }
  c.displayName = displayNameOf(c)
  return errors
}

route('GET', '/clients', ({ query }) => {
  const q = str(query.q).toLowerCase()
  const qd = digits(q)
  const hash = qd.length === 9 ? blindIndex(firmId(), qd) : null
  let list = accessibleClients().filter((c) => {
    if (query.status && c.status !== query.status) return false
    if (query.type && c.type !== query.type) return false
    if (query.tag && !c.tags.includes(String(query.tag))) return false
    if (query.assignedUserId && !c.assignedUserIds.includes(String(query.assignedUserId))) return false
    if (query.entityType && c.business?.entityType !== query.entityType) return false
    if (query.serviceType && !c.serviceTypeKeys.includes(String(query.serviceType))) return false
    if (query.year) {
      const y = Number(query.year)
      const hasYear = db().folders.some((f) => f.clientId === c.id && f.year === y) || db().engagements.some((e) => e.clientId === c.id && e.year === y)
      if (!hasYear) return false
    }
    if (!q) return true
    if (hash && c.tinHash === hash) return true
    const hay = [c.displayName, c.clientNumber, c.business?.dba, ...c.emails.map((e) => e.value), ...c.phones.map((p) => digits(p.value)), c.individual?.ssnLast4, c.business?.einLast4, c.caseNumber].filter(Boolean).join(' ').toLowerCase()
    return hay.includes(q) || (qd.length >= 4 && hay.includes(qd))
  })
  list = sorted(list, query.sort, (a, b) => a.displayName.localeCompare(b.displayName))
  return paged(list.map(toClient), query)
})

route('POST', '/clients', ({ body }) => {
  requirePerm('CLIENTS_EDIT')
  const type = body?.type === 'BUSINESS' ? 'BUSINESS' : 'INDIVIDUAL'
  const at = nowIso()
  const fid = firmId()
  const c: ClientRec = {
    id: newId('c'), firmId: fid, clientNumber: '', type, displayName: '', status: 'ACTIVE', individual: null, business: null, emails: [], phones: [], addresses: [],
    assignedUserIds: [], tags: [], serviceTypeKeys: [], customFields: {}, caseNumber: null, portalUserIds: [], createdAt: at, updatedAt: at, tinSecret: null, tinHash: null, conflict: null,
  }
  const errors = applyClientFields(c, { assignedUserIds: [user().id], ...body }, true)
  if (errors.length) invalid(errors)
  if (c.tinHash && db().clients.some((x) => x.firmId === fid && x.tinHash === c.tinHash)) conflict('A client with this SSN or EIN already exists.', [], { field: type === 'BUSINESS' ? 'ein' : 'ssn' })
  c.clientNumber = clientNumber(fid)
  if (firm().conflictCheckEnabled) c.conflict = { status: 'PENDING', matches: findMatches(c) }
  db().clients.push(c)
  createClientFolders(fid, c.id, c.serviceTypeKeys[0])
  audit('CLIENT_CREATED', c.displayName, { entityId: c.id, clientId: c.id, detail: c.clientNumber })
  return toClient(c)
})

route('GET', '/clients/:id', ({ params }) => toClient(scopedClient(params.id)))

route('PUT', '/clients/:id', ({ params, body }) => {
  requirePerm('CLIENTS_EDIT')
  const c = scopedClient(params.id)
  const draft: ClientRec = structuredClone(c)
  const errors = applyClientFields(draft, body ?? {}, false)
  if (errors.length) invalid(errors)
  if (draft.tinHash && draft.tinHash !== c.tinHash && db().clients.some((x) => x.firmId === c.firmId && x.id !== c.id && x.tinHash === draft.tinHash)) conflict('Another client has this SSN or EIN.')
  const changed = Object.keys(body ?? {}).filter((k) => !['ssn', 'ein'].includes(k))
  Object.assign(c, draft, { updatedAt: nowIso() })
  audit('CLIENT_UPDATED', c.displayName, { entityId: c.id, clientId: c.id, detail: [...changed, ...(body?.ssn || body?.ein ? ['tax id'] : [])].join(', ') })
  return toClient(c)
})

route('POST', '/clients/:id/status', ({ params, body }) => {
  requirePerm('CLIENTS_EDIT')
  const c = scopedClient(params.id)
  if (!STATUSES.includes(body?.status)) invalid(['status: unknown status'])
  const from = c.status
  c.status = body.status
  c.updatedAt = nowIso()
  audit('CLIENT_STATUS_CHANGED', c.displayName, { entityId: c.id, clientId: c.id, detail: `${from} to ${c.status}` })
  return toClient(c)
})

route('DELETE', '/clients/:id', ({ params }) => {
  requirePerm('CLIENTS_DELETE')
  const c = scopedClient(params.id)
  if (c.status !== 'PROSPECTIVE') rule('Only prospective clients can be deleted. Archive this client instead.')
  if (db().documents.some((d) => d.clientId === c.id)) rule('This client has documents. Archive the client instead.')
  const d = db()
  d.clients = d.clients.filter((x) => x.id !== c.id)
  d.folders = d.folders.filter((f) => f.clientId !== c.id)
  d.relationships = d.relationships.filter((r) => r.clientId !== c.id && r.relatedClientId !== c.id)
  audit('CLIENT_DELETED', c.displayName, { entityId: c.id, detail: c.clientNumber })
})

route('POST', '/clients/:id/reveal-tin', ({ params }) => {
  requirePerm('CLIENTS_REVEAL_TIN')
  const c = scopedClient(params.id)
  if (!c.tinSecret) notFound('Tax id')
  const d = openTin(c.tinSecret!)
  audit('TIN_REVEAL', c.displayName, { entityId: c.id, clientId: c.id, detail: c.type === 'BUSINESS' ? 'EIN' : 'SSN' })
  return { value: c.type === 'BUSINESS' ? formatEin(d) : formatSsn(d) }
})

/* ---------- relationships ---------- */

function relationsOf(c: ClientRec) {
  const d = db()
  const nameOf = (id: string | null) => (id ? d.clients.find((x) => x.id === id)?.displayName ?? null : null)
  const own = d.relationships.filter((r) => r.clientId === c.id).map((r) => ({ id: r.id, relatedClientId: r.relatedClientId, relatedName: r.relatedName ?? nameOf(r.relatedClientId), type: r.type, ownershipPct: r.ownershipPct, notes: r.notes }))
  const mirrored = d.relationships.filter((r) => r.relatedClientId === c.id).map((r) => ({ id: r.id, relatedClientId: r.clientId, relatedName: nameOf(r.clientId), type: r.type, ownershipPct: r.ownershipPct, notes: r.notes }))
  return [...own, ...mirrored]
}

route('GET', '/clients/:id/relationships', ({ params }) => relationsOf(scopedClient(params.id)))
route('POST', '/clients/:id/relationships', ({ params, body }) => {
  requirePerm('CLIENTS_EDIT')
  const c = scopedClient(params.id)
  const errors: string[] = []
  if (!REL_TYPES.includes(body?.type)) errors.push('type: unknown relationship type')
  const relatedClientId = str(body?.relatedClientId) || null
  if (relatedClientId) {
    if (relatedClientId === c.id) errors.push('relatedClientId: a client cannot relate to itself')
    else scopedClient(relatedClientId)
  } else if (!str(body?.relatedName)) errors.push('relatedName: name the person or company')
  const pct = num(body?.ownershipPct)
  if (pct !== undefined && (pct < 0 || pct > 100)) errors.push('ownershipPct: must be between 0 and 100')
  if (errors.length) invalid(errors)
  const r = { id: newId('rl'), firmId: c.firmId, clientId: c.id, relatedClientId, relatedName: relatedClientId ? null : str(body.relatedName), type: body.type, ownershipPct: pct ?? null, notes: str(body?.notes) || null }
  db().relationships.push(r)
  audit('RELATIONSHIP_ADDED', c.displayName, { entityId: r.id, clientId: c.id, detail: r.type })
  return relationsOf(c).find((x) => x.id === r.id)
})
route('DELETE', '/clients/:id/relationships/:relId', ({ params }) => {
  requirePerm('CLIENTS_EDIT')
  const c = scopedClient(params.id)
  const r = db().relationships.find((x) => x.id === params.relId && (x.clientId === c.id || x.relatedClientId === c.id)) ?? notFound('Relationship')
  db().relationships = db().relationships.filter((x) => x.id !== r.id)
  audit('RELATIONSHIP_REMOVED', c.displayName, { entityId: r.id, clientId: c.id })
})

/* ---------- internal notes ---------- */

const noteOut = (n: ClientNote & { clientId: string; firmId: string }): ClientNote => ({ id: n.id, body: n.body, pinned: n.pinned, authorId: n.authorId, authorName: userName(n.authorId), createdAt: n.createdAt, updatedAt: n.updatedAt })

route('GET', '/clients/:id/notes', ({ params }) => {
  const c = scopedClient(params.id)
  return db().clientNotes.filter((n) => n.clientId === c.id).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt)).map(noteOut)
})
route('POST', '/clients/:id/notes', ({ params, body }) => {
  const c = scopedClient(params.id)
  if (!str(body?.body)) invalid(['body: must not be blank'])
  const at = nowIso()
  const n = { id: newId('cn'), firmId: c.firmId, clientId: c.id, body: str(body.body), pinned: !!body.pinned, authorId: user().id, createdAt: at, updatedAt: at }
  db().clientNotes.push(n)
  audit('NOTE_CREATED', c.displayName, { entityId: n.id, clientId: c.id })
  return noteOut(n)
})
route('PUT', '/clients/:id/notes/:noteId', ({ params, body }) => {
  const c = scopedClient(params.id)
  const n = db().clientNotes.find((x) => x.id === params.noteId && x.clientId === c.id) ?? notFound('Note')
  if (body?.body !== undefined) {
    if (n.authorId !== user().id && !can('CLIENTS_EDIT')) rule('Only the author can change this note.')
    if (!str(body.body)) invalid(['body: must not be blank'])
    n.body = str(body.body)
  }
  if (body?.pinned !== undefined) n.pinned = !!body.pinned
  n.updatedAt = nowIso()
  audit('NOTE_UPDATED', c.displayName, { entityId: n.id, clientId: c.id })
  return noteOut(n)
})
route('DELETE', '/clients/:id/notes/:noteId', ({ params }) => {
  const c = scopedClient(params.id)
  const n = db().clientNotes.find((x) => x.id === params.noteId && x.clientId === c.id) ?? notFound('Note')
  if (n.authorId !== user().id && !can('CLIENTS_EDIT')) rule('Only the author can delete this note.')
  db().clientNotes = db().clientNotes.filter((x) => x.id !== n.id)
  audit('NOTE_DELETED', c.displayName, { entityId: n.id, clientId: c.id })
})

/* ---------- timeline ---------- */

route('GET', '/clients/:id/timeline', ({ params, query }) => {
  const c = scopedClient(params.id)
  const d = db()
  const types = str(query.types) ? str(query.types).split(',') : null
  const internal = can('DOCS_VIEW_INTERNAL')
  const out: TimelineEntry[] = []
  for (const a of d.audit.filter((x) => x.clientId === c.id && !x.action.startsWith('DOCUMENT_') && !x.action.startsWith('NOTE_'))) out.push({ at: a.at, type: a.action.startsWith('CLIENT_') || a.action === 'TIN_REVEAL' ? 'PROFILE' : 'AUDIT', actorName: a.actorName, summary: `${a.action.toLowerCase().replace(/_/g, ' ')}${a.detail ? `: ${a.detail}` : ''}`, link: null })
  for (const n of d.clientNotes.filter((x) => x.clientId === c.id)) out.push({ at: n.createdAt, type: 'NOTE', actorName: userName(n.authorId), summary: n.body.length > 120 ? `${n.body.slice(0, 117)}...` : n.body, link: `/clients/${c.id}?tab=notes` })
  for (const doc of d.documents.filter((x) => x.clientId === c.id && !x.deletedAt && (internal || x.visibility === 'CLIENT'))) out.push({ at: doc.versions[0]?.uploadedAt ?? '', type: 'DOCUMENT', actorName: doc.versions[0]?.uploadedByName ?? '', summary: `Uploaded ${doc.name}`, link: `/documents/${doc.id}` })
  for (const m of d.messages.filter((x) => d.conversations.find((cv) => cv.id === x.conversationId)?.clientId === c.id)) {
    const cv = d.conversations.find((x) => x.id === m.conversationId)!
    if (cv.kind === 'INTERNAL' && !can('MESSAGES_INTERNAL')) continue
    out.push({ at: m.createdAt, type: 'MESSAGE', actorName: m.senderName, summary: `${cv.kind === 'INTERNAL' ? 'Internal message' : 'Message'} in "${cv.subject}"`, link: `/messages/${cv.id}` })
  }
  for (const e of d.engagements.filter((x) => x.clientId === c.id)) {
    for (const h of d.history.filter((x) => x.engagementId === e.id && !x.taskId)) out.push({ at: h.at, type: 'ENGAGEMENT', actorName: h.actorName, summary: `${e.engagementNumber}: ${h.action.toLowerCase().replace(/_/g, ' ')}${h.toStage ? ` to ${h.toStage}` : ''}`, link: `/engagements/${e.id}` })
  }
  return out.filter((x) => !types || types.includes(x.type)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 300)
})

/* ---------- portal users ---------- */

/** Portal users linked to a client (matches the backend's PortalUserDto). */
route('GET', '/clients/:id/portal-users', ({ params }) => {
  const c = scopedClient(params.id)
  const items = c.portalUserIds.map((id) => db().users.find((u) => u.id === id)).filter(Boolean).map((u) => ({ id: u!.id, email: u!.email, name: u!.name, status: u!.status }))
  return { items, page: 0, size: items.length, total: items.length }
})

route('POST', '/clients/:id/portal-users', ({ params, body }) => {
  requirePerm('CLIENTS_EDIT')
  const c = scopedClient(params.id)
  const email = str(body?.email).toLowerCase()
  const name = str(body?.name)
  const errors = [...(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? ['email: must be a valid email'] : []), ...(!name ? ['name: must not be blank'] : [])]
  if (errors.length) invalid(errors)
  const d = db()
  let u = d.users.find((x) => x.email.toLowerCase() === email)
  if (u && (u.kind !== 'CLIENT' || u.firmId !== c.firmId)) conflict('This email belongs to someone who cannot be linked to a client.')
  if (!u) {
    const role = d.roles.find((r) => r.firmId === c.firmId && r.key === 'CLIENT')
    u = { id: newId('u'), firmId: c.firmId, email, name, kind: 'CLIENT', status: 'INVITED', roleIds: role ? [role.id] : [], createdAt: nowIso(), lastActiveAt: null, preferences: d.users[0].preferences } as (typeof d.users)[number]
    d.users.push(u)
  }
  if (!c.portalUserIds.includes(u.id)) c.portalUserIds.push(u.id)
  audit('PORTAL_USER_LINKED', c.displayName, { entityId: u.id, clientId: c.id, detail: u.status === 'INVITED' ? 'invited' : 'linked' })
  return toClient(c)
})
route('DELETE', '/clients/:id/portal-users/:userId', ({ params }) => {
  requirePerm('CLIENTS_EDIT')
  const c = scopedClient(params.id)
  if (!c.portalUserIds.includes(params.userId)) notFound('Portal user')
  c.portalUserIds = c.portalUserIds.filter((x) => x !== params.userId)
  audit('PORTAL_USER_UNLINKED', c.displayName, { entityId: params.userId, clientId: c.id })
  return toClient(c)
})

/* ---------- conflict check (R2.8) ---------- */

export function findMatches(c: ClientRec): ConflictMatch[] {
  const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !['llc', 'inc', 'the', 'and', 'corp'].includes(w))
  const mine = new Set(words(c.displayName))
  const emails = new Set(c.emails.map((e) => e.value.toLowerCase()))
  const d = db()
  const out: ConflictMatch[] = []
  for (const o of d.clients.filter((x) => x.firmId === c.firmId && x.id !== c.id)) {
    if (c.tinHash && o.tinHash === c.tinHash) out.push({ clientId: o.id, displayName: o.displayName, reason: 'Same tax id' })
    else if (o.emails.some((e) => emails.has(e.value.toLowerCase()))) out.push({ clientId: o.id, displayName: o.displayName, reason: 'Same email' })
    else if (c.type === 'INDIVIDUAL' && c.individual && o.individual && o.individual.lastName.toLowerCase() === c.individual.lastName.toLowerCase()) out.push({ clientId: o.id, displayName: o.displayName, reason: 'Same last name' })
    else if (words(o.displayName).some((w) => mine.has(w)) && c.type === 'BUSINESS') out.push({ clientId: o.id, displayName: o.displayName, reason: 'Similar name' })
  }
  for (const r of d.relationships.filter((x) => x.firmId === c.firmId && x.relatedName && words(x.relatedName).some((w) => mine.has(w)))) {
    const owner = d.clients.find((x) => x.id === r.clientId)
    if (owner && owner.id !== c.id) out.push({ clientId: owner.id, displayName: owner.displayName, reason: `Related party "${r.relatedName}"` })
  }
  return out.slice(0, 20)
}

route('POST', '/clients/:id/conflict-check', ({ params }) => {
  const c = scopedClient(params.id)
  const matches = findMatches(c)
  const prev = c.conflict
  c.conflict = { status: prev?.status === 'CLEARED' || prev?.status === 'CONFLICT' ? prev.status : firm().conflictCheckEnabled ? 'PENDING' : 'NOT_REQUIRED', matches, decidedBy: prev?.decidedBy ?? null, decidedAt: prev?.decidedAt ?? null, note: prev?.note ?? null }
  audit('CONFLICT_CHECK_RUN', c.displayName, { entityId: c.id, clientId: c.id, detail: `${matches.length} possible matches` })
  return { ...c.conflict, matches: matches.filter((m) => accessibleClients().some((x) => x.id === m.clientId)) }
})
route('POST', '/clients/:id/conflict-check/decision', ({ params, body }) => {
  requirePerm('CLIENTS_EDIT')
  const c = scopedClient(params.id)
  if (!['CLEARED', 'CONFLICT'].includes(body?.decision)) invalid(['decision: must be CLEARED or CONFLICT'])
  if (body.decision === 'CONFLICT' && !str(body?.note)) invalid(['note: explain the conflict'])
  c.conflict = { status: body.decision, matches: c.conflict?.matches ?? findMatches(c), decidedBy: user().name, decidedAt: nowIso(), note: str(body?.note) || null }
  audit('CONFLICT_CHECK_DECIDED', c.displayName, { entityId: c.id, clientId: c.id, detail: body.decision })
  return c.conflict
})

