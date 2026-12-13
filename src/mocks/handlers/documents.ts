/**
 * Folders and documents (R3, R4): client folder trees, uploads with duplicate detection, versions, content with
 * scan gating and audit, print audit, bulk ZIP, recycle bin, comments, history, storage usage and retention.
 * A document is visible when its client is in scope, and INTERNAL ones (by flag or by folder) need
 * DOCS_VIEW_INTERNAL; role-restricted folders need one of their roles (or FOLDERS_MANAGE).
 */
import JSZip from 'jszip'
import type { Folder, Visibility } from '../../api/types'
import { db, newId, nowIso, type DocRec, type UserRec } from '../db'
import { addFolder, copyYearStructure, currentVersionOf, effectiveFolder, folderPath, subtreeIds, toDoc, uploadedAtOf } from '../domain'
import { CONTENT_TYPES, deleteBlob, generate, getBlob, putBlob, sha256Hex } from '../files'
import { accessibleClients, audit, BinaryResult, bool, can, canAccessClient, conflict, firm, firmId, invalid, notFound, num, paged, permissionsOf, requirePerm, route, rule, scopedClient, str, user, type Ctx } from '../server'

const BLOCKED_EXT = ['exe', 'bat', 'cmd', 'com', 'js', 'vbs', 'msi', 'scr', 'ps1', 'sh', 'jar', 'dll']

function canSeeFolder(u: UserRec, folderId: string): boolean {
  const eff = effectiveFolder(folderId)
  const held = permissionsOf(u)
  if (eff.visibility === 'INTERNAL' && !held.includes('DOCS_VIEW_INTERNAL')) return false
  if (eff.allowedRoleIds.length && !held.includes('FOLDERS_MANAGE') && !eff.allowedRoleIds.some((r) => u.roleIds.includes(r))) return false
  return true
}

export function canSeeDoc(u: UserRec, d: DocRec): boolean {
  const c = db().clients.find((x) => x.id === d.clientId)
  if (!c || !canAccessClient(u, c) || !permissionsOf(u).includes('DOCS_VIEW')) return false
  if (d.visibility === 'INTERNAL' && !permissionsOf(u).includes('DOCS_VIEW_INTERNAL')) return false
  return canSeeFolder(u, d.folderId)
}

/** A visible document or 404 (also for deleted ones unless allowDeleted). */
export function scopedDoc(id: string, allowDeleted = false): DocRec {
  const d = db().documents.find((x) => x.id === id)
  if (!d || !canSeeDoc(user(), d) || (d.deletedAt && !allowDeleted)) return notFound('Document')
  return d
}

/** The bytes of one version: stored blob, or generated once from its seed description. */
export async function bytesOf(d: DocRec, version = d.currentVersion): Promise<Blob> {
  const key = d.blobKeys[version]
  if (key) {
    const b = await getBlob(key)
    if (b) return b
  }
  const spec = d.seed?.[version]
  if (!spec) {
    // Seeded legacy or binary placeholder with no generator: a small stand-in file.
    const b = new Blob([`Sample file "${d.name}" (version ${version}).`], { type: d.contentType })
    return b
  }
  const blob = await generate(spec)
  const k = `doc:${d.id}:v${version}`
  await putBlob(k, blob)
  d.blobKeys[version] = k
  return blob
}

/** Mock virus scan (D4 ScanService stand-in): files whose name contains "eicar" or "infected" are flagged. */
const scan = (name: string): 'CLEAN' | 'INFECTED' => (/eicar|infected/i.test(name) ? 'INFECTED' : 'CLEAN')

const ext = (name: string) => name.split('.').pop()?.toLowerCase() ?? ''
function typeFor(f: File): string {
  if (f.type) return f.type
  const e = ext(f.name)
  return (CONTENT_TYPES as Record<string, string>)[e] ?? 'application/octet-stream'
}

/* ---------- folders ---------- */

