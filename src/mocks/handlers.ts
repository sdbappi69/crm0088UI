/**
 * Mock API. Each route below matches one function in src/api/endpoints.ts and follows the same rules as the
 * Spring Boot controller (permissions, validation, audit). With VITE_USE_MOCKS=false this file is not loaded,
 * except for routes the backend does not have (see src/api/liveRoutes.ts).
 */
import { ApiError, type HttpMethod, type Query } from '../api/http'
import { compileRoute, matchRoute, type CompiledRoute } from '../api/routes'
import type {
  AiFeatureKey,
  AiSettings,
  AiStatus,
  AppInfo,
  AssistantChatRequest,
  Me,
  Note,
  NoteInput,
  OnboardingRequest,
  Page,
  Permission,
  Role,
  RoleInfo,
  TeamMember,
  UserPreferences,
} from '../api/types'
import { brand } from '../config/brand'
import { env } from '../config/env'
import { normalizeTags } from '../api/adapters/notes'
import { currentSession, getAiSettings, getAudit, getNotes, getUser, putUser, recordAudit, saveAiSettings, saveNotes, updateUser, usersOf } from './server-state'
import { deniedReason, permissionsFor, ROLE_LABEL, ROLES } from './permissions'
import { writeDemo } from './demoStore'
import { catalogFor } from '../assistant/catalog'
import { localTurn } from '../assistant/local'

type Ctx = { params: Record<string, string>; query: Query; body: any } // eslint-disable-line @typescript-eslint/no-explicit-any
type Handler = (ctx: Ctx) => unknown
const routes: (CompiledRoute & { handler: Handler })[] = []

function route(method: HttpMethod, path: string, handler: Handler) {
  routes.push({ ...compileRoute(method, path), handler })
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Mock latency in the browser; none under unit tests. */
const LATENCY = typeof window !== 'undefined' && !import.meta.env.VITEST

export async function handleMockRequest<T>(method: HttpMethod, path: string, opts: { body?: unknown; query: Query }): Promise<T> {
  if (LATENCY) await sleep(120 + Math.random() * 260)
  for (const r of routes) {
    const params = matchRoute(r, method, path)
    if (!params) continue
    const result = await r.handler({ params, query: opts.query, body: opts.body })
    // Deep copy so screens never mutate the mock store by accident.
    return (result === undefined ? undefined : JSON.parse(JSON.stringify(result))) as T
  }
  throw new ApiError(404, `Mock route not found: ${method} ${path}`)
}

/* ---------- helpers ---------- */
const session = () => {
  const s = currentSession()
  if (!s) throw new ApiError(401, 'Not signed in', undefined, { title: 'Unauthorized', type: '/problems/unauthorized' })
  return s
}
const me = () => getUser(session()).me
const tenantId = () => {
  const t = me().tenant
  if (!t) throw new ApiError(409, 'Finish onboarding first.', undefined, { title: 'Conflict' })
  return t.id
}
const can = (p: Permission) => me().permissions.includes(p)
/** 403 like the backend (PermissionDeniedException), with the same plain-language reason. */
function requirePerm(p: Permission) {
  if (!can(p)) throw new ApiError(403, deniedReason(me().role, p), undefined, { title: 'Forbidden' })
}
/** 400 like Spring's validation errors: "field: message". */
function invalid(errors: string[]): never {
  throw new ApiError(400, 'Validation failed', undefined, { title: 'Validation failed', errors })
}
const audit = (action: string, entity: string, detail = '') => recordAudit(tenantId(), { actor: me().name, action, entity, detail })
const problem = (status: number, slug: string, title: string, detail: string) =>
  new ApiError(status, detail, { type: `/problems/${slug}`, title, status, detail }, { title, type: `/problems/${slug}` })

/* ---------- app info (public) ---------- */
route('GET', '/app-info', (): AppInfo => ({ name: brand.name, brandColor: brand.color, logoUrl: brand.logoUrl, aiEnabled: env.aiEnabled, authMode: 'dev' }))

/* ---------- me / onboarding / preferences ---------- */
route('GET', '/me', () => me())

route('POST', '/onboarding', ({ body }) => {
  const req = body as OnboardingRequest
  if (!req?.legalName?.trim()) invalid(['legalName: must not be blank'])
  const s = session()
  const next: Me = {
    ...getUser(s).me,
    tenant: {
      id: `t-${Date.now()}`,
      name: req.legalName.trim(),
      type: req.type,
      plan: 'FREE_TRIAL',
      trialEndsOn: new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10),
      createdAt: new Date().toISOString(),
    },
  }
  return updateUser(s, { me: next }).me
})

