/**
 * Identity, users, roles, firm settings, templates, support grants, platform and security routes (Milestone 1).
 * Same rules as the backend: tenant from the user, permissions per route, system roles cannot be deleted, a firm
 * keeps at least one active owner, every change is audited.
 */
import { PLACEHOLDER_TOKENS } from '../../features/settings/placeholders'
import type {
  AppInfo,
  AuditEvent,
  CustomField,
  FirmSettings,
  FolderTemplateNode,
  Me,
  Permission,
  Role,
  UserStatus,
  WorkflowTemplate,
} from '../../api/types'
import { brand, DEFAULT_BRAND_COLOR } from '../../config/brand'
import { db, newId, nowIso, type Db, type UserRec } from '../db'
import { ALL_PERMISSIONS } from '../permissions'
import { activeSupport, audit, bool, conflict, firm, firmId, forbidden, invalid, notFound, paged, permissionsOf, problem, requireAny, requirePerm, route, rule, sorted, str, terms, user, type Ctx } from '../server'
import { overridesOf } from '../../features/terms/presets'
import { writeDemo } from '../demoStore'

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/* ---------- app info and me ---------- */

route('GET', '/app-info', (): AppInfo => ({ name: brand.name, brandColor: brand.color, logoUrl: brand.logoUrl, aiEnabled: false, authMode: 'dev' }))

export function meOf(u: UserRec): Me {
  const d = db()
  const support = activeSupport(u)
  const fid = u.kind === 'PLATFORM' ? (support?.firmId ?? null) : u.firmId
  const f = fid ? d.firms.find((x) => x.id === fid) : undefined
  return {
    user: { id: u.id, email: u.email, name: u.name, status: u.status, roleIds: [...u.roleIds] },
    firm: f ? { id: f.id, name: f.name, industry: f.industry, terminology: terms(f), branding: f.branding, idleTimeoutMinutes: f.idleTimeoutMinutes } : null,
    permissions: permissionsOf(u),
    kind: u.kind,
    portalProfiles:
      u.kind === 'CLIENT'
        ? d.clients.filter((c) => c.firmId === u.firmId && c.portalUserIds.includes(u.id) && c.status !== 'ARCHIVED').map((c) => ({ clientId: c.id, displayName: c.displayName, type: c.type }))
        : [],
    supportSession: support && f ? { firmId: f.id, firmName: f.name, expiresAt: support.expiresAt } : null,
  }
}

/** The first /me of a sign-in records a LoginRecord (R14.4); a new user agent for the user is flagged. */
function recordLogin(u: UserRec) {
  const d = db()
  const last = d.logins.find((l) => l.userId === u.id)
  if (last && Date.now() - Date.parse(last.at) < 30 * 60_000) return
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'node'
  const seen = d.logins.some((l) => l.userId === u.id && l.success && l.userAgent === ua)
  const flagged = !!last && !seen
  d.logins.unshift({ id: newId('lg'), firmId: u.firmId, at: nowIso(), userId: u.id, email: u.email, ip: '127.0.0.1', userAgent: ua, success: true, flagged, reason: flagged ? 'New device or location' : null })
  if (u.firmId) audit(flagged ? 'SUSPICIOUS_LOGIN' : 'LOGIN', 'session', { firmId: u.firmId, detail: flagged ? 'New device or location' : '' })
}

route('GET', '/me', () => {
  const u = user()
  recordLogin(u)
  return meOf(u)
})

route('GET', '/me/preferences', () => user().preferences)
route('PUT', '/me/preferences', ({ body }) => {
  const u = user()
  u.preferences = { ...u.preferences, ...body }
  return u.preferences
})

/** Demo action (availability 'account.profileSave'): the backend has no profile edit in Phase 1. */
route('PUT', '/me/profile', ({ body }) => {
  const u = user()
  const name = str(body?.name)
  if (!name) invalid(['name: must not be blank'])
  writeDemo((s) => ({ ...s, profiles: { ...(s.profiles ?? {}), [u.email]: { name, phone: body?.phone } } }))
  u.name = name
  u.phone = str(body?.phone) || undefined
  return meOf(u)
})

