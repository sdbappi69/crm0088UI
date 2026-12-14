import { db, newId, nowIso, type Db } from '../db'
import { accessibleClientIds, addDays, audit, bool, can, conflict, firm, firmId, invalid, notFound, notify, num, paged, requireAny, requirePerm, route, rule, scopedClient, sorted, str, today, user, userName, usersWithRoleId, type Ctx } from '../server'
import { createEngagement, isOverdue, newItem, record, refreshClientStage, roleIdByKey, setEngagementState, stageTask, templateFor, uploadedAtOf } from '../domain'
import { actionState, ALL_ACTIONS, ACTION_PERMISSION, nextTaskStatuses, REASON_REQUIRED, STATUS_LABEL, TASK_STATUSES } from '../../features/engagements/workflow'
import { onTimeOf, perDay, perWeek, WEEKS, weekStartsFor, ZONE, zoneDate } from '../insights'
import type { Engagement, EngagementAction, HistoryEntry, Task, TaskStatus } from '../../api/types'

type EngRec = Db['engagements'][number]
type TaskRec = Db['tasks'][number]

function scopedEng(id: string): EngRec {
  const e = db().engagements.find((x) => x.id === id && x.firmId === firmId())
  if (!e || !accessibleClientIds().has(e.clientId)) notFound('Engagement')
  return e!
}

function scopedTask(id: string): TaskRec {
  const t = db().tasks.find((x) => x.id === id && x.firmId === firmId())
  if (!t || (t.clientId && !accessibleClientIds().has(t.clientId))) notFound('Task')
  return t!
}

const toEng = (e: EngRec): Engagement => {
  const { firmId: _f, ...rest } = e
  void _f
  return { ...rest, clientName: db().clients.find((c) => c.id === e.clientId)?.displayName ?? e.clientName }
}
const toTask = (t: TaskRec): Task & { engagementNumber?: string; clientName?: string; subtaskCount: number } => {
  const { firmId: _f, ...rest } = t
  void _f
  const e = t.engagementId ? db().engagements.find((x) => x.id === t.engagementId) : null
  return { ...rest, engagementNumber: e?.engagementNumber, clientName: t.clientId ? db().clients.find((c) => c.id === t.clientId)?.displayName : undefined, subtaskCount: db().tasks.filter((x) => x.parentTaskId === t.id).length }
}

/** Who a stage or assignment notifies: the user, or every active member of the role. */
const peopleFor = (userId: string | null | undefined, roleId: string | null | undefined) => (userId ? [userId] : usersWithRoleId(roleId).map((u) => u.id))

function assignTo(e: EngRec, body: Record<string, unknown> | undefined, defaultRoleKey?: string | null) {
  const toUserId = str(body?.toUserId) || null
  const toRoleId = str(body?.toRoleId) || null
  if (toUserId && !db().users.some((u) => u.id === toUserId && u.firmId === e.firmId && u.kind === 'STAFF' && u.status === 'ACTIVE')) invalid(['toUserId: pick an active employee'])
  if (toRoleId && !db().roles.some((r) => r.id === toRoleId && r.firmId === e.firmId)) invalid(['toRoleId: unknown role'])
  if (toUserId) return { assigneeUserId: toUserId, assigneeRoleId: null }
  return { assigneeUserId: null, assigneeRoleId: toRoleId ?? roleIdByKey(e.firmId, defaultRoleKey) }
}

