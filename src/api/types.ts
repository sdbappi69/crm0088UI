/**
 * API contract (DTOs). These mirror the Spring Boot request and response bodies (../tax0088API).
 * Keep field names identical on the backend so switching from mocks to the real API needs no UI changes.
 */

export type ISODate = string // yyyy-MM-dd
export type ISODateTime = string

export type ThemeMode = 'light' | 'dark' | 'system'
export type TenantType = 'FIRM' | 'BUSINESS'
/** Seniority order, most senior first. Same names as AppUser.Role on the backend. */
export type Role = 'OWNER' | 'ADMIN' | 'MANAGER' | 'VIEWER'

/** Same names as the backend enum com.tax0088.security.Permission. */
export type Permission =
  | 'DASHBOARD_VIEW'
  | 'NOTES_VIEW'
  | 'NOTES_EDIT'
  | 'SETTINGS_VIEW'
  | 'SETTINGS_EDIT'
  | 'TEAM_MANAGE'
  | 'AUDIT_VIEW'
  | 'BILLING_MANAGE'
  | 'AI_USE'
  | 'AI_SETTINGS_MANAGE'

export interface Page<T> {
  items: T[]
  total: number
}

/* ---------- Identity / tenancy ---------- */

export interface Me {
  id: string
  name: string
  email: string
  role: Role
  tenant: Tenant | null // null = signed up but onboarding not finished
  /** What this user may do (GET /me). The UI hides or disables everything else; the backend enforces it. */
  permissions: Permission[]
}

export interface Tenant {
  id: string
  name: string
  type: TenantType
  plan: 'FREE_TRIAL' | (string & {})
  trialEndsOn?: ISODate
  createdAt: ISODateTime
}

export interface OnboardingRequest {
  type: TenantType
  legalName: string
  phone?: string
}

export interface UserPreferences {
  themeMode: ThemeMode
  compact: boolean
  sidebarCollapsed: boolean
  dateFormat: 'MM/DD/YYYY' | 'YYYY-MM-DD' | 'MMM D, YYYY'
}

/* ---------- Notes (the demo module, /notes) ---------- */

export interface Note {
  id: string
  title: string
  body: string
  tags: string[]
  createdByName: string
  updatedByName: string
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

export interface NoteInput {
  title: string
  body?: string
  tags?: string[]
}

/* ---------- App (GET /app-info, public) ---------- */

export interface AppInfo {
  name: string
  brandColor: string
  logoUrl: string
  aiEnabled: boolean
  authMode: 'dev' | 'entra' | (string & {})
}

/* ---------- Settings ---------- */

export interface RoleInfo {
  role: Role
  label: string
  permissions: Permission[]
}

export interface TeamMember {
  id: string
  name: string
  email: string
  role: Role
  status: 'ACTIVE' | 'INVITED' | 'DISABLED'
  lastActive?: ISODateTime
  mfa: boolean
}

export interface AuditEvent {
  id: string
  at: ISODateTime
  actor: string
  action: string
  entity: string
  detail: string
  ip: string
}

/* ---------- AI (GET /ai/status, /settings/ai) ---------- */

export type AiServerMode = 'OPENAI_TENANT_KEY' | 'OLLAMA_SERVER' | (string & {})
export type AiKeySource = 'TENANT' | 'PLATFORM' | 'OLLAMA' | 'NONE'

/** One flag per backend AiFeature. Add a key here when you add an AI feature. */
export interface AiFeatures {
  noteSummary: boolean
  assistant: boolean
}
export type AiFeatureKey = keyof AiFeatures

/** Per-user effective flags: a feature is on only if the workspace turned it on and the user may use it. */
export interface AiStatus {
  /** false when the server runs with app.ai.enabled=false: every AI surface is hidden, including Settings > AI. */
  moduleEnabled: boolean
  /** AI runs for this workspace (a usable key or server model, and AI switched on). Nothing AI is shown otherwise. */
  active: boolean
  configured: boolean
  enabled: boolean
  mode: AiServerMode
  keySource: AiKeySource
  model: string | null
  features: AiFeatures
  canManage: boolean
}

/** Settings > AI. The key itself is never returned; only whether one is saved and its last 4 characters. */
export interface AiSettings {
  enabled: boolean
  model: string | null
  visionModel: string | null
  features: AiFeatures
  dailyRequestLimit: number
  hasKey: boolean
  apiKeyLast4: string | null
  keyUpdatedAt: ISODateTime | null
  keyUpdatedByName: string | null
  lastTestOk: boolean | null
  lastTestAt: ISODateTime | null
  mode: AiServerMode
  recommendedModels: string[]
}

export interface AiSettingsUpdate {
  enabled?: boolean
  model?: string | null
  visionModel?: string | null
  features?: AiFeatures
  dailyRequestLimit?: number
}

export interface NoteSummary {
  summary: string
}

export interface AiTestResult {
  ok: boolean
  model: string
  latencyMs: number
  message: string
}

export interface AiModelOption {
  id: string
  recommended: boolean
}

/* ---------- AI assistant (/ai/assistant) ---------- */

/** Same names as the backend ParamType. */
export type AssistantParamType = 'NOTE_ID' | 'YEAR' | 'QUARTER' | 'ENUM' | 'TEXT'
export type AssistantParams = Record<string, string | number>

export interface AssistantCatalogEntry {
  id: string
  title: string
  description: string
  examples: string[]
  permitted: boolean
  available: boolean
  deniedReason: string | null
  params: { name: string; type: AssistantParamType; required: boolean; values: string[] | null }[]
  followUps: string[]
  /** null when not permitted. */
  guide: string[] | null
  highlights: string[] | null
}

export interface AssistantChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface AssistantChatRequest {
  messages: AssistantChatMessage[]
  /** Where the user is. Ids and enum values only: never page content, names or form values. */
  context: { route: string; intent: string | null; params: AssistantParams }
}

export interface AssistantAction {
  type: 'NAVIGATE' | 'HIGHLIGHT' | 'SET_THEME'
  intent?: string | null
  params?: AssistantParams | null
  targets?: string[] | null
  mode?: 'LIGHT' | 'DARK' | 'SYSTEM' | null
}

export interface AssistantSuggestion {
  label: string
  kind: 'INTENT' | 'MESSAGE'
  intent?: string | null
  params?: AssistantParams | null
}

export interface AssistantChatResponse {
  reply: string
  actions: AssistantAction[]
  steps: string[]
  suggestions: AssistantSuggestion[]
  denied: { intent: string; title: string; reason: string } | null
}