/* ---------- roles (R1.2) ---------- */

const firmRoles = () => db().roles.filter((r) => r.firmId === firmId())
const toRole = ({ firmId: _f, ...r }: Role & { firmId: string }): Role => r // eslint-disable-line @typescript-eslint/no-unused-vars

function validatePermissions(ps: unknown): Permission[] {
  if (!Array.isArray(ps)) invalid(['permissions: must not be null'])
  const list = [...new Set(ps as string[])]
  const unknown = list.filter((p) => !ALL_PERMISSIONS.includes(p as Permission))
  if (unknown.length) invalid([`permissions: unknown permission ${unknown.join(', ')}`])
  return list.sort() as Permission[]
}

route('GET', '/roles', () => firmRoles().map(toRole))

route('POST', '/roles', ({ body }) => {
  requirePerm('ROLES_MANAGE')
  const name = str(body?.name)
  if (!name) invalid(['name: must not be blank'])
  if (firmRoles().some((r) => r.name.toLowerCase() === name.toLowerCase())) conflict('A role with that name already exists.')
  const key = (str(body?.key) || name).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '')
  if (firmRoles().some((r) => r.key === key)) conflict('A role with that key already exists.')
  const r = { id: newId('r'), firmId: firmId(), key, name, system: false, permissions: validatePermissions(body?.permissions ?? []) }
  db().roles.push(r)
  audit('ROLE_CREATED', name, { entityId: r.id, detail: `${r.permissions.length} permissions` })
  return toRole(r)
})

route('PUT', '/roles/:id', ({ params, body }) => {
  requirePerm('ROLES_MANAGE')
  const r = firmRoles().find((x) => x.id === params.id) ?? notFound('Role')
  const name = str(body?.name) || r.name
  if (firmRoles().some((x) => x.id !== r.id && x.name.toLowerCase() === name.toLowerCase())) conflict('A role with that name already exists.')
  const permissions = validatePermissions(body?.permissions ?? r.permissions)
  if (r.key === 'FIRM_OWNER' && !['ROLES_MANAGE', 'USERS_MANAGE'].every((p) => permissions.includes(p as Permission))) rule('The Firm owner role must keep Manage roles and Manage employees, or nobody could fix the roles.')
  if (r.key === 'CLIENT' && permissions.some((p) => p !== 'PORTAL_ACCESS')) rule('The Client role can only hold portal access.')
  if (r.key !== 'CLIENT' && permissions.includes('PORTAL_ACCESS')) rule('Portal access is only for the Client role.')
  r.name = name
  r.permissions = permissions
  audit('ROLE_CHANGED', name, { entityId: r.id, detail: `${permissions.length} permissions` })
  return toRole(r)
})

route('DELETE', '/roles/:id', ({ params }) => {
  requirePerm('ROLES_MANAGE')
  const r = firmRoles().find((x) => x.id === params.id) ?? notFound('Role')
  if (r.system) rule('System roles cannot be deleted. You can change their permissions.')
  const holders = db().users.filter((u) => u.roleIds.includes(r.id))
  if (holders.length) conflict(`${holders.length} ${holders.length === 1 ? 'person holds' : 'people hold'} this role. Change their roles first.`, holders.map((u) => u.name))
  db().roles = db().roles.filter((x) => x.id !== r.id)
  audit('ROLE_DELETED', r.name, { entityId: r.id })
})

/* ---------- users (R1.5, R1.6) ---------- */

export function toUser(u: UserRec) {
  return { id: u.id, email: u.email, name: u.name, status: u.status, roleIds: [...u.roleIds], kind: u.kind, lastActiveAt: u.lastActiveAt, createdAt: u.createdAt }
}

const firmUsers = () => db().users.filter((u) => u.firmId === firmId())
const roleKeyOf = (id: string) => db().roles.find((r) => r.id === id)?.key
const isOwner = (u: UserRec) => u.roleIds.some((r) => roleKeyOf(r) === 'FIRM_OWNER')

