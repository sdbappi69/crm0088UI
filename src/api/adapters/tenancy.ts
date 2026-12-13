import type { Me, Permission, ThemeMode, UserPreferences } from '../types'
import type { BeMe, BeUserPreferences } from './backend'

/** GET /me: Java null lists become empty lists. */
export const fromMe = (m: BeMe): Me => ({
  ...m,
  user: { ...m.user, roleIds: m.user.roleIds ?? [] },
  permissions: (m.permissions ?? []) as Permission[],
  portalProfiles: m.portalProfiles ?? [],
  supportSession: m.supportSession ?? null,
})

const THEMES: ThemeMode[] = ['light', 'dark', 'system']
const DATE_FORMATS: UserPreferences['dateFormat'][] = ['MM/DD/YYYY', 'YYYY-MM-DD', 'MMM D, YYYY']

/** AppUser.UserPreferences has the same field names; values outside the UI's options fall back to defaults. */
export const fromPreferences = (p: BeUserPreferences): UserPreferences => ({
  themeMode: THEMES.includes(p.themeMode as ThemeMode) ? (p.themeMode as ThemeMode) : 'system',
  compact: !!p.compact,
  sidebarCollapsed: !!p.sidebarCollapsed,
  dateFormat: DATE_FORMATS.includes(p.dateFormat as UserPreferences['dateFormat']) ? (p.dateFormat as UserPreferences['dateFormat']) : 'MM/DD/YYYY',
})

export const toPreferences = (p: UserPreferences): BeUserPreferences => ({ ...p })
