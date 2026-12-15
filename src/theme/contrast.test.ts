import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { composite, contrastRatio, ensureContrast, mixOklab, parseRgba, saturate } from './contrast'
import { gradientStopsFor, resolveBrand } from './brandColors'
import { buildAntdTheme } from './antdTheme'
import { avatarTones, colorField, declaredPalette, DEFAULT_BRAND, fixed, glassLevels, gradient, noFlash, palette, TONES, WHITE, type Mode } from './tokens'

const TEXT = 5
const UI = 3

describe('contrastRatio (WCAG 2.x)', () => {
  it('matches known values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5)
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5)
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2)
    expect(contrastRatio('#abc', '#AABBCC')).toBeCloseTo(1, 5)
  })
  it('is symmetric', () => {
    expect(contrastRatio('#0B6875', '#F3F6F7')).toBeCloseTo(contrastRatio('#F3F6F7', '#0B6875'), 10)
  })
})

describe('ensureContrast', () => {
  it('keeps a color that already passes', () => {
    expect(ensureContrast('#0B6875', ['#FFFFFF'], 5)).toBe('#0B6875')
  })
  it('darkens a pale firm color in light mode until it reads at 5:1', () => {
    const out = ensureContrast('#9FE3DF', [palette.light.surface, palette.light.canvas], 5, 'darken')
    expect(out).not.toBe('#9FE3DF')
    for (const bg of [palette.light.surface, palette.light.canvas]) expect(contrastRatio(out, bg)).toBeGreaterThanOrEqual(5)
  })
  it('lightens a very dark firm color in dark mode until it reads at 5:1', () => {
    const out = ensureContrast('#1A1033', [palette.dark.surface, palette.dark.canvas], 5, 'lighten')
    for (const bg of [palette.dark.surface, palette.dark.canvas]) expect(contrastRatio(out, bg)).toBeGreaterThanOrEqual(5)
  })
  it('keeps the hue of the firm color recognizable', () => {
    const out = ensureContrast('#9FE3DF', ['#FFFFFF'], 5)
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(out.slice(i, i + 2), 16))
    expect(g).toBeGreaterThan(r)
    expect(b).toBeGreaterThan(r)
  })
})

/** Every declared text pair of a mode: [label, fg, bg, minimum]. */
function pairs(mode: Mode): [string, string, string, number][] {
  const p = declaredPalette[mode]
  const out: [string, string, string, number][] = []
  const grounds = { canvas: p.canvas, tray: p.tray, surface: p.surface, elevated: p.elevated, surfaceSubtle: p.surfaceSubtle }
  for (const fg of ['ink', 'text', 'text2', 'text3', 'brand'] as const) for (const [bn, bg] of Object.entries(grounds)) out.push([`${fg} on ${bn}`, p[fg], bg, TEXT])
  out.push(['brand on brandSoft', p.brand, p.brandSoft, TEXT])
  out.push(['text on brandSoft', p.text, p.brandSoft, TEXT])
  for (const t of TONES) {
    const tone = p.tone[t]
    out.push([`${t} on its bg`, tone.fg, tone.bg, TEXT])
    for (const [bn, bg] of Object.entries(grounds)) out.push([`${t} on ${bn}`, tone.fg, bg, TEXT])
  }
  out.push(['primary button text on fill', p.primaryText, p.primaryFill, TEXT])
  out.push(['primary button text on hover fill', p.primaryText, p.primaryFillHover, TEXT])
  out.push(['segmented selected text', p.primaryText, p.primaryFill, TEXT])
  for (const bg of [p.sidebar.bg, p.sidebar.activeBg]) {
    out.push(['sidebar text', p.sidebar.text, bg, TEXT])
    out.push(['sidebar active text', p.sidebar.activeText, bg, TEXT])
    out.push(['sidebar section label', p.sidebar.label, bg, TEXT])
  }
  avatarTones[mode].forEach((a, i) => out.push([`avatar ${i}`, a.fg, a.bg, TEXT]))
  for (const [bn, bg] of Object.entries({ canvas: p.canvas, surface: p.surface })) {
    out.push([`input border on ${bn}`, p.inputBorder, bg, UI])
    out.push([`focus ring on ${bn}`, p.brand, bg, UI])
  }
  out.push(['focus ring on sidebar', p.focusOnDark, p.sidebar.bg, UI])
  return out
}

