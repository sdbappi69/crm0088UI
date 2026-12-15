import { NOTIFICATION_LABEL } from '../features/notifications/labels'
/**
 * Mock server core: routing, the signed-in user, permission checks, client scoping (R1.3), audit and
 * notifications. Each module's handlers (src/mocks/handlers/*) use these helpers and follow the backend rules:
 * tenant from the user (never the body), CLIENT users only on /portal, 404 (not 403) for records outside the
 * user's firm or client scope, and ProblemDetail-like errors.
 */
import { ApiError, type HttpMethod, type Query } from '../api/http'
import { compileRoute, matchRoute, type CompiledRoute } from '../api/routes'
import type { NotificationType, Permission, Terminology } from '../api/types'
import { db, newId, nowIso, persist, ready, type ClientRec, type FirmRec, type UserRec } from './db'
import { deniedReason } from './permissions'
import { MOCK_SCHEMA_VERSION } from './version'
import { termsFor } from '../features/terms/presets'
import { key } from '../config/storageKeys'

/* ---------- errors (Spring ProblemDetail) ---------- */

export function problem(status: number, slug: string, title: string, detail: string, extra: Record<string, unknown> = {}, errors: string[] = []): ApiError {
  return new ApiError(status, detail, { type: `/problems/${slug}`, title, status, detail, ...extra }, { title, type: `/problems/${slug}`, errors })
}
export const notFound = (what = 'Record'): never => {
  throw problem(404, 'not-found', 'Not found', `${what} not found.`)
}
export const invalid = (errors: string[]): never => {
  throw problem(400, 'validation', 'Validation failed', 'Validation failed', {}, errors)
}
export const conflict = (detail: string, errors: string[] = [], extra: Record<string, unknown> = {}): never => {
  throw problem(409, 'conflict', 'Conflict', detail, extra, errors)
}
export const rule = (detail: string): never => {
  throw problem(422, 'rule', 'This change is not allowed', detail)
}
export const forbidden = (detail: string, slug = 'forbidden'): never => {
  throw problem(403, slug, 'Forbidden', detail)
}

/* ---------- routing ---------- */

export type Ctx = { params: Record<string, string>; query: Query; body: any } // eslint-disable-line @typescript-eslint/no-explicit-any
type Handler = (ctx: Ctx) => unknown
/** Who may call a route. Derived from the path unless given. */
export type Access = 'public' | 'any' | 'staff' | 'client' | 'platform'

const routes: (CompiledRoute & { handler: Handler; access: Access })[] = []

function accessFor(path: string): Access {
  if (path === '/app-info' || path.startsWith('/public/')) return 'public'
  if (path.startsWith('/portal/')) return 'client'
  if (path.startsWith('/platform/')) return 'platform'
  if (path === '/me' || path.startsWith('/me/') || path.startsWith('/notifications') || path.startsWith('/ai/status')) return 'any'
  return 'staff'
}

export function route(method: HttpMethod, path: string, handler: Handler, access?: Access) {
  routes.push({ ...compileRoute(method, path), handler, access: access ?? accessFor(path) })
}

/** A file answer. The router passes it through without the JSON deep copy. */
export class BinaryResult {
  blob: Blob
  fileName: string
  contentType: string
  constructor(blob: Blob, fileName: string, contentType: string) {
    this.blob = blob
    this.fileName = fileName
    this.contentType = contentType
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const LATENCY = typeof window !== 'undefined' && !import.meta.env.VITEST

/** One request at a time, like a single-threaded server: keeps read-modify-write handlers consistent. */
let queue: Promise<unknown> = Promise.resolve()

export function handle<T>(method: HttpMethod, path: string, opts: { body?: unknown; query: Query }): Promise<T> {
  const run = queue.then(() => dispatch<T>(method, path, opts))
  queue = run.catch(() => undefined)
  return run
}

async function dispatch<T>(method: HttpMethod, path: string, opts: { body?: unknown; query: Query }): Promise<T> {
  if (LATENCY) await sleep(40 + Math.random() * 120)
  await ready()
  for (const r of routes) {
    const params = matchRoute(r, method, path)
    if (!params) continue
    guard(r.access)
    const result = await r.handler({ params, query: opts.query, body: opts.body })
    if (method !== 'GET') await persist()
    if (result instanceof BinaryResult) return result as T
    return (result === undefined ? undefined : JSON.parse(JSON.stringify(result))) as T
  }
  throw new ApiError(404, `Mock route not found: ${method} ${path}`)
}

/* ---------- the signed-in user ---------- */

const SESSION_KEY = key('session')

export function sessionEmail(): string | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed?.v === MOCK_SCHEMA_VERSION ? String(parsed.email).toLowerCase() : null
  } catch {
    return null
  }
}

