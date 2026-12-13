import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { http } from '../../api/http'
import { enc, q } from '../../api/endpoints'
import type { PortalUser, Client, ClientInput, ClientNote, ClientQuery, ClientStatus, ConflictCheckResult, Page, Relationship, TimelineEntry } from '../../api/types'

/** Clients (R2). Full SSN or EIN goes out only on create or update and comes back only from revealTin. */
export const clientsApi = {
  list: (p: ClientQuery = {}) => http.get<Page<Client>>('/clients', q(p)),
  get: (id: string) => http.get<Client>(`/clients/${enc(id)}`),
  create: (body: ClientInput) => http.post<Client>('/clients', body),
  update: (id: string, body: Partial<ClientInput>) => http.put<Client>(`/clients/${enc(id)}`, body),
  setStatus: (id: string, status: ClientStatus) => http.post<Client>(`/clients/${enc(id)}/status`, { status }),
  remove: (id: string) => http.delete<void>(`/clients/${enc(id)}`),
  revealTin: (id: string) => http.post<{ value: string }>(`/clients/${enc(id)}/reveal-tin`),
  relationships: (id: string) => http.get<Relationship[]>(`/clients/${enc(id)}/relationships`),
  addRelationship: (id: string, body: Omit<Relationship, 'id'>) => http.post<Relationship>(`/clients/${enc(id)}/relationships`, body),
  removeRelationship: (id: string, relId: string) => http.delete<void>(`/clients/${enc(id)}/relationships/${enc(relId)}`),
  notes: (id: string) => http.get<ClientNote[]>(`/clients/${enc(id)}/notes`),
  addNote: (id: string, body: { body: string; pinned?: boolean }) => http.post<ClientNote>(`/clients/${enc(id)}/notes`, body),
  updateNote: (id: string, noteId: string, body: { body?: string; pinned?: boolean }) => http.put<ClientNote>(`/clients/${enc(id)}/notes/${enc(noteId)}`, body),
  removeNote: (id: string, noteId: string) => http.delete<void>(`/clients/${enc(id)}/notes/${enc(noteId)}`),
  timeline: (id: string, types?: string[]) => http.get<TimelineEntry[]>(`/clients/${enc(id)}/timeline`, q({ types: types?.length ? types.join(',') : undefined })),
  portalUsers: (id: string) => http.get<Page<PortalUser>>(`/clients/${enc(id)}/portal-users`),
  linkPortalUser: (id: string, body: { email: string; name: string }) => http.post<Client>(`/clients/${enc(id)}/portal-users`, body),
  unlinkPortalUser: (id: string, userId: string) => http.delete<Client>(`/clients/${enc(id)}/portal-users/${enc(userId)}`),
  conflictCheck: (id: string) => http.post<ConflictCheckResult>(`/clients/${enc(id)}/conflict-check`),
  conflictDecision: (id: string, body: { decision: 'CLEARED' | 'CONFLICT'; note?: string }) => http.post<ConflictCheckResult>(`/clients/${enc(id)}/conflict-check/decision`, body),
}

export const clientKeys = {
  all: ['clients'] as const,
  list: (p: ClientQuery) => ['clients', 'list', p] as const,
  one: (id: string) => ['clients', id] as const,
  sub: (id: string, what: string, extra?: unknown) => ['clients', id, what, extra ?? null] as const,
}

export const useClients = (p: ClientQuery, enabled = true) => useQuery({ queryKey: clientKeys.list(p), queryFn: () => clientsApi.list(p), placeholderData: keepPreviousData, enabled })
export const useClient = (id: string) => useQuery({ queryKey: clientKeys.one(id), queryFn: () => clientsApi.get(id), enabled: !!id, retry: false })
export const useRelationships = (id: string) => useQuery({ queryKey: clientKeys.sub(id, 'relationships'), queryFn: () => clientsApi.relationships(id) })
export const useClientNotes = (id: string) => useQuery({ queryKey: clientKeys.sub(id, 'notes'), queryFn: () => clientsApi.notes(id) })
export const useTimeline = (id: string, types: string[]) => useQuery({ queryKey: clientKeys.sub(id, 'timeline', types), queryFn: () => clientsApi.timeline(id, types), placeholderData: keepPreviousData })
export const useConflict = (id: string, enabled: boolean) => useQuery({ queryKey: clientKeys.sub(id, 'conflict'), queryFn: () => clientsApi.conflictCheck(id), enabled })

/** A client mutation that refreshes everything cached for clients (and the audit log). */
export function useClientMutation<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: clientKeys.all })
      void qc.invalidateQueries({ queryKey: ['audit'] })
    },
  })
}

export const usePortalUsers = (id: string | undefined) => useQuery({ queryKey: clientKeys.sub(id ?? '', 'portal-users'), queryFn: () => clientsApi.portalUsers(id!), enabled: !!id })
