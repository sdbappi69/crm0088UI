/**
 * Tidewater: the design tokens of the app. This is the ONLY file in src with raw color values (npm run lint:colors
 * enforces it). Everything else reads these through the antd theme (antdTheme.ts) or the --app-* CSS custom
 * properties (cssVars.ts, global.css).
 *
 * Concept: Georgia coast. A deep harbor teal brand accent, a navy ink for text and primary actions, cool mist
 * neutrals. Teal rather than green so the brand is never confused with success states.
 *
 * Every text pair is at least 5:1 and every input border and focus ring at least 3:1 (src/theme/contrast.test.ts).
 * This file has no imports so Node scripts and unit tests can load it directly.
 */

export const DEFAULT_BRAND = '#0B6875'

/** Status and feedback tones: fg is text or icon color on its own bg (and on the surfaces). */
export const TONES = ['neutral', 'brand', 'info', 'success', 'warning', 'danger', 'review'] as const
export type Tone = (typeof TONES)[number]

const light = {
  canvas: '#F3F6F7',
  tray: '#E7EEF0',
  surface: '#FFFFFF',
  elevated: '#FFFFFF',
  surfaceSubtle: '#F7F9FA',
  ink: '#0D2230',
  text: '#1A2E3A',
  text2: '#475B66',
  text3: '#52656F',
  brand: DEFAULT_BRAND,
  brandHover: '#095561',
  brandSoft: '#DCEEF0',
  /** Fill of the primary button and its text. Ink in light mode. */
  primaryFill: '#0D2230',
  primaryFillHover: '#17394A',
  primaryText: '#FFFFFF',
  hairline: '#DCE4E8',
  // The reference #8496A0 reaches only 2.8:1 on the canvas; darkened just enough for 3:1 on canvas and tray.
  inputBorder: '#7A8B95',
  /** Translucent overlays for hover states on the surfaces. */
  hoverOverlay: 'rgba(13,34,48,.04)',
  tone: {
    neutral: { fg: '#3D505A', bg: '#E9EEF0' },
    brand: { fg: DEFAULT_BRAND, bg: '#DCEEF0' },
    info: { fg: '#2A57B0', bg: '#E5EDFA' },
    success: { fg: '#18703F', bg: '#E2F2E8' },
    warning: { fg: '#8A4F00', bg: '#FCEFD9' },
    danger: { fg: '#B0261C', bg: '#FBE7E5' },
    review: { fg: '#5B3DB5', bg: '#EEE9FB' },
  },
  sidebar: {
    bg: '#0D2230',
    text: '#C3D3D9',
    activeBg: '#17394A',
    activeText: '#FFFFFF',
    label: '#7FD3D0',
    hover: 'rgba(255,255,255,.06)',
    divider: 'rgba(255,255,255,.10)',
  },
  /** Focus ring on the ink sidebar and on the gradient. */
  focusOnDark: '#7FD3D0',
  scrollbar: '#B8C6CD',
} as const

const dark = {
  canvas: '#091319',
  tray: '#0E1B22',
  surface: '#12212A',
  elevated: '#182A34',
  surfaceSubtle: '#15252E',
  ink: '#E6EEF1',
  text: '#E6EEF1',
  text2: '#A6B7BE',
  text3: '#8FA2AA',
  brand: '#5BC6C4',
  brandHover: '#7FD3D0',
  brandSoft: '#123B42',
  primaryFill: '#5BC6C4',
  primaryFillHover: '#7FD3D0',
  primaryText: '#05262B',
  hairline: '#22343E',
  inputBorder: '#5A6F79',
  hoverOverlay: 'rgba(255,255,255,.04)',
  tone: {
    neutral: { fg: '#C2CFD5', bg: '#1E2E37' },
    brand: { fg: '#5BC6C4', bg: '#123B42' },
    info: { fg: '#8DB4F5', bg: '#15284A' },
    success: { fg: '#5FCB8F', bg: '#0F3324' },
    warning: { fg: '#F2B35B', bg: '#3A2A10' },
    danger: { fg: '#FF8C82', bg: '#3D1714' },
    review: { fg: '#B8A5F6', bg: '#261F42' },
  },
  sidebar: {
    bg: '#060E13',
    text: '#A6B7BE',
    activeBg: '#123B42',
    activeText: '#E6EEF1',
    label: '#7FD3D0',
    hover: 'rgba(255,255,255,.05)',
    divider: 'rgba(255,255,255,.08)',
  },
  focusOnDark: '#7FD3D0',
  scrollbar: '#2C404B',
} as const

