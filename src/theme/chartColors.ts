import { chart, colorField, glassLevels, palette, type Mode } from './tokens'
import { composite, contrastRatio, saturate } from './contrast'

/**
 * What a glass surface of a level can look like: its fill composited over the canvas and over each color field blob
 * at its peak (after the level's saturate() boost), plus, with `content`, over the darkest and lightest content that
 * can scroll under floating glass. The same worst cases the glass tests in contrast.test.ts use.
 */
export function glassSurfaces(mode: Mode, lvl: 1 | 2 | 3, content = false): string[] {
  const p = palette[mode]
  const g = glassLevels[mode]
  const field = [p.canvas, ...colorField[mode].blobs.map((b) => composite(b.rgb, b.alpha, p.canvas)), ...(content ? colorField[mode].content : [])]
  return field.map((b) => composite(g.fill, g.alpha[lvl], saturate(b, glassLevels.saturate[lvl])))
}

/** The chip behind a stat card icon for a slot (1..6), over each in-flow glass surface (rest and hover). */
export const accentChips = (mode: Mode, slot: number) =>
  [...glassSurfaces(mode, 1), ...glassSurfaces(mode, 2)].map((s) => composite(chart[mode].categorical[slot - 1], chart.accentAlpha, s))

/**
 * Icon color on a stat card accent chip: the slot color when it keeps 3:1 on its chip everywhere, else the fg of the
 * slot's fallback tone (light teal, orange and gold fall back today; chartPalette.test.ts checks both).
 */
export function accentFg(mode: Mode, slot: number): string {
  const color = chart[mode].categorical[slot - 1]
  const chips = accentChips(mode, slot)
  if (chips.every((c) => contrastRatio(color, c) >= 3)) return color
  return palette[mode].tone[chart.accentFallback[slot - 1]].fg
}
