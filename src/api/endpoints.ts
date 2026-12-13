import { http, request, transportFor, type HttpMethod, type Query } from './http'
import * as A from './adapters'
import type * as Be from './adapters/backend'
import type {
  AiModelOption,
  AiSettings,
  AiSettingsUpdate,
  AiStatus,
  AiTestResult,
  AppInfo,
  AssistantCatalogEntry,
  AssistantChatRequest,
  AssistantChatResponse,
  AuditEvent,
  Me,
  Note,
  NoteInput,
  NoteSummary,
  OnboardingRequest,
  Page,
  Role,
  RoleInfo,
  TeamMember,
  UserPreferences,
} from './types'

/**
 * One function per backend endpoint. This file is the API contract the Spring Boot controllers implement.
 *
 * When a call goes to the live backend, `call` runs the adapters from ./adapters on the request body
 * and the response. Mock calls (and mock fallback) return the frontend shapes directly.
 */
async function call<F, B = F>(
  method: HttpMethod,
  path: string,
  opts: { body?: unknown; query?: Query; toBackend?: (x: never) => unknown; fromBackend?: (b: B) => F } = {},
): Promise<F> {
  const live = transportFor(method, path) === 'live'
  const body = live && opts.toBackend && opts.body !== undefined ? opts.toBackend(opts.body as never) : opts.body
  const res = await request<unknown>(method, path, { body, query: opts.query })
  return (live && opts.fromBackend ? opts.fromBackend(res as B) : res) as F
}

const page = <B, F>(fn: (b: B) => F) => (p: Be.N<Page<B>> | Page<B>) => ({ items: (p?.items ?? []).map(fn), total: p?.total ?? 0 })

export const appApi = {
  /** Public: name, brand color, logo and whether the server has the AI module on. */
  info: () => http.get<AppInfo>('/app-info'),
}

export const meApi = {
  get: () => call<Me, Be.BeMe>('GET', '/me', { fromBackend: A.fromMe }),
  onboard: (body: OnboardingRequest) => call<Me, Be.BeMe>('POST', '/onboarding', { body, toBackend: A.toOnboardingRequest, fromBackend: A.fromMe }),
  getPreferences: () => call<UserPreferences, Be.BeUserPreferences>('GET', '/me/preferences', { fromBackend: A.fromPreferences }),
  savePreferences: (body: UserPreferences) =>
    call<UserPreferences, Be.BeUserPreferences>('PUT', '/me/preferences', { body, toBackend: A.toPreferences, fromBackend: A.fromPreferences }),
}

export interface NoteQuery {
  q?: string
  /** Zero-based, like Spring's Pageable. */
  page?: number
  size?: number
}

/** The Notes demo module (NoteController). Copy this block when you add a module. */
export const notesApi = {
  list: (params: NoteQuery = {}) => call<Page<Note>, Page<Be.BeNote>>('GET', '/notes', { query: { ...params }, fromBackend: page(A.fromNote) }),
  get: (id: string) => call<Note, Be.BeNote>('GET', `/notes/${encodeURIComponent(id)}`, { fromBackend: A.fromNote }),
  create: (body: NoteInput) => call<Note, Be.BeNote>('POST', '/notes', { body, toBackend: A.toNoteRequest, fromBackend: A.fromNote }),
  update: (id: string, body: NoteInput) =>
    call<Note, Be.BeNote>('PUT', `/notes/${encodeURIComponent(id)}`, { body, toBackend: A.toNoteRequest, fromBackend: A.fromNote }),
  remove: (id: string) => http.delete<void>(`/notes/${encodeURIComponent(id)}`),
}

export const aiApi = {
  /** Per-user effective AI flags. Works for every signed-in user. */
  status: () => http.get<AiStatus>('/ai/status'),
  summarizeNote: (id: string) => http.post<NoteSummary>(`/ai/notes/${encodeURIComponent(id)}/summary`),
  /** Intent catalog with per-user permitted flags. */
  assistantCatalog: () => http.get<AssistantCatalogEntry[]>('/ai/assistant/catalog'),
  assistantChat: (body: AssistantChatRequest) => http.post<AssistantChatResponse>('/ai/assistant/chat', body),
}

/** Settings > AI (AI_SETTINGS_MANAGE). The API key is sent once with setKey and never comes back. */
export const aiSettingsApi = {
  get: () => http.get<AiSettings>('/settings/ai'),
  update: (body: AiSettingsUpdate) => http.put<AiSettings>('/settings/ai', body),
  setKey: (apiKey: string) => http.put<AiSettings>('/settings/ai/key', { apiKey }),
  deleteKey: () => http.delete<AiSettings>('/settings/ai/key'),
  /** Tests the given model (the one selected in the form, saved or not); the backend falls back to the saved one. */
  test: (model?: string | null) => http.post<AiTestResult>('/settings/ai/test', model ? { model } : {}),
  models: () => http.get<AiModelOption[]>('/settings/ai/models'),
}

export const settingsApi = {
  team: () => http.get<TeamMember[]>('/settings/team'),
  invite: (body: { name: string; email: string; role: Role }) => http.post<TeamMember>('/settings/team/invite', body),
  changeRole: (id: string, role: Role) => http.put<TeamMember>(`/settings/team/${encodeURIComponent(id)}`, { role }),
  removeMember: (id: string) => http.delete<void>(`/settings/team/${encodeURIComponent(id)}`),
  roles: () => http.get<RoleInfo[]>('/settings/roles'),
  auditLog: () => http.get<AuditEvent[]>('/settings/audit-log'),
}

/**
 * Demo actions (src/config/availability.ts). Every route here is answered by the mock store in the browser, in
 * mock and live mode alike: none is in liveRoutes.ts, so none can change backend data.
 */
export const demoApi = {
  saveProfile: (body: { name: string; phone?: string }) => http.put<Me>('/me/profile', body),
}
