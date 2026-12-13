import { describe, expect, it } from 'vitest'
import { accessiblePrimary, contrast } from './tokens'

describe('brand color contrast (X2, accessibility)', () => {
  it.each(['#0d9488', '#facc15', '#1d4ed8', '#ff69b4', '#ffffff'])('adjusts %s to 5:1 in both themes', (hex) => {
    expect(contrast(accessiblePrimary(hex, false), '#ffffff')).toBeGreaterThanOrEqual(5)
    expect(contrast(accessiblePrimary(hex, true), '#121a21')).toBeGreaterThanOrEqual(5)
  })
  it('keeps a color that already passes', () => {
    expect(accessiblePrimary('#1d4ed8', false)).toBe('#1d4ed8')
  })
})