export type Mode = 'light' | 'dark'
type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> }
export type Palette = Widen<typeof light>

export const palette: { light: Palette; dark: Palette } = { light, dark }

/** Literal palette values, for tests that check exact declared pairs. */
export const declaredPalette = { light, dark } as const

/** White text, used on the gradient and on ink fills. */
export const WHITE = '#FFFFFF'
export const BLACK = '#000000'

/**
 * The signature gradient "Tidewater". The CSS builds it from the brand (fill) color with color-mix in oklab, so a
 * firm's brand flows into it: each stop mixes the base with `toward` by `amount`. reference is the design
 * reference for the default brand; contrast.test.ts checks white text on both.
 */
export const gradient = {
  angle: 135,
  deep: '#0D2230',
  stops: [
    { at: 0, toward: 'white', amount: 0.04 },
    { at: 45, toward: 'deep', amount: 0.14 },
    { at: 100, toward: 'deep', amount: 0.86 },
  ],
  reference: ['#106F79', '#0E5F6C', '#0D2A3A'],
  /** Ledger-line texture and glow on the sign-in panel (white at low opacity). */
  rule: 'rgba(255,255,255,.06)',
  glow: 'rgba(127,211,208,.22)',
} as const

/** Chips and tiles on the signature gradient (white at low opacity). The glass layer for the app is glassLevels. */
export const glass = {
  bg: 'rgba(255,255,255,.06)',
  bgStrong: 'rgba(255,255,255,.12)',
  border: 'rgba(255,255,255,.10)',
  blur: '12px',
} as const

/**
 * The glass layer: translucent surfaces with backdrop blur, a lighter top edge, a soft sheen and a layered shadow.
 * An original take on the frosted look of current mobile systems, in Tidewater neutrals.
 *
 *   1 subtle:   in-flow surfaces on the color field (page header band, filter bar, stat cards, cards, pills)
 *   2 standard: chrome that floats over content (sidebar, mobile bottom bar, floating buttons, toasts)
 *   3 elevated: the sticky header, the Cmd K search and overlays (modals, drawers, menus, popovers)
 *
 * Fill alphas are set by contrast, not taste: contrast.test.ts composites each fill over the worst backdrop it can
 * sit on (the color field for level 1; the field plus the darkest and lightest content for levels 2 and 3, after
 * the saturate() boost) and requires every text color to keep 5:1. Data-dense surfaces (table bodies, inputs,
 * the document previewer) use `dense` instead: near-opaque, no blur.
 */
export const glassLevels = {
  light: {
    fill: '#FFFFFF',
    alpha: { 1: 0.62, 2: 0.92, 3: 0.94 },
    /** Outer hairline and the lighter top edge (inset highlight). */
    edge: 'rgba(13,34,48,.08)',
    highlight: 'rgba(255,255,255,.95)',
    sheen: 'rgba(255,255,255,.5)',
    shadow: {
      1: '0 1px 2px rgba(13,34,48,.05), 0 4px 12px -6px rgba(13,34,48,.10)',
      2: '0 2px 6px rgba(13,34,48,.06), 0 12px 28px -12px rgba(13,34,48,.18)',
      3: '0 4px 10px rgba(13,34,48,.06), 0 24px 48px -16px rgba(13,34,48,.24)',
    },
    dense: 'rgba(255,255,255,.96)',
    /** The sidebar keeps its ink tint: ink glass with light text in both modes. */
    tint: { fill: 'rgba(13,34,48,.88)', edge: 'rgba(255,255,255,.08)', highlight: 'rgba(255,255,255,.10)' },
  },
  dark: {
    fill: '#12212A',
    alpha: { 1: 0.62, 2: 0.92, 3: 0.94 },
    edge: 'rgba(255,255,255,.08)',
    highlight: 'rgba(255,255,255,.10)',
    sheen: 'rgba(255,255,255,.05)',
    shadow: {
      1: '0 1px 2px rgba(0,0,0,.25)',
      2: '0 2px 6px rgba(0,0,0,.3), 0 16px 32px -12px rgba(0,0,0,.45)',
      3: '0 4px 12px rgba(0,0,0,.35), 0 24px 48px -16px rgba(0,0,0,.6)',
    },
    dense: 'rgba(18,33,42,.96)',
    tint: { fill: 'rgba(6,14,19,.82)', edge: 'rgba(255,255,255,.07)', highlight: 'rgba(255,255,255,.06)' },
  },
  /** Backdrop blur in px and saturate() per level. */
  blur: { 1: 12, 2: 20, 3: 32 },
  saturate: { 1: 1.6, 2: 1.7, 3: 1.8 },
  /** Hover raises one level; pressed compresses slightly. */
  pressScale: 0.98,
  duration: 180,
} as const