/** The calling user, or 401. Unknown emails get 403 (no self sign-up in Phase 1). */
export function user(): UserRec {
  const email = sessionEmail()
  if (!email) throw problem(401, 'unauthorized', 'Unauthorized', 'Not signed in.')
  const u = db().users.find((x) => x.email === email)
  if (!u) throw problem(403, 'no-account', 'No account', 'There is no account for this email. Ask your firm to invite you.')
  return u
}

function guard(access: Access) {
  if (access === 'public') return
  const u = user()
  if (u.status !== 'ACTIVE') {
    const why = { INVITED: 'Your invitation has not been accepted yet.', DEACTIVATED: 'Your account is deactivated.', SUSPENDED: 'Your account is suspended.' }[u.status as 'INVITED']
    throw problem(403, 'account-inactive', 'Account not active', `${why} Contact your firm administrator.`)
  }
  u.lastActiveAt = nowIso()
  if (access === 'any') return
  if (access === 'client' && u.kind !== 'CLIENT') forbidden('The client portal is for client accounts only.', 'portal-only')
  if (access === 'platform' && u.kind !== 'PLATFORM') forbidden('Platform administration only.')
  if (access === 'staff') {
    if (u.kind === 'CLIENT') forbidden('Client accounts can only use the client portal.', 'staff-only')
    if (u.kind === 'PLATFORM' && !activeSupport(u)) forbidden('Platform administrators can enter a firm only during an active support grant.', 'support-required')
  }
}

/** A platform user's support session, while the firm's grant is still active. */
export function activeSupport(u: UserRec): { firmId: string; expiresAt: string } | null {
  if (u.kind !== 'PLATFORM' || !u.support) return null
  const now = Date.now()
  const grant = db().supportGrants.find((g) => g.firmId === u.support!.firmId && Date.parse(g.expiresAt) > now)
  if (!grant || Date.parse(u.support.expiresAt) <= now) return null
  return u.support
}

/** The firm the calling user works in (staff, client, or platform during a support session). */
export function firmId(): string {
  const u = user()
  const id = u.kind === 'PLATFORM' ? activeSupport(u)?.firmId : u.firmId
  if (!id) forbidden('Your account is not linked to a firm.')
  return id!
}

export function firm(): FirmRec {
  const id = firmId()
  return db().firms.find((f) => f.id === id) ?? notFound('Firm')
}

export const terms = (f: FirmRec = firm()): Terminology => termsFor(f.industry, f.terminologyOverrides)

/** Support sessions act with office-administrator rights minus exports, roles and grants (every call audited). */
const SUPPORT_PERMISSIONS: Permission[] = [
  'CLIENTS_VIEW', 'CLIENTS_VIEW_ALL', 'DOCS_VIEW', 'DOCS_VIEW_INTERNAL', 'ENGAGEMENTS_VIEW', 'TASKS_VIEW', 'DASHBOARD_ADMIN',
  'USERS_MANAGE', 'SETTINGS_MANAGE', 'AUDIT_VIEW', 'WORKFLOW_TEMPLATES_MANAGE', 'MESSAGE_TEMPLATES_MANAGE',
]