function validRoleIds(ids: unknown): string[] {
  if (!Array.isArray(ids) || !ids.length) invalid(['roleIds: choose at least one role'])
  const own = new Set(firmRoles().map((r) => r.id))
  const list = [...new Set(ids as string[])]
  if (list.some((r) => !own.has(r))) invalid(['roleIds: unknown role'])
  if (list.some((r) => roleKeyOf(r) === 'CLIENT')) invalid(['roleIds: the Client role is for portal users; link them from the client profile'])
  return list
}

/** At least one active owner stays (same rule as the backend). */
function keepOwner(target: UserRec, next: { roleIds?: string[]; status?: UserStatus }) {
  const stillOwner = (next.roleIds ?? target.roleIds).some((r) => roleKeyOf(r) === 'FIRM_OWNER') && (next.status ?? target.status) === 'ACTIVE'
  if (isOwner(target) && target.status === 'ACTIVE' && !stillOwner) {
    const others = firmUsers().filter((u) => u.id !== target.id && u.status === 'ACTIVE' && isOwner(u))
    if (!others.length) rule('The firm needs at least one active Firm owner.')
  }
}

function ownerOnly(target: UserRec | null, nextRoleIds: string[]) {
  const touches = (target && isOwner(target)) || nextRoleIds.some((r) => roleKeyOf(r) === 'FIRM_OWNER')
  if (touches && !isOwner(user())) forbidden('Only a Firm owner can grant, change or remove the Firm owner role.')
}

route('GET', '/users', ({ query }) => {
  // Any staff member may list colleagues (assignee pickers); changes need USERS_MANAGE.
  const q = str(query.q).toLowerCase()
  const list = firmUsers()
    .filter((u) => u.kind === 'STAFF')
    .filter((u) => !query.status || u.status === query.status)
    .filter((u) => !query.roleId || u.roleIds.includes(String(query.roleId)))
    .filter((u) => !q || u.name.toLowerCase().includes(q) || u.email.includes(q))
  return paged(sorted(list, query.sort, (a, b) => a.name.localeCompare(b.name)).map(toUser), query, 100)
})

route('GET', '/users/:id', ({ params }) => toUser(firmUsers().find((u) => u.id === params.id) ?? notFound('User')))

route('POST', '/users', ({ body }) => {
  requirePerm('USERS_MANAGE')
  const email = str(body?.email).toLowerCase()
  const name = str(body?.name)
  const errors = [...(!name ? ['name: must not be blank'] : []), ...(!EMAIL.test(email) ? ['email: must be a well-formed email address'] : [])]
  if (errors.length) invalid(errors)
  const roleIds = validRoleIds(body?.roleIds)
  ownerOnly(null, roleIds)
  const existing = db().users.find((u) => u.email === email)
  if (existing) conflict(existing.firmId === firmId() ? 'That person is already in this firm.' : 'That email already belongs to another account.')
  const u: UserRec = { id: newId('u'), email, name, status: 'INVITED', roleIds, firmId: firmId(), kind: 'STAFF', preferences: { themeMode: 'system', compact: false, sidebarCollapsed: false, dateFormat: 'MM/DD/YYYY' }, createdAt: nowIso(), lastActiveAt: null }
  db().users.push(u)
  audit('USER_INVITED', email, { entityId: u.id, detail: roleIds.map((r) => roleKeyOf(r)).join(', ') })
  return toUser(u)
})

route('PUT', '/users/:id', ({ params, body }) => {
  requirePerm('USERS_MANAGE')
  const t = firmUsers().find((u) => u.id === params.id && u.kind === 'STAFF') ?? notFound('User')
  const roleIds = body?.roleIds !== undefined ? validRoleIds(body.roleIds) : t.roleIds
  const changingRoles = roleIds.join() !== t.roleIds.join()
  if (changingRoles && t.id === user().id) rule('You cannot change your own roles.')
  if (changingRoles) {
    ownerOnly(t, [...roleIds, ...t.roleIds])
    keepOwner(t, { roleIds })
  }
  const name = str(body?.name) || t.name
  const before = t.roleIds.map(roleKeyOf).join(', ')
  t.name = name
  t.roleIds = roleIds
  audit(changingRoles ? 'USER_ROLES_CHANGED' : 'USER_UPDATED', t.email, { entityId: t.id, detail: changingRoles ? `${before} -> ${roleIds.map(roleKeyOf).join(', ')}` : '' })
  return toUser(t)
})

