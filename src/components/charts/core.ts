import { useCallback, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { scaleLinear } from 'd3-scale'

/**
 * Shared pieces of the chart kit: colors (always var(--app-chart-*), so a theme switch recolors without a re-render),
 * the y scale, the container width and the one tooltip each chart owns.
 */

export type Slot = 1 | 2 | 3 | 4 | 5 | 6
export const slotColor = (slot: Slot | 'other') => (slot === 'other' ? 'var(--app-chart-other)' : `var(--app-chart-${slot})`)
/** Ordinal teal ramp, step 1 = earliest phase. */
export const ordColor = (step: number) => `var(--app-chart-ord-${Math.min(6, Math.max(1, step))})`

/**
 * A mark's color as the --c custom property (the CSS paints fill, stroke or background from it), so no color is ever
 * an inline style value of its own.
 */
export const cssVar = (color: string | undefined, rest: CSSProperties = {}): CSSProperties => ({ ...rest, ['--c' as string]: color })

/** One line or column series: values align with the x categories. */
export interface Series {
  key: string
  label: string
  color: string
  values: number[]
  dashed?: boolean
}

export interface TipRow {
  key: string
  label: string
  value: string
  color?: string
  dashed?: boolean
}
export interface Tip {
  /** Position inside the plot container, in px. */
  x: number
  y: number
  title: string
  rows: TipRow[]
  /** Key of the mark it describes (the focused hit gets aria-describedby). */
  of: string
}

/** The one tooltip of a chart: shown on pointer and on keyboard focus, hidden on leave, blur and Escape. */
export function useTip() {
  const [tip, setTip] = useState<Tip | null>(null)
  const id = `chart-tip-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const hide = useCallback(() => setTip(null), [])
  return { tip, show: setTip, hide, id }
}

/**
 * Width of the chart container, from a ResizeObserver, debounced so a window drag redraws at most every 100 ms (the
 * first measure is immediate). A fixed width (tests, the style guide) skips measuring.
 */
export function useChartSize<T extends HTMLElement>(fixed?: number, debounceMs = 100) {
  const ref = useRef<T>(null)
  const [measured, setMeasured] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (fixed !== undefined || !el || typeof ResizeObserver === 'undefined') return
    let timer: number | undefined
    let first = true
    const ro = new ResizeObserver((entries) => {
      const w = Math.floor(entries[0].contentRect.width)
      window.clearTimeout(timer)
      if (first) {
        first = false
        setMeasured(w)
      } else timer = window.setTimeout(() => setMeasured(w), debounceMs)
    })
    ro.observe(el)
    return () => {
      ro.disconnect()
      window.clearTimeout(timer)
    }
  }, [fixed, debounceMs])
  return [ref, fixed ?? measured] as const
}

export const fmt = (n: number) => n.toLocaleString('en-US')
export const total = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)

/** Linear y scale from 0 with a nice() top and 3 to 4 whole-number ticks. */
export function yScale(max: number, bottom: number, top: number) {
  const s = scaleLinear().domain([0, Math.max(1, max)]).nice(3).range([bottom, top])
  let ticks = s.ticks(3).filter((t) => Number.isInteger(t))
  if (ticks.length > 4) ticks = ticks.filter((_, i) => i % 2 === 0)
  return { y: s, ticks }
}

/** Plot margins: room for y tick labels on the left and two lines of x labels below. */
export const PAD = { top: 18, right: 8, bottom: 36, left: 34 } as const

/** A column with a 4 px rounded data end and a square baseline end (top-rounded when vertical, right-rounded when horizontal). */
export function roundedBar(x: number, y: number, w: number, h: number, r: number, horizontal = false): string {
  if (w <= 0 || h <= 0) return ''
  if (!horizontal) {
    const rr = Math.min(r, w / 2, h)
    return `M${x},${y + h}V${y + rr}A${rr},${rr} 0 0 1 ${x + rr},${y}H${x + w - rr}A${rr},${rr} 0 0 1 ${x + w},${y + rr}V${y + h}Z`
  }
  const rr = Math.min(r, h / 2, w)
  return `M${x},${y}H${x + w - rr}A${rr},${rr} 0 0 1 ${x + w},${y + rr}V${y + h - rr}A${rr},${rr} 0 0 1 ${x + w - rr},${y + h}H${x}Z`
}

/** "Label 3, Label 5" for aria sentences. */
export const pairs = (items: { label: string; value: number }[]) => items.map((i) => `${i.label} ${fmt(i.value)}`).join(', ')
