import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Link } from 'react-router'
import { arc, pie, type PieArcDatum } from 'd3-shape'
import { ChartTooltip } from './ChartTooltip'
import { cssVar, fmt, type TipRow, total, useTip } from './core'
import { foldSlices, type DonutSlice, type ShownSlice } from './fold'

interface Props {
  slices: DonutSlice[]
  title: string
  unit: string
  /** The number in the center (defaults to the sum of the slices) and the line under it. */
  center?: number
  centerLabel: string
  size?: number
  /** Slices kept before the rest fold into "Other". */
  max?: number
}

const pct = (v: number, of: number) => (of ? `${Math.round((v / of) * 100)}%` : '0%')

/**
 * A ring (inner radius 62%) with a 2 px surface gap between slices, the total in the center in the KPI serif, and a
 * legend with counts and percents. Slices past `max` fold into "Other" (--app-chart-other). The legend entries are
 * the keyboard targets (links when a slice has an href); hovering a slice or an entry shows the tooltip.
 */
export function Donut({ slices: input, title, unit, center, centerLabel, size = 184, max = 5 }: Props) {
  const slices = useMemo(() => foldSlices(input, max), [input, max])
  const { tip, show, hide, id } = useTip()
  const [active, setActive] = useState<string | null>(null)
  const sum = total(slices.map((s) => s.value))
  const r = size / 2
  const arcs = useMemo(() => {
    const gen = arc<PieArcDatum<ShownSlice>>().innerRadius(r * 0.62).outerRadius(r - 2).padRadius(r).cornerRadius(2)
    return pie<ShownSlice>()
      .sort(null)
      .value((s: ShownSlice) => s.value)
      .padAngle(slices.length > 1 ? 2 / r : 0)(slices)
      .map((d) => ({ slice: d.data, d: gen(d) ?? '', c: gen.centroid(d) }))
  }, [slices, r])

  const sentence = `${title}: ${slices.map((s) => `${s.label} ${fmt(s.value)} (${pct(s.value, sum)})`).join(', ')}. ${fmt(center ?? sum)} ${unit} in total.`
  const rowsOf = (s: DonutSlice): TipRow[] => s.detail ?? []
  const showSlice = (key: string, px?: number, py?: number) => {
    const a = arcs.find((x) => x.slice.key === key)
    if (!a) return
    setActive(key)
    show({ x: px ?? r + a.c[0], y: py ?? r + a.c[1] - 12, title: `${a.slice.label}: ${fmt(a.slice.value)} ${unit} (${pct(a.slice.value, sum)})`, rows: rowsOf(a.slice), of: key })
  }
  const leave = () => {
    setActive(null)
    hide()
  }

  return (
    <figure className="app-chart app-donut">
      <figcaption className="p-sr-only">{sentence}</figcaption>
      <div className="app-chart-plot app-donut-plot" style={{ width: size, height: size }} onPointerLeave={leave}>
        <svg width={size} height={size} role="img" aria-label={sentence} className="app-chart-svg">
          <g transform={`translate(${r},${r})`}>
            {arcs.map((a) => (
              <path
                key={a.slice.key}
                d={a.d}
                className={`app-donut-slice app-chart-mark${active && active !== a.slice.key ? ' is-dim' : ''}`}
                style={cssVar(a.slice.color)}
                onPointerMove={(e: PointerEvent<SVGPathElement>) => {
                  const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect()
                  showSlice(a.slice.key, e.clientX - box.left, e.clientY - box.top - 16)
                }}
              />
            ))}
          </g>
        </svg>
        <div className="app-donut-center" aria-hidden>
          <span className="app-donut-total">{fmt(center ?? sum)}</span>
          <span className="app-donut-label">{centerLabel}</span>
        </div>
        <ChartTooltip tip={tip} id={id} width={size} />
      </div>
      <ul className="app-donut-legend" aria-label={`${title}: legend`}>
        {slices.map((s) => {
          const body = (
            <>
              <span className="app-swatch" style={cssVar(s.color)} aria-hidden />
              <span className="app-legend-label">{s.label}</span>
              <span className="app-legend-value">
                {fmt(s.value)}
                <span className="p-sr-only"> {unit},</span>
              </span>
              <span className="app-legend-pct">{pct(s.value, sum)}</span>
            </>
          )
          const events = {
            onPointerEnter: () => showSlice(s.key),
            onPointerLeave: leave,
            onFocus: () => showSlice(s.key),
            onBlur: leave,
            onKeyDown: (e: KeyboardEvent) => e.key === 'Escape' && leave(),
            'aria-describedby': tip?.of === s.key ? id : undefined,
          }
          return (
            <li key={s.key} className={active === s.key ? 'is-active' : undefined}>
              {s.href ? (
                <Link to={s.href} className="app-donut-entry" {...events}>
                  {body}
                </Link>
              ) : (
                <span className="app-donut-entry" {...events}>
                  {body}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </figure>
  )
}