route('POST', '/users/:id/status', ({ params, body }) => {
  requirePerm('USERS_MANAGE')
  const t = firmUsers().find((u) => u.id === params.id) ?? notFound('User')
  const status = body?.status as UserStatus
  if (!['ACTIVE', 'DEACTIVATED', 'SUSPENDED'].includes(status)) invalid(['status: must be ACTIVE, DEACTIVATED or SUSPENDED'])
  const reason = str(body?.reason)
  if (status !== 'ACTIVE' && !reason) invalid(['reason: a reason is required'])
  if (t.id === user().id) rule('You cannot change your own account status.')
  if (isOwner(t)) ownerOnly(t, [])
  keepOwner(t, { status })
  const from = t.status
  t.status = status
  audit('USER_STATUS_CHANGED', t.email, { entityId: t.id, detail: `${from} -> ${status}${reason ? `: ${reason}` : ''}` })
  return toUser(t)
})

/** R1.6: what one user did, from the audit log. */
route('GET', '/users/:id/activity', ({ params, query }) => {
  requireAny('USERS_MANAGE', 'AUDIT_VIEW')
  const t = firmUsers().find((u) => u.id === params.id) ?? notFound('User')
  const list = db().audit.filter((a) => a.firmId === firmId() && a.actorId === t.id).map(toAudit)
  return paged(list, query, 25)
})

/* ---------- firm settings (X2, R14.4) ---------- */

export function firmSettings(): FirmSettings {
  const f = firm()
  return { name: f.name, industry: f.industry, terminology: terms(f), branding: f.branding, idleTimeoutMinutes: f.idleTimeoutMinutes, retention: f.retention, conflictCheckEnabled: f.conflictCheckEnabled, upload: f.upload }
}

route('GET', '/settings/firm', () => firmSettings())

route('PUT', '/settings/firm', ({ body }) => {
  requirePerm('SETTINGS_MANAGE')
  const f = firm()
  const b = body as Partial<FirmSettings>
  const errors: string[] = []
  const name = b.name !== undefined ? str(b.name) : f.name
  if (!name) errors.push('name: must not be blank')
  const industry = b.industry ?? f.industry
  if (!['ACCOUNTING', 'LAW', 'GENERIC'].includes(industry)) errors.push('industry: must be ACCOUNTING, LAW or GENERIC')
  const idle = b.idleTimeoutMinutes ?? f.idleTimeoutMinutes
  if (!(idle >= 2 && idle <= 240)) errors.push('idleTimeoutMinutes: must be between 2 and 240')
  const retention = { ...f.retention, ...b.retention }
  if (!(retention.years >= 1 && retention.years <= 50)) errors.push('retention.years: must be between 1 and 50')
  if (!(retention.recycleBinDays >= 1 && retention.recycleBinDays <= 365)) errors.push('retention.recycleBinDays: must be between 1 and 365')
  const upload = { ...f.upload, ...b.upload }
  if (!(upload.maxFileMb >= 1 && upload.maxFileMb <= 2048)) errors.push('upload.maxFileMb: must be between 1 and 2048')
  if (!(upload.maxFiles >= 1 && upload.maxFiles <= 500)) errors.push('upload.maxFiles: must be between 1 and 500')
  const color = b.branding?.brandColor
  if (color && !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) errors.push(`branding.brandColor: must be a hex color such as ${DEFAULT_BRAND_COLOR}`)
  if (errors.length) invalid(errors)
  f.name = name
  f.industry = industry
  if (b.terminology) f.terminologyOverrides = overridesOf(industry, { ...terms(f), ...b.terminology })
  f.branding = { logoUrl: b.branding?.logoUrl?.trim() || null, brandColor: color || f.branding.brandColor }
  f.idleTimeoutMinutes = idle
  f.retention = retention
  f.conflictCheckEnabled = b.conflictCheckEnabled ?? f.conflictCheckEnabled
  f.upload = upload
  audit('SETTINGS_CHANGED', 'Firm settings')
  return firmSettings()
})

