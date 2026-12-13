import { createElement, Fragment, type ReactNode } from 'react'
import type { Permission } from '../api/types'
import { allowedRolesPhrase, deniedReason, PERMISSION_VERB } from '../mocks/permissions'
import { useAuth } from './AuthProvider'

/**
 * Permission checks for the UI. The backend enforces every permission; the UI only hides or disables what the
 * user cannot do, so nobody is offered a button that ends in a 403. Permissions come from GET /me (the union of
 * the user's roles).
 */

export function useCan(p: Permission): boolean {
  const { me } = useAuth()
  return !!me?.permissions?.includes(p)
}

export function useCanAll(ps: readonly Permission[]): boolean {
  const { me } = useAuth()
  return ps.every((p) => !!me?.permissions?.includes(p))
}

export function useCanAny(ps: readonly Permission[]): boolean {
  const { me } = useAuth()
  return ps.some((p) => !!me?.permissions?.includes(p))
}

/** A checker for code that tests several permissions (menus, chips): true when every one is held. */
export function usePermissionCheck(): (ps: readonly Permission[]) => boolean {
  const { me } = useAuth()
  const held = me?.permissions ?? []
  return (ps) => ps.every((p) => held.includes(p))
}

/** The first permission the user is missing, or null. */
export function useMissing(ps: readonly Permission[]): Permission | null {
  const { me } = useAuth()
  return ps.find((p) => !me?.permissions?.includes(p)) ?? null
}

/** Tooltip for a disabled control: "Needs a role that can delete documents (by default: Firm owner)." */
export function neededRoleText(p: Permission): string {
  return `Needs a role that can ${PERMISSION_VERB[p]} (by default: ${allowedRolesPhrase(p).replace(/^A /, '')}).`
}

/** "Your role (Intern) can't delete documents. A Firm owner can." */
export function useDeniedReason(): (p: Permission) => string {
  const { roleNames } = useAuth()
  return (p) => deniedReason(roleNames, p)
}

/** Renders children only when the user holds permission p (or every permission in p). */
export function Can({ p, fallback = null, children }: { p: Permission | readonly Permission[]; fallback?: ReactNode; children: ReactNode }) {
  const ok = useCanAll(typeof p === 'string' ? [p] : p)
  return createElement(Fragment, null, ok ? children : fallback)
}
