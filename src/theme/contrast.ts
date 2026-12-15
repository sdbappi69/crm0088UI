/**
 * Color math without dependencies: WCAG 2.x contrast, OKLab/OKLCH conversion and mixing, and ensureContrast, which
 * moves a color's OKLCH lightness until it reaches a contrast target against every background.
 */

import { BLACK, WHITE } from './tokens'

type RGB = [number, number, number]

/** #rgb or #rrggbb to 0..1 sRGB channels. */
export function parseHex(hex: string): RGB {
  let h = hex.trim().replace('#', '')
  if (h.length === 3) h = h.replace(/(.)/g, '$1$1')
  if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error(`Not a hex color: ${hex}`)
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB
}

export function toHex([r, g, b]: RGB): string {
  return `#${[r, g, b].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
}

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const toGamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)

/** WCAG 2.x relative luminance. */
export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map(toLinear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG 2.x contrast ratio, 1 to 21. */
export function contrastRatio(fg: string, bg: string): number {
  const [a, b] = [luminance(fg), luminance(bg)].sort((x, y) => y - x)
  return (a + 0.05) / (b + 0.05)
}

export function toOklab(hex: string): RGB {
  const [r, g, b] = parseHex(hex).map(toLinear)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}

export function fromOklab([L, A, B]: RGB): string {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  const rgb: RGB = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
  return toHex(rgb.map((v) => toGamma(Math.min(1, Math.max(0, v)))) as RGB)
}

/** OKLCH as [L 0..1, C, H degrees]. */
export function toOklch(hex: string): RGB {
  const [L, a, b] = toOklab(hex)
  return [L, Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360]
}

export function fromOklch([L, C, H]: RGB): string {
  const h = (H * Math.PI) / 180
  return fromOklab([L, C * Math.cos(h), C * Math.sin(h)])
}

/** Same as CSS color-mix(in oklab, a (1 - t), b t). */
export function mixOklab(a: string, b: string, t: number): string {
  const x = toOklab(a)
  const y = toOklab(b)
  return fromOklab(x.map((v, i) => v * (1 - t) + y[i] * t) as RGB)
}

/**
 * The color, with its OKLCH lightness moved (darker by default, lighter with 'lighten') in small steps until it reaches
 * `min` contrast against every background. Hue and chroma are kept where the gamut allows, so a firm's color stays
 * recognizable. Returns the input unchanged (normalized to upper case) when it already passes.
 */
export function ensureContrast(color: string, backgrounds: readonly string[], min: number, direction: 'darken' | 'lighten' = 'darken'): string {
  const passes = (c: string) => backgrounds.every((bg) => contrastRatio(c, bg) >= min)
  const start = toHex(parseHex(color))
  if (passes(start)) return start
  const [L0, C, H] = toOklch(start)
  const step = direction === 'darken' ? -0.005 : 0.005
  for (let L = L0 + step; L > 0 && L < 1; L += step) {
    // Chroma shrinks toward the ends so the color stays inside sRGB instead of clipping to another hue.
    const c = fromOklch([L, C * Math.min(1, (direction === 'darken' ? L : 1 - L) / 0.25), H])
    if (passes(c)) return c
  }
  return direction === 'darken' ? BLACK : WHITE
}

/** Mode-aware ensureContrast: light mode darkens, dark mode lightens. */
export const ensureContrastFor = (mode: 'light' | 'dark', color: string, backgrounds: readonly string[], min: number) =>
  ensureContrast(color, backgrounds, min, mode === 'light' ? 'darken' : 'lighten')

/** Source-over compositing in sRGB, as browsers blend: fg at `alpha` over an opaque bg. */
export function composite(fg: string, alpha: number, bg: string): string {
  const f = parseHex(fg)
  const b = parseHex(bg)
  return toHex(f.map((v, i) => v * alpha + b[i] * (1 - alpha)) as RGB)
}

/** The CSS saturate() filter (the Filter Effects matrix), applied to an opaque color. */
export function saturate(hex: string, s: number): string {
  const [r, g, b] = parseHex(hex)
  const m = [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s]
  return toHex([m[0] * r + m[1] * g + m[2] * b, m[3] * r + m[4] * g + m[5] * b, m[6] * r + m[7] * g + m[8] * b] as RGB)
}

/** rgba(r,g,b,a) with 0..255 channels to [#rrggbb, alpha]. */
export function parseRgba(css: string): [string, number] {
  const m = css.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)/)
  if (!m) throw new Error(`Not an rgba color: ${css}`)
  return [toHex([+m[1] / 255, +m[2] / 255, +m[3] / 255]), m[4] === undefined ? 1 : Number(m[4])]
}
