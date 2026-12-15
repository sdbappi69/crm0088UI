import { describe, expect, it } from 'vitest'
import { buildNav, groupNav, NAV_ORDER, navItems } from './nav'
import { permissionsFor } from '../mocks/permissions'
import { TERM_PRESETS } from '../features/terms/presets'
import { canOpenUrl } from '../auth/routePermissions'

const labels = (held: ReturnType<typeof permissionsFor>, t = TERM_PRESETS.ACCOUNTING) => buildNav(held, t).map((i) => (i as { label: string }).label)

describe('staff menu (X1)', () => {
  it('lists every item in the fixed order for the firm owner', () => {
    expect(labels(permissionsFor('FIRM_OWNER'))).toEqual(['Dashboard', 'Clients', 'Engagements', 'My Tasks', 'Documents', 'Messages', 'Document Requests', 'E-Signatures', 'Onboarding', 'Employees', 'Notifications', 'Settings'])
  })

  it('hides what a role cannot open', () => {
    const intern = labels(permissionsFor('INTERN'))
    expect(intern).not.toContain('Employees')
    expect(intern).not.toContain('E-Signatures')
    expect(intern).not.toContain('Settings')
    expect(intern).toContain('Messages')
    expect(labels(permissionsFor('SUPERVISOR'))).toContain('Settings')
    expect(labels(permissionsFor('CASEWORKER'))).not.toContain('Settings')
  })

  it('follows the firm terminology (D8)', () => {
    const law = navItems(TERM_PRESETS.LAW).map((i) => i.label)
    expect(law.slice(0, 3)).toEqual(['Dashboard', 'Clients', 'Matters'])
    expect(navItems(TERM_PRESETS.GENERIC)[2].label).toBe('Projects')
  })

  it('gates settings tabs one by one', () => {
    const admin = permissionsFor('OFFICE_ADMIN')
    expect(canOpenUrl('/settings?tab=firm', admin)).toBe(true)
    expect(canOpenUrl('/settings?tab=roles', admin)).toBe(false)
    expect(canOpenUrl('/settings?tab=support', admin)).toBe(false)
    expect(canOpenUrl('/settings?tab=roles', permissionsFor('FIRM_OWNER'))).toBe(true)
    expect(canOpenUrl('/signatures/new', permissionsFor('ASSOCIATE'))).toBe(false)
  })

  it('section labels keep the X1 order and drop empty sections', () => {
    const owner = groupNav(buildNav(permissionsFor('FIRM_OWNER'), TERM_PRESETS.ACCOUNTING)) as { label: string; children: { key: string }[] }[]
    expect(owner.map((g) => g.label)).toEqual(['Practice', 'Client exchange', 'Firm'])
    expect(owner.flatMap((g) => g.children.map((c) => c.key))).toEqual([...NAV_ORDER])
    const caseworker = groupNav(buildNav(permissionsFor('CASEWORKER'), TERM_PRESETS.ACCOUNTING)) as { label: string; children: { key: string }[] }[]
    expect(caseworker.flatMap((g) => g.children.map((c) => c.key))).toEqual(buildNav(permissionsFor('CASEWORKER'), TERM_PRESETS.ACCOUNTING).map((i) => i?.key))
    expect(groupNav([])).toEqual([])
  })
})
