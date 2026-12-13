import { createElement, Fragment, type ReactNode } from 'react'
import type { Permission } from '../api/types'
import { allowedRolesPhrase, deniedReason } from '../mocks/permissions'
import { useAuth } from './AuthProvider'

/**
 * Permission checks for the UI. The backend enforces every permission; the UI only hides or disables what the
 * user cannot do, so nobody is offered a button that ends in a 403. Permissions come from GET /me.
 */

export function useCan(p: Permission): boolean {
  const { me } = useAuth()
  return !!me?.permissions?.includes(p)
}

export function useCanAll(ps: readonly Permission[]): boolean {
  const { me } = useAuth()
  return ps.every((p) => !!me?.permissions?.includes(p))
}

/** A checker for code that tests several permissions (menus, chips). */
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

/** Tooltip for a disabled control: "Needs the role of Owner, Admin or Manager." */
export function neededRoleText(p: Permission): string {
  const who = allowedRolesPhrase(p)
  return who === 'Any signed-in user' ? 'Not available for your account.' : `Needs the role of ${who.replace(/^An /, '')}.`
}

/** "Your role (Viewer) can't add, edit or delete notes. An Owner, Admin or Manager can." */
export function useDeniedReason(): (p: Permission) => string {
  const { me } = useAuth()
  return (p) => deniedReason(me?.role ?? 'VIEWER', p)
}

/** Renders children only when the user holds permission p (or every permission in p). */
export function Can({ p, fallback = null, children }: { p: Permission | readonly Permission[]; fallback?: ReactNode; children: ReactNode }) {
  const ok = useCanAll(typeof p === 'string' ? [p] : p)
  return createElement(Fragment, null, ok ? children : fallback)
}
