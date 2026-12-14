import { describe, expect, it } from 'vitest'
import { avatarToneIndex, initials } from './avatarTone'
import { avatarTones } from '../../theme/tokens'

describe('avatar tone', () => {
  it('is stable for an id', () => {
    for (const id of ['u-owner', 'u-dana', 'c-jamie', '']) expect(avatarToneIndex(id)).toBe(avatarToneIndex(id))
    // Pinned so a person keeps their color across releases.
    expect([avatarToneIndex('u-owner'), avatarToneIndex('u-dana'), avatarToneIndex('c-jamie')]).toMatchSnapshot()
  })

  it('stays inside the palette and spreads across it', () => {
    const seen = new Set<number>()
    for (let i = 0; i < 200; i++) {
      const t = avatarToneIndex(`user-${i}`)
      expect(t).toBeGreaterThanOrEqual(0)
      expect(t).toBeLessThan(avatarTones.light.length)
      seen.add(t)
    }
    expect(seen.size).toBe(avatarTones.light.length)
  })

  it('makes initials from the first and last word', () => {
    expect(initials('Morgan Reyes')).toBe('MR')
    expect(initials('Blue Ridge Bakery Inc')).toBe('BI')
    expect(initials('Cher')).toBe('C')
    expect(initials('Dana Brooks (contractor)')).toBe('DB')
    expect(initials('  ')).toBe('?')
  })
})
