import { theme, type ThemeConfig } from 'antd'
import { brand as appBrand } from '../config/brand'

/** Theme colors. primary comes from VITE_BRAND_COLOR (src/config/brand.ts). */
export const brand = {
  primary: appBrand.color,
  primaryDark: appBrand.colorDark, // lighter, reads better on dark backgrounds
  accent: '#6366f1', // indigo, used for AI highlights
  ai: '#7c3aed',
}

const font =
  "'Inter Variable', Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"

export function buildTheme(isDark: boolean, compact: boolean): ThemeConfig {
  const algorithm = [isDark ? theme.darkAlgorithm : theme.defaultAlgorithm]
  if (compact) algorithm.push(theme.compactAlgorithm)
  const bgLayout = isDark ? '#0b1116' : '#f4f6f8'
  const bgContainer = isDark ? '#121a21' : '#ffffff'
  const border = isDark ? '#22303a' : '#e6eaee'
  return {
    algorithm,
    cssVar: { key: 'tax0088' },
    hashed: false,
    token: {
      colorPrimary: isDark ? brand.primaryDark : brand.primary,
      colorInfo: isDark ? '#38bdf8' : '#0284c7',
      colorLink: isDark ? brand.primaryDark : brand.primary,
      colorSuccess: isDark ? '#4ade80' : '#16a34a',
      colorWarning: isDark ? '#fbbf24' : '#d97706',
      colorError: isDark ? '#f87171' : '#dc2626',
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
        itemSelectedBg: `color-mix(in srgb, ${isDark ? brand.primaryDark : brand.primary} ${isDark ? 12 : 9}%, transparent)`,
        itemSelectedColor: isDark ? brand.primaryDark : brand.primary,
        itemHoverBg: isDark ? 'rgba(255,255,255,.05)' : 'rgba(15,27,36,.04)',
        activeBarBorderWidth: 0,
        iconSize: 16,
        groupTitleColor: isDark ? '#6b7f8e' : '#8a98a5',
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
