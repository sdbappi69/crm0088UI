import { describe, expect, it } from 'vitest'
import { contrastRatio, parseHex, toOklch, composite } from './contrast'
import { accentChips, accentFg, glassSurfaces } from './chartColors'
import { chart, palette, type Mode } from './tokens'

/*
 * The chart palette checks (tokens.ts chart). Color difference is OKLab Delta E x100; color vision deficiency uses the
 * Machado, Oliveira and Fernandes 2009 matrices at severity 1.0, applied in linear sRGB.
 */

type Vec = [number, number, number]
const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const PROTAN = [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998]
const DEUTAN = [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881]

/** Linear sRGB to OKLab. */
function oklabOfLinear([r, g, b]: Vec): Vec {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}

/** The color as seen with no deficiency (matrix null) or through a CVD matrix, in OKLab. */
function seen(hex: string, matrix: number[] | null): Vec {
  const c = parseHex(hex).map(toLinear) as Vec
  if (!matrix) return oklabOfLinear(c)
  const clamp = (v: number) => Math.min(1, Math.max(0, v))
  return oklabOfLinear([0, 1, 2].map((i) => clamp(matrix[i * 3] * c[0] + matrix[i * 3 + 1] * c[1] + matrix[i * 3 + 2] * c[2])) as Vec)
}

const deltaE = (a: Vec, b: Vec) => 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const cvdDeltaE = (a: string, b: string) => Math.min(deltaE(seen(a, PROTAN), seen(b, PROTAN)), deltaE(seen(a, DEUTAN), seen(b, DEUTAN)))
const normalDeltaE = (a: string, b: string) => deltaE(seen(a, null), seen(b, null))

const MODES = ['light', 'dark'] as const
const BAND: Record<Mode, [number, number]> = { light: [0.43, 0.78], dark: [0.48, 0.7] }
// OKLCH from 8-bit hex lands within rounding of the band edge (dark gold is 0.70002).
const EPS = 5e-4

describe('helpers', () => {
  it('Delta E of a color with itself is 0 and white to black is 100', () => {
    expect(normalDeltaE('#366BD3', '#366BD3')).toBe(0)
    expect(normalDeltaE('#FFFFFF', '#000000')).toBeCloseTo(100, 0)
  })
  it('the CVD matrices keep grays gray (rows sum to 1)', () => {
    for (const m of [PROTAN, DEUTAN]) for (let r = 0; r < 3; r++) expect(m[r * 3] + m[r * 3 + 1] + m[r * 3 + 2]).toBeCloseTo(1, 4)
    expect(deltaE(seen('#777777', PROTAN), seen('#777777', null))).toBeLessThan(0.5)
  })
  it('protan vision confuses red and green more than normal vision does', () => {
    expect(cvdDeltaE('#D62728', '#2CA02C')).toBeLessThan(normalDeltaE('#D62728', '#2CA02C') / 2)
  })
})

describe.each(MODES)('categorical palette, %s', (mode) => {
  const c = chart[mode].categorical
  const pairs = c.slice(0, -1).map((x, i) => [x, c[i + 1]] as const)

  it('has six slots', () => expect(c).toHaveLength(6))
  it('adjacent slots stay apart for protan and deutan vision (Delta E >= 8)', () => {
    for (const [a, b] of pairs) expect(cvdDeltaE(a, b), `${a} ${b}`).toBeGreaterThanOrEqual(8)
  })
  it('adjacent slots stay apart for normal vision (Delta E >= 15)', () => {
    for (const [a, b] of pairs) expect(normalDeltaE(a, b), `${a} ${b}`).toBeGreaterThanOrEqual(15)
  })
  it('slots 1 to 3 pass all pairs for CVD (Delta E >= 8)', () => {
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(cvdDeltaE(c[i], c[j]), `${c[i]} ${c[j]}`).toBeGreaterThanOrEqual(8)
  })
  it('every slot sits inside the lightness band with chroma >= 0.10', () => {
    for (const x of c) {
      const [L, C] = toOklch(x)
      expect(L, `${x} L`).toBeGreaterThanOrEqual(BAND[mode][0] - EPS)
      expect(L, `${x} L`).toBeLessThanOrEqual(BAND[mode][1] + EPS)
      expect(C, `${x} C`).toBeGreaterThanOrEqual(0.1)
    }
  })
  it('every slot reaches 3:1 on the chart surface, except the documented relief slots', () => {
    c.forEach((x, i) => {
      const ratio = contrastRatio(x, chart[mode].surface)
      if ((chart.relief[mode] as readonly number[]).includes(i + 1)) expect(ratio, `${x} is relief`).toBeLessThan(3)
      else expect(ratio, x).toBeGreaterThanOrEqual(3)
    })
  })
  it('the surfaces are the declared light white and dark surface', () => {
    expect(chart[mode].surface).toBe(mode === 'light' ? '#FFFFFF' : '#12212A')
  })
})

