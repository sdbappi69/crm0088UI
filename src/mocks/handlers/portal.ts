import { db } from '../db'
import { audit, BinaryResult, invalid, notFound, notify, num, route, rule, str, user, type Ctx } from '../server'
import { ensureYearFolder, folderYear, uploadedAtOf, yearSubfolder } from '../domain'
import { applyClientFields } from './clients'
import { bytesOf, storeUploads } from './documents'
import { portalClient, portalClientIds } from './portalAccess'
import type { DocRec } from '../db'
import type { PortalClientProfile, PortalDocument, PortalEngagement, PortalFolder } from '../../api/types'

/** R6.7: a client sees CLIENT documents in CLIENT folders that are clean, and nothing internal, ever. */
function clientVisible(d: DocRec): boolean {
  if (d.deletedAt || d.visibility !== 'CLIENT') return false
  if (d.versions.find((v) => v.version === d.currentVersion)?.scanStatus !== 'CLEAN') return false
  let f = db().folders.find((x) => x.id === d.folderId)
  while (f) {
    if (f.visibility === 'INTERNAL') return false
    f = f.parentId ? db().folders.find((x) => x.id === f!.parentId) : undefined
  }
  // Files the firm made are shown once released; files the client uploaded are always theirs to see.
  const mine = d.versions[0]?.uploadedBy && db().users.find((u) => u.id === d.versions[0].uploadedBy)?.kind === 'CLIENT'
  return !!mine || d.releasedToClient || d.versions[0]?.uploadedBy === 'system' || isFirmShared(d)
}
/** Staff files in client folders count as shared once released; non-released staff files stay hidden. */
const isFirmShared = (d: DocRec) => d.releasedToClient

const toPortalDoc = (d: DocRec): PortalDocument => ({
  id: d.id, folderId: d.folderId, name: d.name, contentType: d.contentType, sizeBytes: d.sizeBytes, docType: d.docType, uploadedAt: uploadedAtOf(d),
  uploadedByMe: d.versions[0]?.uploadedBy === user().id, year: folderYear(d.folderId),
})

const toProfile = (c: ReturnType<typeof portalClient>): PortalClientProfile => ({ clientId: c.id, clientNumber: c.clientNumber, displayName: c.displayName, type: c.type, emails: c.emails, phones: c.phones, addresses: c.addresses })

route('GET', '/portal/profiles', () => {
  const u = user()
  return db().clients.filter((c) => c.firmId === u.firmId && c.portalUserIds.includes(u.id) && c.status !== 'ARCHIVED').map((c) => ({ clientId: c.id, displayName: c.displayName, type: c.type }))
}, 'client')

route('GET', '/portal/clients/:clientId/profile', ({ params }) => toProfile(portalClient(params.clientId)), 'client')

/** R6.5: clients edit contact details only. Names, TINs and everything else go through the firm. */
route('PUT', '/portal/clients/:clientId/profile', ({ params, body }: Ctx) => {
  const c = portalClient(params.clientId)
  const patch: Record<string, unknown> = {}
  for (const k of ['emails', 'phones', 'addresses'] as const) if (body?.[k] !== undefined) patch[k] = body[k]
  if (!Object.keys(patch).length) invalid(['body: nothing to change'])
  const draft = structuredClone(c)
  const errors = applyClientFields(draft, patch, false)
  if (errors.length) invalid(errors)
  Object.assign(c, { emails: draft.emails, phones: draft.phones, addresses: draft.addresses, updatedAt: new Date().toISOString() })
  audit('CLIENT_UPDATED', c.displayName, { entityId: c.id, clientId: c.id, firmId: c.firmId, detail: `contact details by the client (${Object.keys(patch).join(', ')})` })
  notify(c.assignedUserIds, 'CLIENT_MESSAGE', { title: `${c.displayName} updated their contact details`, link: `/clients/${c.id}` }, { firmId: c.firmId })
  return toProfile(c)
}, 'client')

route('GET', '/portal/clients/:clientId/folders', ({ params }): PortalFolder[] => {
  const c = portalClient(params.clientId)
  const all = db().folders.filter((f) => f.clientId === c.id)
  const hidden = new Set<string>()
  const isHidden = (id: string | null): boolean => {
    if (!id) return false
    if (hidden.has(id)) return true
    const f = all.find((x) => x.id === id)
    const h = !f || f.visibility === 'INTERNAL' || isHidden(f.parentId)
    if (h) hidden.add(id)
    return h
  }
  return all.filter((f) => !isHidden(f.id)).map((f) => ({ id: f.id, parentId: f.parentId, name: f.name, kind: f.kind, year: f.year, path: f.path }))
}, 'client')

route('GET', '/portal/clients/:clientId/documents', ({ params, query }: Ctx) => {
  const c = portalClient(params.clientId)
  let list = db().documents.filter((d) => d.clientId === c.id && clientVisible(d))
  if (query.folderId) list = list.filter((d) => d.folderId === query.folderId)
  if (num(query.year)) list = list.filter((d) => folderYear(d.folderId) === num(query.year))
  return list.map(toPortalDoc).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
}, 'client')

/** R6.3: client uploads land in the current year's "Source documents" (or a client folder they pick). */
route('POST', '/portal/clients/:clientId/documents', async ({ params, body }: Ctx) => {
  const c = portalClient(params.clientId)
  const year = new Date().getUTCFullYear()
  ensureYearFolder(c.firmId, c.id, year)
  let folder = yearSubfolder(c.firmId, c.id, year, 'Source documents')
  if (body?.folderId) {
    const f = db().folders.find((x) => x.id === body.folderId && x.clientId === c.id)
    if (!f || f.visibility === 'INTERNAL') rule('Pick one of your folders.')
    folder = f!
  }
  const res = await storeUploads(c, folder, Array.isArray(body?.files) ? body.files : [], { visibility: 'CLIENT', docType: str(body?.docType) || null })
  notify(c.assignedUserIds, 'DOCUMENT_UPLOADED', { title: `${c.displayName} uploaded ${res.items.length === 1 ? 'a document' : `${res.items.length} documents`}`, link: `/clients/${c.id}?tab=documents` }, { firmId: c.firmId })
  return { items: res.items.map((d) => toPortalDoc(db().documents.find((x) => x.id === d.id)!)), duplicates: res.duplicates.filter((x) => clientVisible(db().documents.find((d) => d.id === x.existingDocumentId)!)) }
}, 'client')

route('GET', '/portal/documents/:id/content', async ({ params, query }: Ctx) => {
  const ids = portalClientIds()
  const d = db().documents.find((x) => x.id === params.id && ids.has(x.clientId))
  if (!d || !clientVisible(d)) notFound('Document')
  audit(query.disposition === 'attachment' ? 'DOCUMENT_DOWNLOAD' : 'DOCUMENT_VIEW', d!.name, { entityId: d!.id, clientId: d!.clientId, documentId: d!.id, firmId: d!.firmId, detail: 'portal' })
  return new BinaryResult(await bytesOf(d!), d!.name, d!.contentType)
}, 'client')

route('GET', '/portal/clients/:clientId/engagements', ({ params }): PortalEngagement[] => {
  const c = portalClient(params.clientId)
  return db().engagements
    .filter((e) => e.clientId === c.id && e.status !== 'ARCHIVED')
    .map((e) => ({ id: e.id, engagementNumber: e.engagementNumber, title: e.title, year: e.year, clientStage: e.clientStage, dueDate: e.dueDate }))
    .sort((a, b) => b.year - a.year)
}, 'client')