const folderOut = (f: Folder & { firmId: string }) => {
  const { firmId: _f, ...rest } = f // eslint-disable-line @typescript-eslint/no-unused-vars
  return rest
}

route('GET', '/clients/:id/folders', ({ params }) => {
  const c = scopedClient(params.id)
  requirePerm('DOCS_VIEW')
  const u = user()
  return db().folders.filter((f) => f.clientId === c.id && canSeeFolder(u, f.id)).map(folderOut)
})

route('POST', '/clients/:id/folders', ({ params, body }) => {
  requirePerm('FOLDERS_MANAGE')
  const c = scopedClient(params.id)
  const name = str(body?.name)
  if (!name) invalid(['name: must not be blank'])
  if (/[\\/]/.test(name)) invalid(['name: must not contain / or \\'])
  const parent = body?.parentId ? db().folders.find((f) => f.id === body.parentId && f.clientId === c.id) ?? notFound('Folder') : null
  if (db().folders.some((f) => f.clientId === c.id && f.parentId === (parent?.id ?? null) && f.name.toLowerCase() === name.toLowerCase())) conflict('A folder with that name already exists here.')
  const f = addFolder(c.firmId, { clientId: c.id, parentId: parent?.id ?? null, name, kind: 'CUSTOM', year: parent?.year ?? null, engagementId: parent?.engagementId ?? null, visibility: body?.visibility === 'INTERNAL' ? 'INTERNAL' : parent?.visibility ?? 'CLIENT', allowedRoleIds: [] })
  audit('FOLDER_CREATED', f.path, { entityId: f.id, clientId: c.id })
  return folderOut(f)
})

route('PUT', '/folders/:id', ({ params, body }) => {
  requirePerm('FOLDERS_MANAGE')
  const f = db().folders.find((x) => x.id === params.id) ?? notFound('Folder')
  const c = scopedClient(f.clientId)
  if (body?.name !== undefined) {
    const name = str(body.name)
    if (!name || /[\\/]/.test(name)) invalid(['name: enter a name without / or \\'])
    if (f.kind === 'YEAR' && !f.parentId) rule('Year folders keep their year as the name.')
    f.name = name
  }
  if (body?.parentId !== undefined && body.parentId !== f.parentId) {
    const to = body.parentId ? db().folders.find((x) => x.id === body.parentId && x.clientId === c.id) ?? notFound('Folder') : null
    if (to && subtreeIds(f.id).includes(to.id)) rule('A folder cannot move into itself.')
    f.parentId = to?.id ?? null
  }
  if (body?.visibility !== undefined) f.visibility = body.visibility === 'INTERNAL' ? 'INTERNAL' : 'CLIENT'
  if (body?.allowedRoleIds !== undefined) f.allowedRoleIds = (body.allowedRoleIds as string[]).filter((r) => db().roles.some((x) => x.id === r && x.firmId === c.firmId))
  for (const id of subtreeIds(f.id)) {
    const x = db().folders.find((y) => y.id === id)!
    x.path = folderPath(x)
  }
  audit('FOLDER_UPDATED', f.path, { entityId: f.id, clientId: c.id, detail: Object.keys(body ?? {}).join(', ') })
  return folderOut(f)
})

route('DELETE', '/folders/:id', ({ params }) => {
  requirePerm('FOLDERS_MANAGE')
  const f = db().folders.find((x) => x.id === params.id) ?? notFound('Folder')
  scopedClient(f.clientId)
  const ids = subtreeIds(f.id)
  if (db().documents.some((d) => ids.includes(d.folderId))) rule('Only empty folders can be deleted. Move or delete the files first (deleted files in the recycle bin count too).')
  db().folders = db().folders.filter((x) => !ids.includes(x.id))
  audit('FOLDER_DELETED', f.path, { entityId: f.id, clientId: f.clientId })
})

