import type { Permission } from '../api/types'

/**
 * Permission catalog and the default role matrix from the shared Phase 1 contract. The backend seeds the same
 * system roles per firm (roles collection); firms may then edit them or add custom roles. Mock mode seeds its roles
 * from here, and the UI uses it to name the role a disabled control needs and to group the role editor.
 */

/** Grouped by module for the role editor (Settings > Roles). Every permission appears exactly once. */
export const PERMISSION_GROUPS: { key: string; label: string; permissions: Permission[] }[] = [
  { key: 'clients', label: 'Clients', permissions: ['CLIENTS_VIEW', 'CLIENTS_VIEW_ALL', 'CLIENTS_EDIT', 'CLIENTS_DELETE', 'CLIENTS_REVEAL_TIN'] },
  { key: 'documents', label: 'Documents', permissions: ['DOCS_VIEW', 'DOCS_VIEW_INTERNAL', 'DOCS_UPLOAD', 'DOCS_EDIT', 'DOCS_DOWNLOAD', 'DOCS_PRINT', 'DOCS_DELETE', 'FOLDERS_MANAGE'] },
  { key: 'work', label: 'Engagements and tasks', permissions: ['ENGAGEMENTS_VIEW', 'ENGAGEMENTS_EDIT', 'TASKS_VIEW', 'TASKS_EDIT', 'TASKS_ASSIGN', 'TASKS_REVIEW', 'WORKFLOW_OVERRIDE', 'WORKFLOW_TEMPLATES_MANAGE'] },
  { key: 'messages', label: 'Messages', permissions: ['MESSAGES_CLIENT', 'MESSAGES_INTERNAL', 'MESSAGES_ADMIN_ACCESS', 'MESSAGE_TEMPLATES_MANAGE'] },
  { key: 'clientwork', label: 'Requests, signatures and onboarding', permissions: ['REQUESTS_MANAGE', 'SIGNATURES_MANAGE', 'ONBOARDING_MANAGE'] },
  { key: 'admin', label: 'Administration', permissions: ['DASHBOARD_ADMIN', 'USERS_MANAGE', 'ROLES_MANAGE', 'SETTINGS_MANAGE', 'AUDIT_VIEW', 'DATA_EXPORT', 'SUPPORT_ACCESS_MANAGE'] },
  { key: 'portal', label: 'Client portal', permissions: ['PORTAL_ACCESS'] },
  { key: 'ai', label: 'AI (off in Phase 1)', permissions: ['AI_USE', 'AI_SETTINGS_MANAGE'] },
]

export const ALL_PERMISSIONS: Permission[] = PERMISSION_GROUPS.flatMap((g) => g.permissions)

/** Plain-language verbs, same as Permission.verb() on the backend: "Your role can't <verb>." */
export const PERMISSION_VERB: Record<Permission, string> = {
  CLIENTS_VIEW: 'view clients',
  CLIENTS_VIEW_ALL: 'view every client in the firm',
  CLIENTS_EDIT: 'add or edit clients',
  CLIENTS_DELETE: 'delete clients',
  CLIENTS_REVEAL_TIN: 'reveal full SSN or EIN',
  DOCS_VIEW: 'view documents',
  DOCS_VIEW_INTERNAL: 'view internal documents',
  DOCS_UPLOAD: 'upload documents',
  DOCS_EDIT: 'edit documents',
  DOCS_DOWNLOAD: 'download documents',
  DOCS_PRINT: 'print documents',
  DOCS_DELETE: 'delete documents',
  FOLDERS_MANAGE: 'manage folders',
  ENGAGEMENTS_VIEW: 'view engagements',
  ENGAGEMENTS_EDIT: 'add or edit engagements',
  TASKS_VIEW: 'view tasks',
  TASKS_EDIT: 'work on tasks',
  TASKS_ASSIGN: 'assign and reassign tasks',
  TASKS_REVIEW: 'review and approve work',
  WORKFLOW_OVERRIDE: 'override the workflow',
  WORKFLOW_TEMPLATES_MANAGE: 'manage workflow templates',
  MESSAGES_CLIENT: 'message clients',
  MESSAGES_INTERNAL: 'use internal staff messages',
  MESSAGES_ADMIN_ACCESS: 'read any client conversation',
  MESSAGE_TEMPLATES_MANAGE: 'manage message templates',
  REQUESTS_MANAGE: 'manage document requests',
  SIGNATURES_MANAGE: 'manage e-signature requests',
  ONBOARDING_MANAGE: 'manage client onboarding',
  DASHBOARD_ADMIN: 'view the admin dashboard',
  USERS_MANAGE: 'manage employees',
  ROLES_MANAGE: 'manage roles',
  SETTINGS_MANAGE: 'change firm settings',
  AUDIT_VIEW: 'view the audit log',
  DATA_EXPORT: 'export firm data',
  SUPPORT_ACCESS_MANAGE: 'manage platform support access',
  PORTAL_ACCESS: 'use the client portal',
  AI_USE: 'use AI features',
  AI_SETTINGS_MANAGE: 'manage AI settings',
}

