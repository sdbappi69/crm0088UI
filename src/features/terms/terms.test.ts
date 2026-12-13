import { describe, expect, it } from 'vitest'
import { lower, overridesOf, termsFor } from './presets'

describe('terminology (D8)', () => {
  it('uses the industry preset', () => {
    expect(termsFor('ACCOUNTING').caseworker).toBe('Accountant')
    expect(termsFor('LAW').engagement).toBe('Matter')
    expect(termsFor('GENERIC').engagements).toBe('Projects')
  })

  it('applies overrides and ignores blank ones', () => {
    const t = termsFor('LAW', { engagement: 'Case', engagements: '  ', caseworker: 'Lawyer' })
    expect(t).toMatchObject({ engagement: 'Case', engagements: 'Matters', caseworker: 'Lawyer' })
  })

  it('stores only what differs from the preset', () => {
    expect(overridesOf('LAW', termsFor('LAW', { engagement: 'Case' }))).toEqual({ engagement: 'Case' })
  })

  it('lower-cases for use inside sentences', () => {
    expect(lower(termsFor('ACCOUNTING').year)).toBe('tax year')
    expect(lower('IRS notice')).toBe('IRS notice')
  })
})
