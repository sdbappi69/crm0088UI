/**
 * Firm data export (R14.11): one job at a time, a ZIP of JSON records per collection plus the current version of
 * every document, downloadable for 24 hours. Same layout as the backend's ExportService. SSN and EIN are left out.
 */
import JSZip from 'jszip'
import { db, newId, nowIso, type Db } from '../db'
import { toClient } from '../domain'
import { deleteBlob, getBlob, putBlob } from '../files'
import { audit, BinaryResult, conflict, firm, firmId, notFound, paged, requirePerm, route, user } from '../server'
import { bytesOf } from './documents'
import type { ExportJob } from '../../api/types'

const VALID_MS = 24 * 3_600_000
type JobRec = Db['exports'][number] & { storageKey?: string | null }

const expireOld = (j: JobRec) => {
  if (j.status === 'READY' && j.expiresAt && j.expiresAt < nowIso()) {
    j.status = 'EXPIRED'
    if (j.storageKey) void deleteBlob(j.storageKey)
    j.storageKey = null
  }
}
const toJob = (j: JobRec): ExportJob => {
  const { firmId: _f, storageKey: _k, ...dto } = j // eslint-disable-line @typescript-eslint/no-unused-vars
  return dto
}

/** Strips secrets and the firm id from each record. */
const scrub = (r: object) => {
  const o = { ...(r as Record<string, unknown>) }
  delete o.firmId
  delete o.tinSecret
  delete o.tinHash
  delete o.blobKeys
  delete o.seed
  delete o.token
  return o
}

async function build(j: JobRec) {
  const fid = j.firmId
  const d = db()
  const zip = new JSZip()
  zip.file('README.txt', [
    `Firm data export created ${nowIso()}.`,
    "records/ holds one JSON array per collection with only this firm's records.",
    'files/ holds the current version of each document, by client and folder.',
    'SSN and EIN values are not included; staff with permission can reveal them per client in the app.',
    '',
  ].join('\n'))
  const mine = <T extends { firmId?: string | null }>(l: T[]) => l.filter((x) => x.firmId === fid)
  const collections: Record<string, object[]> = {
    firm: d.firms.filter((f) => f.id === fid),
    users: mine(d.users).map(({ id, email, name, status, roleIds, kind, createdAt }) => ({ id, email, name, status, roleIds, kind, createdAt })),
    roles: mine(d.roles),
    clients: mine(d.clients).map(toClient),
    relationships: mine(d.relationships),
    clientNotes: mine(d.clientNotes),
    folders: mine(d.folders),
    documents: mine(d.documents),
    documentComments: mine(d.docComments),
    engagements: mine(d.engagements),
    tasks: mine(d.tasks),
    history: mine(d.history),
    engagementComments: mine(d.engagementComments),
    documentRequests: mine(d.requests),
    conversations: mine(d.conversations),
    messages: mine(d.messages),
    signatureRequests: mine(d.signatures),
    invitations: mine(d.invitations),
    onboardings: mine(d.onboardings),
    serviceTypes: mine(d.serviceTypes),
    workflowTemplates: mine(d.workflowTemplates),
    requestTemplates: mine(d.requestTemplates),
    messageTemplates: mine(d.messageTemplates),
    questionnaires: mine(d.questionnaires),
    auditEvents: mine(d.audit),
  }
  let records = 0
  for (const [name, list] of Object.entries(collections)) {
    if (!list.length) continue
    records += list.length
    zip.file(`records/${name}.json`, JSON.stringify(list.map(scrub), null, 2))
  }
  let files = 0
  const used = new Set<string>()
  for (const doc of mine(d.documents)) {
    if (doc.deletedAt) continue
    const c = d.clients.find((x) => x.id === doc.clientId)
    const folder = d.folders.find((f) => f.id === doc.folderId)
    let path = `files/${c?.clientNumber ?? 'unknown'} ${c?.displayName ?? ''}/${folder?.path ?? ''}/${doc.name}`.replace(/\/+/g, '/')
    for (let i = 2; used.has(path); i++) path = path.replace(/(\.[^./]+)?$/, ` (${i})$1`)
    used.add(path)
    zip.file(path, await bytesOf(doc))
    files++
  }
  const blob = await zip.generateAsync({ type: 'blob' })
  const key = `export:${j.id}`
  await putBlob(key, blob)
  Object.assign(j, { status: 'READY', storageKey: key, sizeBytes: blob.size, recordCount: records, fileCount: files, completedAt: nowIso(), expiresAt: new Date(Date.now() + VALID_MS).toISOString() })
  db().audit.push({ id: newId('ae'), firmId: fid, at: nowIso(), actorId: null, actorName: 'System', action: 'EXPORT_READY', entity: 'Firm data export', entityId: j.id, clientId: null, documentId: null, detail: `${records} records, ${files} files`, ip: '' })
}

route('POST', '/exports', () => {
  requirePerm('DATA_EXPORT')
  const list = db().exports as JobRec[]
  if (list.some((j) => j.firmId === firmId() && (j.status === 'QUEUED' || j.status === 'RUNNING'))) conflict('An export is already running. Wait for it to finish.')
  const u = user()
  const j: JobRec = { id: newId('ex'), firmId: firmId(), status: 'RUNNING', requestedByName: u.name, sizeBytes: 0, recordCount: 0, fileCount: 0, error: null, createdAt: nowIso(), completedAt: null, expiresAt: null, storageKey: null }
  list.push(j)
  audit('EXPORT_STARTED', firm().name, { entityId: j.id })
  // Runs after the response, like the backend's background job.
  setTimeout(() => {
    build(j).catch((e) => Object.assign(j, { status: 'FAILED', error: String(e?.message ?? e), completedAt: nowIso() }))
  }, 400)
  return toJob(j)
})

route('GET', '/exports', ({ query }) => {
  requirePerm('DATA_EXPORT')
  const list = (db().exports as JobRec[]).filter((j) => j.firmId === firmId())
  list.forEach(expireOld)
  return paged(list.map(toJob).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), query, 20)
})

route('GET', '/exports/:id/download', async ({ params }) => {
  requirePerm('DATA_EXPORT')
  const j = (db().exports as JobRec[]).find((x) => x.id === params.id && x.firmId === firmId()) ?? notFound('Export')
  expireOld(j)
  if (j.status !== 'READY' || !j.storageKey) conflict(j.status === 'EXPIRED' ? 'This export has expired. Start a new one.' : 'This export is not ready yet.')
  const blob = (await getBlob(j.storageKey!)) ?? notFound('Export file')
  audit('EXPORT_DOWNLOADED', firm().name, { entityId: j.id })
  return new BinaryResult(blob, `${firm().name.replace(/[^\w.-]+/g, '-')}-export-${j.createdAt.slice(0, 10)}.zip`, 'application/zip')
})