export type SystemRoleKey = 'FIRM_OWNER' | 'OFFICE_ADMIN' | 'SUPERVISOR' | 'CASEWORKER' | 'ASSOCIATE' | 'INTERN' | 'CLIENT'

/** Most senior first. PLATFORM_ADMIN is not a firm role (kind PLATFORM, no firm permissions). */
export const SYSTEM_ROLE_KEYS: SystemRoleKey[] = ['FIRM_OWNER', 'OFFICE_ADMIN', 'SUPERVISOR', 'CASEWORKER', 'ASSOCIATE', 'INTERN', 'CLIENT']

export const SYSTEM_ROLE_NAME: Record<SystemRoleKey, string> = {
  FIRM_OWNER: 'Firm owner',
  OFFICE_ADMIN: 'Office administrator',
  SUPERVISOR: 'Supervisor',
  CASEWORKER: 'Caseworker',
  ASSOCIATE: 'Associate',
  INTERN: 'Intern',
  CLIENT: 'Client',
}

const except = (...out: Permission[]) => ALL_PERMISSIONS.filter((p) => !out.includes(p))

/** The default matrix from the contract. */
export const DEFAULT_MATRIX: Record<SystemRoleKey, Permission[]> = {
  FIRM_OWNER: except('PORTAL_ACCESS'),
  OFFICE_ADMIN: except('CLIENTS_DELETE', 'ROLES_MANAGE', 'DATA_EXPORT', 'SUPPORT_ACCESS_MANAGE', 'PORTAL_ACCESS'),
  SUPERVISOR: [
    'CLIENTS_VIEW', 'CLIENTS_VIEW_ALL', 'CLIENTS_EDIT', 'CLIENTS_REVEAL_TIN',
    'DOCS_VIEW', 'DOCS_VIEW_INTERNAL', 'DOCS_UPLOAD', 'DOCS_EDIT', 'DOCS_DOWNLOAD', 'DOCS_PRINT', 'FOLDERS_MANAGE',
    'ENGAGEMENTS_VIEW', 'ENGAGEMENTS_EDIT', 'TASKS_VIEW', 'TASKS_EDIT', 'TASKS_ASSIGN', 'TASKS_REVIEW', 'WORKFLOW_OVERRIDE',
    'MESSAGES_CLIENT', 'MESSAGES_INTERNAL', 'REQUESTS_MANAGE', 'SIGNATURES_MANAGE', 'DASHBOARD_ADMIN', 'AUDIT_VIEW',
  ],
  CASEWORKER: [
    'CLIENTS_VIEW', 'CLIENTS_EDIT', 'CLIENTS_REVEAL_TIN', 'DOCS_VIEW', 'DOCS_VIEW_INTERNAL', 'DOCS_UPLOAD', 'DOCS_EDIT', 'DOCS_DOWNLOAD', 'DOCS_PRINT',
    'ENGAGEMENTS_VIEW', 'ENGAGEMENTS_EDIT', 'TASKS_VIEW', 'TASKS_EDIT', 'MESSAGES_CLIENT', 'MESSAGES_INTERNAL', 'REQUESTS_MANAGE', 'SIGNATURES_MANAGE',
  ],
  ASSOCIATE: [
    'CLIENTS_VIEW', 'DOCS_VIEW', 'DOCS_VIEW_INTERNAL', 'DOCS_UPLOAD', 'DOCS_EDIT', 'DOCS_DOWNLOAD',
    'ENGAGEMENTS_VIEW', 'TASKS_VIEW', 'TASKS_EDIT', 'MESSAGES_CLIENT', 'MESSAGES_INTERNAL', 'REQUESTS_MANAGE',
  ],
  INTERN: ['CLIENTS_VIEW', 'DOCS_VIEW', 'DOCS_UPLOAD', 'ENGAGEMENTS_VIEW', 'TASKS_VIEW', 'TASKS_EDIT', 'MESSAGES_INTERNAL'],
  CLIENT: ['PORTAL_ACCESS'],
}

/** Sorted, like GET /me. Union over several roles (R1.5). */
export function permissionsFor(...keys: SystemRoleKey[]): Permission[] {
  return [...new Set(keys.flatMap((k) => DEFAULT_MATRIX[k]))].sort()
}

/** Default staff roles that hold a permission, most senior first (CLIENT is left out for staff permissions). */
export function rolesWith(p: Permission): SystemRoleKey[] {
  return SYSTEM_ROLE_KEYS.filter((r) => DEFAULT_MATRIX[r].includes(p))
}

/** "A Firm owner, Office administrator or Supervisor", or "No default role". */
export function allowedRolesPhrase(p: Permission, label: (k: SystemRoleKey) => string = (k) => SYSTEM_ROLE_NAME[k]): string {
  const names = rolesWith(p).map(label)
  if (names.length === 0) return 'No default role'
  if (names.length === 1) return `A ${names[0]}`
  return `A ${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`
}

/** "Your role (Intern) can't delete documents. A Firm owner or Office administrator can." */
export function deniedReason(roleNames: string[], p: Permission): string {
  const who = roleNames.length ? `Your role (${roleNames.join(', ')})` : 'Your account'
  return `${who} can't ${PERMISSION_VERB[p]}. ${allowedRolesPhrase(p)} can.`
}