describe.each(MODES)('ordinal ramp, %s', (mode) => {
  const ramp = chart[mode].ordinal
  const L = ramp.map((x) => toOklch(x)[0])

  it('is monotone in lightness, in the right direction (step 1 lightest in light mode, darkest in dark mode)', () => {
    for (let i = 1; i < L.length; i++) {
      if (mode === 'light') expect(L[i]).toBeLessThan(L[i - 1])
      else expect(L[i]).toBeGreaterThan(L[i - 1])
    }
  })
  it('adjacent steps differ by at least 0.06 in OKLCH L', () => {
    for (let i = 1; i < L.length; i++) expect(Math.abs(L[i] - L[i - 1]), `${ramp[i - 1]} ${ramp[i]}`).toBeGreaterThanOrEqual(0.06)
  })
  it('the light end keeps 2:1 on the chart surface', () => {
    expect(contrastRatio(ramp[0], chart[mode].surface)).toBeGreaterThanOrEqual(2)
  })
})

describe.each(MODES)('chart neutrals and chart text on the worst glass-1 backdrop, %s', (mode) => {
  const p = palette[mode]
  const card = glassSurfaces(mode, 1)
  const min = (fg: string, bgs: string[]) => Math.min(...bgs.map((b) => contrastRatio(fg, b)))

  it('"Other" reaches 3:1', () => {
    expect(min(chart[mode].other, card)).toBeGreaterThanOrEqual(3)
  })
  it('the grid stays recessive and the axis sits between grid and text3', () => {
    const grid = min(chart[mode].grid, card)
    const axis = min(chart[mode].axis, card)
    expect(grid).toBeLessThan(1.5)
    expect(axis).toBeGreaterThan(grid)
    expect(axis).toBeLessThan(min(p.text3, card))
  })
  it('axis labels, legend and value labels (text, text2, text3) reach 5:1', () => {
    for (const fg of [p.text, p.text2, p.text3]) expect(min(fg, card), fg).toBeGreaterThanOrEqual(5)
  })
  it('the tooltip text (glass-3 over the field and over content) reaches 5:1', () => {
    for (const fg of [p.text, p.text2]) expect(min(fg, glassSurfaces(mode, 3, true)), fg).toBeGreaterThanOrEqual(5)
  })
  it('the table view text on the dense surface reaches 5:1', () => {
    for (const fg of [p.text, p.text2, p.text3]) expect(min(fg, [composite(chart[mode].surface, 0.96, p.canvas)]), fg).toBeGreaterThanOrEqual(5)
  })
})

describe.each(MODES)('stat card accent chips, %s', (mode) => {
  it.each([1, 2, 3, 4, 5, 6])('slot %s icon reaches 3:1 on its chip (slot color or its fallback tone)', (slot) => {
    const fg = accentFg(mode, slot)
    for (const chip of accentChips(mode, slot)) expect(contrastRatio(fg, chip), `${fg} on ${chip}`).toBeGreaterThanOrEqual(3)
  })
  it('uses the slot color whenever it passes', () => {
    const own = [1, 2, 3, 4, 5, 6].filter((s) => accentFg(mode, s) === chart[mode].categorical[s - 1])
    // Light: blue, magenta, violet keep their own color; teal, orange and gold fall back. Dark: all six keep theirs.
    expect(own).toEqual(mode === 'light' ? [2, 4, 6] : [1, 2, 3, 4, 5, 6])
  })
})