route('POST', '/clients/:id/folders/copy-year', ({ params, body }) => {
  requirePerm('FOLDERS_MANAGE')
  const c = scopedClient(params.id)
  const fromYear = num(body?.fromYear)
  const toYear = num(body?.toYear)
  if (!fromYear || !toYear || fromYear === toYear) invalid(['toYear: pick two different years'])
  if (!db().folders.some((f) => f.clientId === c.id && f.kind === 'YEAR' && f.year === fromYear && !f.parentId)) notFound('Year folder')
  const root = copyYearStructure(c.firmId, c.id, fromYear!, toYear!)
  audit('FOLDER_YEAR_COPIED', c.displayName, { clientId: c.id, detail: `${fromYear} to ${toYear}` })
  return folderOut(root as Folder & { firmId: string })
})

/* ---------- documents ---------- */

route('GET', '/documents', ({ query }) => {
  requirePerm('DOCS_VIEW')
  const u = user()
  const deleted = bool(query.deleted)
  const clients = query.clientId ? [scopedClient(String(query.clientId)).id] : accessibleClients().map((c) => c.id)
  const inFolder = query.folderId ? new Set(subtreeIds(String(query.folderId))) : null
  const q = str(query.q).toLowerCase()
  const list = db()
    .documents.filter((d) => clients.includes(d.clientId) && !!d.deletedAt === deleted && canSeeDoc(u, d))
    .filter((d) => !inFolder || (query.recursive === 'true' ? inFolder.has(d.folderId) : d.folderId === query.folderId))
    .filter((d) => !query.engagementId || d.engagementId === query.engagementId)
    .filter((d) => !query.docType || d.docType === query.docType)
    .filter((d) => !query.year || db().folders.find((f) => f.id === d.folderId)?.year === Number(query.year))
    .filter((d) => !q || d.name.toLowerCase().includes(q) || d.tags.some((t) => t.toLowerCase().includes(q)))
    .filter((d) => !query.uploadedFrom || uploadedAtOf(d).slice(0, 10) >= String(query.uploadedFrom))
    .filter((d) => !query.uploadedTo || uploadedAtOf(d).slice(0, 10) <= String(query.uploadedTo))
    .sort((a, b) => currentVersionOf(b).uploadedAt.localeCompare(currentVersionOf(a).uploadedAt))
  return paged(list.map(toDoc), query, 50)
})

route('GET', '/documents/recycle-bin', ({ query }) => {
  requirePerm('DOCS_VIEW')
  const u = user()
  const clients = query.clientId ? [scopedClient(String(query.clientId)).id] : accessibleClients().map((c) => c.id)
  return db().documents.filter((d) => d.deletedAt && clients.includes(d.clientId) && canSeeDoc(u, d)).sort((a, b) => b.deletedAt!.localeCompare(a.deletedAt!)).map(toDoc)
})

/** Upload (R3.1 to R3.4): multi-file, size and count limits, blocked types, scan, duplicate warning by SHA-256. */
route('POST', '/documents', async ({ body }: Ctx) => {
  requirePerm('DOCS_UPLOAD')
  const c = scopedClient(body?.clientId)
  const folder = db().folders.find((f) => f.id === body?.folderId && f.clientId === c.id) ?? notFound('Folder')
  if (!canSeeFolder(user(), folder.id)) notFound('Folder')
  return storeUploads(c, folder, Array.isArray(body?.files) ? body.files : [], {
    engagementId: str(body?.engagementId) || null, requestItemId: str(body?.requestItemId) || null, docType: str(body?.docType) || null, visibility: body?.visibility === 'INTERNAL' ? 'INTERNAL' : 'CLIENT',
  })
})

/**
 * Validates and stores uploaded files for one client folder (staff upload, portal upload, request items). Callers
 * check who may upload where; this applies the firm's limits, blocked types, duplicate detection and the scan.
 */
