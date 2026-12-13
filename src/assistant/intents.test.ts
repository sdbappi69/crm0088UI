import { describe, expect, it } from 'vitest'
import { contextFor, INTENTS } from './intents'
import { localTurn } from './local'
import { catalogFor } from './catalog'
import { permissionsFor, SYSTEM_ROLE_KEYS, SYSTEM_ROLE_NAME, type SystemRoleKey } from '../mocks/permissions'
import { permissionsForUrl, ROUTE_PERMISSIONS } from '../auth/routePermissions'

const catalog = (role: SystemRoleKey = 'FIRM_OWNER') => catalogFor({ roleNames: [SYSTEM_ROLE_NAME[role]], permissions: permissionsFor(role) })
const deps = (role: SystemRoleKey = 'FIRM_OWNER') => ({ catalog: catalog(role), context: { intent: null, params: {} }, currentQuarter: '2026-Q4' })

describe('intent registry', () => {
  it('builds settings URLs', () => {
    expect(INTENTS['settings.open'].path!({ tab: 'audit' })).toBe('/settings?tab=audit')
    expect(INTENTS['settings.ai'].path!({})).toBe('/settings?tab=ai')
  })

  it('only opens routes that exist', () => {
    for (const [id, def] of Object.entries(INTENTS)) {
      for (const r of def.routes) expect(ROUTE_PERMISSIONS[r], `${id} -> ${r}`).toBeDefined()
      const url = def.path?.({})
      if (!url) continue
      for (const role of SYSTEM_ROLE_KEYS.filter((r) => r !== 'CLIENT')) {
        const held = permissionsFor(role)
        if (def.permissions.every((p) => held.includes(p))) {
          for (const p of permissionsForUrl(url)) expect(held, `${role} may run ${id} but cannot open ${url}`).toContain(p)
        }
      }
    }
  })

  it('describes where the user is with ids only', () => {
    expect(contextFor('/settings', {}, 'roles')).toEqual({ intent: 'settings.open', params: { tab: 'roles' } })
    expect(contextFor('/unknown', {}, null).intent).toBeNull()
  })
})

describe('local assistant', () => {
  it('opens the dashboard', () => {
    const r = localTurn('go to the dashboard', deps())
    expect(r.actions[0]).toMatchObject({ type: 'NAVIGATE', intent: 'dashboard.open' })
  })

  it('says why an intern cannot open AI settings', () => {
    const r = localTurn('open AI settings', deps('INTERN'))
    expect(r.denied?.intent).toBe('settings.ai')
    expect(r.denied?.reason).toContain('Intern')
  })

  it('switches the theme without navigating', () => {
    const r = localTurn('switch to dark mode', deps())
    expect(r.actions).toEqual([{ type: 'SET_THEME', mode: 'DARK' }])
  })
})
