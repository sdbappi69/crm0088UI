import { contrastRatio, ensureContrast, mixOklab, toOklch, fromOklch } from './contrast'
import { DEFAULT_BRAND, gradient, palette, WHITE, type Mode } from './tokens'

/** The brand-dependent colors of one mode, after the contrast guard. */
export interface BrandColors {
  brand: string
  brandHover: string
  brandSoft: string
  primaryFill: string
  primaryFillHover: string
  primaryText: string
  /** Base of the signature gradient (always the light-mode fill, so white text stays readable on it). */
  gradientBase: string
  /** The gradient's resolved stops, the same mix the CSS does with color-mix(in oklab, ...). */
  gradientStops: string[]
  /** True when the requested color had to change to reach the contrast targets. */
  adjusted: boolean
  /** The requested color, normalized. */
  requested: string
}

const MIN = 5
const norm = (hex: string) => hex.toUpperCase()
const shiftL = (hex: string, dl: number) => {
  const [L, C, H] = toOklch(hex)
  return fromOklch([Math.min(0.98, Math.max(0.02, L + dl)), C, H])
}

/** The gradient stops for a base color (white text must reach 5:1 on each). */
export function gradientStopsFor(base: string): string[] {
  return gradient.stops.map((s) => mixOklab(base, s.toward === 'white' ? WHITE : gradient.deep, s.amount))
}

/** Light-mode brand: readable as text on surface, canvas, tray and its soft tint, and under white text as a fill. */
function lightBrand(color: string) {
  const p = palette.light
  let brand = ensureContrast(color, [p.surface, p.canvas, p.tray, WHITE], MIN, 'darken')
  let soft = mixOklab(brand, p.surface, 0.86)
  for (let i = 0; i < 20 && contrastRatio(brand, soft) < MIN; i++) {
    brand = ensureContrast(brand, [soft], MIN, 'darken')
    soft = mixOklab(brand, p.surface, 0.86)
  }
  return { brand, soft }
}

function gradientBaseFor(brandLight: string) {
  let base = brandLight
  for (let i = 0; i < 40 && gradientStopsFor(base).some((s) => contrastRatio(WHITE, s) < MIN); i++) base = shiftL(base, -0.01)
  return base
}

/**
 * Resolves the brand colors for a mode. The default brand returns the declared palette exactly; any other color (a
 * firm's branding.brandColor or VITE_BRAND_COLOR) goes through ensureContrast so it reaches 5:1 against the surfaces
 * of its mode and under the text that sits on it as a fill.
 */
export function resolveBrand(mode: Mode, color: string | null | undefined): BrandColors {
  const requested = norm(color && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color) ? color : DEFAULT_BRAND)
  const p = palette[mode]
  if (requested === norm(DEFAULT_BRAND)) {
    return {
      brand: p.brand,
      brandHover: p.brandHover,
      brandSoft: p.brandSoft,
      primaryFill: p.primaryFill,
      primaryFillHover: p.primaryFillHover,
      primaryText: p.primaryText,
      gradientBase: palette.light.brand,
      gradientStops: gradientStopsFor(palette.light.brand),
      adjusted: false,
      requested,
    }
  }
  const light = lightBrand(requested)
  const gradientBase = gradientBaseFor(light.brand)
  const adjusted = norm(light.brand) !== requested
  if (mode === 'light') {
    return {
      brand: light.brand,
      brandHover: shiftL(light.brand, -0.06),
      brandSoft: light.soft,
      primaryFill: p.primaryFill,
      primaryFillHover: p.primaryFillHover,
      primaryText: p.primaryText,
      gradientBase,
      gradientStops: gradientStopsFor(gradientBase),
      adjusted,
      requested,
    }
  }
  // Dark mode: the brand is text on the dark surfaces and the fill of the primary button under dark text.
  let brand = ensureContrast(requested, [p.surface, p.canvas, p.tray, p.elevated, p.primaryText], MIN, 'lighten')
  let soft = mixOklab(brand, p.surface, 0.72)
  for (let i = 0; i < 20 && contrastRatio(brand, soft) < MIN; i++) {
    brand = ensureContrast(brand, [soft], MIN, 'lighten')
    soft = mixOklab(brand, p.surface, 0.72)
  }
  const hover = ensureContrast(shiftL(brand, 0.06), [p.primaryText], MIN, 'lighten')
  return {
    brand,
    brandHover: hover,
    brandSoft: soft,
    primaryFill: brand,
    primaryFillHover: hover,
    primaryText: p.primaryText,
    gradientBase,
    gradientStops: gradientStopsFor(gradientBase),
    adjusted: norm(brand) !== requested,
    requested,
  }
}