/**
 * The calm color field behind the glass: three large soft blobs (radial gradients, no filter) that drift slowly.
 * Each is a color with its peak alpha; contrast.test.ts composites the peaks over the canvas as worst cases.
 * `content` lists the extreme colors of content that can scroll under level 2 and 3 glass.
 */
export const colorField = {
  light: {
    blobs: [
      { color: 'rgba(11,104,117,.14)', rgb: '#0B6875', alpha: 0.14 },
      { color: 'rgba(91,198,196,.22)', rgb: '#5BC6C4', alpha: 0.22 },
      { color: 'rgba(42,87,176,.10)', rgb: '#2A57B0', alpha: 0.1 },
    ],
    content: ['#0D2230', '#FFFFFF'],
  },
  dark: {
    blobs: [
      { color: 'rgba(91,198,196,.12)', rgb: '#5BC6C4', alpha: 0.12 },
      { color: 'rgba(11,104,117,.30)', rgb: '#0B6875', alpha: 0.3 },
      { color: 'rgba(42,87,176,.18)', rgb: '#2A57B0', alpha: 0.18 },
    ],
    content: ['#5BC6C4', '#E6EEF1', '#091319'],
  },
  /** One drift cycle, in seconds. */
  drift: 70,
} as const

/**
 * Chart colors (validated; do not change the values without rerunning src/theme/chartPalette.test.ts).
 *
 * categorical: identity colors, assigned in this fixed order and never cycled or ranked (a service keeps its catalog
 *   index, a workflow phase its phase index), so filters never repaint the survivors. Checked with OKLab Delta E x100
 *   and the Machado 2009 protan and deutan simulation (severity 1.0) against the chart surface: adjacent CVD Delta E
 *   16.7 light and 13.8 dark (target 8), adjacent normal-vision 17.9 and 16.4 (floor 15), slots 1 to 3 pass all
 *   pairs, every slot inside the lightness band (OKLCH L .43 to .78 light, .48 to .70 dark) with chroma >= .10.
 *   Relief rule: light slot 5 (gold) is 2.95:1 on white, so every chart that can show it carries value labels or the
 *   table view.
 * ordinal: a teal ramp for ordered phases, step 1 = earliest phase (lightest in light mode, darkest in dark mode).
 * other, grid, axis: existing neutrals. Status meaning (overdue, late) never uses a slot: it keeps tone.danger and
 *   tone.warning with an icon and a label. The firm's brand color never recolors charts.
 */