route('GET', '/me/preferences', () => getUser(session()).preferences)
route('PUT', '/me/preferences', ({ body }) => updateUser(session(), { preferences: body as UserPreferences }).preferences)

/* ---------- notes (NoteController) ---------- */
const MAX_PAGE_SIZE = 100

function validateNote(n: NoteInput) {
  const errors: string[] = []
  if (!n?.title?.trim()) errors.push('title: must not be blank')
  else if (n.title.length > 200) errors.push('title: size must be between 0 and 200')
  if ((n?.body ?? '').length > 20_000) errors.push('body: size must be between 0 and 20000')
  if ((n?.tags ?? []).length > 10) errors.push('tags: size must be between 0 and 10')
  if ((n?.tags ?? []).some((t) => t.length > 30)) errors.push('tags: each tag has at most 30 characters')
  if (errors.length) invalid(errors)
}

const findNote = (id: string) => {
  const n = getNotes(tenantId()).find((x) => x.id === id)
  if (!n) throw new ApiError(404, 'Note not found', undefined, { title: 'Not found' })
  return n
}

route('GET', '/notes', ({ query }): Page<Note> => {
  requirePerm('NOTES_VIEW')
  const q = String(query.q ?? '').trim().toLowerCase()
  const size = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(query.size ?? 20) || 20))
  const page = Math.max(0, Number(query.page ?? 0) || 0)
  const all = getNotes(tenantId())
    .filter((n) => !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q) || n.tags.some((t) => t.includes(q)))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  return { items: all.slice(page * size, page * size + size), total: all.length }
})

route('GET', '/notes/:id', ({ params }) => (requirePerm('NOTES_VIEW'), findNote(params.id)))

route('POST', '/notes', ({ body }) => {
  requirePerm('NOTES_EDIT')
  validateNote(body)
  const now = new Date().toISOString()
  const n: Note = {
    id: `n-${Date.now()}`,
    title: body.title.trim(),
    body: body.body ?? '',
    tags: normalizeTags(body.tags),
    createdByName: me().name,
    updatedByName: me().name,
    createdAt: now,
    updatedAt: now,
  }
  saveNotes(tenantId(), [...getNotes(tenantId()), n])
  audit('NOTE_CREATED', n.title)
  return n
})

route('PUT', '/notes/:id', ({ params, body }) => {
  requirePerm('NOTES_EDIT')
  validateNote(body)
  const cur = findNote(params.id)
  const n: Note = { ...cur, title: body.title.trim(), body: body.body ?? '', tags: normalizeTags(body.tags), updatedByName: me().name, updatedAt: new Date().toISOString() }
  saveNotes(tenantId(), getNotes(tenantId()).map((x) => (x.id === n.id ? n : x)))
  audit('NOTE_UPDATED', n.title)
  return n
})

route('DELETE', '/notes/:id', ({ params }) => {
  requirePerm('NOTES_EDIT')
  const cur = findNote(params.id)
  saveNotes(tenantId(), getNotes(tenantId()).filter((x) => x.id !== cur.id))
  audit('NOTE_DELETED', cur.title)
})

/* ---------- team and roles (TeamController) ---------- */
const toMember = (m: Me): TeamMember => ({ id: m.id, name: m.name, email: m.email, role: m.role, status: 'ACTIVE', mfa: false })

const findMember = (id: string) => {
  const m = usersOf(tenantId()).find((u) => u.id === id)
  if (!m) throw new ApiError(404, 'User not found', undefined, { title: 'Not found' })
  return m
}

