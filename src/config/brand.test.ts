import { describe, expect, it } from 'vitest'
import { palette } from '../theme/tokens'
import { DEFAULT_APP_NAME, DEFAULT_BRAND_COLOR, lighten, normalizeColor, readBrand } from './brand'

describe('brand', () => {
  it('uses the defaults when nothing is set', () => {
    const b = readBrand({})
    expect(b.name).toBe(DEFAULT_APP_NAME)
    expect(b.color).toBe(DEFAULT_BRAND_COLOR)
    expect(b.colorDark).toBe(palette.dark.brand.toLowerCase())
    expect(b.logoUrl).toBe('')
  })

  it('reads VITE_APP_NAME, VITE_BRAND_COLOR and VITE_LOGO_URL', () => {
    const b = readBrand({ VITE_APP_NAME: '  Acme  ', VITE_BRAND_COLOR: '#1D4ED8', VITE_LOGO_URL: '/logo.svg' })
    expect(b).toMatchObject({ name: 'Acme', color: '#1d4ed8', logoUrl: '/logo.svg' })
    expect(b.colorDark).not.toBe(b.color)
  })

  it('accepts short hex colors and rejects anything else', () => {
    expect(normalizeColor('#abc')).toBe('#aabbcc')
    expect(normalizeColor('red')).toBe(DEFAULT_BRAND_COLOR)
    expect(normalizeColor('#12345')).toBe(DEFAULT_BRAND_COLOR)
    expect(normalizeColor(undefined)).toBe(DEFAULT_BRAND_COLOR)
  })

  it('lightens toward white', () => {
    expect(lighten('#000000', 0)).toBe('#000000')
    expect(lighten('#000000', 1)).toBe('#ffffff')
    expect(lighten('#000000', 0.5)).toBe('#808080')
  })
})
