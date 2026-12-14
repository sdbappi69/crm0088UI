import { useMemo, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { scaleLinear } from 'd3-scale'
import { ChartTooltip } from './ChartTooltip'
import { cssVar, fmt, roundedBar, type TipRow, total, useChartSize, useTip } from './core'

export interface HBarRow {
  key: string
  /** What the label column shows (may hold an avatar); `text` is its plain form for aria and the tooltip. */
  label: ReactNode
  text: string
  /** One segment, or several stacked left to right. */
  segments: { key: string; label: string; value: number; color: string }[]
  href?: string
  /** After the value, for example an overdue badge; `trailingText` is read out with the row. */
  trailing?: ReactNode
  trailingText?: string
  /** Extra tooltip lines (for a phase: the statuses inside it). */
  detail?: TipRow[]
}

interface Props {
  rows: HBarRow[]
  title: string
  unit: string
  width?: number
  rowHeight?: number
  /** Width of the label column. */
  labelWidth?: number
}

const GAP = 2
const BAR = 16
const VALUE_ROOM = 44

/**
 * Horizontal bars (single, ordinal or stacked): labels on the left, the value right of the bar, 2 px gaps between
 * stacked segments. The bars are one SVG (role img with the sentence); each row is a hit target over the whole row,
 * a link when it has an href, so a click anywhere on the row navigates.
 */
export function HBars({ rows, title, unit, width, rowHeight = 40, labelWidth = 168 }: Props) {
  const [ref, w] = useChartSize<HTMLDivElement>(width)
  const { tip, show, hide, id } = useTip()
  const [active, setActive] = useState<number | null>(null)
  const totals = useMemo(() => rows.map((r) => total(r.segments.map((s) => s.value))), [rows])
  const height = rows.length * rowHeight
  const narrow = w > 0 && w < 520
  const lw = narrow ? Math.min(labelWidth, 120) : labelWidth
  // The trailing column (badges) gets a fixed width so the bars and their values never run under it.
  const tw = rows.some((r) => r.trailing) ? 56 : 0
  const svgW = Math.max(1, w - lw - 8 - (tw ? tw + 8 : 0))
  const x = useMemo(() => scaleLinear().domain([0, Math.max(1, ...totals)]).range([0, Math.max(1, svgW - VALUE_ROOM)]), [totals, svgW])
  const stacked = rows.some((r) => r.segments.length > 1)

  const sentence = `${title}: ${rows.map((r, i) => `${r.text} ${fmt(totals[i])}${r.trailingText ? ` (${r.trailingText})` : ''}`).join(', ')} ${unit}.`
  const tipRows = (r: HBarRow) => [...(stacked ? r.segments.map((s) => ({ key: s.key, label: s.label, value: fmt(s.value), color: s.color })) : []), ...(r.detail ?? [])]
  const showAt = (i: number, px?: number, py?: number) => {
    setActive(i)
    show({ x: px ?? lw + 8 + Math.min(x(totals[i]), svgW - 120), y: py ?? i * rowHeight + 4, title: `${rows[i].text}: ${fmt(totals[i])} ${unit}`, rows: tipRows(rows[i]), of: rows[i].key })
  }
  const leave = () => {
    setActive(null)
    hide()
  }

  return (
    <figure className="app-chart">
      <figcaption className="p-sr-only">{sentence}</figcaption>
      <div ref={ref} className="app-chart-plot app-hbars" style={{ height, ['--lw' as string]: `${lw}px`, ['--rh' as string]: `${rowHeight}px`, ['--tw' as string]: `${tw}px` }} onPointerLeave={leave}>
        {w > 0 && (
          <>
            <ul className="app-hbars-labels" aria-hidden>
              {rows.map((r, i) => (
                <li key={r.key} className={active === i ? 'is-active' : undefined}>
                  {r.label}
                </li>
              ))}
            </ul>
            <svg width={svgW} height={height} role="img" aria-label={sentence} className="app-chart-svg app-hbars-svg">
              <line className="app-chart-axis" x1={0.5} x2={0.5} y1={0} y2={height} />
              {rows.map((r, i) => {
                const y = i * rowHeight + (rowHeight - BAR) / 2
                const parts = r.segments.filter((s) => s.value > 0)
                let cursor = 0
                return (
                  <g key={r.key} className={`app-hbar${active === i ? ' is-active' : ''}`}>
                    {parts.map((s, k) => {
                      if (k > 0) cursor += GAP
                      const len = Math.max(1, x(s.value))
                      const at = cursor
                      cursor += len
                      return k === parts.length - 1 ? (
                        <path key={s.key} className="app-chart-bar app-chart-bar-h app-chart-mark" d={roundedBar(at, y, len, BAR, 4, true)} style={cssVar(s.color)} />
                      ) : (
                        <rect key={s.key} className="app-chart-bar app-chart-bar-h app-chart-mark" x={at} y={y} width={len} height={BAR} style={cssVar(s.color)} />
                      )
                    })}
                    <text className="app-chart-value" x={cursor + 8} y={y + BAR / 2} dy="0.32em">
                      {fmt(totals[i])}
                    </text>
                  </g>
                )
              })}
            </svg>
            {tw > 0 && (
              <ul className="app-hbars-trailing" aria-hidden>
                {rows.map((r) => (
                  <li key={r.key}>{r.trailing}</li>
                ))}
              </ul>
            )}
            {rows.length <= 30 && (
              <div className="app-chart-hits">
                {rows.map((r, i) => {
                  const common = {
                    className: 'app-chart-hit app-chart-hit-row',
                    style: { left: 0, right: 0, top: i * rowHeight, height: rowHeight },
                    'aria-label': `${r.text}: ${fmt(totals[i])} ${unit}${tipRows(r).length ? ` (${tipRows(r).map((t) => `${t.label} ${t.value}`).join(', ')})` : ''}${r.trailingText ? `, ${r.trailingText}` : ''}`,
                    'aria-describedby': tip?.of === r.key ? id : undefined,
                    onPointerMove: (e: PointerEvent<HTMLElement>) => {
                      const box = e.currentTarget.parentElement!.getBoundingClientRect()
                      showAt(i, e.clientX - box.left, e.clientY - box.top - 16)
                    },
                    onFocus: () => showAt(i),
                    onBlur: leave,
                    onKeyDown: (e: KeyboardEvent) => e.key === 'Escape' && leave(),
                  }
                  return r.href ? <Link key={r.key} to={r.href} {...common} /> : <button key={r.key} type="button" {...common} />
                })}
              </div>
            )}
            <ChartTooltip tip={tip} id={id} width={w} />
          </>
        )}
      </div>
    </figure>
  )
}
