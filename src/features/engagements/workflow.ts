import type { ChecklistItem, ClientStage, Engagement, EngagementAction, Permission, Task, TaskStatus, WorkflowTemplate } from '../../api/types'

/**
 * The task state machine and engagement actions from the shared contract (R8.7). Pure functions, used by the mock
 * server to validate transitions (409 with the allowed next statuses) and by the UI to show only the buttons that
 * can succeed. The backend has the same rules in its own state machine class.
 */

export const TASK_STATUSES: TaskStatus[] = [
  'NOT_STARTED', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_FOR_CLIENT', 'ON_HOLD', 'READY_FOR_REVIEW',
  'RETURNED_FOR_CORRECTION', 'APPROVED', 'READY_FOR_FINALIZATION', 'COMPLETED', 'ARCHIVED',
]

export const STATUS_LABEL: Record<TaskStatus, string> = {
  NOT_STARTED: 'Not started',
  ASSIGNED: 'Assigned',
  IN_PROGRESS: 'In progress',
  WAITING_FOR_CLIENT: 'Waiting for client',
  ON_HOLD: 'On hold',
  READY_FOR_REVIEW: 'Ready for review',
  RETURNED_FOR_CORRECTION: 'Returned for correction',
  APPROVED: 'Approved',
  READY_FOR_FINALIZATION: 'Ready for finalization',
  COMPLETED: 'Completed',
  ARCHIVED: 'Archived',
}

export const CLIENT_STAGE_LABEL: Record<ClientStage, string> = {
  RECEIVED: 'Received',
  IN_PROGRESS: 'In progress',
  WAITING_ON_YOU: 'Waiting on you',
  REVIEW: 'In review',
  READY_TO_SIGN: 'Ready to sign',
  COMPLETED: 'Completed',
}
export const CLIENT_STAGES: ClientStage[] = ['RECEIVED', 'IN_PROGRESS', 'WAITING_ON_YOU', 'REVIEW', 'READY_TO_SIGN', 'COMPLETED']

const BASE: Record<TaskStatus, TaskStatus[]> = {
  NOT_STARTED: ['ASSIGNED'],
  ASSIGNED: ['IN_PROGRESS'],
  IN_PROGRESS: ['WAITING_FOR_CLIENT', 'ON_HOLD', 'READY_FOR_REVIEW', 'COMPLETED'],
  WAITING_FOR_CLIENT: ['IN_PROGRESS'],
  ON_HOLD: ['IN_PROGRESS'],
  READY_FOR_REVIEW: ['APPROVED', 'RETURNED_FOR_CORRECTION'],
  RETURNED_FOR_CORRECTION: ['IN_PROGRESS'],
  APPROVED: ['READY_FOR_FINALIZATION', 'COMPLETED'],
  READY_FOR_FINALIZATION: ['COMPLETED'],
  COMPLETED: ['ARCHIVED'],
  ARCHIVED: [],
}

export const requiredOpen = (checklist: ChecklistItem[]) => checklist.filter((c) => c.required && !c.done)

/**
 * Next statuses a task may move to. IN_PROGRESS goes to READY_FOR_REVIEW only when the task requires review, and
 * to COMPLETED only when it does not and every required checklist item is done.
 */
export function nextTaskStatuses(task: Pick<Task, 'status' | 'requiresReview' | 'checklist'>): TaskStatus[] {
  return BASE[task.status].filter((s) => {
    if (task.status !== 'IN_PROGRESS') return true
    if (s === 'READY_FOR_REVIEW') return task.requiresReview
    if (s === 'COMPLETED') return !task.requiresReview && requiredOpen(task.checklist).length === 0
    return true
  })
}

export const canMoveTask = (task: Pick<Task, 'status' | 'requiresReview' | 'checklist'>, to: TaskStatus) => nextTaskStatuses(task).includes(to)

/* ---------- engagement actions ---------- */

