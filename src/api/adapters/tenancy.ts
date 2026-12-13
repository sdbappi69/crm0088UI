import type { Me, OnboardingRequest, Permission, ThemeMode, UserPreferences } from '../types'
import type { BeMe, BeOnboardingRequest, BeUserPreferences } from './backend'
import { clean, opt, str } from './common'

export const fromMe = (m: BeMe): Me => ({
  id: m.id,
  name: m.name,
  email: m.email,
  role: m.role,
  tenant: m.tenant
    ? {
        id: m.tenant.id,
        name: m.tenant.name,
        type: m.tenant.type,
        plan: m.tenant.plan ?? 'FREE_TRIAL',
        trialEndsOn: opt(m.tenant.trialEndsOn),
        createdAt: m.tenant.createdAt,
      }
    : null,
  permissions: (m.permissions ?? []) as Permission[],
})

/** Matches TenancyService.OnboardingRequest; blanks are sent as null. */
export const toOnboardingRequest = (r: OnboardingRequest): BeOnboardingRequest => ({
  type: r.type,
  legalName: str(clean(r.legalName)),
  phone: clean(r.phone),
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

export const toPreferences = (p: UserPreferences): BeUserPreferences => ({
  themeMode: p.themeMode,
  compact: p.compact,
  sidebarCollapsed: p.sidebarCollapsed,
  dateFormat: p.dateFormat,
})