/* ---------- generic firm-owned collections (templates, custom fields, service types) ---------- */

type Coll = 'customFields' | 'serviceTypes' | 'folderTemplates' | 'workflowTemplates' | 'requestTemplates' | 'messageTemplates' | 'questionnaires'
type AnyRec = { id: string; firmId: string; name?: string; label?: string }

function crud<T extends { id: string }>(path: string, coll: Coll, perms: Permission[], what: string, validate: (b: any, existing: (T & { firmId: string }) | null) => Omit<T, 'id'>, opts: { canDelete?: (r: T & { firmId: string }) => void; readAny?: boolean } = {}) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const list = () => (db()[coll] as unknown as (T & { firmId: string })[]).filter((r) => r.firmId === firmId())
  const strip = ({ firmId: _f, ...r }: T & { firmId: string }) => r as unknown as T // eslint-disable-line @typescript-eslint/no-unused-vars
  const label = (r: AnyRec) => r.name ?? r.label ?? r.id
  route('GET', path, () => list().map(strip))
  route('POST', path, ({ body }: Ctx) => {
    requireAny(...perms)
    const r = { ...validate(body, null), id: newId(coll.slice(0, 2)), firmId: firmId() } as unknown as T & { firmId: string }
    ;(db()[coll] as unknown as unknown[]).push(r)
    audit(`${what.toUpperCase().replace(/ /g, '_')}_CREATED`, label(r as unknown as AnyRec), { entityId: r.id })
    return strip(r)
  })
  route('PUT', `${path}/:id`, ({ params, body }: Ctx) => {
    requireAny(...perms)
    const cur = list().find((r) => r.id === params.id) ?? notFound(what)
    Object.assign(cur, validate(body, cur))
    audit(`${what.toUpperCase().replace(/ /g, '_')}_UPDATED`, label(cur as unknown as AnyRec), { entityId: cur.id })
    return strip(cur)
  })
  route('DELETE', `${path}/:id`, ({ params }: Ctx) => {
    requireAny(...perms)
    const cur = list().find((r) => r.id === params.id) ?? notFound(what)
    opts.canDelete?.(cur)
    ;(db() as unknown as Record<string, AnyRec[]>)[coll] = (db()[coll] as unknown as AnyRec[]).filter((r) => r.id !== cur.id)
    audit(`${what.toUpperCase().replace(/ /g, '_')}_DELETED`, label(cur as unknown as AnyRec), { entityId: cur.id })
  })
}

const keyOf = (v: unknown, fallback: string) => (str(v) || fallback).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

crud<CustomField>('/settings/custom-fields', 'customFields', ['SETTINGS_MANAGE'], 'Custom field', (b, cur) => {
  const label = str(b?.label)
  const type = b?.type ?? cur?.type
  const errors = [...(!label ? ['label: must not be blank'] : []), ...(!['TEXT', 'NUMBER', 'DATE', 'SELECT', 'BOOLEAN'].includes(type) ? ['type: must be TEXT, NUMBER, DATE, SELECT or BOOLEAN'] : [])]
  const options = Array.isArray(b?.options) ? (b.options as string[]).map((o) => str(o)).filter(Boolean) : []
  if (type === 'SELECT' && !options.length) errors.push('options: a select field needs at least one option')
  const key = cur?.key ?? keyOf(b?.key, label)
  if (!cur && db().customFields.some((f) => f.firmId === firmId() && f.key === key)) errors.push('key: already used by another field')
  if (errors.length) invalid(errors)
  return { key, label, type, options, appliesTo: b?.appliesTo ?? 'ALL', required: bool(b?.required) }
})

crud<import('../../api/types').ServiceType>('/settings/service-types', 'serviceTypes', ['SETTINGS_MANAGE'], 'Service type', (b, cur) => {
  const name = str(b?.name)
  if (!name) invalid(['name: must not be blank'])
  const key = cur?.key ?? (str(b?.key) || name).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '')
  if (!cur && db().serviceTypes.some((s) => s.firmId === firmId() && s.key === key)) invalid(['key: already used by another service type'])
  return { key, name, workflowTemplateId: b?.workflowTemplateId ?? null, folderTemplateId: b?.folderTemplateId ?? null }
}, {
  canDelete: (s) => {
    const used = db().engagements.filter((e) => e.firmId === s.firmId && e.serviceTypeKey === s.key).length
    if (used) conflict(`${used} engagements use this service type. It cannot be deleted.`)
  },
})

