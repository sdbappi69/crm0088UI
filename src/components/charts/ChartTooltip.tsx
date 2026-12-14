import type { Tip } from './core'

/**
 * The floating panel of a chart (one per chart): glass-3, text in text tokens (never the series color) with a swatch
 * beside each value. Positioned above the point inside the plot container and kept inside its width.
 */
export function ChartTooltip({ tip, id, width }: { tip: Tip | null; id: string; width: number }) {
  if (!tip) return <div id={id} role="tooltip" className="app-chart-tip" hidden />
  const half = 96
  const left = Math.min(Math.max(tip.x, half), Math.max(half, width - half))
  return (
    <div id={id} role="tooltip" className="app-chart-tip glass glass-3" style={{ left, top: tip.y }}>
      <p className="app-chart-tip-title">{tip.title}</p>
      {tip.rows.length > 0 && (
        <ul>
          {tip.rows.map((r) => (
            <li key={r.key}>
              {r.color && <span className={`app-swatch${r.dashed ? ' app-swatch-dashed' : ''}`} style={{ background: r.color, color: r.color }} aria-hidden />}
              <span className="app-chart-tip-label">{r.label}</span>
              <span className="app-chart-tip-value">{r.value}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
