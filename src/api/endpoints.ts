import { http, request, transportFor, type HttpMethod, type Query } from './http'
import * as A from './adapters'
import type * as Be from './adapters/backend'
import type { AiModelOption, AiSettings, AiSettingsUpdate, AiStatus, AiTestResult, AppInfo, AssistantCatalogEntry, AssistantChatRequest, AssistantChatResponse, Me, UserPreferences } from './types'

/**
 * Core endpoints (identity, preferences, AI). Each module has its own endpoints next to its screens
 * (src/features/<module>/api.ts); together they are the contract the Spring Boot controllers implement.
 *
 * When a call goes to the live backend, `call` runs the adapters from ./adapters on the request body and the
 * response. Mock calls (and mock fallback) return the frontend shapes directly.
 */
export async function call<F, B = F>(
  method: HttpMethod,
  path: string,
  opts: { body?: unknown; query?: Query; toBackend?: (x: never) => unknown; fromBackend?: (b: B) => F } = {},
): Promise<F> {
  const live = transportFor(method, path) === 'live'
  const body = live && opts.toBackend && opts.body !== undefined ? opts.toBackend(opts.body as never) : opts.body
  const res = await request<unknown>(method, path, { body, query: opts.query })
  return (live && opts.fromBackend ? opts.fromBackend(res as B) : res) as F
}

/** encodeURIComponent for path segments. */
export const enc = (v: string | number) => encodeURIComponent(String(v))

/** Query params from a typed filter object (undefined and empty values are dropped by http.ts). */
export const q = (o: object = {}) => o as Query

export const appApi = {
  /** Public: name, brand color, logo and whether the server has the AI module on. */
  info: () => http.get<AppInfo>('/app-info'),
}

export const meApi = {
  get: () => call<Me, Be.BeMe>('GET', '/me', { fromBackend: A.fromMe }),
  getPreferences: () => call<UserPreferences, Be.BeUserPreferences>('GET', '/me/preferences', { fromBackend: A.fromPreferences }),
  savePreferences: (body: UserPreferences) =>
    call<UserPreferences, Be.BeUserPreferences>('PUT', '/me/preferences', { body, toBackend: A.toPreferences, fromBackend: A.fromPreferences }),
}

/** AI is off in Phase 1; these stay so the seed's AI code compiles and can be switched on later. */
export const aiApi = {
  status: () => http.get<AiStatus>('/ai/status'),
  assistantCatalog: () => http.get<AssistantCatalogEntry[]>('/ai/assistant/catalog'),
  assistantChat: (body: AssistantChatRequest) => http.post<AssistantChatResponse>('/ai/assistant/chat', body),
}

export const aiSettingsApi = {
  get: () => http.get<AiSettings>('/settings/ai'),
  update: (body: AiSettingsUpdate) => http.put<AiSettings>('/settings/ai', body),
  setKey: (apiKey: string) => http.put<AiSettings>('/settings/ai/key', { apiKey }),
  deleteKey: () => http.delete<AiSettings>('/settings/ai/key'),
  test: (model?: string | null) => http.post<AiTestResult>('/settings/ai/test', model ? { model } : {}),
  models: () => http.get<AiModelOption[]>('/settings/ai/models'),
}

/**
 * Demo actions (src/config/availability.ts). Every route here is answered by the mock store in the browser, in
 * mock and live mode alike: none is in liveRoutes.ts, so none can change backend data.
 */
export const demoApi = {
  saveProfile: (body: { name: string; phone?: string }) => http.put<Me>('/me/profile', body),
}
