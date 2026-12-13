import { theme, type ThemeConfig } from 'antd'
import { brand as appBrand } from '../config/brand'

/** Theme colors. primary comes from VITE_BRAND_COLOR (src/config/brand.ts). */
export const brand = {
  primary: appBrand.color,
  primaryDark: appBrand.colorDark, // lighter, reads better on dark backgrounds
  accent: '#6366f1', // indigo, used for AI highlights
  ai: '#7c3aed',
}

/** WCAG relative luminance and contrast of two #rrggbb colors. */
const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
const mix = (hex: string, to: string, t: number) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - t) + parseInt(to.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')}`

/**
 * The brand color adjusted until text in it (links, the selected menu item) and white text on it (primary buttons)
 * reach 5:1 in light mode, or until it reads at 5:1 on the dark surface. Any firm color stays recognizable.
 */
export function accessiblePrimary(hex: string, isDark: boolean): string {
  const bg = isDark ? '#121a21' : '#ffffff'
  let c = hex
  for (let i = 0; i < 20 && contrast(c, bg) < 5; i++) c = mix(c, isDark ? '#ffffff' : '#000000', 0.08)
  return c
}

const font =
  "'Inter Variable', Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"

export function buildTheme(isDark: boolean, compact: boolean): ThemeConfig {
  const algorithm = [isDark ? theme.darkAlgorithm : theme.defaultAlgorithm]
  if (compact) algorithm.push(theme.compactAlgorithm)
  const bgLayout = isDark ? '#0b1116' : '#f4f6f8'
  const bgContainer = isDark ? '#121a21' : '#ffffff'
  const border = isDark ? '#22303a' : '#e6eaee'
  const primary = accessiblePrimary(isDark ? brand.primaryDark : brand.primary, isDark)
  return {
    algorithm,
    cssVar: { key: 'tax0088' },
    hashed: false,
    token: {
      colorPrimary: primary,
      colorInfo: isDark ? '#38bdf8' : '#0369a1',
      colorLink: primary,
      colorSuccess: isDark ? '#4ade80' : '#15803d',
      colorWarning: isDark ? '#fbbf24' : '#b45309',
      colorError: isDark ? '#f87171' : '#b91c1c',
      // Secondary and placeholder text at 4.5:1 or better on both surfaces (WCAG AA).
      colorTextDescription: isDark ? '#9fb0bd' : '#55636f',
      colorTextTertiary: isDark ? '#9fb0bd' : '#55636f',
      colorTextPlaceholder: isDark ? '#8a9cab' : '#64727e',
      // Dark mode buttons put dark text on the light primary.
      ...(isDark ? { colorTextLightSolid: '#0b1116' } : {}),
      colorBgLayout: bgLayout,
      colorBgContainer: bgContainer,
      colorBgElevated: isDark ? '#16212a' : '#ffffff',
      colorBorderSecondary: border,
      colorBorder: isDark ? '#2b3b47' : '#d7dde3',
      colorTextBase: isDark ? '#e6edf2' : '#0f1b24',
      fontFamily: font,
      fontSize: 14,
      borderRadius: 10,
      borderRadiusLG: 14,
      controlHeight: compact ? 30 : 36,
      boxShadowTertiary: isDark ? '0 1px 2px rgba(0,0,0,.4)' : '0 1px 2px rgba(16,24,40,.05)',
    },
    components: {
      Layout: {
        bodyBg: bgLayout,
        headerBg: bgContainer,
        siderBg: bgContainer,
        headerHeight: 60,
        headerPadding: '0 20px',
      },
      Menu: {
        itemBg: 'transparent',
        subMenuItemBg: 'transparent',
        itemBorderRadius: 8,
        itemMarginInline: 8,
        itemHeight: compact ? 34 : 40,
        itemSelectedBg: `color-mix(in srgb, ${primary} ${isDark ? 12 : 7}%, transparent)`,
        itemSelectedColor: primary,
        itemHoverBg: isDark ? 'rgba(255,255,255,.05)' : 'rgba(15,27,36,.04)',
        activeBarBorderWidth: 0,
        iconSize: 16,
        groupTitleColor: isDark ? '#8a9cab' : '#64727e',
      },
      Card: { headerFontSize: 15 },
      Table: {
        headerBg: isDark ? '#16212a' : '#f8fafb',
        headerColor: isDark ? '#9fb0bd' : '#5b6b78',
        rowHoverBg: isDark ? '#17222b' : '#f6f9fa',
        borderColor: border,
      },
    },
  }
}
