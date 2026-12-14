import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ChartTooltip } from './ChartTooltip'
import { cssVar, fmt, PAD, roundedBar, type Series, total, useChartSize, useTip, yScale } from './core'

export interface ColumnCategory {
  key: string
  /** One or two short lines under the column. */
  short: string
  short2?: string
  /** Long form for the tooltip, the aria text and the table. */
  long: string
  href?: string
  /** Marked with a subtle outline. */
  today?: boolean
  /** Sits on a lighter band. */
  weekend?: boolean
}

interface Props {
  categories: ColumnCategory[]
  /** One series, or several stacked bottom to top in the given order. */
  series: Series[]
  title: string
  /** Unit after the numbers in the aria text, for example "documents". */
  unit: string
  height?: number
  width?: number
  /** Narrowest column step before the plot scrolls sideways (keeps 24 px targets on phones). */
  minStep?: number
}

const GAP = 2
const RADIUS = 4

/**
 * Vertical columns, single or stacked: 4 px rounded data end, square baseline end, a 2 px surface gap between
 * stacked segments and between columns, value labels above the columns when there are 14 or fewer. Each column is a
 * hit target: a link when it has an href, else a button that shows the tooltip.
 */
export function Columns({ categories, series, title, unit, height = 240, width, minStep = 24 }: Props) {
  const [ref, measured] = useChartSize<HTMLDivElement>(width)
  const { tip, show, hide, id } = useTip()
  const [active, setActive] = useState<number | null>(null)
  const n = categories.length
  const sums = useMemo(() => categories.map((_, i) => total(series.map((s) => s.values[i] ?? 0))), [categories, series])
  const w = Math.max(measured, minStep ? PAD.left + PAD.right + n * minStep : 0)
  const labelsOn = n <= 14

  const geo = useMemo(() => {
    if (!measured || !n) return null
    const plotW = Math.max(1, w - PAD.left - PAD.right)
    const step = plotW / n
    const bw = Math.max(2, Math.min(48, step * 0.62))
    const x = (i: number) => PAD.left + step * i + (step - bw) / 2
    const base = height - PAD.bottom
    const { y, ticks } = yScale(Math.max(0, ...sums), base, PAD.top + (labelsOn ? 6 : 0))
    const columns = categories.map((_, i) => {
      let cursor = base
      const parts = series.map((s) => ({ key: s.key, color: s.color, v: s.values[i] ?? 0 })).filter((p) => p.v > 0)
      const segs = parts.map((p, k) => {
        if (k > 0) cursor -= GAP
        const h = Math.max(1, base - y(p.v))
        const top = cursor - h
        cursor = top
        return { ...p, top, h, last: k === parts.length - 1 }
      })
      return { segs, top: cursor }
    })
    // Thin the x labels when they would touch: every k-th, counted from today (or the latest column) so it stays labeled.
    const labelW = Math.max(...categories.map((c) => Math.max(c.short.length, c.short2?.length ?? 0))) * 7 + 8
    const every = Math.max(1, Math.ceil(labelW / step))
    const todayAt = categories.findIndex((c) => c.today)
    const anchor = todayAt >= 0 ? todayAt : n - 1
    const shown = (i: number) => (((i - anchor) % every) + every) % every === 0
    return { x, y, ticks, base, step, bw, columns, shown }
  }, [measured, w, n, height, sums, categories, series, labelsOn])

  const sentence = `${title}: ${categories.map((c, i) => `${c.long} ${fmt(sums[i])}`).join(', ')} ${unit}.`
  const rowsAt = (i: number) =>
    series.length > 1 ? series.map((s) => ({ key: s.key, label: s.label, value: fmt(s.values[i] ?? 0), color: s.color })) : []
  const showAt = (i: number, px?: number, py?: number) => {
    if (!geo) return
    setActive(i)
    const head = `${categories[i].long}: ${fmt(sums[i])} ${unit}`
    show({ x: px ?? geo.x(i) + geo.bw / 2, y: py ?? geo.columns[i].top - (labelsOn ? 22 : 8), title: head, rows: rowsAt(i), of: categories[i].key })
  }
  const leave = () => {
    setActive(null)
    hide()
  }

  return (
    <figure className="app-chart">
      <figcaption className="p-sr-only">{sentence}</figcaption>
      <div ref={ref} className={`app-chart-plot${w > measured ? ' app-chart-scroll' : ''}`} style={{ height: height + (w > measured ? 12 : 0) }} onPointerLeave={leave}>
        {geo && (
          <div className="app-chart-inner" style={{ width: w, height }}>
            <svg width={w} height={height} role="img" aria-label={sentence} className="app-chart-svg">
              {categories.map((c, i) =>
                c.weekend ? <rect key={`we${c.key}`} className="app-chart-band" x={PAD.left + geo.step * i} y={PAD.top - 8} width={geo.step} height={geo.base - PAD.top + 8} /> : null,
              )}
              <g className="app-chart-grid">
                {geo.ticks.map((t) => (
                  <g key={t} transform={`translate(0,${geo.y(t)})`}>
                    {t > 0 && <line x1={PAD.left} x2={w - PAD.right} />}
                    <text x={PAD.left - 8} dy="0.32em" textAnchor="end">
                      {fmt(t)}
                    </text>
                  </g>
                ))}
              </g>
              {categories.map((c, i) =>
                c.today ? <rect key={`td${c.key}`} className="app-chart-today" x={PAD.left + geo.step * i + 1} y={PAD.top - 8} width={geo.step - 2} height={height - PAD.top + 6} rx={6} /> : null,
              )}
              <line className="app-chart-axis" x1={PAD.left} x2={w - PAD.right} y1={geo.base} y2={geo.base} />
              {geo.columns.map((col, i) => (
                <g key={categories[i].key} className={`app-chart-col${active === i ? ' is-active' : ''}`}>
                  {col.segs.map((s) =>
                    s.last ? (
                      <path key={s.key} className="app-chart-bar app-chart-mark" d={roundedBar(geo.x(i), s.top, geo.bw, s.h, RADIUS)} style={cssVar(s.color)} />
                    ) : (
                      <rect key={s.key} className="app-chart-bar app-chart-mark" x={geo.x(i)} y={s.top} width={geo.bw} height={s.h} style={cssVar(s.color)} />
                    ),
                  )}
                  {labelsOn && sums[i] > 0 && (
                    <text className="app-chart-value" x={geo.x(i) + geo.bw / 2} y={col.top - 6} textAnchor="middle">
                      {fmt(sums[i])}
                    </text>
                  )}
                </g>
              ))}
              <g className="app-chart-xlabels">
                {categories.map((c, i) => geo.shown(i) && (
                  <text key={c.key} x={geo.x(i) + geo.bw / 2} y={geo.base + 16} textAnchor="middle" className={c.today ? 'is-today' : undefined}>
                    <tspan>{c.short}</tspan>
                    {c.short2 && (
                      <tspan x={geo.x(i) + geo.bw / 2} dy="1.2em">
                        {c.short2}
                      </tspan>
                    )}
                  </text>
                ))}
              </g>
            </svg>
            {n <= 30 && (
              <div className="app-chart-hits">
                {categories.map((c, i) => {
                  const common = {
                    className: 'app-chart-hit',
                    style: { left: PAD.left + geo.step * i, top: PAD.top - 8, width: geo.step, height: geo.base - PAD.top + 8 },
                    'aria-label': `${c.long}: ${fmt(sums[i])} ${unit}${rowsAt(i).length ? ` (${rowsAt(i).map((r) => `${r.label} ${r.value}`).join(', ')})` : ''}`,
                    'aria-describedby': tip?.of === c.key ? id : undefined,
                    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
                      const box = e.currentTarget.parentElement!.getBoundingClientRect()
                      showAt(i, e.clientX - box.left, e.clientY - box.top - 16)
                    },
                    onFocus: () => showAt(i),
                    onBlur: leave,
                    onKeyDown: (e: React.KeyboardEvent) => e.key === 'Escape' && leave(),
                  }
                  return c.href ? <Link key={c.key} to={c.href} {...common} /> : <button key={c.key} type="button" {...common} />
                })}
              </div>
            )}
            <ChartTooltip tip={tip} id={id} width={w} />
          </div>
        )}
      </div>
    </figure>
  )
}
