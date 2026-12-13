import { describe, expect, it } from 'vitest'
import { contextFor, INTENTS } from './intents'
import { localTurn } from './local'
import { catalogFor } from './catalog'
import { permissionsFor, ROLES } from '../mocks/permissions'
import { permissionsForUrl, ROUTE_PERMISSIONS } from '../auth/routePermissions'

const catalog = (role: 'OWNER' | 'VIEWER' = 'OWNER') => catalogFor({ role, permissions: permissionsFor(role), tenantType: 'BUSINESS' })
const deps = (role: 'OWNER' | 'VIEWER' = 'OWNER') => ({ catalog: catalog(role), context: { intent: null, params: {} }, currentQuarter: '2026-Q4' })

describe('intent registry', () => {
  it('builds note URLs and refuses a missing id', () => {
    expect(INTENTS['notes.list'].path!({ query: 'plan b' })).toBe('/notes?q=plan%20b')
    expect(INTENTS['notes.open'].path!({ noteId: 'n-1' })).toBe('/notes/n-1')
    expect(INTENTS['notes.edit'].path!({})).toBeNull()
    expect(INTENTS['settings.open'].path!({ tab: 'audit' })).toBe('/settings?tab=audit')
  })

  it('only opens routes that exist, and pages every permitted role can open', () => {
    for (const [id, def] of Object.entries(INTENTS)) {
      for (const r of def.routes) expect(ROUTE_PERMISSIONS[r], `${id} -> ${r}`).toBeDefined()
      const url = def.path?.({ noteId: 'n-1' })
      if (!url) continue
      for (const role of ROLES) {
        const held = permissionsFor(role)
        if (def.permissions.every((p) => held.includes(p))) {
          for (const p of permissionsForUrl(url)) expect(held, `${role} may run ${id} but cannot open ${url}`).toContain(p)
        }
      }
    }
  })

  it('describes where the user is with ids only', () => {
    expect(contextFor('/notes/:id', { id: 'n-9' }, null)).toEqual({ intent: 'notes.open', params: { noteId: 'n-9' } })
    expect(contextFor('/settings', {}, 'team')).toEqual({ intent: 'settings.open', params: { tab: 'team' } })
    expect(contextFor('/unknown', {}, null).intent).toBeNull()
  })
})

describe('local assistant', () => {
  it('opens the notes list', () => {
    const r = localTurn('show my notes', deps())
    expect(r.actions[0]).toMatchObject({ type: 'NAVIGATE', intent: 'notes.list' })
  })

  it('finds a note by its title', () => {
    const r = localTurn('open the meeting note', {
      ...deps(),
      lookups: { NOTE_ID: (t) => (t.toLowerCase().includes('meeting') ? [{ id: 'n-meeting', name: 'Weekly meeting' }] : []) },
    })
    expect(r.actions[0]).toMatchObject({ type: 'NAVIGATE', intent: 'notes.open', params: { noteId: 'n-meeting' } })
  })

  it('falls back to a filtered list when it cannot look a note up', () => {
    const r = localTurn('open the meeting note', deps())
    expect(r.actions[0]).toMatchObject({ type: 'NAVIGATE', intent: 'notes.list', params: { query: 'meeting' } })
  })

  it('says why a viewer cannot write a note', () => {
    const r = localTurn('write a new note', deps('VIEWER'))
    expect(r.denied?.intent).toBe('notes.new')
    expect(r.denied?.reason).toContain('Viewer')
  })

  it('switches the theme without navigating', () => {
    const r = localTurn('switch to dark mode', deps())
    expect(r.actions).toEqual([{ type: 'SET_THEME', mode: 'DARK' }])
  })
})