export const chart = {
  light: {
    categorical: ['#00958F', '#366BD3', '#DB640E', '#C63C8A', '#C78B09', '#7447C8'],
    ordinal: ['#50BFBE', '#35A8A8', '#0F9293', '#007D7E', '#006869', '#005455'],
    /** The folded "Other" slice: 3:1 on the glass-1 chart surface. */
    other: light.inputBorder,
    /** Recessive horizontal grid lines. */
    grid: light.hairline,
    /** The baseline: between grid and text3. */
    axis: light.scrollbar,
    surface: light.surface,
  },
  dark: {
    categorical: ['#00AFA9', '#5889E6', '#DE6E29', '#CD5394', '#CD9219', '#9477DD'],
    ordinal: ['#005D5E', '#007475', '#008C8D', '#31A5A5', '#50BFBE', '#6CD9D8'],
    other: dark.text3,
    grid: dark.hairline,
    axis: dark.inputBorder,
    surface: dark.surface,
  },
  /** Slots under 3:1 on the light surface (documented relief: value labels or the table view are required). */
  relief: { light: [5], dark: [] as number[] },
  /** Area fill under the first line series: the slot at this alpha fading to 0. */
  areaAlpha: 0.24,
  /** Stat card icon chip: the slot at this alpha over the glass, the icon in the slot color when it keeps 3:1. */
  accentAlpha: 0.12,
  /** Tone whose fg replaces the slot color on the icon chip when the slot would fall under 3:1 (per slot). */
  accentFallback: ['brand', 'info', 'warning', 'review', 'warning', 'review'],
  /** Draw-in time of bars and lines (none under reduced motion). */
  enter: 400,
} as const

/** Initials avatar tones (fg, bg), picked by a stable hash of the user id. */
export const avatarTones = {
  light: [
    { fg: '#0B5560', bg: '#D6EEEF' },
    { fg: '#3A3F99', bg: '#E3E5FA' },
    { fg: '#7A3B0B', bg: '#F8E6D6' },
    { fg: '#1F6B3A', bg: '#DDF1E3' },
    { fg: '#6A2F6E', bg: '#F3E2F4' },
    { fg: '#4A5560', bg: '#E6EAED' },
  ],
  dark: [
    { fg: '#9FE3DF', bg: '#123B42' },
    { fg: '#B9BEFA', bg: '#232659' },
    { fg: '#F5C79A', bg: '#3E2611' },
    { fg: '#9EDDB3', bg: '#143A22' },
    { fg: '#E6B3EA', bg: '#3A1C3D' },
    { fg: '#C9D3DA', bg: '#26333B' },
  ],
} as const

/**
 * Colors that do not follow the theme: printed paper (white paper, black ink in every theme), find highlights,
 * the e-signature ink, signer colors in the field placer and the colors of generated demo files.
 */
export const fixed = {
  paper: { bg: '#FFFFFF', ink: '#000000', muted: '#444444', rule: '#999999', line: '#CCCCCC', error: '#B91C1C' },
  paperShadow: '0 1px 3px rgba(15,23,42,.16), 0 8px 24px rgba(15,23,42,.10)',
  paperShadowDark: '0 1px 3px rgba(0,0,0,.5), 0 10px 30px rgba(0,0,0,.45)',
  findHit: '#FDE68A',
  findCurrent: '#F59E0B',
  findCurrentOutline: '#B45309',
  findCurrentText: '#111111',
  cellHit: 'rgba(253,230,138,.6)',
  findingError: { border: '#DC2626', bg: 'rgba(220,38,38,.07)' },
  findingWarning: { border: '#D97706', bg: 'rgba(217,119,6,.08)' },
  findingFocus: 'rgba(37,99,235,.5)',
  sigMine: { border: '#D97706', bg: 'rgba(253,230,138,.45)', text: '#92400E' },
  sigDone: { border: '#059669', bg: 'rgba(16,185,129,.15)', text: '#065F46' },
  sigFieldFocus: '#111827',
  sigFieldShadow: '0 1px 3px rgba(0,0,0,.3)',
  signatureInk: '#0B1F4D',
  transparent: 'rgba(0,0,0,0)',
  /** Field colors per signer in the e-signature field placer (each paired with a 13% tint of itself). */
  signerColors: ['#0B6875', '#5B3DB5', '#8A4F00', '#2A57B0', '#A0275E', '#18703F'],
  /** Demo data: the second demo firm (law) gets its own brand so per-firm branding is visible. */
  demoFirmBrand: { harbor: '#7A3B0B' },
  /** pdf-lib colors (0..1 RGB) of the generated demo PDFs. */
  mockPdf: {
    band: [0.04, 0.41, 0.46],
    white: [1, 1, 1],
    body: [0.1, 0.1, 0.12],
    rule: [0.2, 0.2, 0.2],
    caption: [0.4, 0.4, 0.4],
    signature: [0.05, 0.1, 0.35],
  },
} as const