export async function storeUploads(c: { id: string; firmId: string }, folder: Folder, files: File[], opts: { engagementId?: string | null; requestItemId?: string | null; docType?: string | null; visibility?: Visibility }) {
  const limits = firm().upload
  if (!files.length) invalid(['files: pick at least one file'])
  if (files.length > limits.maxFiles) invalid([`files: at most ${limits.maxFiles} files at once`])
  const errors: string[] = []
  for (const f of files) {
    if (f.size > limits.maxFileMb * 1024 * 1024) errors.push(`files: ${f.name} is larger than ${limits.maxFileMb} MB`)
    if (BLOCKED_EXT.includes(ext(f.name))) errors.push(`files: ${f.name} is a program file and cannot be uploaded`)
    if (f.size === 0) errors.push(`files: ${f.name} is empty`)
  }
  if (errors.length) invalid(errors)
  const u = user()
  const internal = effectiveFolder(folder.id).visibility === 'INTERNAL'
  const items = []
  const duplicates: { name: string; existingDocumentId: string }[] = []
  for (const f of files) {
    const sha = await sha256Hex(f)
    const dup = db().documents.find((d) => d.clientId === c.id && !d.deletedAt && d.versions.some((v) => v.sha256 === sha))
    if (dup) duplicates.push({ name: f.name, existingDocumentId: dup.id })
    const id = newId('d')
    const key = `doc:${id}:v1`
    await putBlob(key, f)
    const rec: DocRec = {
      id, firmId: c.firmId, clientId: c.id, folderId: folder.id, engagementId: opts.engagementId ?? null, requestItemId: opts.requestItemId ?? null,
      name: f.name, contentType: typeFor(f), sizeBytes: f.size, docType: opts.docType ?? null, tags: [],
      visibility: internal || opts.visibility === 'INTERNAL' ? 'INTERNAL' : 'CLIENT', currentVersion: 1,
      versions: [{ version: 1, sizeBytes: f.size, sha256: sha, uploadedBy: u.id, uploadedByName: u.name, uploadedAt: nowIso(), scanStatus: scan(f.name) }],
      duplicateOfId: dup?.id ?? null, releasedToClient: false, deletedAt: null, deletedBy: null, commentsCount: 0, blobKeys: { 1: key },
    }
    db().documents.push(rec)
    audit('DOCUMENT_UPLOAD', rec.name, { entityId: rec.id, clientId: c.id, documentId: rec.id, firmId: c.firmId, detail: `${folder.path}${dup ? ' (duplicate)' : ''}` })
    if (rec.versions[0].scanStatus === 'INFECTED') audit('DOCUMENT_QUARANTINED', rec.name, { entityId: rec.id, clientId: c.id, documentId: rec.id, firmId: c.firmId, detail: 'Virus scan flagged the file' })
    items.push(toDoc(rec))
  }
  return { items, duplicates }
}

/** Stores a file the system made (signed PDF, certificate). Visible to the client unless the folder is internal. */
export async function storeGenerated(clientId: string, folderId: string, name: string, bytes: Uint8Array, opts: { released?: boolean; docType?: string | null; engagementId?: string | null }): Promise<DocRec> {
  const c = db().clients.find((x) => x.id === clientId) ?? notFound('Client')
  const id = newId('d')
  const key = `doc:${id}:v1`
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' })
  await putBlob(key, blob)
  const internal = effectiveFolder(folderId).visibility === 'INTERNAL'
  const rec: DocRec = {
    id, firmId: c.firmId, clientId, folderId, engagementId: opts.engagementId ?? null, requestItemId: null, name, contentType: 'application/pdf', sizeBytes: blob.size,
    docType: opts.docType ?? null, tags: [], visibility: internal ? 'INTERNAL' : 'CLIENT', currentVersion: 1,
    versions: [{ version: 1, sizeBytes: blob.size, sha256: await sha256Hex(blob), uploadedBy: 'system', uploadedByName: 'System', uploadedAt: nowIso(), scanStatus: 'CLEAN' }],
    duplicateOfId: null, releasedToClient: !internal && !!opts.released, deletedAt: null, deletedBy: null, commentsCount: 0, blobKeys: { 1: key },
  }
  db().documents.push(rec)
  return rec
}

route('GET', '/documents/:id', ({ params }) => toDoc(scopedDoc(params.id, true)))