function validTree(nodes: unknown, path = 'tree'): FolderTemplateNode[] {
  if (!Array.isArray(nodes)) return []
  return nodes.map((n, i) => {
    const name = str((n as FolderTemplateNode)?.name)
    if (!name) invalid([`${path}[${i}].name: must not be blank`])
    return { name, visibility: (n as FolderTemplateNode).visibility === 'INTERNAL' ? 'INTERNAL' : 'CLIENT', children: validTree((n as FolderTemplateNode).children, `${path}[${i}].children`) }
  })
}

crud<import('../../api/types').FolderTemplate>('/settings/folder-templates', 'folderTemplates', ['FOLDERS_MANAGE', 'SETTINGS_MANAGE'], 'Folder template', (b) => {
  const name = str(b?.name)
  if (!name) invalid(['name: must not be blank'])
  const isDefault = bool(b?.isDefault)
  if (isDefault) db().folderTemplates.filter((t) => t.firmId === firmId()).forEach((t) => (t.isDefault = false))
  return { name, serviceTypeKey: b?.serviceTypeKey || null, isDefault, tree: validTree(b?.tree) }
}, { canDelete: (t) => t.isDefault && rule('The default folder template cannot be deleted. Make another template the default first.') })

crud<WorkflowTemplate>('/settings/workflow-templates', 'workflowTemplates', ['WORKFLOW_TEMPLATES_MANAGE'], 'Workflow template', (b) => {
  const name = str(b?.name)
  const stages = Array.isArray(b?.stages) ? b.stages : []
  const errors = [...(!name ? ['name: must not be blank'] : []), ...(stages.length < 2 ? ['stages: a workflow needs at least two stages'] : [])]
  const keys = new Set<string>()
  const out = stages.map((s: WorkflowTemplate['stages'][number], i: number) => {
    const sname = str(s?.name)
    const key = (str(s?.key) || sname).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '')
    if (!sname) errors.push(`stages[${i}].name: must not be blank`)
    if (keys.has(key)) errors.push(`stages[${i}].key: must be unique`)
    keys.add(key)
    return { key, name: sname, defaultRoleKey: s?.defaultRoleKey || null, requiresApproval: !!s?.requiresApproval, clientStage: s?.clientStage ?? 'IN_PROGRESS', checklist: (s?.checklist ?? []).filter((c) => str(c?.text)).map((c) => ({ text: str(c.text), required: !!c.required })) }
  })
  if (errors.length) invalid(errors)
  return { name, serviceTypeKey: b?.serviceTypeKey || null, stages: out }
}, {
  canDelete: (t) => {
    const used = db().engagements.filter((e) => e.workflowTemplateId === t.id && !['COMPLETED', 'ARCHIVED'].includes(e.status)).length
    if (used) conflict(`${used} open engagements use this workflow. It cannot be deleted.`)
  },
})

crud<import('../../api/types').RequestTemplate>('/settings/request-templates', 'requestTemplates', ['SETTINGS_MANAGE'], 'Request template', (b) => {
  const name = str(b?.name)
  const items = (Array.isArray(b?.items) ? b.items : []).filter((i: { name?: string }) => str(i?.name))
  const errors = [...(!name ? ['name: must not be blank'] : []), ...(!items.length ? ['items: add at least one item'] : [])]
  if (errors.length) invalid(errors)
  return { name, serviceTypeKey: b?.serviceTypeKey || null, items: items.map((i: { name: string; description?: string; docType?: string; required?: boolean }) => ({ name: str(i.name), description: str(i.description) || null, docType: i.docType || null, required: i.required !== false })) }
})

/** Placeholders a message template may use (R7.6). Never a TIN. */
export const PLACEHOLDERS = PLACEHOLDER_TOKENS