/** Only an Owner may grant, change or remove the Owner role, and the last Owner stays. Same rules as TeamService. */
function checkOwnerRules(target: Me, nextRole: Role | null) {
  const actor = me()
  if (target.id === actor.id) throw new ApiError(422, nextRole ? 'You cannot change your own role.' : 'You cannot remove yourself.')
  const touchesOwner = target.role === 'OWNER' || nextRole === 'OWNER'
  if (touchesOwner && actor.role !== 'OWNER') throw new ApiError(403, 'Only an Owner can grant, change or remove the Owner role.', undefined, { title: 'Forbidden' })
  if (target.role === 'OWNER' && nextRole !== 'OWNER' && usersOf(tenantId()).filter((u) => u.role === 'OWNER').length <= 1) {
    throw new ApiError(422, 'The workspace needs at least one Owner.')
  }
}

route('GET', '/settings/team', () => {
  requirePerm('TEAM_MANAGE')
  return usersOf(tenantId())
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(toMember)
})

route('POST', '/settings/team/invite', ({ body }) => {
  requirePerm('TEAM_MANAGE')
  const email = String(body?.email ?? '').trim().toLowerCase()
  const name = String(body?.name ?? '').trim()
  const role = body?.role as Role
  const errors = [
    ...(!name ? ['name: must not be blank'] : []),
    ...(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? ['email: must be a well-formed email address'] : []),
    ...(!ROLES.includes(role) ? ['role: must not be null'] : []),
  ]
  if (errors.length) invalid(errors)
  if (role === 'OWNER' && me().role !== 'OWNER') throw new ApiError(403, 'Only an Owner can grant, change or remove the Owner role.', undefined, { title: 'Forbidden' })
  const existing = getUser({ email, name }).me
  if (existing.tenant && existing.tenant.id !== tenantId()) throw new ApiError(409, 'That email already belongs to another workspace.', undefined, { title: 'Conflict' })
  if (existing.tenant) throw new ApiError(409, 'That person is already on the team.', undefined, { title: 'Conflict' })
  const t = me().tenant
  const { permissions: _p, ...stored } = { ...existing, name, role, tenant: t } // eslint-disable-line @typescript-eslint/no-unused-vars
  putUser(email, stored)
  audit('USER_INVITED', email, `role=${role}`)
  return toMember({ ...stored, permissions: permissionsFor(role) })
})

route('PUT', '/settings/team/:id', ({ params, body }) => {
  requirePerm('TEAM_MANAGE')
  const target = findMember(params.id)
  const role = body?.role as Role
  if (!ROLES.includes(role)) invalid(['role: must not be null'])
  checkOwnerRules(target, role)
  const { permissions: _p, ...stored } = { ...target, role } // eslint-disable-line @typescript-eslint/no-unused-vars
  putUser(target.email, stored)
  audit('USER_ROLE_CHANGED', target.email, `${target.role} -> ${role}`)
  return toMember({ ...target, role })
})

route('DELETE', '/settings/team/:id', ({ params }) => {
  requirePerm('TEAM_MANAGE')
  const target = findMember(params.id)
  checkOwnerRules(target, null)
  putUser(target.email, null)
  audit('USER_REMOVED', target.email, `role=${target.role}`)
})

route('GET', '/settings/roles', (): RoleInfo[] => ROLES.map((role) => ({ role, label: ROLE_LABEL[role], permissions: permissionsFor(role) })))

route('GET', '/settings/audit-log', () => (requirePerm('AUDIT_VIEW'), getAudit(tenantId())))

/* ---------- AI (AiStatusController, AiSettingsController, AiGateway) ---------- */
const AI_FEATURE_PERMISSION: Record<AiFeatureKey, Permission> = {
  noteSummary: 'NOTES_VIEW',
  assistant: 'AI_USE',
}
const AI_FEATURE_LABEL: Record<AiFeatureKey, string> = { noteSummary: 'Note summaries', assistant: 'Assistant' }

const tenantKey = () => me().tenant?.id ?? 'no-tenant'
/** AI requests per tenant and day, for the daily limit (429 ai-limit). In memory. */
const aiUsage = new Map<string, number>()
const aiSettings = () => getAiSettings(tenantKey())
const todayKey = () => new Date().toISOString().slice(0, 10)

