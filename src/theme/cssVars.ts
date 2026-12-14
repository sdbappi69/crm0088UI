import type { BrandColors } from './brandColors'
import { accentFg } from './chartColors'
import { avatarTones, chart, colorField, fixed, fonts, glass, glassLevels, gradient, layout, motion, palette, radius, shadow, space, TONES, typography, WHITE, type Mode } from './tokens'

const kebab = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/^text(\d)$/, 'text-$1').toLowerCase()
const px = (n: number) => `${n}px`

/** The signature gradient in CSS, mixed from the brand variable so a firm's color flows into it. */
export const gradientCss = (baseVar = 'var(--app-gradient-base)', deepVar = 'var(--app-gradient-deep)') =>
  `linear-gradient(${gradient.angle}deg, ${gradient.stops
    .map((s) => `color-mix(in oklab, ${baseVar} ${Math.round((1 - s.amount) * 100)}%, ${s.toward === 'white' ? 'white' : deepVar}) ${s.at}%`)
    .join(', ')})`

/** Every --app-* custom property for a mode and its resolved brand colors. */
export function buildCssVars(mode: Mode, b: BrandColors): Record<string, string> {
  const p = palette[mode]
  const v: Record<string, string> = {}
  const set = (name: string, value: string | number) => (v[`--app-${name}`] = String(value))

  for (const k of ['canvas', 'tray', 'surface', 'elevated', 'surfaceSubtle', 'ink', 'text', 'text2', 'text3', 'hairline', 'inputBorder', 'scrollbar', 'focusOnDark'] as const) set(kebab(k), p[k])
  set('hover', p.hoverOverlay)
  set('brand', b.brand)
  set('brand-hover', b.brandHover)
  set('brand-soft', b.brandSoft)
  set('primary-fill', b.primaryFill)
  set('primary-fill-hover', b.primaryFillHover)
  set('primary-text', b.primaryText)
  set('focus', b.brand)
  set('white', WHITE)
  for (const t of TONES) {
    const tone = t === 'brand' ? { fg: b.brand, bg: b.brandSoft } : p.tone[t]
    set(`tone-${t}-fg`, tone.fg)
    set(`tone-${t}-bg`, tone.bg)
  }
  for (const [k, val] of Object.entries(p.sidebar)) set(`sidebar-${kebab(k)}`, val)
  // Both palettes, for the Light / Dark / System preview cards in Account.
  for (const m of ['light', 'dark'] as const) {
    set(`preview-${m}-canvas`, palette[m].canvas)
    set(`preview-${m}-surface`, palette[m].surface)
    set(`preview-${m}-hairline`, palette[m].hairline)
    set(`preview-${m}-ink`, palette[m].ink)
  }

  set('gradient-base', b.gradientBase)
  set('gradient-deep', gradient.deep)
  set('gradient', gradientCss())
  set('gradient-rule', gradient.rule)
  set('gradient-glow', gradient.glow)
  set('glass-bg', glass.bg)
  set('glass-bg-strong', glass.bgStrong)
  set('glass-border', glass.border)
  set('glass-blur', glass.blur)

  // The glass layer (tokens.ts glassLevels) and the color field behind it.
  const g = glassLevels[mode]
  for (const lvl of [1, 2, 3] as const) {
    set(`glass-${lvl}-fill`, `color-mix(in srgb, ${g.fill} ${Math.round(g.alpha[lvl] * 100)}%, transparent)`)
    set(`glass-${lvl}-blur`, px(glassLevels.blur[lvl]))
    set(`glass-${lvl}-saturate`, String(glassLevels.saturate[lvl]))
    set(`glass-${lvl}-shadow`, g.shadow[lvl])
  }
  set('glass-solid', g.fill)
  set('glass-edge', g.edge)
  set('glass-highlight', g.highlight)
  set('glass-sheen', `linear-gradient(180deg, ${g.sheen}, ${fixed.transparent} 48%)`)
  set('glass-dense', g.dense)
  set('glass-tint-fill', g.tint.fill)
  set('glass-tint-edge', g.tint.edge)
  set('glass-tint-highlight', g.tint.highlight)
  set('glass-press-scale', String(glassLevels.pressScale))
  set('glass-duration', `${glassLevels.duration}ms`)
  colorField[mode].blobs.forEach((b, i) => set(`field-${i + 1}`, b.color))
  set('field-drift', `${colorField.drift}s`)

  // Chart colors (tokens.ts chart): a theme switch recolors every chart without a re-render.
  const ch = chart[mode]
  ch.categorical.forEach((c, i) => {
    set(`chart-${i + 1}`, c)
    set(`chart-accent-${i + 1}-bg`, `color-mix(in srgb, ${c} ${Math.round(chart.accentAlpha * 100)}%, transparent)`)
    set(`chart-accent-${i + 1}-fg`, accentFg(mode, i + 1))
  })
  ch.ordinal.forEach((c, i) => set(`chart-ord-${i + 1}`, c))
  set('chart-other', ch.other)
  set('chart-grid', ch.grid)
  set('chart-axis', ch.axis)
  set('chart-area-alpha', `${Math.round(chart.areaAlpha * 100)}%`)
  set('chart-enter', `${chart.enter}ms`)

  avatarTones[mode].forEach((a, i) => {
    set(`avatar-${i}-fg`, a.fg)
    set(`avatar-${i}-bg`, a.bg)
  })

  for (const [k, val] of Object.entries(fixed.paper)) set(`paper-${kebab(k)}`, val)
  set('paper-shadow', mode === 'dark' ? fixed.paperShadowDark : fixed.paperShadow)
  set('find-hit', fixed.findHit)
  set('find-current', fixed.findCurrent)
  set('find-current-outline', fixed.findCurrentOutline)
  set('find-current-text', fixed.findCurrentText)
  set('cell-hit', fixed.cellHit)
  set('finding-error-border', fixed.findingError.border)
  set('finding-error-bg', fixed.findingError.bg)
  set('finding-warning-border', fixed.findingWarning.border)
  set('finding-warning-bg', fixed.findingWarning.bg)
  set('finding-focus', fixed.findingFocus)
  for (const [k, val] of Object.entries(fixed.sigMine)) set(`sig-mine-${k}`, val)
  for (const [k, val] of Object.entries(fixed.sigDone)) set(`sig-done-${k}`, val)
  set('sig-field-focus', fixed.sigFieldFocus)
  set('sig-field-shadow', fixed.sigFieldShadow)

  for (const [k, val] of Object.entries(fonts)) set(`font-${kebab(k)}`, val)
  for (const [k, s] of Object.entries(typography)) {
    const n = kebab(k)
    set(`type-${n}-size`, px(s.size))
    set(`type-${n}-line`, px(s.line))
    set(`type-${n}-weight`, s.weight)
    set(`type-${n}-tracking`, s.tracking)
    set(`type-${n}-family`, `var(--app-font-${s.family})`)
  }
  for (const [k, val] of Object.entries(space)) set(`space-${k}`, px(val))
  for (const [k, val] of Object.entries(radius)) set(`radius-${k}`, px(val))
  for (const [k, val] of Object.entries(shadow[mode])) set(`shadow-${k}`, val)
  set('motion-duration', `${motion.duration}ms`)
  set('motion-easing', motion.easing)
  set('lift', motion.lift)
  for (const [k, val] of Object.entries(layout)) set(kebab(k), typeof val === 'number' ? px(val) : val)
  return v
}

/** Writes the variables for the active mode on <html>, with data-theme and the browser's theme-color. */
export function applyCssVars(mode: Mode, b: BrandColors, root: HTMLElement = document.documentElement) {
  for (const [k, val] of Object.entries(buildCssVars(mode, b))) root.style.setProperty(k, val)
  root.setAttribute('data-theme', mode)
  root.style.colorScheme = mode
  // The no-flash script in index.html painted <html> before React; keep it in step with the mode.
  root.style.backgroundColor = palette[mode].canvas
  root.style.color = palette[mode].text
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', palette[mode].canvas)
}
