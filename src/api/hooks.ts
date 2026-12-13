import { useQuery } from '@tanstack/react-query'
import { env } from '../config/env'
import { aiApi, aiSettingsApi } from './endpoints'
import type { AiStatus } from './types'

/** Core query keys. Module keys live with each module (src/features/<module>/api.ts). */
export const qk = {
  ai: ['ai'] as const,
  aiStatus: ['ai', 'status'] as const,
  aiSettings: ['ai', 'settings'] as const,
  aiModels: ['ai', 'models'] as const,
  aiCatalog: ['ai', 'catalog'] as const,
}

/** AI status when VITE_AI_ENABLED is off: nothing is fetched and every AI surface stays hidden. */
const AI_OFF: AiStatus = {
  moduleEnabled: false,
  active: false,
  configured: false,
  enabled: false,
  mode: 'DISABLED',
  keySource: 'NONE',
  model: null,
  features: { assistant: false },
  canManage: false,
}

/** Effective AI flags for this user. Phase 1: the backend reports the module off, so AI stays hidden. */
export const aiStatusQuery = {
  queryKey: qk.aiStatus,
  queryFn: () => (env.aiEnabled ? aiApi.status().catch(() => AI_OFF) : Promise.resolve(AI_OFF)),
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