/** Union of the user's roles (R1.5), sorted like GET /me. */
export function permissionsOf(u: UserRec): Permission[] {
  if (u.kind === 'PLATFORM') return activeSupport(u) ? [...SUPPORT_PERMISSIONS].sort() : []
  const roles = db().roles.filter((r) => r.firmId === u.firmId && u.roleIds.includes(r.id))
  return [...new Set(roles.flatMap((r) => r.permissions))].sort()
}

export function roleNamesOf(u: UserRec): string[] {
  return db()
    .roles.filter((r) => r.firmId === u.firmId && u.roleIds.includes(r.id))
    .map((r) => r.name)
}

export const can = (p: Permission) => permissionsOf(user()).includes(p)

export function requirePerm(...ps: Permission[]) {
  const u = user()
  const held = permissionsOf(u)
  const missing = ps.find((p) => !held.includes(p))
  if (missing) forbidden(deniedReason(roleNamesOf(u), missing))
}

/** Any of the permissions. */
export function requireAny(...ps: Permission[]) {
  const u = user()
  const held = permissionsOf(u)
  if (!ps.some((p) => held.includes(p))) forbidden(deniedReason(roleNamesOf(u), ps[0]))
}

/* ---------- client scoping (R1.3) ---------- */

/**
 * A staff user without CLIENTS_VIEW_ALL sees only clients they are assigned to, or that have an engagement or task
 * assigned to them or one of their roles.
 */
export function canAccessClient(u: UserRec, c: ClientRec): boolean {
  if (c.firmId !== (u.kind === 'PLATFORM' ? activeSupport(u)?.firmId : u.firmId)) return false
  const held = permissionsOf(u)
  if (!held.includes('CLIENTS_VIEW')) return false
  if (held.includes('CLIENTS_VIEW_ALL')) return true
  if (c.assignedUserIds.includes(u.id)) return true
  const d = db()
  const mine = (x: { assigneeUserId: string | null; assigneeRoleId: string | null }) => x.assigneeUserId === u.id || (!!x.assigneeRoleId && u.roleIds.includes(x.assigneeRoleId))
  return d.engagements.some((e) => e.clientId === c.id && (mine(e) || e.ownerUserId === u.id)) || d.tasks.some((t) => t.clientId === c.id && mine(t))
}

export function accessibleClients(): ClientRec[] {
  const u = user()
  const fid = firmId()
  return db().clients.filter((c) => c.firmId === fid && canAccessClient(u, c))
}

/** A client in the caller's scope, or 404 (never 403, so ids do not leak). */
export function scopedClient(id: string | null | undefined): ClientRec {
  const c = id ? db().clients.find((x) => x.id === id) : undefined
  if (!c || !canAccessClient(user(), c)) return notFound('Client')
  return c
}

export const accessibleClientIds = () => new Set(accessibleClients().map((c) => c.id))

/* ---------- audit and notifications ---------- */

export function audit(action: string, entity: string, opts: { entityId?: string | null; clientId?: string | null; documentId?: string | null; detail?: string; firmId?: string } = {}) {
  const u = (() => {
    try {
      return user()
    } catch {
      return null
    }
  })()
  const fid = opts.firmId ?? (u ? (u.kind === 'PLATFORM' ? activeSupport(u)?.firmId : u.firmId) : null)
  if (!fid) return
  const support = u?.kind === 'PLATFORM' ? ' (platform support session)' : ''
  db().audit.unshift({
    id: newId('ae'),
    firmId: fid,
    at: nowIso(),
    actorId: u?.id ?? null,
    actorName: u ? `${u.name}${support}` : 'System',
    action,
    entity,
    entityId: opts.entityId ?? null,
    clientId: opts.clientId ?? null,
    documentId: opts.documentId ?? null,
    detail: opts.detail ?? '',
    ip: '127.0.0.1',
  })
  if (db().audit.length > 3000) db().audit.length = 3000
}

export const notificationLabel = (t: NotificationType) => NOTIFICATION_LABEL[t]

/**
 * In-app notification and outbox email per the user's preferences (R13.3). The email says only what happened,
 * the firm name and a link (R13.5): never client names, amounts, TINs, file names or message text.
 */