/** Same checks as AiGateway.requireAvailable: configured and on (503), then the feature (403), then the limit (429). */
function requireAi(feature: AiFeatureKey) {
  const s = aiSettings()
  if (!s.hasKey || !s.enabled) {
    throw problem(503, 'ai-not-configured', 'AI is not set up', can('AI_SETTINGS_MANAGE')
      ? 'AI is not set up. Open Settings > AI to add your OpenAI key, pick a model and turn AI on.'
      : 'AI is not set up for your workspace. Ask an Owner or Admin to set it up in Settings > AI.')
  }
  if (!s.features[feature]) {
    throw problem(403, 'ai-feature-off', 'AI feature is off', `The ${AI_FEATURE_LABEL[feature]} feature is turned off. An Owner or Admin can turn it on in Settings > AI.`)
  }
  const day = `${tenantKey()}:${todayKey()}`
  const used = aiUsage.get(day) ?? 0
  if (used >= s.dailyRequestLimit) {
    const err = problem(429, 'ai-limit', 'Daily AI limit reached', `Your workspace has reached today's AI limit of ${s.dailyRequestLimit} requests. It resets tomorrow.`)
    const tomorrow = new Date()
    tomorrow.setUTCHours(24, 0, 0, 0)
    Object.assign(err.details as object, { dailyRequestLimit: s.dailyRequestLimit, resetsAt: tomorrow.toISOString() })
    throw err
  }
  aiUsage.set(day, used + 1)
}

route('GET', '/ai/status', (): AiStatus => {
  const s = aiSettings()
  const on = s.hasKey && s.enabled
  const features = Object.fromEntries(
    (Object.keys(AI_FEATURE_PERMISSION) as AiFeatureKey[]).map((k) => [k, on && s.features[k] && can('AI_USE') && can(AI_FEATURE_PERMISSION[k])]),
  ) as unknown as AiStatus['features']
  return { moduleEnabled: true, active: on, configured: s.hasKey, enabled: s.enabled, mode: s.mode, keySource: s.hasKey ? 'TENANT' : 'NONE', model: s.model, features, canManage: can('AI_SETTINGS_MANAGE') }
})

route('GET', '/settings/ai', () => (requirePerm('AI_SETTINGS_MANAGE'), aiSettings()))

route('PUT', '/settings/ai', ({ body }) => {
  requirePerm('AI_SETTINGS_MANAGE')
  const s = aiSettings()
  const enabled = body.enabled ?? s.enabled
  const model = body.model !== undefined ? body.model || null : s.model
  const features = body.features ?? s.features
  const dailyRequestLimit = Math.min(2000, Math.max(1, Number(body.dailyRequestLimit ?? s.dailyRequestLimit)))
  if (enabled && !s.hasKey) throw problem(422, 'ai-settings', 'Cannot save', 'Add an OpenAI API key before turning AI on.')
  if (enabled && !model) throw problem(422, 'ai-settings', 'Cannot save', 'Choose a model before turning AI on.')
  audit('AI_SETTINGS_CHANGED', 'tenant_ai_settings')
  return saveAiSettings(tenantKey(), { ...s, enabled, model, features, dailyRequestLimit })
})

// The mock keeps only hasKey and the last 4 characters, like the backend view. The key itself is dropped here.
route('PUT', '/settings/ai/key', ({ body }) => {
  requirePerm('AI_SETTINGS_MANAGE')
  const key = String(body?.apiKey ?? '').trim()
  if (key.length < 20 || key.length > 300 || /\s/.test(key)) throw problem(422, 'ai-settings', 'Cannot save', 'That does not look like a valid API key.')
  if (!key.startsWith('sk-')) throw problem(422, 'ai-settings', 'Cannot save', 'OpenAI did not accept this key.')
  const cur = aiSettings()
  // Like the backend: a new key with no model chosen yet gets the first recommended model.
  const next: AiSettings = { ...cur, model: cur.model ?? cur.recommendedModels[0] ?? null, hasKey: true, apiKeyLast4: key.slice(-4), keyUpdatedAt: new Date().toISOString(), keyUpdatedByName: me().name }
  audit('AI_KEY_SET', 'tenant_ai_settings', `last4=${key.slice(-4)}`)
  return saveAiSettings(tenantKey(), next)
})