export const fonts = {
  sans: "'Plus Jakarta Sans Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  serif: "'Fraunces Variable', Georgia, 'Times New Roman', serif",
  wordmark: "'Outfit Variable', 'Plus Jakarta Sans Variable', system-ui, sans-serif",
  mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  paper: 'Helvetica, Arial, sans-serif',
  serifVariation: "'SOFT' 50, 'WONK' 0",
} as const

interface TypeStyle {
  family: 'sans' | 'serif' | 'wordmark'
  size: number
  line: number
  weight: number
  tracking: string
  upper?: boolean
}

/** Type scale: size and line height in px. */
export const typography = {
  display: { family: 'serif', size: 44, line: 52, weight: 500, tracking: '-0.02em' },
  h1: { family: 'serif', size: 32, line: 40, weight: 500, tracking: '-0.015em' },
  h1Mobile: { family: 'serif', size: 28, line: 36, weight: 500, tracking: '-0.015em' },
  h2: { family: 'serif', size: 22, line: 30, weight: 500, tracking: '-0.01em' },
  h3: { family: 'sans', size: 16, line: 24, weight: 600, tracking: '0' },
  body: { family: 'sans', size: 14, line: 22, weight: 400, tracking: '0' },
  bodyStrong: { family: 'sans', size: 14, line: 22, weight: 600, tracking: '0' },
  label: { family: 'sans', size: 13, line: 18, weight: 600, tracking: '0' },
  small: { family: 'sans', size: 12, line: 18, weight: 500, tracking: '0' },
  tableHead: { family: 'sans', size: 12, line: 16, weight: 600, tracking: '0.06em', upper: true },
  eyebrow: { family: 'sans', size: 11, line: 16, weight: 700, tracking: '0.14em', upper: true },
  kpi: { family: 'serif', size: 36, line: 40, weight: 500, tracking: '-0.02em' },
  wordmark: { family: 'wordmark', size: 18, line: 24, weight: 500, tracking: '-0.01em' },
} as const satisfies Record<string, TypeStyle>

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const

export const radius = { xs: 6, sm: 8, md: 10, lg: 16, xl: 20, tray: 24, pill: 999, logo: 12 } as const

export const shadow = {
  light: {
    sm: '0 1px 2px rgba(13,34,48,.06), 0 1px 1px rgba(13,34,48,.04)',
    md: '0 8px 24px -8px rgba(13,34,48,.14), 0 2px 6px rgba(13,34,48,.05)',
    lg: '0 24px 48px -16px rgba(13,34,48,.22)',
  },
  dark: {
    sm: 'inset 0 1px 0 rgba(255,255,255,.04)',
    md: 'inset 0 1px 0 rgba(255,255,255,.04)',
    lg: '0 24px 48px -16px rgba(0,0,0,.5)',
  },
} as const

export const motion = {
  duration: 160,
  easing: 'cubic-bezier(.2,.8,.2,1)',
  lift: '-2px',
} as const

export const layout = {
  controlHeight: 40,
  controlHeightSM: 32,
  controlHeightLG: 48,
  pageMaxWidth: 1440,
  pagePadding: 32,
  pagePaddingMobile: 16,
  sidebarWidth: 248,
  sidebarCollapsed: 72,
  headerHeight: 64,
  menuItemHeight: 40,
  menuIconSize: 18,
  avatar: 32,
  iconChip: 36,
  focusWidth: 2,
  focusOffset: 2,
  indicatorWidth: 3,
  bottomNavHeight: 64,
  searchMaxWidth: 480,
  measure: '64ch',
  measureNarrow: '44ch',
} as const

/** Values the index.html no-flash script hard-codes (a unit test keeps them equal to these). */
export const noFlash = {
  light: { canvas: light.canvas, text: light.text },
  dark: { canvas: dark.canvas, text: dark.text },
} as const