export function notify(userIds: (string | null | undefined)[], type: NotificationType, n: { title: string; body?: string; link?: string | null }, opts: { firmId?: string } = {}) {
  const d = db()
  const me = (() => {
    try {
      return user().id
    } catch {
      return null
    }
  })()
  const targets = [...new Set(userIds.filter((x): x is string => !!x && x !== me))]
  for (const uid of targets) {
    const u = d.users.find((x) => x.id === uid)
    if (!u || u.status !== 'ACTIVE') continue
    const pref = d.notificationPrefs[uid]?.[type] ?? { inApp: true, email: true }
    const fid = opts.firmId ?? u.firmId
    if (pref.inApp) d.notifications.unshift({ id: newId('nt'), userId: uid, firmId: fid, type, title: n.title, body: n.body ?? '', link: n.link ?? null, createdAt: nowIso(), readAt: null })
    if (pref.email) {
      const firmName = d.firms.find((f) => f.id === fid)?.name ?? 'your firm'
      const base = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5174'
      d.outbox.unshift({
        id: newId('em'),
        to: u.email,
        subject: `${NOTIFICATION_LABEL[type]} at ${firmName}`,
        body: `${NOTIFICATION_LABEL[type]}.\n\nSign in to ${firmName} to see the details:\n${base}${u.kind === 'CLIENT' ? '/portal' : n.link ?? '/notifications'}`,
        createdAt: nowIso(),
        firmId: fid,
      })
    }
  }
}

/** Active staff of the caller's firm holding a role with this key (for routing work and notifications). */
export function usersWithRoleKey(key: string, fid = firmId()): UserRec[] {
  const d = db()
  const roleIds = d.roles.filter((r) => r.firmId === fid && r.key === key).map((r) => r.id)
  return d.users.filter((u) => u.firmId === fid && u.kind === 'STAFF' && u.status === 'ACTIVE' && u.roleIds.some((r) => roleIds.includes(r)))
}

export function usersWithRoleId(roleId: string | null | undefined): UserRec[] {
  if (!roleId) return []
  return db().users.filter((u) => u.kind === 'STAFF' && u.status === 'ACTIVE' && u.roleIds.includes(roleId))
}

export const userName = (id: string | null | undefined) => (id ? (db().users.find((u) => u.id === id)?.name ?? 'Unknown user') : '')

/* ---------- paging and query helpers ---------- */

const MAX_SIZE = 200

export function paged<T>(all: T[], query: Query, defaultSize = 25) {
  const size = Math.min(MAX_SIZE, Math.max(1, Number(query.size ?? defaultSize) || defaultSize))
  const page = Math.max(0, Number(query.page ?? 0) || 0)
  return { items: all.slice(page * size, page * size + size), page, size, total: all.length }
}

/** ?sort=field,asc|desc on top of a default order. */
export function sorted<T>(list: T[], sort: unknown, fallback: (a: T, b: T) => number): T[] {
  const s = typeof sort === 'string' && sort ? sort.split(',') : null
  const out = [...list]
  if (!s) return out.sort(fallback)
  const [field, dir] = s
  const sign = dir === 'desc' ? -1 : 1
  return out.sort((a, b) => {
    const x = (a as Record<string, unknown>)[field]
    const y = (b as Record<string, unknown>)[field]
    if (x === y) return fallback(a, b)
    if (x === null || x === undefined) return 1
    if (y === null || y === undefined) return -1
    return (x < y ? -1 : 1) * sign
  })
}

export const str = (v: unknown) => (v === undefined || v === null ? '' : String(v)).trim()
export const num = (v: unknown): number | undefined => (v === undefined || v === null || v === '' ? undefined : Number(v))
export const bool = (v: unknown) => v === true || v === 'true'
export const today = () => new Date().toISOString().slice(0, 10)
export const addDays = (iso: string, n: number) => new Date(Date.parse(iso.length === 10 ? `${iso}T12:00:00Z` : iso) + n * 86_400_000).toISOString().slice(0, 10)
