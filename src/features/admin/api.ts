import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { http } from '../../api/http'
import { enc, q } from '../../api/endpoints'
import type {
  AppUser,
  AuditEvent,
  AuditQuery,
  CustomField,
  DocTypeDef,
  FirmSettings,
  FolderTemplate,
  LoginRecord,
  MessageTemplate,
  Page,
  PageQuery,
  PlatformFirm,
  Questionnaire,
  RequestTemplate,
  Role,
  RoleInput,
  ServiceType,
  SupportGrant,
  SupportSession,
  UserQuery,
  UserStatus,
  WorkflowTemplate,
} from '../../api/types'

/** Identity, users, roles, firm settings, templates, support access, platform, audit and security. */
export const rolesApi = {
  list: () => http.get<Role[]>('/roles'),
  create: (body: RoleInput) => http.post<Role>('/roles', body),
  update: (id: string, body: RoleInput) => http.put<Role>(`/roles/${enc(id)}`, body),
  remove: (id: string) => http.delete<void>(`/roles/${enc(id)}`),
}

export const usersApi = {
  list: (p: UserQuery = {}) => http.get<Page<AppUser>>('/users', q({ size: 100, ...p })),
  get: (id: string) => http.get<AppUser>(`/users/${enc(id)}`),
  invite: (body: { email: string; name: string; roleIds: string[] }) => http.post<AppUser>('/users', body),
  update: (id: string, body: { name?: string; roleIds?: string[] }) => http.put<AppUser>(`/users/${enc(id)}`, body),
  setStatus: (id: string, body: { status: UserStatus; reason?: string }) => http.post<AppUser>(`/users/${enc(id)}/status`, body),
  activity: (id: string, p: PageQuery = {}) => http.get<Page<AuditEvent>>(`/users/${enc(id)}/activity`, q(p)),
}

export const firmSettingsApi = {
  get: () => http.get<FirmSettings>('/settings/firm'),
  update: (body: Partial<FirmSettings>) => http.put<FirmSettings>('/settings/firm', body),
}

/** The CRUD endpoints under /settings that share one shape. */
function crudApi<T extends { id: string }>(path: string) {
  return {
    list: () => http.get<T[]>(path),
    create: (body: Omit<T, 'id'>) => http.post<T>(path, body),
    update: (id: string, body: Omit<T, 'id'>) => http.put<T>(`${path}/${enc(id)}`, body),
    remove: (id: string) => http.delete<void>(`${path}/${enc(id)}`),
  }
}

export const customFieldsApi = crudApi<CustomField>('/settings/custom-fields')
export const serviceTypesApi = crudApi<ServiceType>('/settings/service-types')
export const folderTemplatesApi = crudApi<FolderTemplate>('/settings/folder-templates')
export const workflowTemplatesApi = crudApi<WorkflowTemplate>('/settings/workflow-templates')
export const requestTemplatesApi = crudApi<RequestTemplate>('/settings/request-templates')
export const messageTemplatesApi = {
  ...crudApi<MessageTemplate>('/settings/message-templates'),
  render: (id: string, body: { clientId: string; engagementId?: string | null }) => http.post<{ body: string }>(`/settings/message-templates/${enc(id)}/render`, body),
}
export const questionnairesApi = crudApi<Questionnaire>('/settings/questionnaires')

export const docTypesApi = {
  list: () => http.get<DocTypeDef[]>('/settings/doc-types'),
  save: (items: DocTypeDef[]) => http.put<DocTypeDef[]>('/settings/doc-types', items),
}

export const supportGrantsApi = {
  list: () => http.get<SupportGrant[]>('/settings/support-grants'),
  create: (body: { expiresAt: string; reason: string }) => http.post<SupportGrant>('/settings/support-grants', body),
  revoke: (id: string) => http.delete<void>(`/settings/support-grants/${enc(id)}`),
}

export const platformApi = {
  firms: () => http.get<PlatformFirm[]>('/platform/firms'),
  enter: (id: string) => http.post<SupportSession>(`/platform/firms/${enc(id)}/enter`),
  /** Frontend addition (not in the contract): ends the support session. */
  exit: () => http.post<void>('/platform/exit'),
}