route('DELETE', '/settings/ai/key', () => {
  requirePerm('AI_SETTINGS_MANAGE')
  audit('AI_KEY_REMOVED', 'tenant_ai_settings')
  return saveAiSettings(tenantKey(), { ...aiSettings(), hasKey: false, apiKeyLast4: null, keyUpdatedAt: null, keyUpdatedByName: null, enabled: false })
})

// Tests the model in the body (selected in the form, saved or not), else the saved one, else the first recommended.
route('POST', '/settings/ai/test', ({ body }) => {
  requirePerm('AI_SETTINGS_MANAGE')
  const s = aiSettings()
  const model = (typeof body?.model === 'string' && body.model.trim()) || s.model || s.recommendedModels[0] || null
  if (!s.hasKey) throw problem(422, 'ai-settings', 'Cannot test', 'Add an API key before testing.')
  if (!model) throw problem(422, 'ai-settings', 'Cannot test', 'Choose a model before testing.')
  saveAiSettings(tenantKey(), { ...s, lastTestOk: true, lastTestAt: new Date().toISOString() })
  return { ok: true, model, latencyMs: 420 + Math.round(Math.random() * 300), message: 'OK' }
})

route('GET', '/settings/ai/models', () => {
  requirePerm('AI_SETTINGS_MANAGE')
  const s = aiSettings()
  if (!s.hasKey) throw problem(422, 'ai-settings', 'Cannot save', 'Add an API key to list available models.')
  return ['gpt-4.1', 'gpt-4.1-mini', 'gpt-4.1-nano', 'gpt-4o', 'gpt-4o-mini'].map((id) => ({ id, recommended: s.recommendedModels.includes(id) }))
})

/** Mock of POST /ai/notes/:id/summary: the first sentences of the note, no model. */
route('POST', '/ai/notes/:id/summary', ({ params }) => {
  requirePerm('NOTES_VIEW')
  requireAi('noteSummary')
  const n = findNote(params.id)
  const sentences = n.body.split(/(?<=[.!?])\s+/).filter(Boolean)
  return { summary: sentences.slice(0, 2).join(' ') || n.title }
})

const mockCatalog = () => {
  const m = me()
  return catalogFor({ role: m.role, permissions: m.permissions, tenantType: m.tenant?.type ?? null })
}

route('GET', '/ai/assistant/catalog', () => (requirePerm('AI_USE'), mockCatalog()))

/** Mock of POST /ai/assistant/chat: the local matcher plus the mock notes for titles. No model. */
route('POST', '/ai/assistant/chat', ({ body }) => {
  requirePerm('AI_USE')
  requireAi('assistant')
  const req = body as AssistantChatRequest
  if (!req?.messages?.length) throw new ApiError(400, 'Send at least one message.')
  if (req.messages.length > 12) throw new ApiError(400, 'Send at most 12 messages.')
  const last = [...req.messages].reverse().find((m) => m.role === 'user')?.content ?? ''
  const now = new Date()
  return localTurn(last, {
    catalog: mockCatalog(),
    context: { intent: req.context?.intent ?? null, params: req.context?.params ?? {} },
    lookups: {
      NOTE_ID: (text) => {
        const words = text.toLowerCase().split(/\s+/).filter(Boolean)
        return getNotes(tenantId())
          .filter((n) => words.every((w) => n.title.toLowerCase().includes(w)))
          .map((n) => ({ id: n.id, name: n.title }))
      },
    },
    currentQuarter: `${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}`,
  })
})

/* ---------- demo actions (src/config/availability.ts): mock store only, never the backend ---------- */
route('PUT', '/me/profile', ({ body }) => {
  const s = session()
  writeDemo((d) => ({ ...d, profiles: { ...(d.profiles ?? {}), [s.email]: { name: body.name, phone: body.phone } } }))
  const cur = getUser(s).me
  return updateUser(s, { me: { ...cur, name: String(body.name ?? cur.name) } }).me
})