describe.each(['light', 'dark'] as const)('declared pairs, %s mode', (mode) => {
  it.each(pairs(mode))('%s', (_label, fg, bg, min) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(min)
  })
})

describe('signature gradient', () => {
  it.each(gradient.reference)('white text on reference stop %s', (stop) => {
    expect(contrastRatio(WHITE, stop)).toBeGreaterThanOrEqual(TEXT)
  })
  it('white text on every computed stop of the default brand', () => {
    for (const s of gradientStopsFor(DEFAULT_BRAND)) expect(contrastRatio(WHITE, s)).toBeGreaterThanOrEqual(TEXT)
  })
  it('the computed stops follow the reference', () => {
    gradientStopsFor(DEFAULT_BRAND).forEach((s, i) => expect(contrastRatio(s, gradient.reference[i])).toBeLessThan(1.15))
  })
  it('focus ring on the gradient', () => {
    for (const s of gradient.reference) expect(contrastRatio(palette.light.focusOnDark, s)).toBeGreaterThanOrEqual(UI)
  })
  it('mixes like color-mix(in oklab)', () => {
    expect(mixOklab('#000000', '#FFFFFF', 0)).toBe('#000000')
    expect(mixOklab('#000000', '#FFFFFF', 1)).toBe('#FFFFFF')
  })
})

describe('firm brand colors (X2)', () => {
  // The old accessiblePrimary cases plus a pale and a very dark color.
  const colors = ['#0d9488', '#facc15', '#1d4ed8', '#ff69b4', '#ffffff', '#9FE3DF', '#111111', '#7A3B0B', DEFAULT_BRAND]
  it.each(colors)('%s reaches 5:1 everywhere in both modes', (hex) => {
    for (const mode of ['light', 'dark'] as const) {
      const p = palette[mode]
      const b = resolveBrand(mode, hex)
      for (const bg of [p.surface, p.canvas, p.tray, b.brandSoft]) expect(contrastRatio(b.brand, bg), `${mode} brand on ${bg}`).toBeGreaterThanOrEqual(TEXT)
      expect(contrastRatio(b.primaryText, b.primaryFill), `${mode} button`).toBeGreaterThanOrEqual(TEXT)
      for (const s of b.gradientStops) expect(contrastRatio(WHITE, s), `${mode} gradient ${s}`).toBeGreaterThanOrEqual(TEXT)
      if (mode === 'light') expect(contrastRatio(WHITE, b.brand), 'white on brand fill').toBeGreaterThanOrEqual(TEXT)
    }
  })
  it('returns the declared palette for the default brand', () => {
    expect(resolveBrand('light', DEFAULT_BRAND)).toMatchObject({ brand: palette.light.brand, brandSoft: palette.light.brandSoft, adjusted: false })
    expect(resolveBrand('dark', DEFAULT_BRAND)).toMatchObject({ brand: palette.dark.brand, brandSoft: palette.dark.brandSoft, adjusted: false })
  })
  it('keeps a color that already passes and flags one that changed', () => {
    expect(resolveBrand('light', '#1d4ed8')).toMatchObject({ brand: '#1D4ED8', adjusted: false })
    expect(resolveBrand('light', '#9FE3DF').adjusted).toBe(true)
  })
  it('buildAntdTheme uses the adjusted primary for a pale firm color', () => {
    const t = buildAntdTheme('light', '#9FE3DF')
    expect(t.token?.colorPrimary).toBe(resolveBrand('light', '#9FE3DF').brand)
    expect(t.token?.colorPrimary).not.toBe('#9FE3DF')
    expect(contrastRatio(String(t.token?.colorPrimary), palette.light.surface)).toBeGreaterThanOrEqual(TEXT)
  })
  it('falls back to the default brand for an invalid color', () => {
    expect(resolveBrand('light', 'teal').brand).toBe(palette.light.brand)
  })
})