crud<import('../../api/types').MessageTemplate>('/settings/message-templates', 'messageTemplates', ['MESSAGE_TEMPLATES_MANAGE'], 'Message template', (b) => {
  const name = str(b?.name)
  const body = String(b?.body ?? '').trim()
  const errors = [...(!name ? ['name: must not be blank'] : []), ...(!body ? ['body: must not be blank'] : [])]
  const unknown = [...body.matchAll(/\{\{\s*[^}]+\s*\}\}/g)].map((m) => m[0].replace(/\s/g, '')).filter((p) => !PLACEHOLDERS.includes(p))
  if (unknown.length) errors.push(`body: unknown placeholder ${unknown.join(', ')}`)
  if (errors.length) invalid(errors)
  return { name, body }
})

crud<import('../../api/types').Questionnaire>('/settings/questionnaires', 'questionnaires', ['ONBOARDING_MANAGE'], 'Questionnaire', (b) => {
  const name = str(b?.name)
  const questions = Array.isArray(b?.questions) ? b.questions : []
  const errors = [...(!name ? ['name: must not be blank'] : []), ...(!questions.length ? ['questions: add at least one question'] : [])]
  const keys = new Set<string>()
  const out = questions.map((q: import('../../api/types').Question, i: number) => {
    const label = str(q?.label)
    const key = keyOf(q?.key, label).replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())
    if (!label) errors.push(`questions[${i}].label: must not be blank`)
    if (keys.has(key)) errors.push(`questions[${i}].key: must be unique`)
    keys.add(key)
    if (['SELECT', 'MULTISELECT'].includes(q?.type) && !(q.options ?? []).length) errors.push(`questions[${i}].options: add at least one option`)
    return { key, label, type: q?.type ?? 'TEXT', required: !!q?.required, options: (q?.options ?? []).map(str).filter(Boolean), mapsTo: q?.mapsTo || null }
  })
  if (errors.length) invalid(errors)
  return { name, appliesTo: b?.appliesTo === 'BUSINESS' ? 'BUSINESS' : 'INDIVIDUAL', questions: out }
})

/* ---------- doc types ---------- */

route('GET', '/settings/doc-types', () => firm().docTypes)
route('PUT', '/settings/doc-types', ({ body }) => {
  requirePerm('SETTINGS_MANAGE')
  const list = Array.isArray(body) ? body : body?.items
  if (!Array.isArray(list) || !list.length) invalid(['items: add at least one document type'])
  const seen = new Set<string>()
  const out = (list as { key?: string; label?: string }[]).map((t, i) => {
    const label = str(t?.label)
    const key = (str(t?.key) || label).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '')
    if (!label) invalid([`items[${i}].label: must not be blank`])
    if (seen.has(key)) invalid([`items[${i}].key: must be unique`])
    seen.add(key)
    return { key, label }
  })
  firm().docTypes = out
  audit('SETTINGS_CHANGED', 'Document types', { detail: `${out.length} types` })
  return out
})

/* ---------- support grants and platform (R14.9) ---------- */

route('GET', '/settings/support-grants', () => {
  requirePerm('SUPPORT_ACCESS_MANAGE')
  return db().supportGrants.filter((g) => g.firmId === firmId()).sort((a, b) => b.expiresAt.localeCompare(a.expiresAt)).map(({ firmId: _f, ...g }) => g) // eslint-disable-line @typescript-eslint/no-unused-vars
})

route('POST', '/settings/support-grants', ({ body }) => {
  requirePerm('SUPPORT_ACCESS_MANAGE')
  const reason = str(body?.reason)
  const expiresAt = str(body?.expiresAt)
  const t = Date.parse(expiresAt)
  const errors = [...(!reason ? ['reason: must not be blank'] : []), ...(Number.isNaN(t) ? ['expiresAt: must be a date and time'] : [])]
  if (!Number.isNaN(t) && t <= Date.now()) errors.push('expiresAt: must be in the future')
  if (!Number.isNaN(t) && t > Date.now() + 72 * 3_600_000 + 60_000) errors.push('expiresAt: at most 72 hours from now')
  if (errors.length) invalid(errors)
  const u = user()
  const g = { id: newId('sgt'), firmId: firmId(), grantedBy: u.id, grantedByName: u.name, expiresAt: new Date(t).toISOString(), reason, createdAt: nowIso() }
  db().supportGrants.push(g)
  audit('SUPPORT_ACCESS', 'Support grant created', { entityId: g.id, detail: `Until ${g.expiresAt}: ${reason}` })
  const { firmId: _f, ...dto } = g // eslint-disable-line @typescript-eslint/no-unused-vars
  return dto
})

