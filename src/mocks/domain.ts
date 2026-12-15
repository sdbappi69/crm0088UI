/**
 * Domain logic shared by the mock seed and the mock handlers: folder trees (R4), client mapping (TIN fields never
 * leave the server), engagement creation with stage tasks (R8), request roll-up (R12). Functions take the firm and
 * actor explicitly, so the seed can call them without a signed-in user.
 */
import type {
  Client,
  ClientStage,
  DocumentRequest,
  Engagement,
  Folder,
  FolderTemplateNode,
  HistoryEntry,
  Priority,
  RequestItem,
  Task,
  TaskStatus,
  Visibility,
  WorkflowTemplate,
} from '../api/types'
import { db, newId, nextCounter, nowIso, type ClientRec, type DocRec, type FirmRec } from './db'
import { clientStageOf } from '../features/engagements/workflow'
import { termsFor } from '../features/terms/presets'

/* ---------- TIN (R2.6) ---------- */

export const digits = (v: string | null | undefined) => (v ?? '').replace(/\D/g, '')

/** Mock blind index: a keyed FNV-1a hash of the digits. The backend uses HMAC-SHA256 with CRM0088_BLIND_INDEX_KEY. */
export function blindIndex(firmId: string, tin: string): string {
  let h = 0x811c9dc5
  for (const c of `crm0088-mock-key:${firmId}:${digits(tin)}`) {
    h ^= c.charCodeAt(0)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return `bi_${h.toString(16)}`
}

/** "Encryption" stand-in for mock mode: the backend encrypts with SecretCipher. Never returned by any route. */
export const sealTin = (tin: string) => btoa(`v1:${digits(tin)}`)
export const openTin = (sealed: string) => atob(sealed).slice(3)

export const formatSsn = (d: string) => `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`
export const formatEin = (d: string) => `${d.slice(0, 2)}-${d.slice(2)}`

/** The client DTO: every stored field except the TIN secret, its hash and the conflict record. */
export function toClient(c: ClientRec): Client {
  const { firmId: _f, tinSecret: _s, tinHash: _h, conflict: _c, ...dto } = c // eslint-disable-line @typescript-eslint/no-unused-vars
  return dto
}

export function displayNameOf(c: Pick<Client, 'type' | 'individual' | 'business'>): string {
  if (c.type === 'BUSINESS') return c.business?.legalName?.trim() || 'Unnamed business'
  const i = c.individual
  return [i?.firstName, i?.middleName, i?.lastName].filter((x) => x && x.trim()).join(' ').trim() || 'Unnamed client'
}

export const clientNumber = (firmId: string) => `C-${String(nextCounter(`client:${firmId}`)).padStart(6, '0')}`
export const engagementNumber = (firmId: string, year = new Date().getUTCFullYear()) => `E-${year}-${String(nextCounter(`engagement:${firmId}:${year}`)).padStart(5, '0')}`

/* ---------- folders (R4) ---------- */

export function folderPath(f: Pick<Folder, 'parentId' | 'name'>): string {
  const parts = [f.name]
  let p = f.parentId ? db().folders.find((x) => x.id === f.parentId) : undefined
  while (p) {
    parts.unshift(p.name)
    p = p.parentId ? db().folders.find((x) => x.id === p!.parentId) : undefined
  }
  return parts.join(' / ')
}

export function addFolder(firmId: string, f: Omit<Folder, 'id' | 'path'> & { id?: string }): Folder & { firmId: string } {
  const rec = { ...f, id: f.id ?? newId('fo'), firmId, path: '' }
  rec.path = folderPath(rec)
  db().folders.push(rec)
  return rec
}

function kindFor(name: string, parentKind: Folder['kind'] | null): Folder['kind'] {
  if (/^signed documents$/i.test(name)) return 'SIGNED'
  if (parentKind === null && /^permanent$/i.test(name)) return 'PERMANENT'
  return 'CUSTOM'
}

function addTree(firmId: string, clientId: string, nodes: FolderTemplateNode[], parent: Folder, year: number | null) {
  for (const n of nodes) {
    const f = addFolder(firmId, { clientId, parentId: parent.id, name: n.name, kind: kindFor(n.name, parent.kind), year, engagementId: null, visibility: n.visibility, allowedRoleIds: [] })
    addTree(firmId, clientId, n.children ?? [], f, year)
  }
}

export function defaultFolderTemplate(firmId: string, serviceTypeKey?: string | null) {
  const d = db()
  const st = serviceTypeKey ? d.serviceTypes.find((s) => s.firmId === firmId && s.key === serviceTypeKey) : undefined
  return (
    (st?.folderTemplateId && d.folderTemplates.find((t) => t.id === st.folderTemplateId)) ||
    d.folderTemplates.find((t) => t.firmId === firmId && t.isDefault) ||
    d.folderTemplates.find((t) => t.firmId === firmId)
  )
}

const isYearNode = (n: FolderTemplateNode) => /\{year\}/i.test(n.name)

/** The year folder of a client, created from the template's {year} node when missing. */
export function ensureYearFolder(firmId: string, clientId: string, year: number, serviceTypeKey?: string | null): Folder {
  const existing = db().folders.find((f) => f.clientId === clientId && f.kind === 'YEAR' && f.year === year && !f.parentId)
  if (existing) return existing
  const tpl = defaultFolderTemplate(firmId, serviceTypeKey)
  const node = tpl?.tree.find(isYearNode)
  const root = addFolder(firmId, { clientId, parentId: null, name: String(year), kind: 'YEAR', year, engagementId: null, visibility: node?.visibility ?? 'CLIENT', allowedRoleIds: [] })
  addTree(firmId, clientId, node?.children ?? [], root, year)
  return root
}

/** R4.1: a new client gets the template's folders: Permanent plus the current year. */
export function createClientFolders(firmId: string, clientId: string, serviceTypeKey?: string | null, year = new Date().getUTCFullYear()) {
  const tpl = defaultFolderTemplate(firmId, serviceTypeKey)
  for (const n of tpl?.tree ?? []) {
    if (isYearNode(n)) continue
    if (db().folders.some((f) => f.clientId === clientId && !f.parentId && f.name === n.name)) continue
    const top = addFolder(firmId, { clientId, parentId: null, name: n.name, kind: kindFor(n.name, null), year: null, engagementId: null, visibility: n.visibility, allowedRoleIds: [] })
    addTree(firmId, clientId, n.children ?? [], top, null)
  }
  ensureYearFolder(firmId, clientId, year, serviceTypeKey)
}

/** R4.4: copy the folder structure (not the files) of one year to another. */
export function copyYearStructure(firmId: string, clientId: string, fromYear: number, toYear: number): Folder {
  const d = db()
  const from = d.folders.find((f) => f.clientId === clientId && f.kind === 'YEAR' && f.year === fromYear && !f.parentId)
  if (!from) throw new Error(`No ${fromYear} folder`)
  let to = d.folders.find((f) => f.clientId === clientId && f.kind === 'YEAR' && f.year === toYear && !f.parentId)
  to ??= addFolder(firmId, { clientId, parentId: null, name: String(toYear), kind: 'YEAR', year: toYear, engagementId: null, visibility: from.visibility, allowedRoleIds: [...from.allowedRoleIds] })
  const copy = (src: Folder, dst: Folder) => {
    for (const child of d.folders.filter((f) => f.parentId === src.id && f.kind !== 'ENGAGEMENT')) {
      let target = d.folders.find((f) => f.parentId === dst.id && f.name === child.name)
      target ??= addFolder(firmId, { clientId, parentId: dst.id, name: child.name, kind: child.kind, year: toYear, engagementId: null, visibility: child.visibility, allowedRoleIds: [...child.allowedRoleIds] })
      copy(child, target)
    }
  }
  copy(from, to)
  return to
}

/** The named subfolder of a year folder (for example "Signed documents" or "Source documents"), created when missing. */
export function yearSubfolder(firmId: string, clientId: string, year: number, name: string, visibility: Visibility = 'CLIENT'): Folder {
  const root = ensureYearFolder(firmId, clientId, year)
  const found = db().folders.find((f) => f.parentId === root.id && f.name.toLowerCase() === name.toLowerCase())
  return found ?? addFolder(firmId, { clientId, parentId: root.id, name, kind: kindFor(name, 'YEAR'), year, engagementId: null, visibility, allowedRoleIds: [] })
}

/** Folder ids of a folder and everything under it. */
export function subtreeIds(folderId: string): string[] {
  const out = [folderId]
  for (let i = 0; i < out.length; i++) for (const f of db().folders) if (f.parentId === out[i]) out.push(f.id)
  return out
}

/** Visibility and role restrictions apply down the tree: INTERNAL anywhere above means internal. */
export function effectiveFolder(folderId: string): { visibility: Visibility; allowedRoleIds: string[] } {
  let visibility: Visibility = 'CLIENT'
  let allowed: string[] = []
  let f = db().folders.find((x) => x.id === folderId)
  while (f) {
    if (f.visibility === 'INTERNAL') visibility = 'INTERNAL'
    if (!allowed.length && f.allowedRoleIds.length) allowed = f.allowedRoleIds
    f = f.parentId ? db().folders.find((x) => x.id === f!.parentId) : undefined
  }
  return { visibility, allowedRoleIds: allowed }
}

export const folderYear = (folderId: string) => db().folders.find((f) => f.id === folderId)?.year ?? null

/* ---------- documents ---------- */

export function toDoc(r: DocRec) {
  const { firmId: _f, blobKeys: _b, seed: _s, printCount: _p, ...dto } = r // eslint-disable-line @typescript-eslint/no-unused-vars
  return { ...dto, commentsCount: db().docComments.filter((c) => c.documentId === r.id).length }
}

export const currentVersionOf = (r: DocRec) => r.versions.find((v) => v.version === r.currentVersion) ?? r.versions[r.versions.length - 1]
export const uploadedAtOf = (r: DocRec) => r.versions[0]?.uploadedAt ?? ''

/* ---------- engagements (R8) ---------- */

export function templateFor(id: string | null | undefined): WorkflowTemplate | undefined {
  return id ? db().workflowTemplates.find((t) => t.id === id) : undefined
}

export function roleIdByKey(firmId: string, key: string | null | undefined): string | null {
  if (!key) return null
  return db().roles.find((r) => r.firmId === firmId && r.key === key)?.id ?? null
}

export function stageTask(engagementId: string, stageKey: string) {
  return db().tasks.find((t) => t.engagementId === engagementId && t.stageKey === stageKey && !t.parentTaskId)
}

export function record(firmId: string, e: { engagementId?: string | null; taskId?: string | null; actorId: string; actorName: string } & Partial<HistoryEntry> & { action: HistoryEntry['action'] }) {
  db().history.push({
    id: newId('hi'),
    firmId,
    engagementId: e.engagementId ?? null,
    taskId: e.taskId ?? null,
    at: e.at ?? nowIso(),
    actorId: e.actorId,
    actorName: e.actorName,
    action: e.action,
    fromUserId: e.fromUserId ?? null,
    toUserId: e.toUserId ?? null,
    toRoleId: e.toRoleId ?? null,
    fromStatus: e.fromStatus ?? null,
    toStatus: e.toStatus ?? null,
    fromStage: e.fromStage ?? null,
    toStage: e.toStage ?? null,
    reason: e.reason ?? null,
  })
}

export function refreshClientStage(e: Engagement) {
  const stage = templateFor(e.workflowTemplateId)?.stages.find((s) => s.key === e.stageKey)
  e.stageName = stage?.name ?? e.stageKey
  e.clientStage = clientStageOf(e.status, stage?.clientStage as ClientStage | undefined)
}

export interface NewEngagement {
  clientId: string
  serviceTypeKey: string
  year: number
  title: string
  dueDate?: string | null
  priority?: Priority
  workflowTemplateId?: string | null
  caseNumber?: string | null
  instructions?: string | null
  assigneeUserId?: string | null
}

/**
 * Creates the engagement, one task per template stage (checklist from the template) and, for non-accounting firms,
 * the ENGAGEMENT folder named by the engagement or case number (R4.6).
 */
export function createEngagement(firm: FirmRec, actor: { id: string; name: string }, input: NewEngagement, at = nowIso()): Engagement & { firmId: string } {
  const d = db()
  const client = d.clients.find((c) => c.id === input.clientId)!
  const st = d.serviceTypes.find((s) => s.firmId === firm.id && s.key === input.serviceTypeKey)
  const tpl = templateFor(input.workflowTemplateId ?? st?.workflowTemplateId) ?? d.workflowTemplates.find((t) => t.firmId === firm.id)
  const first = tpl?.stages[0]
  const firstRoleId = roleIdByKey(firm.id, first?.defaultRoleKey)
  const assigneeUserId = input.assigneeUserId ?? null
  const e: Engagement & { firmId: string } = {
    id: newId('en'),
    firmId: firm.id,
    engagementNumber: engagementNumber(firm.id, new Date(at).getUTCFullYear()),
    clientId: client.id,
    clientName: client.displayName,
    serviceTypeKey: input.serviceTypeKey,
    year: input.year,
    caseNumber: input.caseNumber ?? null,
    title: input.title,
    status: assigneeUserId || firstRoleId ? 'ASSIGNED' : 'NOT_STARTED',
    stageKey: first?.key ?? 'WORK',
    stageName: first?.name ?? 'Work',
    clientStage: 'RECEIVED',
    workflowTemplateId: tpl?.id ?? null,
    ownerUserId: actor.id,
    assigneeUserId,
    assigneeRoleId: assigneeUserId ? null : firstRoleId,
    priority: input.priority ?? 'NORMAL',
    dueDate: input.dueDate ?? null,
    startedAt: at,
    completedAt: null,
    instructions: input.instructions ?? null,
  }
  refreshClientStage(e)
  d.engagements.push(e)
  for (const [i, s] of (tpl?.stages ?? []).entries()) {
    d.tasks.push({
      id: newId('tk'),
      firmId: firm.id,
      engagementId: e.id,
      clientId: client.id,
      parentTaskId: null,
      title: s.name,
      description: null,
      status: i === 0 ? e.status : 'NOT_STARTED',
      priority: e.priority,
      dueDate: e.dueDate,
      assigneeUserId: i === 0 ? e.assigneeUserId : null,
      assigneeRoleId: i === 0 ? e.assigneeRoleId : roleIdByKey(firm.id, s.defaultRoleKey),
      stageKey: s.key,
      checklist: s.checklist.map((c) => ({ id: newId('ck'), text: c.text, required: c.required, done: false, doneBy: null, doneAt: null })),
      attachmentDocumentIds: [],
      requiresReview: s.requiresApproval,
      reviewerUserId: null,
      createdBy: actor.id,
      createdAt: at,
      updatedAt: at,
    })
  }
  record(firm.id, { engagementId: e.id, actorId: actor.id, actorName: actor.name, action: 'CREATED', toStatus: e.status, toStage: e.stageKey, toUserId: e.assigneeUserId, toRoleId: e.assigneeRoleId, at })
  if (firm.industry !== 'ACCOUNTING') {
    const t = termsFor(firm.industry, firm.terminologyOverrides)
    const top = d.folders.find((f) => f.clientId === client.id && f.kind === 'CUSTOM' && !f.parentId && f.name === t.engagements)
    const parent = top ?? addFolder(firm.id, { clientId: client.id, parentId: null, name: t.engagements, kind: 'CUSTOM', year: null, engagementId: null, visibility: 'CLIENT', allowedRoleIds: [] })
    addFolder(firm.id, { clientId: client.id, parentId: parent.id, name: `${e.caseNumber || e.engagementNumber} ${e.title}`.trim(), kind: 'ENGAGEMENT', year: e.year, engagementId: e.id, visibility: 'CLIENT', allowedRoleIds: [] })
  }
  return e
}

/** Sets the engagement and its current stage task to a status (and assignee), keeping both in step. */
export function setEngagementState(e: Engagement, patch: { status?: TaskStatus; stageKey?: string; assigneeUserId?: string | null; assigneeRoleId?: string | null }) {
  const now = nowIso()
  if (patch.stageKey && patch.stageKey !== e.stageKey) {
    const prev = stageTask(e.id, e.stageKey)
    if (prev && !['COMPLETED', 'ARCHIVED'].includes(prev.status) && patch.stageKey) {
      // Moving forward completes the stage task; moving back leaves it as it was.
      const tpl = templateFor(e.workflowTemplateId)
      const from = tpl?.stages.findIndex((s) => s.key === e.stageKey) ?? 0
      const to = tpl?.stages.findIndex((s) => s.key === patch.stageKey) ?? 0
      if (to > from) {
        prev.status = 'COMPLETED'
        prev.updatedAt = now
      }
    }
    e.stageKey = patch.stageKey
  }
  if (patch.status) e.status = patch.status
  if (patch.assigneeUserId !== undefined) e.assigneeUserId = patch.assigneeUserId
  if (patch.assigneeRoleId !== undefined) e.assigneeRoleId = patch.assigneeRoleId
  const t = stageTask(e.id, e.stageKey)
  if (t) {
    t.status = e.status
    t.assigneeUserId = e.assigneeUserId
    t.assigneeRoleId = e.assigneeRoleId
    t.updatedAt = now
  }
  if (e.status === 'COMPLETED' && !e.completedAt) e.completedAt = now
  if (e.status !== 'COMPLETED' && e.status !== 'ARCHIVED') e.completedAt = null
  refreshClientStage(e)
}

/* ---------- document requests (R12) ---------- */

export function rollUp(r: DocumentRequest) {
  if (r.status === 'CANCELLED') return
  const required = r.items.filter((i) => i.required)
  const set = required.length ? required : r.items
  if (set.length && set.every((i) => i.status === 'ACCEPTED')) r.status = 'COMPLETE'
  else if (r.items.some((i) => i.status !== 'PENDING')) r.status = 'PARTIAL'
  else r.status = 'OPEN'
}

export const newItem = (i: { name: string; description?: string | null; docType?: string | null; required?: boolean }): RequestItem => ({
  id: newId('ri'),
  name: i.name,
  description: i.description ?? null,
  docType: i.docType ?? null,
  required: i.required ?? true,
  status: 'PENDING',
  rejectionReason: null,
  documentIds: [],
  receivedAt: null,
  reviewedBy: null,
  reviewedAt: null,
})

export const isOverdue = (due: string | null | undefined, status: string) => !!due && due < new Date().toISOString().slice(0, 10) && !['COMPLETED', 'ARCHIVED', 'COMPLETE', 'CANCELLED'].includes(status)

export type TaskRec = Task & { firmId: string }
