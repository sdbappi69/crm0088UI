import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { env } from '../config/env'
import { aiApi, aiSettingsApi, notesApi, settingsApi, type NoteQuery } from './endpoints'
import type { AiStatus, NoteInput, Role } from './types'

/** Query keys in one place, so mutations can invalidate the right caches. */
export const qk = {
  notes: (p: NoteQuery) => ['notes', p] as const,
  note: (id: string) => ['note', id] as const,
  settings: (name: string) => ['settings', name] as const,
  ai: ['ai'] as const,
  aiStatus: ['ai', 'status'] as const,
  aiSettings: ['ai', 'settings'] as const,
  aiModels: ['ai', 'models'] as const,
  aiCatalog: ['ai', 'catalog'] as const,
}

export const useNotes = (p: NoteQuery = {}) => useQuery({ queryKey: qk.notes(p), queryFn: () => notesApi.list(p), placeholderData: keepPreviousData })

export const useNote = (id?: string) => useQuery({ queryKey: qk.note(id ?? ''), queryFn: () => notesApi.get(id!), enabled: !!id })

/** Recent notes for the dashboard: refreshes quietly while it is open and the tab is visible. */
export const useRecentNotes = () =>
  useQuery({
    queryKey: qk.notes({ page: 0, size: 5 }),
    queryFn: () => notesApi.list({ page: 0, size: 5 }),
    placeholderData: keepPreviousData,
    refetchInterval: env.dashboardRefreshMs,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  })

/** AI status when VITE_AI_ENABLED is off: nothing is fetched and every AI surface stays hidden. */
const AI_OFF: AiStatus = {
  moduleEnabled: false,
  active: false,
  configured: false,
  enabled: false,
  mode: 'DISABLED',
  keySource: 'NONE',
  model: null,
  features: { noteSummary: false, assistant: false },
  canManage: false,
}

/**
 * Effective AI flags for this user. Fetched with /me at sign-in, refetched on window focus and every 5 minutes,
 * and invalidated after any Settings > AI change or a 503 ai-not-configured answer.
 */
export const aiStatusQuery = {
  queryKey: qk.aiStatus,
  queryFn: () => (env.aiEnabled ? aiApi.status() : Promise.resolve(AI_OFF)),
  staleTime: 5 * 60_000,
  refetchInterval: 5 * 60_000,
  refetchOnWindowFocus: true,
  retry: false,
} as const
export const useAiStatus = () => useQuery(aiStatusQuery)
export const useAiSettings = (enabled = true) => useQuery({ queryKey: qk.aiSettings, queryFn: aiSettingsApi.get, enabled: enabled && env.aiEnabled, retry: false })
export const useAiModels = (enabled: boolean) =>
  useQuery({ queryKey: qk.aiModels, queryFn: aiSettingsApi.models, enabled: enabled && env.aiEnabled, retry: false, staleTime: 10 * 60_000 })
export const useAssistantCatalog = (enabled = true) =>
  useQuery({ queryKey: qk.aiCatalog, queryFn: aiApi.assistantCatalog, enabled: enabled && env.aiEnabled, retry: false, staleTime: 10 * 60_000 })

export const useTeam = (enabled = true) => useQuery({ queryKey: qk.settings('team'), queryFn: settingsApi.team, enabled })
export const useRoles = () => useQuery({ queryKey: qk.settings('roles'), queryFn: settingsApi.roles, staleTime: 10 * 60_000 })
export const useAuditLog = () => useQuery({ queryKey: qk.settings('audit'), queryFn: settingsApi.auditLog })

/* ---------- Mutations ---------- */

export function useNoteMutations() {
  const qc = useQueryClient()
  const done = (id?: string) => {
    qc.invalidateQueries({ queryKey: ['notes'] })
    if (id) qc.invalidateQueries({ queryKey: qk.note(id) })
  }
  return {
    create: useMutation({ mutationFn: (body: NoteInput) => notesApi.create(body), onSuccess: (n) => done(n.id) }),
    update: useMutation({ mutationFn: ({ id, body }: { id: string; body: NoteInput }) => notesApi.update(id, body), onSuccess: (n) => done(n.id) }),
    remove: useMutation({
      mutationFn: (id: string) => notesApi.remove(id),
      onSuccess: (_, id) => {
        qc.removeQueries({ queryKey: qk.note(id) })
        done()
      },
    }),
  }
}

export function useTeamMutations() {
  const qc = useQueryClient()
  const done = () => {
    qc.invalidateQueries({ queryKey: qk.settings('team') })
    qc.invalidateQueries({ queryKey: qk.settings('audit') })
  }
  return {
    invite: useMutation({ mutationFn: settingsApi.invite, onSuccess: done }),
    changeRole: useMutation({ mutationFn: ({ id, role }: { id: string; role: Role }) => settingsApi.changeRole(id, role), onSuccess: done }),
    remove: useMutation({ mutationFn: (id: string) => settingsApi.removeMember(id), onSuccess: done }),
  }
}