route('PUT', '/documents/:id', ({ params, body }) => {
  requirePerm('DOCS_EDIT')
  const d = scopedDoc(params.id)
  if (body?.name !== undefined) {
    const n = str(body.name)
    if (!n) invalid(['name: must not be blank'])
    d.name = n
  }
  if (body?.folderId !== undefined && body.folderId !== d.folderId) {
    const to = db().folders.find((f) => f.id === body.folderId && f.clientId === d.clientId) ?? notFound('Folder')
    if (!canSeeFolder(user(), to.id)) notFound('Folder')
    d.folderId = to.id
    if (effectiveFolder(to.id).visibility === 'INTERNAL') d.visibility = 'INTERNAL'
  }
  if (body?.docType !== undefined) d.docType = str(body.docType) || null
  if (body?.tags !== undefined) d.tags = [...new Set((body.tags as string[]).map((t) => str(t)).filter(Boolean))]
  if (body?.visibility !== undefined) {
    const v: Visibility = body.visibility === 'INTERNAL' ? 'INTERNAL' : 'CLIENT'
    if (v === 'CLIENT' && effectiveFolder(d.folderId).visibility === 'INTERNAL') rule('This file is in an internal folder. Move it to a client folder first.')
    d.visibility = v
    if (v === 'INTERNAL') d.releasedToClient = false
  }
  if (body?.releasedToClient !== undefined) {
    if (body.releasedToClient && d.visibility === 'INTERNAL') rule('Internal files cannot be released to the client.')
    d.releasedToClient = !!body.releasedToClient
  }
  audit('DOCUMENT_UPDATED', d.name, { entityId: d.id, clientId: d.clientId, documentId: d.id, detail: Object.keys(body ?? {}).join(', ') })
  return toDoc(d)
})

route('POST', '/documents/:id/versions', async ({ params, body }: Ctx) => {
  requirePerm('DOCS_UPLOAD')
  const d = scopedDoc(params.id)
  const f: File | undefined = Array.isArray(body?.file) ? body.file[0] : body?.file
  if (!f) invalid(['file: pick a file'])
  if (f!.size > firm().upload.maxFileMb * 1024 * 1024) invalid([`file: larger than ${firm().upload.maxFileMb} MB`])
  const u = user()
  const v = Math.max(...d.versions.map((x) => x.version)) + 1
  const key = `doc:${d.id}:v${v}`
  await putBlob(key, f!)
  d.blobKeys[v] = key
  d.versions.push({ version: v, sizeBytes: f!.size, sha256: await sha256Hex(f!), uploadedBy: u.id, uploadedByName: u.name, uploadedAt: nowIso(), scanStatus: scan(f!.name) })
  d.currentVersion = v
  d.sizeBytes = f!.size
  d.contentType = typeFor(f!)
  audit('DOCUMENT_VERSION_ADDED', d.name, { entityId: d.id, clientId: d.clientId, documentId: d.id, detail: `version ${v}` })
  return toDoc(d)
})

route('POST', '/documents/:id/versions/:v/restore', ({ params }) => {
  requirePerm('DOCS_EDIT')
  const d = scopedDoc(params.id)
  const v = Number(params.v)
  const ver = d.versions.find((x) => x.version === v) ?? notFound('Version')
  d.currentVersion = ver.version
  d.sizeBytes = ver.sizeBytes
  audit('DOCUMENT_VERSION_RESTORED', d.name, { entityId: d.id, clientId: d.clientId, documentId: d.id, detail: `version ${v}` })
  return toDoc(d)
})