export const ACTION_LABEL: Record<EngagementAction, string> = {
  forward: 'Forward',
  return: 'Return',
  'request-documents': 'Request documents',
  'submit-review': 'Submit for review',
  approve: 'Approve',
  reject: 'Reject',
  hold: 'Put on hold',
  resume: 'Resume',
  reassign: 'Reassign',
  override: 'Override',
  complete: 'Complete',
  archive: 'Archive',
}

export const ACTION_PERMISSION: Record<EngagementAction, Permission> = {
  forward: 'TASKS_EDIT',
  return: 'TASKS_EDIT',
  'request-documents': 'REQUESTS_MANAGE',
  'submit-review': 'TASKS_EDIT',
  approve: 'TASKS_REVIEW',
  reject: 'TASKS_REVIEW',
  hold: 'TASKS_EDIT',
  resume: 'TASKS_EDIT',
  reassign: 'TASKS_ASSIGN',
  override: 'WORKFLOW_OVERRIDE',
  complete: 'TASKS_EDIT',
  archive: 'ENGAGEMENTS_EDIT',
}

/** Actions that need a reason in the body. */
export const REASON_REQUIRED: EngagementAction[] = ['return', 'reject', 'reassign', 'override']

const WORKING: TaskStatus[] = ['NOT_STARTED', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_FOR_CLIENT', 'RETURNED_FOR_CORRECTION', 'APPROVED', 'READY_FOR_FINALIZATION']
const PREPARING: TaskStatus[] = ['ASSIGNED', 'IN_PROGRESS', 'RETURNED_FOR_CORRECTION']

export interface ActionContext {
  engagement: Pick<Engagement, 'status' | 'stageKey'>
  template: Pick<WorkflowTemplate, 'stages'> | null
  /** Checklist of the current stage task. */
  checklist: ChecklistItem[]
}

/**
 * Whether an action can run now, ignoring permissions, with the reason when not. The mock server answers 409 with
 * that reason; the UI hides the button.
 */
export function actionState(action: EngagementAction, c: ActionContext): { ok: boolean; reason?: string } {
  const stages = c.template?.stages ?? []
  const i = stages.findIndex((s) => s.key === c.engagement.stageKey)
  const stage = stages[i]
  const next = stages[i + 1]
  const last = i === stages.length - 1
  const status = c.engagement.status
  const open = requiredOpen(c.checklist)
  const done = status === 'COMPLETED' || status === 'ARCHIVED'
  const no = (reason: string) => ({ ok: false, reason })
  switch (action) {
    case 'forward':
      if (done) return no('This work is already completed.')
      if (!next || next === stages[stages.length - 1]) return no('This is the last working stage. Complete it instead.')
      if (!WORKING.includes(status)) return no(`Cannot forward while the status is ${STATUS_LABEL[status]}.`)
      if (stage?.requiresApproval && status !== 'APPROVED') return no('This stage must be approved before it can be forwarded.')
      if (next.requiresApproval) return no('The next stage is a review. Use Submit for review.')
      if (open.length) return no(`Finish the required checklist items first: ${open.map((x) => x.text).join(', ')}.`)
      return { ok: true }
    case 'submit-review': {
      if (done) return no('This work is already completed.')
      const here = stage?.requiresApproval
      if (!here && !next?.requiresApproval) return no('No review stage follows this one.')
      if (!PREPARING.includes(status)) return no(`Cannot submit for review while the status is ${STATUS_LABEL[status]}.`)
      if (open.length) return no(`Finish the required checklist items first: ${open.map((x) => x.text).join(', ')}.`)
      return { ok: true }
    }
    case 'approve':
    case 'reject':
      return status === 'READY_FOR_REVIEW' ? { ok: true } : no('Only work that is ready for review can be approved or rejected.')
    case 'return':
      if (done) return no('This work is already completed.')
      if (i <= 0) return no('There is no earlier stage to return to.')
      return status === 'ON_HOLD' ? no('Resume the work first.') : { ok: true }
    case 'request-documents':
      return done || status === 'ON_HOLD' ? no(`Cannot request documents while the status is ${STATUS_LABEL[status]}.`) : { ok: true }
    case 'hold':
      return done || status === 'ON_HOLD' ? no(`Cannot put on hold while the status is ${STATUS_LABEL[status]}.`) : { ok: true }
    case 'resume':
      return status === 'ON_HOLD' || status === 'WAITING_FOR_CLIENT' ? { ok: true } : no('Only work on hold or waiting for the client can be resumed.')
    case 'reassign':
      return done ? no('This work is already completed.') : { ok: true }
    case 'override':
      return { ok: true }
    case 'complete': {
      if (done) return no('This work is already completed.')
      const finalWorking = last || next === stages[stages.length - 1]
      if (!finalWorking) return no('Move the work to the final stage before completing it.')
      if (stage?.requiresApproval && status !== 'APPROVED') return no('This stage must be approved first.')
      if (!['ASSIGNED', 'IN_PROGRESS', 'APPROVED', 'READY_FOR_FINALIZATION'].includes(status)) return no(`Cannot complete while the status is ${STATUS_LABEL[status]}.`)
      if (open.length) return no(`Finish the required checklist items first: ${open.map((x) => x.text).join(', ')}.`)
      return { ok: true }
    }
    case 'archive':
      return status === 'COMPLETED' ? { ok: true } : no('Only completed work can be archived.')
  }
}

export const ALL_ACTIONS = Object.keys(ACTION_LABEL) as EngagementAction[]

/** The actions this user can run now: allowed by the state and by their permissions. */
export function availableActions(c: ActionContext, permissions: readonly Permission[]): EngagementAction[] {
  return ALL_ACTIONS.filter((a) => permissions.includes(ACTION_PERMISSION[a]) && actionState(a, c).ok)
}

/** What the client sees: WAITING_FOR_CLIENT always reads "Waiting on you"; finished work reads "Completed". */
export function clientStageOf(status: TaskStatus, stageClientStage: ClientStage | undefined): ClientStage {
  if (status === 'COMPLETED' || status === 'ARCHIVED') return 'COMPLETED'
  if (status === 'WAITING_FOR_CLIENT') return 'WAITING_ON_YOU'
  return stageClientStage ?? 'IN_PROGRESS'
}

/* ---------- workflow phases (dashboard charts) ---------- */

export type Phase = 'INTAKE' | 'PREPARING' | 'WAITING' | 'REVIEW' | 'FINALIZING' | 'COMPLETED'

/**
 * The open statuses grouped into the phases of the work, in workflow order, plus the finished phase. A phase's index
 * is its chart color (ordinal step in the pipeline, categorical slot in the status mix), so a status keeps one color
 * in every view. `waiting` labels take the firm's word for client.
 */
export const PHASES: { key: Phase; label: (client: string) => string; statuses: TaskStatus[] }[] = [
  { key: 'INTAKE', label: () => 'Intake', statuses: ['NOT_STARTED', 'ASSIGNED'] },
  { key: 'PREPARING', label: () => 'Preparing', statuses: ['IN_PROGRESS', 'RETURNED_FOR_CORRECTION'] },
  { key: 'WAITING', label: (client) => `Waiting on ${client}`, statuses: ['WAITING_FOR_CLIENT', 'ON_HOLD'] },
  { key: 'REVIEW', label: () => 'Review', statuses: ['READY_FOR_REVIEW', 'APPROVED'] },
  { key: 'FINALIZING', label: () => 'Finalizing', statuses: ['READY_FOR_FINALIZATION'] },
  { key: 'COMPLETED', label: () => 'Completed (range)', statuses: ['COMPLETED'] },
]

/** The phase of a status (ARCHIVED counts as completed). */
export function phaseOf(status: TaskStatus): Phase {
  if (status === 'ARCHIVED') return 'COMPLETED'
  return PHASES.find((p) => p.statuses.includes(status))!.key
}

/** 1-based index of the phase: its ordinal step and categorical slot. */
export const phaseIndex = (phase: Phase) => PHASES.findIndex((p) => p.key === phase) + 1
