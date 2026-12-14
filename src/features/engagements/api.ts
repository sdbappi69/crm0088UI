import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { http } from '../../api/http'
import { enc, q } from '../../api/endpoints'
import type {
  AdminDashboard,
  AdminDashboardQuery,
  AdminInsights,
  Engagement,
  EngagementAction,
  EngagementActionBody,
  EngagementComment,
  EngagementQuery,
  HistoryEntry,
  MyDashboard,
  MyInsights,
  Page,
  Priority,
  Task,
  TaskQuery,
  TaskStatus,
} from '../../api/types'

export interface EngagementInput {
  clientId: string
  serviceTypeKey: string
  year: number
  title: string
  dueDate?: string | null
  priority?: Priority
  workflowTemplateId?: string | null
  caseNumber?: string | null
  instructions?: string | null
}

/** A task row; the list adds the engagement number, client name and subtask count when the server sends them. */
export type TaskRow = Task & { engagementNumber?: string; clientName?: string; subtaskCount?: number }
export interface TaskInput {
  title: string
  description?: string | null
  dueDate?: string | null
  priority?: Priority
  engagementId?: string | null
  clientId?: string | null
  parentTaskId?: string | null
  assigneeUserId?: string | null
  assigneeRoleId?: string | null
  requiresReview?: boolean
  checklist?: { text: string; required: boolean }[]
}

/** Engagements and their workflow (R8). */
export const engagementsApi = {
  list: (p: EngagementQuery) => http.get<Page<Engagement>>('/engagements', q(p)),
  get: (id: string) => http.get<Engagement>(`/engagements/${enc(id)}`),
  create: (b: EngagementInput) => http.post<Engagement>('/engagements', b),
  update: (id: string, b: Partial<EngagementInput>) => http.put<Engagement>(`/engagements/${enc(id)}`, b),
  history: (id: string) => http.get<HistoryEntry[]>(`/engagements/${enc(id)}/history`),
  comments: (id: string) => http.get<EngagementComment[]>(`/engagements/${enc(id)}/comments`),
  comment: (id: string, body: string) => http.post<EngagementComment>(`/engagements/${enc(id)}/comments`, { body }),
  action: (id: string, action: EngagementAction, b: EngagementActionBody = {}) => http.post<Engagement>(`/engagements/${enc(id)}/actions/${enc(action)}`, b),
}

/** Tasks (R9). */
export const tasksApi = {
  list: (p: TaskQuery) => http.get<Page<TaskRow>>('/tasks', q(p)),
  get: (id: string) => http.get<TaskRow & { subtasks?: TaskRow[] }>(`/tasks/${enc(id)}`),
  create: (b: TaskInput) => http.post<TaskRow>('/tasks', b),
  update: (id: string, b: Partial<TaskInput>) => http.put<TaskRow>(`/tasks/${enc(id)}`, b),
  remove: (id: string) => http.delete<void>(`/tasks/${enc(id)}`),
  status: (id: string, status: TaskStatus, reason?: string) => http.post<TaskRow>(`/tasks/${enc(id)}/status`, { status, reason }),
  transfer: (id: string, b: { toUserId?: string; toRoleId?: string; reason?: string }) => http.post<TaskRow>(`/tasks/${enc(id)}/transfer`, b),
  check: (id: string, itemId: string, done: boolean) => http.put<TaskRow>(`/tasks/${enc(id)}/checklist/${enc(itemId)}`, { done }),
  history: (id: string) => http.get<HistoryEntry[]>(`/tasks/${enc(id)}/history`),
}

/** Dashboards (R13). */
export const dashboardApi = {
  admin: (p: AdminDashboardQuery) => http.get<AdminDashboard>('/dashboard/admin', q(p)),
  me: () => http.get<MyDashboard>('/dashboard/me'),
  adminInsights: (p: AdminDashboardQuery, weeks = 12) => http.get<AdminInsights>('/dashboard/admin/insights', q({ ...p, weeks })),
  myInsights: (weeks = 8) => http.get<MyInsights>('/dashboard/me/insights', q({ weeks })),
}

export const engKeys = {
  all: ['engagements'] as const,
  list: (p: object) => ['engagements', 'list', p] as const,
  one: (id: string) => ['engagements', 'one', id] as const,
  sub: (id: string, what: string) => ['engagements', 'one', id, what] as const,
}
export const taskKeys = { all: ['tasks'] as const, list: (p: object) => ['tasks', 'list', p] as const, one: (id: string) => ['tasks', 'one', id] as const }
export const dashKeys = {
  all: ['dashboard'] as const,
  admin: (p: object) => ['dashboard', 'admin', p] as const,
  me: ['dashboard', 'me'] as const,
  adminInsights: (p: object) => ['dashboard', 'admin-insights', p] as const,
  myInsights: ['dashboard', 'me-insights'] as const,
}
/** Everything a workflow change can touch. */
export const WORK_KEYS = [engKeys.all, taskKeys.all, dashKeys.all, ['requests'], ['clients']] as const

export const useEngagements = (p: EngagementQuery) => useQuery({ queryKey: engKeys.list(p), queryFn: () => engagementsApi.list(p), placeholderData: keepPreviousData })
export const useEngagement = (id: string | undefined) => useQuery({ queryKey: engKeys.one(id ?? ''), queryFn: () => engagementsApi.get(id!), enabled: !!id, retry: false, refetchInterval: 15_000 })
export const useEngagementHistory = (id: string) => useQuery({ queryKey: engKeys.sub(id, 'history'), queryFn: () => engagementsApi.history(id) })
export const useEngagementComments = (id: string) => useQuery({ queryKey: engKeys.sub(id, 'comments'), queryFn: () => engagementsApi.comments(id), refetchInterval: 15_000 })
export const useTasks = (p: TaskQuery, enabled = true) => useQuery({ queryKey: taskKeys.list(p), queryFn: () => tasksApi.list(p), placeholderData: keepPreviousData, enabled })
export const useTask = (id: string | undefined) => useQuery({ queryKey: taskKeys.one(id ?? ''), queryFn: () => tasksApi.get(id!), enabled: !!id, retry: false })
export const useAdminDashboard = (p: AdminDashboardQuery, enabled = true) => useQuery({ queryKey: dashKeys.admin(p), queryFn: () => dashboardApi.admin(p), placeholderData: keepPreviousData, enabled, refetchInterval: 60_000 })
export const useMyDashboard = () => useQuery({ queryKey: dashKeys.me, queryFn: dashboardApi.me, refetchInterval: 60_000 })
/**
 * Chart series, separate from the counts so the tiles paint first. They share the counts' filter state; aggregations
 * cost more than counts, so they refresh every 5 minutes and count as fresh for a minute.
 */
const INSIGHTS = { placeholderData: keepPreviousData, staleTime: 60_000, refetchInterval: 300_000 } as const
export const useAdminInsights = (p: AdminDashboardQuery, enabled = true) => useQuery({ queryKey: dashKeys.adminInsights(p), queryFn: () => dashboardApi.adminInsights(p), enabled, ...INSIGHTS })
export const useMyInsights = () => useQuery({ queryKey: dashKeys.myInsights, queryFn: () => dashboardApi.myInsights(), ...INSIGHTS })
