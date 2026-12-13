import type { Permission, Role } from '../api/types'

/**
 * Copy of the backend role matrix: ../tax0088API/src/main/java/com/tax0088/security/RolePermissions.java.
 * Keep the sets identical to that file (src/mocks/permissions.test.ts checks it when the backend folder is next to
 * this one). Mock mode computes Me.permissions from here; live mode gets them from GET /me. The UI also uses
 * rolesWith() to name the role a disabled button needs.
 */

/** Every signed-in user (all four roles). */
const VIEW: Permission[] = ['DASHBOARD_VIEW', 'NOTES_VIEW', 'SETTINGS_VIEW', 'AI_USE']

/** Day-to-day work (MANAGER and up). */
const OPERATE: Permission[] = ['NOTES_EDIT', 'SETTINGS_EDIT']

/** Account administration (ADMIN and up). */
const MANAGE: Permission[] = ['TEAM_MANAGE', 'AUDIT_VIEW', 'AI_SETTINGS_MANAGE']

const BY_ROLE: Record<Role, Permission[]> = {
  VIEWER: [...VIEW],
  MANAGER: [...VIEW, ...OPERATE],
  ADMIN: [...VIEW, ...OPERATE, ...MANAGE],
  OWNER: [...VIEW, ...OPERATE, ...MANAGE, 'BILLING_MANAGE'],
}

/** Most senior first, like AppUser.Role on the backend. */
export const ROLES: Role[] = ['OWNER', 'ADMIN', 'MANAGER', 'VIEWER']

/** Sorted, like GET /me. */
export function permissionsFor(role: Role): Permission[] {
  return [...BY_ROLE[role]].sort()
}

export const ROLE_LABEL: Record<Role, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  VIEWER: 'Viewer',
}

/** Roles that hold a permission, most senior first. */
export function rolesWith(p: Permission): Role[] {
  return ROLES.filter((r) => BY_ROLE[r].includes(p))
}

/** "An Owner, Admin or Manager", or "Any signed-in user". */
export function allowedRolesPhrase(p: Permission): string {
  const roles = rolesWith(p)
  if (roles.length === ROLES.length) return 'Any signed-in user'
  const names = roles.map((r) => ROLE_LABEL[r])
  if (names.length === 0) return 'No role'
  if (names.length === 1) return `An ${names[0]}`
  return `An ${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`
}

/** Plain-language verbs, same as Permission.verb() on the backend. */
export const PERMISSION_VERB: Record<Permission, string> = {
  DASHBOARD_VIEW: 'view the dashboard',
  NOTES_VIEW: 'view notes',
  NOTES_EDIT: 'add, edit or delete notes',
  SETTINGS_VIEW: 'view settings',
  SETTINGS_EDIT: 'change settings',
  TEAM_MANAGE: 'manage the team',
  AUDIT_VIEW: 'view the audit log',
  BILLING_MANAGE: 'manage billing',
  AI_USE: 'use AI features',
  AI_SETTINGS_MANAGE: 'manage AI settings',
}

/** "Your role (Viewer) can't add, edit or delete notes. An Owner, Admin or Manager can." */
export function deniedReason(role: Role, p: Permission): string {
  return `Your role (${ROLE_LABEL[role]}) can't ${PERMISSION_VERB[p]}. ${allowedRolesPhrase(p)} can.`
}
