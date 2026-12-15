import { slotColor, type TipRow } from './core'

export interface DonutSlice {
  key: string
  label: string
  value: number
  /** The entity's color (its fixed slot); slices without one always fold into Other. */
  color: string | null
  href?: string
  /** Extra tooltip lines. */
  detail?: TipRow[]
}
export type ShownSlice = DonutSlice & { color: string }

/**
 * Keeps at most `max` slices: the largest non-zero ones that have a color, in their given (entity) order, so a slice
 * keeps its place and color whatever the counts; everything else folds into one "Other" slice at the end, which
 * lists what it holds in its tooltip. Zero slices are dropped.
 */
export function foldSlices(slices: DonutSlice[], max = 5): ShownSlice[] {
  const candidates = slices.filter((s) => s.value > 0 && s.color)
  const keep = new Set(
    [...candidates]
      .sort((a, b) => b.value - a.value || slices.indexOf(a) - slices.indexOf(b))
      .slice(0, max)
      .map((s) => s.key),
  )
  const shown = slices.filter((s) => keep.has(s.key)) as ShownSlice[]
  const rest = slices.filter((s) => s.value > 0 && !keep.has(s.key))
  if (!rest.length) return shown
  return [
    ...shown,
    {
      key: 'other',
      label: 'Other',
      value: rest.reduce((a, s) => a + s.value, 0),
      color: slotColor('other'),
      detail: rest.map((s) => ({ key: s.key, label: s.label, value: s.value.toLocaleString('en-US') })),
    },
  ]
}