/** R5: bytes for the viewer (inline, audited as VIEW) or a download (attachment, needs DOCS_DOWNLOAD). */
route('GET', '/documents/:id/content', async ({ params, query }) => {
  const d = scopedDoc(params.id)
  const attachment = query.disposition === 'attachment'
  if (attachment) requirePerm('DOCS_DOWNLOAD')
  const version = num(query.version) ?? d.currentVersion
  const ver = d.versions.find((x) => x.version === version) ?? notFound('Version')
  if (ver.scanStatus !== 'CLEAN') conflict(ver.scanStatus === 'INFECTED' ? 'This file failed the virus scan and cannot be opened.' : 'This file is still being scanned.', [], { scanStatus: ver.scanStatus })
  const blob = await bytesOf(d, version)
  audit(attachment ? 'DOCUMENT_DOWNLOAD' : 'DOCUMENT_VIEW', d.name, { entityId: d.id, clientId: d.clientId, documentId: d.id, detail: `version ${version}` })
  return new BinaryResult(blob, d.name, d.contentType)
})

route('POST', '/documents/:id/print-audit', ({ params }) => {
  requirePerm('DOCS_PRINT')
  const d = scopedDoc(params.id)
  d.printCount = (d.printCount ?? 0) + 1
  audit('DOCUMENT_PRINT', d.name, { entityId: d.id, clientId: d.clientId, documentId: d.id })
})

