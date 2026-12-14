import { useId, useMemo, useState } from 'react'
import { area, curveMonotoneX, line } from 'd3-shape'
import { chart } from '../../theme/tokens'
import { ChartTooltip } from './ChartTooltip'
import { cssVar, fmt, PAD, type Series, total, useChartSize, useTip, yScale } from './core'

interface Props {
  /** One label per x position (for weeks: "Sep 21"), and the long form for the tooltip and the table. */
  labels: { short: string; long: string }[]
  series: Series[]
  /** Start of the aria sentence, for example "Throughput, last 12 weeks". */
  title: string
  height?: number
  width?: number
}

/**
 * Lines over weeks: 2 px lines, a gradient area under the first series only, markers and a crosshair on the hovered
 * week with one tooltip for every series, and direct end labels when the line ends sit apart. Each week is a hit
 * target (pointer and keyboard).
 */
export function LineArea({ labels, series, title, height = 240, width }: Props) {
  const [ref, measured] = useChartSize<HTMLDivElement>(width)
  const { tip, show, hide, id } = useTip()
  const [active, setActive] = useState<number | null>(null)
  const grad = `area-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const n = labels.length
  // Weeks never get narrower than a 24 px target: past that the plot scrolls sideways (phones).
  const w = measured && Math.max(measured, PAD.left + PAD.right + n * 24)
  const max = Math.max(0, ...series.flatMap((s) => s.values))

  const geo = useMemo(() => {
    if (!w || !n) return null
    const base = height - PAD.bottom
    const { y, ticks } = yScale(max, base, PAD.top)
    // Direct end labels only when the chart is wide enough and every pair of line ends sits at least 16 px apart.
    const ends = series.map((s) => y(s.values[n - 1] ?? 0)).sort((a, b) => a - b)
    const apart = w >= 520 && series.length > 1 && ends.every((e, k) => k === 0 || e - ends[k - 1] >= 16)
    const right = apart ? 120 : PAD.right
    const plotW = Math.max(1, w - PAD.left - right)
    const step = plotW / n
    const x = (i: number) => PAD.left + step * (i + 0.5)
    const mk = line<number>().x((_, i) => x(i)).y((v) => y(v)).curve(curveMonotoneX)
    const paths = series.map((s) => mk(s.values) ?? '')
    const fill = series[0] ? (area<number>().x((_, i) => x(i)).y0(base).y1((v) => y(v)).curve(curveMonotoneX)(series[0].values) ?? '') : ''
    const every = step < 56 ? 2 : 1
    return { x, y, ticks, base, step, paths, fill, apart, every, right }
  }, [w, n, series, max, height])
  const scrolls = w > measured

  const sentence = `${title}. ${series.map((s) => `${s.label}: ${fmt(total(s.values))} in total, ${fmt(s.values[n - 1] ?? 0)} in the week of ${labels[n - 1]?.long ?? ''}`).join('; ')}.`
  const rowsAt = (i: number) => series.map((s) => ({ key: s.key, label: s.label, value: fmt(s.values[i] ?? 0), color: s.color, dashed: s.dashed }))
  const showAt = (i: number, px?: number, py?: number) => {
    if (!geo) return
    setActive(i)
    const top = Math.min(...series.map((s) => geo.y(s.values[i] ?? 0)))
    show({ x: px ?? geo.x(i), y: py ?? top - 8, title: labels[i].long, rows: rowsAt(i), of: String(i) })
  }
  const leave = () => {
    setActive(null)
    hide()
  }

  return (
    <figure className="app-chart">
      <figcaption className="p-sr-only">{sentence}</figcaption>
      <div ref={ref} className={`app-chart-plot${scrolls ? ' app-chart-scroll' : ''}`} style={{ height: height + (scrolls ? 12 : 0) }} onPointerLeave={leave}>
        {geo && (
          <>
            <svg width={w} height={height} role="img" aria-label={sentence} className="app-chart-svg">
              <defs>
                <linearGradient id={grad} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" className="app-chart-stop" style={cssVar(series[0]?.color, { stopOpacity: chart.areaAlpha })} />
                  <stop offset="100%" className="app-chart-stop" style={cssVar(series[0]?.color, { stopOpacity: 0 })} />
                </linearGradient>
              </defs>
              <g className="app-chart-grid">
                {geo.ticks.map((t) => (
                  <g key={t} transform={`translate(0,${geo.y(t)})`}>
                    {t > 0 && <line x1={PAD.left} x2={w - geo.right} />}
                    <text x={PAD.left - 8} dy="0.32em" textAnchor="end">
                      {fmt(t)}
                    </text>
                  </g>
                ))}
              </g>
              <line className="app-chart-axis" x1={PAD.left} x2={w - geo.right} y1={geo.base} y2={geo.base} />
              <g className="app-chart-xlabels">
                {labels.map((l, i) =>
                  (n - 1 - i) % geo.every === 0 ? (
                    <text key={i} x={geo.x(i)} y={geo.base + 18} textAnchor="middle">
                      {l.short}
                    </text>
                  ) : null,
                )}
              </g>
              {geo.fill && <path d={geo.fill} fill={`url(#${grad})`} className="app-chart-area" />}
              {active !== null && <line className="app-chart-crosshair" x1={geo.x(active)} x2={geo.x(active)} y1={PAD.top} y2={geo.base} />}
              {series.map((s, si) => (
                <path key={s.key} d={geo.paths[si]} pathLength={s.dashed ? undefined : 1} className={`app-chart-line app-chart-mark${s.dashed ? ' app-chart-line-dashed' : ''}`} style={cssVar(s.color)} />
              ))}
              {active !== null &&
                series.map((s) => <circle key={s.key} className="app-chart-marker app-chart-mark" cx={geo.x(active)} cy={geo.y(s.values[active] ?? 0)} r={4} style={cssVar(s.color)} />)}
              {geo.apart &&
                series.map((s) => (
                  <text key={s.key} className="app-chart-endlabel" x={geo.x(n - 1) + 10} y={geo.y(s.values[n - 1] ?? 0)} dy="0.32em">
                    {s.label}
                  </text>
                ))}
            </svg>
            <div className="app-chart-hits">
              {labels.map((l, i) => (
                <button
                  key={i}
                  type="button"
                  className="app-chart-hit"
                  style={{ left: geo.x(i) - geo.step / 2, top: PAD.top, width: geo.step, height: geo.base - PAD.top }}
                  aria-label={`${l.long}: ${rowsAt(i).map((r) => `${r.label} ${r.value}`).join(', ')}`}
                  aria-describedby={tip?.of === String(i) ? id : undefined}
                  onPointerMove={(e) => {
                    const box = e.currentTarget.parentElement!.getBoundingClientRect()
                    showAt(i, e.clientX - box.left, e.clientY - box.top - 16)
                  }}
                  onFocus={() => showAt(i)}
                  onBlur={leave}
                  onKeyDown={(e) => e.key === 'Escape' && leave()}
                />
              ))}
            </div>
            <ChartTooltip tip={tip} id={id} width={w} />
          </>
        )}
      </div>
    </figure>
  )
}
