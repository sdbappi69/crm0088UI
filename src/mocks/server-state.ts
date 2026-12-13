/**
 * Things a real backend stores per user and tenant (Mongo collections: users, tenants, notes, audit events).
 * The mock keeps them in localStorage so they survive a page refresh during the demo.
 */
import type { AiSettings, AuditEvent, Me, Note, Tenant, UserPreferences } from '../api/types'
import { DEMO_ROLE_USERS, DEMO_TENANT_NAME, DEMO_USER, SEED_NOTES } from './seed'
import { permissionsFor } from './permissions'
import { MOCK_SCHEMA_VERSION } from './version'

const KEY = 'tax0088.mock.server'

export interface MockSession {
  email: string
  name: string
}

/** Stored user record. permissions are computed from the role on every read, like the backend. */
type StoredMe = Omit<Me, 'permissions'>

interface ServerState {
  version: number
  users: Record<string, { me: StoredMe; preferences: UserPreferences }>
  /** Settings > AI per tenant. Only hasKey and the last 4 characters are kept, never the key. */
  ai?: Record<string, AiSettings>
  /** Notes per tenant id. */
  notes: Record<string, Note[]>
  /** Newest first, per tenant id. */
  audit: Record<string, AuditEvent[]>
}

export const defaultPreferences: UserPreferences = {
  themeMode: 'system',
  compact: false,
  sidebarCollapsed: false,
  dateFormat: 'MM/DD/YYYY',
}

/** The demo workspace every demo user belongs to. */
export const demoTenant: Tenant = {
  id: 't-demo',
  name: DEMO_TENANT_NAME,
  type: 'BUSINESS',
  plan: 'FREE_TRIAL',
  trialEndsOn: '2027-03-31',
  createdAt: '2026-11-01T14:00:00.000Z',
}

function load(): ServerState {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed?.version === MOCK_SCHEMA_VERSION) return parsed
    }
  } catch {
    /* ignore */
  }
  return {
    version: MOCK_SCHEMA_VERSION,
    users: {
      [DEMO_USER.email]: {
        me: { id: 'u-demo', name: DEMO_USER.name, email: DEMO_USER.email, role: 'OWNER', tenant: demoTenant },
        preferences: defaultPreferences,
      },
      ...Object.fromEntries(
        DEMO_ROLE_USERS.map((u, i) => [
          u.email,
          { me: { id: `u-demo-${i + 1}`, name: u.name, email: u.email, role: u.role, tenant: demoTenant }, preferences: defaultPreferences },
        ]),
      ),
    },
    notes: { [demoTenant.id]: SEED_NOTES },
    audit: {},
  }
}

function save(s: ServerState) {
  localStorage.setItem(KEY, JSON.stringify({ ...s, version: MOCK_SCHEMA_VERSION }))
}

/** Same key as src/auth/adapters/mockAuth.ts. */
const SESSION_KEY = 'tax0088.session'

export function currentSession(): MockSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed?.v === MOCK_SCHEMA_VERSION ? { email: parsed.email, name: parsed.name } : null
  } catch {
    return null
  }
}

const withPermissions = (u: { me: StoredMe; preferences: UserPreferences }) => ({
  ...u,
  me: { ...u.me, permissions: permissionsFor(u.me.role) } as Me,
})

export function getUser(session: MockSession) {
  const s = load()
  if (!s.users[session.email]) {
    s.users[session.email] = {
      me: { id: `u-${Date.now()}`, name: session.name, email: session.email, role: 'OWNER', tenant: null },
      preferences: defaultPreferences,
    }
    save(s)
  }
  return withPermissions(s.users[session.email])
}

export function updateUser(session: MockSession, patch: Partial<{ me: StoredMe; preferences: UserPreferences }>) {
  const s = load()
  const current = s.users[session.email] ?? getUser(session)
  let me = current.me
  if (patch.me) {
    const { permissions: _computed, ...stored } = patch.me as Me // eslint-disable-line @typescript-eslint/no-unused-vars
    me = stored
  }
  s.users[session.email] = { ...current, ...patch, me }
  save(s)
  return withPermissions(s.users[session.email])
}

/** Default Settings > AI for a mock tenant: a demo key saved and AI on, so the demo shows the AI features. */
export function defaultAiSettings(): AiSettings {
  return {
    enabled: true,
    model: 'gpt-4.1-mini',
    visionModel: null,
    features: { noteSummary: true, assistant: true },
    dailyRequestLimit: 300,
    hasKey: true,
    apiKeyLast4: 'demo',
    keyUpdatedAt: '2026-11-01T14:00:00.000Z',
    keyUpdatedByName: DEMO_USER.name,
    lastTestOk: true,
    lastTestAt: '2026-11-01T14:01:00.000Z',
    mode: 'OPENAI_TENANT_KEY',
    recommendedModels: ['gpt-4.1-mini', 'gpt-4o-mini'],
  }
}

/** A workspace that has never set up AI: no key, no model, AI off (the backend's TenantAiSettings.defaults). */
export function notSetUpAiSettings(): AiSettings {
  return { ...defaultAiSettings(), enabled: false, model: null, hasKey: false, apiKeyLast4: null, keyUpdatedAt: null, keyUpdatedByName: null, lastTestOk: null, lastTestAt: null }
}

/** The demo workspace starts with a demo key so the demo shows AI; workspaces created by sign-up start without. */
export function getAiSettings(tenantId: string): AiSettings {
  const saved = load().ai?.[tenantId]
  if (saved) return saved
  return tenantId === demoTenant.id ? defaultAiSettings() : notSetUpAiSettings()
}

export function saveAiSettings(tenantId: string, next: AiSettings): AiSettings {
  const s = load()
  s.ai = { ...(s.ai ?? {}), [tenantId]: next }
  save(s)
  return next
}

export function getNotes(tenantId: string): Note[] {
  return load().notes[tenantId] ?? []
}

export function saveNotes(tenantId: string, notes: Note[]) {
  const s = load()
  s.notes = { ...s.notes, [tenantId]: notes }
  save(s)
}

export function getAudit(tenantId: string): AuditEvent[] {
  return load().audit[tenantId] ?? []
}

/** Appends an audit event, like AuditService.record on the backend. Keeps the newest 200. */
export function recordAudit(tenantId: string, e: Omit<AuditEvent, 'id' | 'at' | 'ip'>) {
  const s = load()
  const list = [{ ...e, id: `ae-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: new Date().toISOString(), ip: '' }, ...(s.audit[tenantId] ?? [])]
  s.audit = { ...s.audit, [tenantId]: list.slice(0, 200) }
  save(s)
}

/** Every stored user of a tenant, with permissions (Settings > Users & roles). */
export function usersOf(tenantId: string) {
  return Object.values(load().users)
    .filter((u) => u.me.tenant?.id === tenantId)
    .map((u) => withPermissions(u).me)
}

/** Adds, changes or removes a user record by email (team management). */
export function putUser(email: string, me: StoredMe | null) {
  const s = load()
  if (me) s.users[email] = { me, preferences: s.users[email]?.preferences ?? defaultPreferences }
  else delete s.users[email]
  save(s)
}

export function resetMockServer() {
  localStorage.removeItem(KEY)
}