describe('glass layer: text against the worst backdrop behind each level', () => {
  // What can sit behind a glass surface: the canvas, each color field blob at its peak over the canvas and, for
  // levels 2 and 3 (they float over content), the darkest and lightest content colors. The backdrop is boosted by
  // the level's saturate() before the fill is composited over it, as the browser does.
  const field = (mode: Mode) => [palette[mode].canvas, ...colorField[mode].blobs.map((b) => composite(b.rgb, b.alpha, palette[mode].canvas))]
  const backdrops = (mode: Mode, lvl: 1 | 2 | 3) => [...field(mode), ...(lvl === 1 ? [] : colorField[mode].content)].map((b) => saturate(b, glassLevels.saturate[lvl]))
  const cases = (['light', 'dark'] as const).flatMap((mode) => ([1, 2, 3] as const).map((lvl) => [mode, lvl] as const))

  it('blob colors match their rgba strings', () => {
    for (const mode of ['light', 'dark'] as const)
      for (const b of colorField[mode].blobs) expect(parseRgba(b.color)).toEqual([b.rgb, b.alpha])
  })
  it.each(cases)('%s glass-%s keeps every text color at 5:1', (mode, lvl) => {
    const p = palette[mode]
    const g = glassLevels[mode]
    for (const back of backdrops(mode, lvl)) {
      const surface = composite(g.fill, g.alpha[lvl], back)
      for (const [name, fg] of [['text', p.text], ['text2', p.text2], ['text3', p.text3], ['ink', p.ink]] as const)
        expect(contrastRatio(fg, surface), `${mode} ${name} on glass-${lvl} over ${back}`).toBeGreaterThanOrEqual(TEXT)
    }
  })
  it.each(['light', 'dark'] as const)('%s levels grow more opaque and more blurred', (mode) => {
    const a = glassLevels[mode].alpha
    expect(a[1]).toBeLessThan(a[2])
    expect(a[2]).toBeLessThanOrEqual(a[3])
    expect(glassLevels.blur[1]).toBeLessThan(glassLevels.blur[2])
    expect(glassLevels.blur[2]).toBeLessThan(glassLevels.blur[3])
  })
  it.each(['light', 'dark'] as const)('%s dense surfaces stay near-opaque (alpha >= 0.92)', (mode) => {
    expect(parseRgba(glassLevels[mode].dense)[1]).toBeGreaterThanOrEqual(0.92)
    for (const back of field(mode)) {
      const surface = composite(...parseRgba(glassLevels[mode].dense), back)
      for (const fg of [palette[mode].text, palette[mode].text2, palette[mode].text3]) expect(contrastRatio(fg, surface)).toBeGreaterThanOrEqual(TEXT)
    }
  })
  it.each(['light', 'dark'] as const)('%s ink sidebar glass keeps its text at 5:1 over the field', (mode) => {
    const s = palette[mode].sidebar
    const [fill, alpha] = parseRgba(glassLevels[mode].tint.fill)
    for (const back of field(mode).map((b) => saturate(b, glassLevels.saturate[2]))) {
      const bg = composite(fill, alpha, back)
      for (const fg of [s.text, s.activeText, s.label]) expect(contrastRatio(fg, bg), `${mode} ${fg} on sidebar over ${back}`).toBeGreaterThanOrEqual(TEXT)
      // The selected item sits on its own fill over the glass.
      expect(contrastRatio(s.activeText, s.activeBg)).toBeGreaterThanOrEqual(TEXT)
    }
  })
  it.each(['light', 'dark'] as const)('%s focus ring on the glass reaches 3:1', (mode) => {
    const g = glassLevels[mode]
    for (const back of backdrops(mode, 3)) expect(contrastRatio(palette[mode].brand, composite(g.fill, g.alpha[3], back))).toBeGreaterThanOrEqual(UI)
  })
})

describe('signer colors in the field placer', () => {
  it.each(fixed.signerColors)('%s reads on white paper', (c) => {
    expect(contrastRatio(c, fixed.paper.bg)).toBeGreaterThanOrEqual(TEXT)
  })
})

describe('index.html no-flash script', () => {
  const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8')
  it.each(['light', 'dark'] as const)('uses the %s canvas and text from tokens.ts', (mode) => {
    const m = html.match(new RegExp(`${mode}:\\s*\\{\\s*bg:\\s*'(#[0-9A-Fa-f]{6})',\\s*fg:\\s*'(#[0-9A-Fa-f]{6})'`))
    expect(m, `no ${mode} entry in index.html`).not.toBeNull()
    expect(m![1].toUpperCase()).toBe(noFlash[mode].canvas)
    expect(m![2].toUpperCase()).toBe(noFlash[mode].text)
  })
  it('the theme-color meta tag starts on the light canvas', () => {
    expect(html).toMatch(new RegExp(`<meta name="theme-color" content="${noFlash.light.canvas}"`, 'i'))
  })
})