route('DELETE', '/settings/support-grants/:id', ({ params }) => {
  requirePerm('SUPPORT_ACCESS_MANAGE')
  const g = db().supportGrants.find((x) => x.id === params.id && x.firmId === firmId()) ?? notFound('Support grant')
  db().supportGrants = db().supportGrants.filter((x) => x.id !== g.id)
  for (const u of db().users) if (u.support?.firmId === g.firmId) u.support = null
  audit('SUPPORT_ACCESS', 'Support grant revoked', { entityId: g.id })
})

const activeGrant = (d: Db, fid: string) => d.supportGrants.filter((g) => g.firmId === fid && Date.parse(g.expiresAt) > Date.now()).sort((a, b) => b.expiresAt.localeCompare(a.expiresAt))[0]

route('GET', '/platform/firms', () => {
  const d = db()
  return d.firms.map((f) => {
    const g = activeGrant(d, f.id)
    return { id: f.id, name: f.name, industry: f.industry, createdAt: f.createdAt, userCount: d.users.filter((u) => u.firmId === f.id && u.kind === 'STAFF').length, clientCount: d.clients.filter((c) => c.firmId === f.id).length, activeGrant: g ? { expiresAt: g.expiresAt, reason: g.reason } : null }
  })
})

route('POST', '/platform/firms/:id/enter', ({ params }) => {
  const d = db()
  const f = d.firms.find((x) => x.id === params.id) ?? notFound('Firm')
  const g = activeGrant(d, f.id)
  if (!g) throw problem(403, 'no-support-grant', 'Forbidden', `${f.name} has not granted support access. Its Firm owner can grant time-limited access in Settings > Support access.`)
  const u = user()
  u.support = { firmId: f.id, expiresAt: g.expiresAt }
  audit('SUPPORT_ACCESS', 'Support session started', { firmId: f.id, detail: `${u.email}: ${g.reason}` })
  return { firmId: f.id, firmName: f.name, expiresAt: g.expiresAt }
})

/** Frontend addition: ends the support session (NEEDS OTHER SIDE in the report). */
route('POST', '/platform/exit', () => {
  const u = user()
  if (u.support) audit('SUPPORT_ACCESS', 'Support session ended', { firmId: u.support.firmId, detail: u.email })
  u.support = null
})

/* ---------- audit and security (R14.4, R14.6) ---------- */

export const toAudit = ({ firmId: _f, ...a }: AuditEvent & { firmId: string }): AuditEvent => a // eslint-disable-line @typescript-eslint/no-unused-vars

route('GET', '/audit', ({ query }) => {
  requirePerm('AUDIT_VIEW')
  const from = str(query.from)
  const to = str(query.to)
  const action = str(query.action)
  const list = db().audit.filter(
    (a) =>
      a.firmId === firmId() &&
      (!query.actorId || a.actorId === query.actorId) &&
      (!query.clientId || a.clientId === query.clientId) &&
      (!query.documentId || a.documentId === query.documentId) &&
      (!action || a.action === action || (action.endsWith('*') && a.action.startsWith(action.slice(0, -1)))) &&
      (!from || a.at.slice(0, 10) >= from) &&
      (!to || a.at.slice(0, 10) <= to),
  )
  return paged(list.map(toAudit), query, 50)
})

route('GET', '/security/logins', ({ query }) => {
  requirePerm('AUDIT_VIEW')
  const fid = firmId()
  const list = db().logins.filter((l) => l.firmId === fid && (!query.userId || l.userId === query.userId) && (!bool(query.flagged) || l.flagged)).map(({ firmId: _f, ...l }) => l) // eslint-disable-line @typescript-eslint/no-unused-vars
  return paged(list, query, 50)
})
