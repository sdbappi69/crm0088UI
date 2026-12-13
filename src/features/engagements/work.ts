import { ApiError } from '../../api/http'
import type { EngagementActionBody, Priority, TaskStatus } from '../../api/types'
import { STATUS_LABEL } from './workflow'

export type DueGroup = 'overdue' | 'today' | 'week' | 'later'
export const DUE_GROUPS: { key: DueGroup; label: string }[] = [
  { key: 'overdue', label: 'Overdue' },
  { key: 'today', label: 'Due today' },
  { key: 'week', label: 'This week' },
  { key: 'later', label: 'Later or no due date' },
]

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** R9.3: which My Tasks group a due date falls in, counted from today (ISO dates). */
export function dueGroup(due: string | null | undefined, today: string): DueGroup {
  if (!due) return 'later'
  if (due < today) return 'overdue'
  if (due === today) return 'today'
  return due <= addDays(today, 7) ? 'week' : 'later'
}

export function groupByDue<T extends { dueDate: string | null }>(list: T[], today: string): Record<DueGroup, T[]> {
  const out: Record<DueGroup, T[]> = { overdue: [], today: [], week: [], later: [] }
  for (const t of list) out[dueGroup(t.dueDate, today)].push(t)
  for (const k of Object.keys(out) as DueGroup[]) out[k].sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'))
  return out
}

export const PRIORITY: Record<Priority, { label: string; color: string }> = {
  LOW: { label: 'Low', color: 'default' },
  NORMAL: { label: 'Normal', color: 'blue' },
  HIGH: { label: 'High', color: 'orange' },
  URGENT: { label: 'Urgent', color: 'red' },
}

/** Task statuses that need a reason when a person moves a task into them. */
export const STATUS_NEEDS_REASON: TaskStatus[] = ['RETURNED_FOR_CORRECTION', 'ON_HOLD']

/**
 * The server's 409 for a workflow move carries `allowedNextStatuses`. Turn it into a sentence a person can act on,
 * or null when the error is something else.
 */
export function workflowConflict(err: unknown): { message: string; next: string } | null {
  if (!(err instanceof ApiError) || err.status !== 409) return null
  const details = (err.details ?? {}) as { allowedNextStatuses?: TaskStatus[] }
  const allowed = Array.isArray(details.allowedNextStatuses) ? details.allowedNextStatuses : []
  const names = allowed.map((s) => STATUS_LABEL[s] ?? s)
  const next = names.length === 0 ? 'Nothing can change it from here.' : names.length === 1 ? `From here it can only move to ${names[0]}.` : `From here it can move to ${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}.`
  return { message: err.message, next }
}

/** The assignee picker value: "u:<id>" for a person, "r:<id>" for a role. */
export const splitAssignee = (v: string | undefined): Pick<EngagementActionBody, 'toUserId' | 'toRoleId'> =>
  !v ? {} : v.startsWith('u:') ? { toUserId: v.slice(2) } : { toRoleId: v.slice(2) }
