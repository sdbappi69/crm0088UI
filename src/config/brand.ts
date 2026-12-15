/**
 * Branding from the build environment, so a project started from the seed changes its name, color and logo
 * without code changes:
 *   VITE_APP_NAME     shown in the header, the sign-in pages and document.title (default "CRM0088")
 *   VITE_BRAND_COLOR  the brand accent, a hex color (default: the Tidewater harbor teal, src/theme/tokens.ts).
 *                     A firm's own branding color replaces it after sign-in; both pass the contrast guard.
 *   VITE_LOGO_URL     an image URL for the logo; empty uses the built-in CRM0088 mark (src/components/ui/BrandMark.tsx)
 *
 * Its only import is src/theme/tokens.ts, which has none, so unit tests and Node scripts can load it directly.
 */
import { DEFAULT_BRAND, palette } from '../theme/tokens'

export const DEFAULT_APP_NAME = 'CRM0088'
export const DEFAULT_BRAND_COLOR = DEFAULT_BRAND.toLowerCase()

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

/** The color when it is a valid #rgb or #rrggbb hex value, otherwise the default. Always #rrggbb, lower case. */
export function normalizeColor(value: string | undefined | null): string {
  const v = (value ?? '').trim()
  if (!HEX.test(v)) return DEFAULT_BRAND_COLOR
  const h = v.slice(1).toLowerCase()
  return h.length === 3 ? `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}` : `#${h}`
}

/** Mixes a #rrggbb color with white; amount 0 keeps it, 1 gives white. Used for the dark-theme primary. */
export function lighten(hex: string, amount: number): string {
  const c = normalizeColor(hex)
  const a = Math.min(1, Math.max(0, amount))
  const ch = (i: number) => {
    const v = parseInt(c.slice(i, i + 2), 16)
    return Math.round(v + (255 - v) * a)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${ch(1)}${ch(3)}${ch(5)}`
}

export interface Brand {
  name: string
  color: string
  /** Lighter starting point for dark mode (the theme still runs it through the contrast guard). */
  colorDark: string
  logoUrl: string
}

export function readBrand(vars: { VITE_APP_NAME?: string; VITE_BRAND_COLOR?: string; VITE_LOGO_URL?: string }): Brand {
  const color = normalizeColor(vars.VITE_BRAND_COLOR)
  return {
    name: (vars.VITE_APP_NAME ?? '').trim() || DEFAULT_APP_NAME,
    color,
    colorDark: color === DEFAULT_BRAND_COLOR ? palette.dark.brand.toLowerCase() : lighten(color, 0.35),
    logoUrl: (vars.VITE_LOGO_URL ?? '').trim(),
  }
}

export const brand: Brand = readBrand(import.meta.env ?? {})

/** The assistant's display name, for example "CRM0088 AI". */
export const ASSISTANT_NAME = `${brand.name} AI`