route('POST', '/documents/bulk-download', async ({ body }) => {
  requirePerm('DOCS_DOWNLOAD')
  const ids: string[] = Array.isArray(body?.documentIds) ? body.documentIds : []
  if (!ids.length) invalid(['documentIds: pick at least one file'])
  if (ids.length > 500) invalid(['documentIds: at most 500 files at once'])
  const docs = ids.map((id) => scopedDoc(id))
  const zip = new JSZip()
  const used = new Set<string>()
  let skipped = 0
  for (const d of docs) {
    if (currentVersionOf(d).scanStatus !== 'CLEAN') {
      skipped++
      continue
    }
    const folder = db().folders.find((f) => f.id === d.folderId)
    let path = `${folder?.path ?? ''}/${d.name}`.replace(/^\//, '')
    for (let i = 2; used.has(path); i++) path = path.replace(/(\.[^.]+)?$/, ` (${i})$1`)
    used.add(path)
    zip.file(path, await bytesOf(d))
    audit('DOCUMENT_DOWNLOAD', d.name, { entityId: d.id, clientId: d.clientId, documentId: d.id, detail: 'bulk download' })
  }
  if (skipped) zip.file('NOT INCLUDED.txt', `${skipped} file(s) were left out because they did not pass the virus scan.`)
  const blob = await zip.generateAsync({ type: 'blob' })
  return new BinaryResult(blob, 'documents.zip', 'application/zip')
})

route('DELETE', '/documents/:id', ({ params }) => {
  requirePerm('DOCS_DELETE')
  const d = scopedDoc(params.id)
  d.deletedAt = nowIso()
  d.deletedBy = user().id
  audit('DOCUMENT_DELETE', d.name, { entityId: d.id, clientId: d.clientId, documentId: d.id })
})

route('POST', '/documents/:id/restore', ({ params }) => {
  requirePerm('DOCS_DELETE')
  const d = scopedDoc(params.id, true)
  if (!d.deletedAt) rule('This file is not in the recycle bin.')
  if (!db().folders.some((f) => f.id === d.folderId)) rule('Its folder no longer exists. Create the folder again first.')
  d.deletedAt = null
  d.deletedBy = null
  audit('DOCUMENT_RESTORE', d.name, { entityId: d.id, clientId: d.clientId, documentId: d.id })
  return toDoc(d)
})

/* ---------- comments and history ---------- */

route('GET', '/documents/:id/comments', ({ params }) => {
  const d = scopedDoc(params.id, true)
  return db().docComments.filter((c) => c.documentId === d.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map(({ firmId: _f, ...c }) => c) // eslint-disable-line @typescript-eslint/no-unused-vars
})
route('POST', '/documents/:id/comments', ({ params, body }) => {
  const d = scopedDoc(params.id)
  const text = str(body?.body)
  if (!text) invalid(['body: must not be blank'])
  const u = user()
  const c = { id: newId('dc'), firmId: firmId(), documentId: d.id, body: text, authorId: u.id, authorName: u.name, createdAt: nowIso() }
  db().docComments.push(c)
  audit('DOCUMENT_COMMENTED', d.name, { entityId: c.id, clientId: d.clientId, documentId: d.id })
  const { firmId: _f, ...out } = c // eslint-disable-line @typescript-eslint/no-unused-vars
  return out
})
route('DELETE', '/documents/:id/comments/:commentId', ({ params }) => {
  const d = scopedDoc(params.id, true)
  const c = db().docComments.find((x) => x.id === params.commentId && x.documentId === d.id) ?? notFound('Comment')
  if (c.authorId !== user().id && !can('DOCS_EDIT')) rule('Only the author can delete this comment.')
  db().docComments = db().docComments.filter((x) => x.id !== c.id)
})

route('GET', '/documents/:id/history', ({ params }) => {
  const d = scopedDoc(params.id, true)
  return db().audit.filter((a) => a.documentId === d.id).map(({ firmId: _f, ...a }) => a) // eslint-disable-line @typescript-eslint/no-unused-vars
})

/* ---------- storage and retention ---------- */

route('GET', '/storage/usage', ({ query }) => {
  requirePerm('DOCS_VIEW')
  const clients = query.clientId ? [scopedClient(String(query.clientId))] : accessibleClients()
  const byClient = clients.map((c) => {
    const docs = db().documents.filter((d) => d.clientId === c.id)
    return { clientId: c.id, displayName: c.displayName, bytes: docs.reduce((s, d) => s + d.versions.reduce((t, v) => t + v.sizeBytes, 0), 0), count: docs.length }
  })
  return { totalBytes: byClient.reduce((s, c) => s + c.bytes, 0), documentCount: byClient.reduce((s, c) => s + c.count, 0), byClient: byClient.sort((a, b) => b.bytes - a.bytes).map(({ count: _c, ...x }) => x) } // eslint-disable-line @typescript-eslint/no-unused-vars
})

/** R4.8: clients whose records are past the firm's retention period (inactive or archived, last activity older than N years). */
export function retentionDue() {
  const years = firm().retention.years
  const cutoff = new Date(Date.now() - years * 365.25 * 86_400_000).toISOString().slice(0, 10)
  return db()
    .clients.filter((c) => c.firmId === firmId() && (c.status === 'ARCHIVED' || c.status === 'INACTIVE'))
    .map((c) => {
      const docs = db().documents.filter((d) => d.clientId === c.id)
      const last = [c.updatedAt, ...docs.map(uploadedAtOf)].sort().pop()!.slice(0, 10)
      return { clientId: c.id, displayName: c.displayName, clientNumber: c.clientNumber, status: c.status, reason: `No activity since ${last}; the firm keeps records ${years} years`, dueSince: last, documentCount: docs.length }
    })
    .filter((r) => r.dueSince < cutoff && r.documentCount > 0)
}

route('GET', '/retention/due', () => {
  requirePerm('SETTINGS_MANAGE')
  return retentionDue()
})

route('POST', '/retention/dispose', async ({ body }) => {
  requirePerm('SETTINGS_MANAGE')
  if (body?.confirm !== true) invalid(['confirm: must be true'])
  const due = new Set(retentionDue().map((r) => r.clientId))
  const ids: string[] = Array.isArray(body?.clientIds) ? body.clientIds : []
  const bad = ids.filter((id) => !due.has(id))
  if (!ids.length || bad.length) invalid(['clientIds: pick clients from the due list'])
  let count = 0
  for (const id of ids) {
    for (const d of db().documents.filter((x) => x.clientId === id)) {
      for (const k of Object.values(d.blobKeys)) await deleteBlob(k)
      count++
    }
    db().documents = db().documents.filter((x) => x.clientId !== id)
    const c = db().clients.find((x) => x.id === id)!
    audit('RETENTION_DISPOSED', c.displayName, { entityId: c.id, clientId: c.id, detail: `${count} documents disposed` })
  }
  return { disposedDocuments: count }
})