export const auditApi = {
  list: (p: AuditQuery = {}) => http.get<Page<AuditEvent>>('/audit', q(p)),
  logins: (p: { userId?: string; flagged?: boolean } & PageQuery = {}) => http.get<Page<LoginRecord>>('/security/logins', q(p)),
}

/* ---------- query keys and hooks ---------- */

export const adminKeys = {
  roles: ['roles'] as const,
  users: (p: UserQuery = {}) => ['users', p] as const,
  activity: (id: string, p: PageQuery) => ['users', id, 'activity', p] as const,
  firm: ['settings', 'firm'] as const,
  coll: (name: string) => ['settings', name] as const,
  audit: (p: AuditQuery) => ['audit', p] as const,
  logins: (p: object) => ['security', 'logins', p] as const,
  platform: ['platform', 'firms'] as const,
}

const LONG = 5 * 60_000

export const useRoles = () => useQuery({ queryKey: adminKeys.roles, queryFn: rolesApi.list, staleTime: LONG })
export const useUsers = (p: UserQuery = {}, enabled = true) => useQuery({ queryKey: adminKeys.users(p), queryFn: () => usersApi.list(p), placeholderData: keepPreviousData, staleTime: 60_000, enabled })
export const useUserActivity = (id: string, p: PageQuery) => useQuery({ queryKey: adminKeys.activity(id, p), queryFn: () => usersApi.activity(id, p), placeholderData: keepPreviousData })
export const useFirmSettings = () => useQuery({ queryKey: adminKeys.firm, queryFn: firmSettingsApi.get, staleTime: LONG })
export const useCustomFields = () => useQuery({ queryKey: adminKeys.coll('custom-fields'), queryFn: customFieldsApi.list, staleTime: LONG })
export const useServiceTypes = () => useQuery({ queryKey: adminKeys.coll('service-types'), queryFn: serviceTypesApi.list, staleTime: LONG })
export const useFolderTemplates = () => useQuery({ queryKey: adminKeys.coll('folder-templates'), queryFn: folderTemplatesApi.list, staleTime: LONG })
export const useWorkflowTemplates = () => useQuery({ queryKey: adminKeys.coll('workflow-templates'), queryFn: workflowTemplatesApi.list, staleTime: LONG })
export const useRequestTemplates = () => useQuery({ queryKey: adminKeys.coll('request-templates'), queryFn: requestTemplatesApi.list, staleTime: LONG })
export const useMessageTemplates = () => useQuery({ queryKey: adminKeys.coll('message-templates'), queryFn: messageTemplatesApi.list, staleTime: LONG })
export const useQuestionnaires = (enabled = true) => useQuery({ queryKey: adminKeys.coll('questionnaires'), queryFn: questionnairesApi.list, staleTime: LONG, enabled })
export const useDocTypes = () => useQuery({ queryKey: adminKeys.coll('doc-types'), queryFn: docTypesApi.list, staleTime: LONG })
export const useSupportGrants = () => useQuery({ queryKey: adminKeys.coll('support-grants'), queryFn: supportGrantsApi.list })
export const useAudit = (p: AuditQuery) => useQuery({ queryKey: adminKeys.audit(p), queryFn: () => auditApi.list(p), placeholderData: keepPreviousData })
export const useLogins = (p: { flagged?: boolean } & PageQuery) => useQuery({ queryKey: adminKeys.logins(p), queryFn: () => auditApi.logins(p), placeholderData: keepPreviousData })
export const usePlatformFirms = () => useQuery({ queryKey: adminKeys.platform, queryFn: platformApi.firms })

/** A mutation that refreshes the given caches (and the audit log) on success. */
export function useInvalidating<V, R>(fn: (v: V) => Promise<R>, keys: QueryKey[]) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      keys.forEach((k) => qc.invalidateQueries({ queryKey: k }))
      qc.invalidateQueries({ queryKey: ['audit'] })
    },
  })
}

/** create, update and remove for one settings collection. */
export function useCrud<T extends { id: string }>(api: ReturnType<typeof crudApi<T>>, name: string) {
  const key = adminKeys.coll(name)
  return {
    create: useInvalidating((b: Omit<T, 'id'>) => api.create(b), [key]),
    update: useInvalidating(({ id, body }: { id: string; body: Omit<T, 'id'> }) => api.update(id, body), [key]),
    remove: useInvalidating((id: string) => api.remove(id), [key]),
  }
}
