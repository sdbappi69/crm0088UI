import { theme, type ThemeConfig } from 'antd'
import type { ConfigProviderProps } from 'antd/es/config-provider'
import { mixOklab } from './contrast'
import { resolveBrand, type BrandColors } from './brandColors'
import { fonts, layout, motion, palette, radius, shadow, typography, WHITE, type Mode } from './tokens'

/** The glass fills in effect (global.css swaps them for solid surfaces under Reduce transparency). */
const GLASS = { 1: 'var(--glass-1)', 2: 'var(--glass-2)', 3: 'var(--glass-3)', tint: 'var(--glass-tint)' } as const

export interface ThemeOptions {
  /** The compact density preference (smaller controls). */
  compact?: boolean
}

/**
 * The antd theme for a mode and a brand color (a firm's branding.brandColor, else VITE_BRAND_COLOR). Component tokens
 * were checked against node_modules/antd/es/<component>/style token types of the installed antd 6.
 */
export function buildAntdTheme(mode: Mode, brandColor: string | null | undefined, opts: ThemeOptions = {}, brand: BrandColors = resolveBrand(mode, brandColor)): ThemeConfig {
  const p = palette[mode]
  const isDark = mode === 'dark'
  const algorithm = [isDark ? theme.darkAlgorithm : theme.defaultAlgorithm]
  if (opts.compact) algorithm.push(theme.compactAlgorithm)
  const controlHeight = opts.compact ? layout.controlHeightSM : layout.controlHeight
  const focusRing = `0 0 0 2px color-mix(in srgb, ${brand.brand} 28%, transparent)`
  const s = shadow[mode]
  return {
    algorithm,
    cssVar: { key: 'crm0088' },
    hashed: false,
    token: {
      colorPrimary: brand.brand,
      colorLink: brand.brand,
      colorLinkHover: brand.brandHover,
      colorLinkActive: brand.brandHover,
      colorSuccess: p.tone.success.fg,
      colorWarning: p.tone.warning.fg,
      colorError: p.tone.danger.fg,
      colorInfo: p.tone.info.fg,
      // Status backgrounds and borders from the tone pairs (antd's derived ones turn muddy from dark foregrounds).
      colorSuccessBg: p.tone.success.bg,
      colorSuccessBorder: mixOklab(p.tone.success.bg, p.tone.success.fg, 0.3),
      colorWarningBg: p.tone.warning.bg,
      colorWarningBorder: mixOklab(p.tone.warning.bg, p.tone.warning.fg, 0.3),
      colorErrorBg: p.tone.danger.bg,
      colorErrorBorder: mixOklab(p.tone.danger.bg, p.tone.danger.fg, 0.3),
      colorInfoBg: p.tone.info.bg,
      colorInfoBorder: mixOklab(p.tone.info.bg, p.tone.info.fg, 0.3),
      colorBgLayout: p.canvas,
      colorBgContainer: p.surface,
      // Overlays (menus, select and picker popups, popovers, notifications, messages) are glass-3; see global.css.
      colorBgElevated: GLASS[3],
      colorBorder: p.inputBorder,
      colorBorderSecondary: p.hairline,
      colorSplit: p.hairline,
      colorText: p.text,
      colorTextHeading: p.ink,
      colorTextSecondary: p.text2,
      colorTextTertiary: p.text3,
      colorTextDescription: p.text2,
      colorTextPlaceholder: p.text3,
      colorTextQuaternary: p.text3,
      colorTextLightSolid: brand.primaryText,
      colorFillAlter: p.surfaceSubtle,
      controlItemBgActive: brand.brandSoft,
      controlItemBgActiveHover: brand.brandSoft,
      controlOutline: `color-mix(in srgb, ${brand.brand} 28%, transparent)`,
      controlOutlineWidth: 2,
      fontFamily: fonts.sans,
      fontSize: typography.body.size,
      lineHeight: typography.body.line / typography.body.size,
      borderRadius: radius.md,
      borderRadiusLG: radius.lg,
      borderRadiusSM: radius.sm,
      borderRadiusXS: radius.xs,
      controlHeight,
      controlHeightSM: layout.controlHeightSM,
      controlHeightLG: layout.controlHeightLG,
      boxShadow: s.md,
      boxShadowSecondary: s.lg,
      boxShadowTertiary: s.sm,
      motionDurationFast: `${motion.duration / 1000 / 2}s`,
      motionDurationMid: `${motion.duration / 1000}s`,
      motionDurationSlow: `${(motion.duration * 1.5) / 1000}s`,
      motionEaseOut: motion.easing,
      motionEaseInOut: motion.easing,
      wireframe: false,
    },
    components: {
      // Layouts are clear so the color field (global.css) shows; the canvas color itself is on <html>.
      Layout: { bodyBg: 'transparent', headerBg: 'transparent', siderBg: 'transparent', headerHeight: layout.headerHeight, headerPadding: `0 ${layout.pagePadding}px`, triggerBg: p.sidebar.bg },
      Menu: {
        darkItemBg: 'transparent',
        darkSubMenuItemBg: 'transparent',
        darkPopupBg: p.sidebar.bg,
        darkItemColor: p.sidebar.text,
        darkItemHoverBg: p.sidebar.hover,
        darkItemHoverColor: p.sidebar.activeText,
        darkItemSelectedBg: p.sidebar.activeBg,
        darkItemSelectedColor: p.sidebar.activeText,
        darkGroupTitleColor: p.sidebar.label,
        itemBorderRadius: radius.md,
        itemHeight: layout.menuItemHeight,
        itemMarginInline: 12,
        itemMarginBlock: 2,
        iconSize: layout.menuIconSize,
        collapsedIconSize: layout.menuIconSize,
        iconMarginInlineEnd: 12,
        groupTitleFontSize: typography.eyebrow.size,
        groupTitleLineHeight: typography.eyebrow.line / typography.eyebrow.size,
        itemSelectedBg: brand.brandSoft,
        itemSelectedColor: isDark ? p.text : brand.brand,
        itemHoverBg: p.hoverOverlay,
        activeBarBorderWidth: 0,
        collapsedWidth: layout.sidebarCollapsed,
      },
      Button: {
        // The primary call to action is ink in light mode and the brand in dark mode, with its own text color.
        colorPrimary: brand.primaryFill,
        colorPrimaryHover: brand.primaryFillHover,
        colorPrimaryActive: brand.primaryFillHover,
        primaryColor: brand.primaryText,
        defaultBorderColor: p.inputBorder,
        defaultHoverBorderColor: p.ink,
        defaultHoverColor: p.ink,
        defaultActiveBorderColor: p.ink,
        defaultActiveColor: p.ink,
        defaultBg: p.surface,
        borderRadius: radius.pill,
        borderRadiusLG: radius.pill,
        borderRadiusSM: radius.pill,
        fontWeight: 600,
        primaryShadow: 'none',
        defaultShadow: 'none',
        dangerShadow: 'none',
        paddingInline: 18,
        textHoverBg: p.hoverOverlay,
      },
      Card: { headerFontSize: typography.h3.size, bodyPadding: 24, headerPadding: 24, borderRadiusLG: radius.lg, headerBg: 'transparent' },
      Table: {
        headerBg: p.surfaceSubtle,
        headerColor: p.text2,
        headerSplitColor: 'transparent',
        rowHoverBg: p.surfaceSubtle,
        rowSelectedBg: brand.brandSoft,
        rowSelectedHoverBg: brand.brandSoft,
        borderColor: p.hairline,
        cellPaddingBlock: 14,
        cellPaddingInline: 16,
        cellPaddingBlockMD: 12,
        cellPaddingInlineMD: 16,
        headerBorderRadius: radius.lg,
        footerBg: p.surfaceSubtle,
        headerSortActiveBg: p.surfaceSubtle,
        headerSortHoverBg: p.surfaceSubtle,
        bodySortBg: 'transparent',
      },
      Tag: { defaultBg: p.tone.neutral.bg, defaultColor: p.tone.neutral.fg, borderRadiusSM: radius.pill },
      Input: { activeBorderColor: brand.brand, hoverBorderColor: p.text2, activeShadow: focusRing, paddingInline: 12 },
      InputNumber: { activeBorderColor: brand.brand, hoverBorderColor: p.text2, activeShadow: focusRing },
      Select: { activeBorderColor: brand.brand, hoverBorderColor: p.text2, activeOutlineColor: `color-mix(in srgb, ${brand.brand} 28%, transparent)`, optionSelectedBg: brand.brandSoft, optionSelectedColor: p.text },
      DatePicker: { activeBorderColor: brand.brand, hoverBorderColor: p.text2, activeShadow: focusRing },
      Segmented: {
        trackBg: p.tray,
        trackPadding: 3,
        itemSelectedBg: brand.primaryFill,
        itemSelectedColor: brand.primaryText,
        itemColor: p.text2,
        itemHoverColor: p.ink,
        itemHoverBg: p.hoverOverlay,
        borderRadius: radius.pill,
        borderRadiusSM: radius.pill,
        borderRadiusLG: radius.pill,
        borderRadiusXS: radius.pill,
      },
      Tabs: { inkBarColor: brand.brand, itemSelectedColor: p.ink, itemActiveColor: p.ink, itemHoverColor: p.ink, itemColor: p.text2, titleFontSize: typography.body.size, horizontalMargin: '0 0 24px 0' },
      Modal: { borderRadiusLG: radius.xl, titleFontSize: typography.h2.size, titleLineHeight: typography.h2.line / typography.h2.size, contentBg: GLASS[3], headerBg: 'transparent', footerBg: 'transparent' },
      Drawer: { footerPaddingBlock: 16, footerPaddingInline: 24, colorBgElevated: GLASS[3] },
      Notification: { colorBgElevated: GLASS[3] },
      Message: { contentBg: GLASS[3] },
      Popover: { colorBgElevated: GLASS[3] },
      FloatButton: { colorBgElevated: GLASS[2] },
      Badge: { textFontWeight: 600, dotSize: 8 },
      Avatar: { groupOverlapping: -8, groupBorderColor: p.surface, containerSize: layout.avatar },
      // Tooltips are ink glass with white text in both modes (contrast.test.ts checks the tint).
      Tooltip: { maxWidth: 280, colorBgSpotlight: GLASS.tint, colorTextLightSolid: WHITE },
      Pagination: { itemActiveBg: brand.primaryFill, itemActiveColor: brand.primaryText, itemActiveColorHover: brand.primaryText, borderRadius: radius.pill, itemBg: 'transparent' },
      Steps: { iconSize: 28, dotSize: 8 },
      Statistic: { contentFontSize: typography.kpi.size, titleFontSize: typography.small.size },
      Breadcrumb: { itemColor: p.text2, linkColor: p.text2, linkHoverColor: brand.brand, lastItemColor: p.text, separatorColor: p.text3 },
      Checkbox: { borderRadiusSM: radius.xs },
      Switch: { colorPrimary: brand.brand, colorPrimaryHover: brand.brandHover },
      Dropdown: { borderRadiusLG: radius.md },
    },
  }
}

/**
 * ConfigProvider component settings that tokens cannot express: they add classes styled in global.css (pill tags,
 * the serif titles of modals and drawers, the table card). Set here so the design system stays in one module.
 */
export const componentClassNames: Pick<ConfigProviderProps, 'table' | 'modal' | 'drawer' | 'card' | 'tag' | 'pagination'> = {
  table: { className: 'app-table' },
  modal: { classNames: { root: 'app-modal' } },
  drawer: { classNames: { root: 'app-drawer' } },
  card: { className: 'app-card' },
  tag: { className: 'app-tag' },
  pagination: { className: 'app-pagination' },
}