route('GET', '/engagements', ({ query }: Ctx) => {
  requirePerm('ENGAGEMENTS_VIEW')
  const ids = accessibleClientIds()
  let list = db().engagements.filter((e) => e.firmId === firmId() && ids.has(e.clientId))
  if (query.clientId) list = list.filter((e) => e.clientId === query.clientId)
  if (query.status) list = list.filter((e) => String(query.status).split(',').includes(e.status))
  else if (!bool(query.includeArchived)) list = list.filter((e) => e.status !== 'ARCHIVED')
  if (query.stageKey) list = list.filter((e) => e.stageKey === query.stageKey)
  if (query.serviceType) list = list.filter((e) => e.serviceTypeKey === query.serviceType)
  if (num(query.year)) list = list.filter((e) => e.year === num(query.year))
  if (query.assigneeUserId) list = list.filter((e) => e.assigneeUserId === query.assigneeUserId)
  const q = str(query.q).toLowerCase()
  let out = list.map(toEng)
  if (q) out = out.filter((e) => [e.title, e.engagementNumber, e.clientName, e.caseNumber ?? ''].some((s) => s.toLowerCase().includes(q)))
  return paged(sorted(out, query.sort, (a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')), query, 50)
})

route('POST', '/engagements', ({ body }: Ctx) => {
  requirePerm('ENGAGEMENTS_EDIT')
  const c = scopedClient(body?.clientId)
  const errors: string[] = []
  const title = str(body?.title)
  if (!title) errors.push('title: must not be blank')
  const year = num(body?.year)
  if (!year || year < 1990 || year > 2100) errors.push('year: enter a tax year')
  const st = db().serviceTypes.find((s) => s.firmId === firmId() && s.key === body?.serviceTypeKey)
  if (!st) errors.push('serviceTypeKey: pick a service')
  if (body?.workflowTemplateId && !db().workflowTemplates.some((t) => t.id === body.workflowTemplateId && t.firmId === firmId())) errors.push('workflowTemplateId: unknown workflow')
  if (errors.length) invalid(errors)
  const u = user()
  const e = createEngagement(firm(), u, { clientId: c.id, serviceTypeKey: st!.key, year: year!, title, dueDate: str(body?.dueDate) || null, priority: body?.priority ?? 'NORMAL', workflowTemplateId: str(body?.workflowTemplateId) || null, caseNumber: str(body?.caseNumber) || null, instructions: str(body?.instructions) || null })
  audit('ENGAGEMENT_CREATED', `${e.engagementNumber} ${e.title}`, { entityId: e.id, clientId: c.id })
  notify(peopleFor(e.assigneeUserId, e.assigneeRoleId).filter((id) => id !== u.id), 'TASK_ASSIGNED', { title: `${e.engagementNumber} assigned to you`, link: `/engagements/${e.id}` })
  return toEng(e as EngRec)
})

route('GET', '/engagements/:id', ({ params }) => toEng(scopedEng(params.id)))

route('PUT', '/engagements/:id', ({ params, body }: Ctx) => {
  requirePerm('ENGAGEMENTS_EDIT')
  const e = scopedEng(params.id)
  if (body?.title !== undefined) e.title = str(body.title) || invalid(['title: must not be blank'])
  if (body?.dueDate !== undefined) e.dueDate = str(body.dueDate) || null
  if (body?.priority !== undefined) e.priority = body.priority
  if (body?.caseNumber !== undefined) e.caseNumber = str(body.caseNumber) || null
  if (body?.instructions !== undefined) e.instructions = str(body.instructions) || null
  audit('ENGAGEMENT_UPDATED', e.engagementNumber, { entityId: e.id, clientId: e.clientId, detail: Object.keys(body ?? {}).join(', ') })
  return toEng(e)
})

route('GET', '/engagements/:id/history', ({ params }) => {
  const e = scopedEng(params.id)
  return db().history.filter((h) => h.engagementId === e.id).sort((a, b) => b.at.localeCompare(a.at)).map(({ firmId: _f, ...h }) => (void _f, h))
})

route('GET', '/engagements/:id/comments', ({ params }) => {
  const e = scopedEng(params.id)
  return db().engagementComments.filter((c) => c.engagementId === e.id).map(({ firmId: _f, ...c }) => (void _f, c))
})

route('POST', '/engagements/:id/comments', ({ params, body }: Ctx) => {
  requireAny('ENGAGEMENTS_VIEW')
  const e = scopedEng(params.id)
  const text = str(body?.body)
  if (!text) invalid(['body: write a comment'])
  const u = user()
  const c = { id: newId('ec'), firmId: e.firmId, engagementId: e.id, body: text, authorId: u.id, authorName: u.name, createdAt: nowIso() }
  db().engagementComments.push(c)
  return c
})

route('POST', '/engagements/:id/actions/:action', ({ params, body }: Ctx) => {
  const action = params.action as EngagementAction
  if (!ALL_ACTIONS.includes(action)) notFound('Action')
  requirePerm(ACTION_PERMISSION[action])
  const e = scopedEng(params.id)
  const u = user()
  const tpl = templateFor(e.workflowTemplateId)
  const stages = tpl?.stages ?? []
  const i = stages.findIndex((s) => s.key === e.stageKey)
  const task = stageTask(e.id, e.stageKey)
  const state = actionState(action, { engagement: e, template: tpl ?? null, checklist: task?.checklist ?? [] })
  if (!state.ok) conflict(state.reason ?? 'This action is not allowed now.', [], { allowedNextStatuses: task ? nextTaskStatuses(task) : [] })
  const reason = str(body?.reason)
  if (REASON_REQUIRED.includes(action) && !reason) invalid(['reason: give a reason'])
  const before = { status: e.status, stage: e.stageKey, userId: e.assigneeUserId }
  const log = (a: HistoryEntry['action'], extra: Partial<HistoryEntry> = {}) =>
    record(e.firmId, { engagementId: e.id, taskId: stageTask(e.id, e.stageKey)?.id ?? null, actorId: u.id, actorName: u.name, action: a, fromStatus: before.status, toStatus: e.status, fromStage: before.stage, toStage: e.stageKey, fromUserId: before.userId, toUserId: e.assigneeUserId, toRoleId: e.assigneeRoleId, reason: reason || null, ...extra })
  const tell = (title: string, type: 'TASK_ASSIGNED' | 'TASK_TRANSFERRED' | 'TASK_REASSIGNED' | 'REVIEW_REQUESTED' = 'TASK_ASSIGNED') =>
    notify(peopleFor(e.assigneeUserId, e.assigneeRoleId).filter((id) => id !== u.id), type, { title, link: `/engagements/${e.id}` })

  switch (action) {
    case 'forward': {
      const next = stages[i + 1]
      setEngagementState(e, { stageKey: next.key, status: 'ASSIGNED', ...assignTo(e, body, next.defaultRoleKey) })
      log('FORWARDED')
      tell(`${e.engagementNumber} moved to ${next.name} and assigned to you`)
      break
    }
    case 'return': {
      const to = str(body?.toStageKey) ? stages.findIndex((s) => s.key === body.toStageKey) : i - 1
      if (to < 0 || to >= i) invalid(['toStageKey: pick an earlier stage'])
      const back = stageTask(e.id, stages[to].key)
      setEngagementState(e, { stageKey: stages[to].key, status: 'RETURNED_FOR_CORRECTION', assigneeUserId: back?.assigneeUserId ?? null, assigneeRoleId: back?.assigneeUserId ? null : roleIdByKey(e.firmId, stages[to].defaultRoleKey) })
      log('RETURNED')
      tell(`${e.engagementNumber} was returned for correction`, 'TASK_REASSIGNED')
      break
    }
    case 'request-documents': {
      // R8.6 exception flow: the request goes to the client and the work waits with the office admin.
      const t = body?.requestTemplateId ? db().requestTemplates.find((x) => x.id === body.requestTemplateId && x.firmId === e.firmId) : null
      const items = t ? t.items : Array.isArray(body?.items) ? body.items : []
      if (!items.length) invalid(['items: add at least one document to request'])
      const r = {
        id: newId('rq'), firmId: e.firmId, clientId: e.clientId, engagementId: e.id, title: t?.name ?? `Documents for ${e.engagementNumber}`, instructions: reason || null,
        dueDate: addDays(today(), 14), status: 'OPEN' as const, items: items.map(newItem), reminder: { enabled: true, everyDays: 7, afterDueEveryDays: 3, max: 6, sentCount: 0, lastSentAt: null }, createdBy: u.id, createdAt: nowIso(),
      }
      db().requests.push(r)
      const resumeUser = e.assigneeUserId ?? u.id
      setEngagementState(e, { status: 'WAITING_FOR_CLIENT', assigneeUserId: null, assigneeRoleId: roleIdByKey(e.firmId, 'OFFICE_ADMIN') })
      log('STATUS_CHANGED', { reason: `Documents requested${reason ? `: ${reason}` : ''}`, fromUserId: resumeUser })
      const client = db().clients.find((c) => c.id === e.clientId)
      notify(client?.portalUserIds ?? [], 'DOCUMENT_REQUESTED', { title: 'You have a new document request', link: '/portal/requests' })
      audit('REQUEST_CREATED', r.title, { entityId: r.id, clientId: e.clientId, detail: `from ${e.engagementNumber}` })
      break
    }
    case 'submit-review': {
      const here = stages[i]
      if (here?.requiresApproval) setEngagementState(e, { status: 'READY_FOR_REVIEW' })
      else {
        const next = stages[i + 1]
        setEngagementState(e, { stageKey: next.key, status: 'READY_FOR_REVIEW', ...assignTo(e, body, next.defaultRoleKey) })
      }
      log('REVIEW_REQUESTED')
      tell(`${e.engagementNumber} is ready for your review`, 'REVIEW_REQUESTED')
      break
    }
    case 'approve': {
      setEngagementState(e, { status: 'APPROVED' })
      log('APPROVED')
      notify([e.ownerUserId].filter((id) => id !== u.id), 'TASK_ASSIGNED', { title: `${e.engagementNumber} was approved`, link: `/engagements/${e.id}` })
      break
    }
    case 'reject': {
      const prev = stages[i - 1]
      const back = prev ? stageTask(e.id, prev.key) : null
      setEngagementState(e, { stageKey: prev?.key ?? e.stageKey, status: 'RETURNED_FOR_CORRECTION', assigneeUserId: back?.assigneeUserId ?? null, assigneeRoleId: back?.assigneeUserId ? null : roleIdByKey(e.firmId, prev?.defaultRoleKey) })
      log('REJECTED')
      tell(`${e.engagementNumber} was returned after review`, 'TASK_REASSIGNED')
      break
    }
    case 'hold':
      setEngagementState(e, { status: 'ON_HOLD' })
      log('HOLD')
      break
    case 'resume': {
      // Back to the person who asked for documents (or who put it on hold), in progress.
      const last = db().history.filter((h) => h.engagementId === e.id && (h.toStatus === 'WAITING_FOR_CLIENT' || h.toStatus === 'ON_HOLD')).sort((a, b) => b.at.localeCompare(a.at))[0]
      const back = body?.toUserId ? assignTo(e, body) : last?.fromUserId ? { assigneeUserId: last.fromUserId, assigneeRoleId: null } : {}
      setEngagementState(e, { status: 'IN_PROGRESS', ...back })
      log('RESUMED')
      tell(`${e.engagementNumber} is back with you`)
      break
    }
    case 'reassign': {
      if (!body?.toUserId && !body?.toRoleId) invalid(['toUserId: pick a person or a role'])
      setEngagementState(e, { ...assignTo(e, body), status: e.status === 'NOT_STARTED' ? 'ASSIGNED' : e.status })
      log('ASSIGNED')
      tell(`${e.engagementNumber} was assigned to you`, 'TASK_REASSIGNED')
      break
    }
    case 'override': {
      const toStage = str(body?.toStageKey) || e.stageKey
      const toStatus = (str(body?.toStatus) || e.status) as TaskStatus
      if (!stages.some((s) => s.key === toStage)) invalid(['toStageKey: unknown stage'])
      if (!STATUS_LABEL[toStatus]) invalid(['toStatus: unknown status'])
      setEngagementState(e, { stageKey: toStage, status: toStatus, ...(body?.toUserId || body?.toRoleId ? assignTo(e, body) : {}) })
      log('OVERRIDE')
      audit('WORKFLOW_OVERRIDE', e.engagementNumber, { entityId: e.id, clientId: e.clientId, detail: `${before.stage}/${before.status} to ${toStage}/${toStatus}: ${reason}` })
      break
    }
    case 'complete': {
      const lastStage = stages[stages.length - 1]
      setEngagementState(e, { stageKey: lastStage?.key ?? e.stageKey, status: 'COMPLETED' })
      log('STATUS_CHANGED')
      notify([e.ownerUserId].filter((id) => id !== u.id), 'ENGAGEMENT_COMPLETED', { title: `${e.engagementNumber} is complete`, link: `/engagements/${e.id}` })
      audit('ENGAGEMENT_COMPLETED', e.engagementNumber, { entityId: e.id, clientId: e.clientId })
      break
    }
    case 'archive':
      setEngagementState(e, { status: 'ARCHIVED' })
      log('STATUS_CHANGED')
      break
  }
  refreshClientStage(e)
  return toEng(e)
})

/* ---------- tasks (R9) ---------- */

const ROLE_OF = (roleId: string | null) => (roleId ? db().roles.find((r) => r.id === roleId)?.name ?? '' : '')

route('GET', '/tasks', ({ query }: Ctx) => {
  requirePerm('TASKS_VIEW')
  const u = user()
  const ids = accessibleClientIds()
  let list = db().tasks.filter((t) => t.firmId === firmId() && (!t.clientId || ids.has(t.clientId)))
  if (bool(query.mine)) list = list.filter((t) => t.assigneeUserId === u.id || (!t.assigneeUserId && t.assigneeRoleId && u.roleIds.includes(t.assigneeRoleId)))
  if (query.status) list = list.filter((t) => String(query.status).split(',').includes(t.status))
  else if (!query.engagementId) {
    // Open work only: stage tasks of later stages (NOT_STARTED) are not anyone's work yet.
    list = list.filter((t) => !['COMPLETED', 'ARCHIVED'].includes(t.status) && !(t.stageKey && t.status === 'NOT_STARTED'))
  }
  if (query.assigneeUserId) list = list.filter((t) => t.assigneeUserId === query.assigneeUserId)
  if (query.engagementId) list = list.filter((t) => t.engagementId === query.engagementId)
  if (query.clientId) list = list.filter((t) => t.clientId === query.clientId)
  if (query.dueBefore) list = list.filter((t) => t.dueDate && t.dueDate <= String(query.dueBefore))
  if (bool(query.overdue)) list = list.filter((t) => isOverdue(t.dueDate, t.status))
  return paged(list.map(toTask).sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')), query, 100)
})

route('POST', '/tasks', ({ body }: Ctx) => {
  requirePerm('TASKS_EDIT')
  const title = str(body?.title)
  if (!title) invalid(['title: must not be blank'])
  const parent = body?.parentTaskId ? scopedTask(body.parentTaskId) : null
  const eng = body?.engagementId ? scopedEng(body.engagementId) : parent?.engagementId ? scopedEng(parent.engagementId) : null
  const clientId = eng?.clientId ?? (body?.clientId ? scopedClient(body.clientId).id : null)
  const u = user()
  const at = nowIso()
  const toUser = str(body?.assigneeUserId) || (str(body?.assigneeRoleId) ? null : u.id)
  const t: TaskRec = {
    id: newId('tk'), firmId: firmId(), engagementId: eng?.id ?? null, clientId, parentTaskId: parent?.id ?? null, title, description: str(body?.description) || null,
    status: 'ASSIGNED', priority: body?.priority ?? 'NORMAL', dueDate: str(body?.dueDate) || parent?.dueDate || null, assigneeUserId: toUser, assigneeRoleId: toUser ? null : str(body?.assigneeRoleId) || null,
    stageKey: null, checklist: (Array.isArray(body?.checklist) ? body.checklist : []).map((c: { text: string; required?: boolean }) => ({ id: newId('ck'), text: str(c.text), required: !!c.required, done: false, doneBy: null, doneAt: null })),
    attachmentDocumentIds: [], requiresReview: !!body?.requiresReview, reviewerUserId: null, createdBy: u.id, createdAt: at, updatedAt: at,
  }
  db().tasks.push(t)
  record(t.firmId, { taskId: t.id, engagementId: t.engagementId, actorId: u.id, actorName: u.name, action: 'CREATED', toStatus: t.status, toUserId: t.assigneeUserId, toRoleId: t.assigneeRoleId })
  if (t.assigneeUserId && t.assigneeUserId !== u.id) notify([t.assigneeUserId], 'TASK_ASSIGNED', { title: `New task: ${t.title}`, link: '/tasks' })
  return toTask(t)
})

route('GET', '/tasks/:id', ({ params }) => ({ ...toTask(scopedTask(params.id)), subtasks: db().tasks.filter((x) => x.parentTaskId === params.id).map(toTask) }))

route('PUT', '/tasks/:id', ({ params, body }: Ctx) => {
  requirePerm('TASKS_EDIT')
  const t = scopedTask(params.id)
  if (body?.title !== undefined) t.title = str(body.title) || invalid(['title: must not be blank'])
  if (body?.description !== undefined) t.description = str(body.description) || null
  if (body?.dueDate !== undefined) t.dueDate = str(body.dueDate) || null
  if (body?.priority !== undefined) t.priority = body.priority
  t.updatedAt = nowIso()
  return toTask(t)
})

route('DELETE', '/tasks/:id', ({ params }) => {
  requirePerm('TASKS_EDIT')
  const t = scopedTask(params.id)
  if (t.stageKey) rule('Stage tasks belong to the workflow and cannot be deleted.')
  const d = db()
  d.tasks = d.tasks.filter((x) => x.id !== t.id && x.parentTaskId !== t.id)
  return null
})

route('POST', '/tasks/:id/status', ({ params, body }: Ctx) => {
  requirePerm('TASKS_EDIT')
  const t = scopedTask(params.id)
  const to = body?.status as TaskStatus
  const allowed = nextTaskStatuses(t)
  if (!allowed.includes(to)) conflict(`${STATUS_LABEL[t.status]} cannot move to ${STATUS_LABEL[to] ?? to}.`, [], { allowedNextStatuses: allowed })
  if ((to === 'RETURNED_FOR_CORRECTION' || to === 'ON_HOLD') && !str(body?.reason)) invalid(['reason: give a reason'])
  if ((to === 'APPROVED' || to === 'RETURNED_FOR_CORRECTION') && !can('TASKS_REVIEW')) requirePerm('TASKS_REVIEW')
  const from = t.status
  const u = user()
  const e = t.engagementId ? db().engagements.find((x) => x.id === t.engagementId) : null
  if (e && t.stageKey === e.stageKey && !t.parentTaskId) setEngagementState(e, { status: to })
  else {
    t.status = to
    t.updatedAt = nowIso()
  }
  record(t.firmId, { taskId: t.id, engagementId: t.engagementId, actorId: u.id, actorName: u.name, action: 'STATUS_CHANGED', fromStatus: from, toStatus: to, reason: str(body?.reason) || null })
  return toTask(t)
})

route('POST', '/tasks/:id/transfer', ({ params, body }: Ctx) => {
  const t = scopedTask(params.id)
  const u = user()
  if (t.assigneeUserId !== u.id && !can('TASKS_ASSIGN')) requirePerm('TASKS_ASSIGN')
  const toUserId = str(body?.toUserId) || null
  const toRoleId = str(body?.toRoleId) || null
  if (!toUserId && !toRoleId) invalid(['toUserId: pick a person or a role'])
  if (toUserId && !db().users.some((x) => x.id === toUserId && x.firmId === t.firmId && x.kind === 'STAFF' && x.status === 'ACTIVE')) invalid(['toUserId: pick an active employee'])
  const from = t.assigneeUserId
  const e = t.engagementId ? db().engagements.find((x) => x.id === t.engagementId) : null
  const patch = { assigneeUserId: toUserId, assigneeRoleId: toUserId ? null : toRoleId }
  if (e && t.stageKey === e.stageKey && !t.parentTaskId) setEngagementState(e, patch)
  else Object.assign(t, patch, { updatedAt: nowIso(), status: t.status === 'NOT_STARTED' ? 'ASSIGNED' : t.status })
  record(t.firmId, { taskId: t.id, engagementId: t.engagementId, actorId: u.id, actorName: u.name, action: 'TRANSFERRED', fromUserId: from, toUserId, toRoleId, reason: str(body?.reason) || null })
  notify(peopleFor(toUserId, toRoleId).filter((id) => id !== u.id), 'TASK_TRANSFERRED', { title: `${u.name} transferred a task to you${toRoleId && !toUserId ? ` (${ROLE_OF(toRoleId)})` : ''}`, link: '/tasks' })
  return toTask(t)
})

route('PUT', '/tasks/:id/checklist/:itemId', ({ params, body }: Ctx) => {
  requirePerm('TASKS_EDIT')
  const t = scopedTask(params.id)
  const c = t.checklist.find((x) => x.id === params.itemId) ?? notFound('Checklist item')
  const u = user()
  c.done = !!body?.done
  c.doneBy = c.done ? u.id : null
  c.doneAt = c.done ? nowIso() : null
  t.updatedAt = nowIso()
  return toTask(t)
})

route('GET', '/tasks/:id/history', ({ params }) => {
  const t = scopedTask(params.id)
  return db().history.filter((h) => h.taskId === t.id).sort((a, b) => b.at.localeCompare(a.at)).map(({ firmId: _f, ...h }) => (void _f, h))
})

/* ---------- dashboard (R13) ---------- */

/** Engagement statuses that count as open (not done). */
const OPEN_ENG = (s: TaskStatus) => s !== 'COMPLETED' && s !== 'ARCHIVED'
/** Task statuses that count as active (open and started): the overdue, deadline and workload rule. */
const ACTIVE_TASK = (s: TaskStatus) => !['COMPLETED', 'ARCHIVED', 'NOT_STARTED'].includes(s)

/**
 * The firm dashboard filters, shared by the counts and the insights so both use the same semantics (the backend's
 * DashboardFilters): client scope, then service type, year, status and employee on engagements; tasks follow their
 * engagement (or the client filter when standalone) and the employee.
 */
function adminScope(query: Ctx['query']) {
  const fid = firmId()
  const d = db()
  const ids = accessibleClientIds()
  const inClient = (cid: string | null | undefined) => !!cid && ids.has(cid) && (!query.clientId || cid === query.clientId)
  let engs = d.engagements.filter((e) => e.firmId === fid && inClient(e.clientId))
  if (query.serviceType) engs = engs.filter((e) => e.serviceTypeKey === query.serviceType)
  if (num(query.year)) engs = engs.filter((e) => e.year === num(query.year))
  if (query.status) engs = engs.filter((e) => e.status === query.status)
  if (query.employeeId) engs = engs.filter((e) => e.assigneeUserId === query.employeeId)
  const engIds = new Set(engs.map((e) => e.id))
  const tasks = d.tasks.filter((t) => t.firmId === fid && (t.engagementId ? engIds.has(t.engagementId) : inClient(t.clientId) || (!t.clientId && !query.clientId)) && (!query.employeeId || t.assigneeUserId === query.employeeId))
  const overdue = tasks.filter((t) => isOverdue(t.dueDate, t.status) && ACTIVE_TASK(t.status))
  return { fid, d, inClient, engs, tasks, overdue }
}

route('GET', '/dashboard/admin', ({ query }: Ctx) => {
  requirePerm('DASHBOARD_ADMIN')
  const { fid, d, inClient, engs, tasks, overdue } = adminScope(query)
  const from = str(query.from) || '0000'
  const to = str(query.to) || '9999'
  const inRange = (at: string | null | undefined) => !!at && at.slice(0, 10) >= from && at.slice(0, 10) <= to
  const open = ACTIVE_TASK
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString()
  const in14 = addDays(today(), 14)
  const docs = d.documents.filter((x) => x.firmId === fid && inClient(x.clientId) && !x.deletedAt && uploadedAtOf(x) >= weekAgo)
  const reqs = d.requests.filter((r) => r.firmId === fid && inClient(r.clientId) && (r.status === 'OPEN' || r.status === 'PARTIAL'))
  const convs = d.conversations.filter((c) => c.firmId === fid && c.kind === 'CLIENT' && inClient(c.clientId))
  const unreadClient = convs.filter((c) => {
    const read = new Set(d.reads.filter((r) => r.conversationId === c.id && r.userId !== null).flatMap((r) => r.messageIds))
    return d.messages.some((m) => m.conversationId === c.id && m.senderKind === 'CLIENT' && !read.has(m.id))
  })
  const sigs = d.signatures.filter((s) => s.firmId === fid && inClient(s.clientId) && (s.status === 'SENT' || s.status === 'PARTIALLY_SIGNED'))
  const review = engs.filter((e) => e.status === 'READY_FOR_REVIEW')
  const upcoming = engs.filter((e) => e.dueDate && e.dueDate >= today() && e.dueDate <= in14 && !['COMPLETED', 'ARCHIVED'].includes(e.status))
  const completed = engs.filter((e) => e.status === 'COMPLETED' && inRange(e.completedAt))
  const staff = d.users.filter((x) => x.firmId === fid && x.kind === 'STAFF' && x.status === 'ACTIVE' && (!query.employeeId || x.id === query.employeeId))
  const workload = staff.map((s) => {
    const mine = tasks.filter((t) => t.assigneeUserId === s.id && open(t.status))
    const row = { userId: s.id, name: s.name, assigned: mine.filter((t) => t.status === 'ASSIGNED').length, inProgress: mine.filter((t) => t.status === 'IN_PROGRESS').length, awaitingReview: mine.filter((t) => t.status === 'READY_FOR_REVIEW').length, overdue: mine.filter((t) => isOverdue(t.dueDate, t.status)).length, total: mine.length }
    return row
  }).sort((a, b) => b.total - a.total)
  const name = (cid: string) => d.clients.find((c) => c.id === cid)?.displayName ?? ''
  const top = <T,>(l: T[]) => l.slice(0, 10)
  return {
    counts: {
      activeClients: d.clients.filter((c) => c.firmId === fid && inClient(c.id) && c.status === 'ACTIVE').length,
      openEngagements: engs.filter((e) => OPEN_ENG(e.status)).length,
      newDocuments7d: docs.length,
      outstandingRequests: reqs.length,
      unreadClientMessages: unreadClient.length,
      pendingSignatures: sigs.length,
      awaitingReview: review.length,
      overdueTasks: overdue.length,
      upcomingDeadlines14d: upcoming.length,
      completedEngagements: completed.length,
    },
    workload,
    lists: {
      newDocuments: top(docs.sort((a, b) => uploadedAtOf(b).localeCompare(uploadedAtOf(a))).map((x) => ({ id: x.id, title: x.name, subtitle: name(x.clientId), at: uploadedAtOf(x), link: `/documents/${x.id}` }))),
      outstandingRequests: top(reqs.map((r) => ({ id: r.id, title: r.title, subtitle: name(r.clientId), at: r.dueDate, link: `/requests/${r.id}` }))),
      awaitingReview: top(review.map((e) => ({ id: e.id, title: `${e.engagementNumber} ${e.title}`, subtitle: name(e.clientId), at: e.dueDate, link: `/engagements/${e.id}` }))),
      overdueTasks: top(overdue.map((t) => ({ id: t.id, title: t.title, subtitle: `${t.clientId ? name(t.clientId) : ''}${t.assigneeUserId ? `, ${userName(t.assigneeUserId)}` : ''}`, at: t.dueDate, link: t.engagementId ? `/engagements/${t.engagementId}` : '/tasks' }))),
      upcomingDeadlines: top(upcoming.sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '')).map((e) => ({ id: e.id, title: `${e.engagementNumber} ${e.title}`, subtitle: name(e.clientId), at: e.dueDate, link: `/engagements/${e.id}` }))),
      completedEngagements: top(completed.map((e) => ({ id: e.id, title: `${e.engagementNumber} ${e.title}`, subtitle: name(e.clientId), at: e.completedAt, link: `/engagements/${e.id}` }))),
      recentActivity: top(d.audit.filter((a) => a.firmId === fid && (!a.clientId || inClient(a.clientId))).sort((a, b) => b.at.localeCompare(a.at)).map((a) => ({ id: a.id, title: `${a.actorName}: ${a.action.toLowerCase().replace(/_/g, ' ')}`, subtitle: a.entity, at: a.at, link: a.clientId ? `/clients/${a.clientId}` : '/settings?tab=audit' }))),
    },
  }
})

/** "Mine" on the personal dashboard: assigned to me, or unassigned and assigned to one of my roles. */
const isMine = (t: TaskRec, u: { id: string; roleIds: string[] }) => t.assigneeUserId === u.id || (!t.assigneeUserId && !!t.assigneeRoleId && u.roleIds.includes(t.assigneeRoleId))

function myTasks() {
  const u = user()
  const d = db()
  const ids = accessibleClientIds()
  const all = d.tasks.filter((t) => t.firmId === u.firmId && (!t.clientId || ids.has(t.clientId)))
  return { u, d, all, mine: all.filter((t) => isMine(t, u) && ACTIVE_TASK(t.status)) }
}

route('GET', '/dashboard/me', () => {
  const { u, d, mine } = myTasks()
  const row = (t: TaskRec) => ({ id: t.id, title: t.title, subtitle: t.clientId ? d.clients.find((c) => c.id === t.clientId)?.displayName : null, at: t.dueDate, link: t.engagementId ? `/engagements/${t.engagementId}` : '/tasks' })
  const overdue = mine.filter((t) => isOverdue(t.dueDate, t.status))
  const reviews = mine.filter((t) => t.status === 'READY_FOR_REVIEW')
  const myConvs = d.conversations.filter((c) => c.firmId === u.firmId && (c.assignedUserId === u.id || c.participantUserIds.includes(u.id)))
  const read = new Set(d.reads.filter((r) => r.userId === u.id).flatMap((r) => r.messageIds))
  const unread = d.messages.filter((m) => myConvs.some((c) => c.id === m.conversationId) && m.senderId !== u.id && !read.has(m.id)).length
  return {
    openTasks: mine.slice(0, 10).map(row), overdue: overdue.slice(0, 10).map(row), reviews: reviews.slice(0, 10).map(row), unreadMessages: unread,
    counts: { openTasks: mine.length, overdue: overdue.length, reviews: reviews.length, unreadMessages: unread },
  }
})

/* ---------- dashboard insights (the chart series; docs/api/dashboard-insights.md) ---------- */

/** Mock completion time of a task: its last update while COMPLETED or ARCHIVED (the backend stores completedAt). */
const taskDoneAt = (t: TaskRec) => (t.status === 'COMPLETED' || t.status === 'ARCHIVED' ? t.updatedAt : null)
/** Who uploaded the first version: the system, a client user or staff (the backend's Doc.source; null counts as STAFF). */
function docSource(by: string | undefined): 'CLIENT' | 'STAFF' | 'SYSTEM' {
  if (by === 'system') return 'SYSTEM'
  return db().users.find((u) => u.id === by)?.kind === 'CLIENT' ? 'CLIENT' : 'STAFF'
}

function weeksParam(raw: unknown, fallback: number) {
  if (raw === undefined || raw === null || raw === '') return fallback
  const n = num(raw)
  if (n === undefined || !Number.isInteger(n) || n < WEEKS.min || n > WEEKS.max) invalid([`weeks: must be a whole number from ${WEEKS.min} to ${WEEKS.max}`])
  return n!
}

route('GET', '/dashboard/admin/insights', ({ query }: Ctx) => {
  requirePerm('DASHBOARD_ADMIN')
  const weeks = weeksParam(query.weeks, WEEKS.admin)
  const { fid, d, inClient, engs, tasks, overdue } = adminScope(query)
  const asOf = zoneDate(new Date())
  const starts = weekStartsFor(asOf, weeks, str(query.from) || undefined, str(query.to) || undefined)
  if (starts.length < 1 || starts.length > WEEKS.max) invalid([`from, to: the range must cover 1 to ${WEEKS.max} weeks`])
  const open = engs.filter((e) => OPEN_ENG(e.status))
  const docs = d.documents.filter((x) => x.firmId === fid && inClient(x.clientId) && !x.deletedAt)
  const bySource = (src: 'CLIENT' | 'STAFF' | 'SYSTEM') => perWeek(starts, docs.filter((x) => docSource(x.versions[0]?.uploadedBy) === src), uploadedAtOf)
  const catalog = d.serviceTypes.filter((st) => st.firmId === fid)
  const serviceMix: { key: string | null; name: string; count: number }[] = catalog.map((st) => ({ key: st.key, name: st.name, count: open.filter((e) => e.serviceTypeKey === st.key).length }))
  const noService = open.filter((e) => !catalog.some((st) => st.key === e.serviceTypeKey)).length
  if (noService > 0) serviceMix.push({ key: null, name: 'No service', count: noService })
  const clients = d.clients.filter((c) => c.firmId === fid && inClient(c.id))
  const active = clients.filter((c) => c.status === 'ACTIVE')
  return {
    zone: ZONE,
    asOf,
    weekStarts: starts,
    engagementsOpened: perWeek(starts, engs, (e) => e.startedAt),
    engagementsCompleted: perWeek(starts, engs, (e) => e.completedAt),
    tasksCompleted: perWeek(starts, tasks, taskDoneAt),
    documentsBySource: { CLIENT: bySource('CLIENT'), STAFF: bySource('STAFF'), SYSTEM: bySource('SYSTEM') },
    pipeline: TASK_STATUSES.filter(OPEN_ENG).map((status) => ({ status, count: open.filter((e) => e.status === status).length })),
    serviceMix,
    clients: { individual: active.filter((c) => c.type === 'INDIVIDUAL').length, business: active.filter((c) => c.type === 'BUSINESS').length, prospective: clients.filter((c) => c.status === 'PROSPECTIVE').length },
    deadlines: perDay(asOf, 14, tasks.filter((t) => ACTIVE_TASK(t.status)), (t) => t.dueDate),
    overdue: overdue.length,
    onTime: onTimeOf(asOf, tasks, taskDoneAt, (t) => t.dueDate),
  }
})

route('GET', '/dashboard/me/insights', ({ query }: Ctx) => {
  const weeks = weeksParam(query.weeks, WEEKS.me)
  const { u, all, mine } = myTasks()
  const asOf = zoneDate(new Date())
  const starts = weekStartsFor(asOf, weeks)
  const doneByMe = all.filter((t) => t.assigneeUserId === u.id)
  return {
    zone: ZONE,
    asOf,
    weekStarts: starts,
    completedByMe: perWeek(starts, doneByMe, taskDoneAt),
    byStatus: TASK_STATUSES.filter(ACTIVE_TASK).map((status) => ({ status, count: mine.filter((t) => t.status === status).length })),
    deadlines: perDay(asOf, 14, mine, (t) => t.dueDate),
    onTime: onTimeOf(asOf, doneByMe, taskDoneAt, (t) => t.dueDate),
  }
}, 'staff')
