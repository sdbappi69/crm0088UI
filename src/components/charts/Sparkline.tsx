/**
 * A tiny trend line for stat cards, written without d3 (plain path math) so StatCard, which is in the main chunk,
 * does not pull the chart libraries in. Decorative: the card carries the trend as text.
 */
export function Sparkline({ values, color = 'var(--app-chart-1)', width = 96, height = 28 }: { values: readonly number[]; color?: string; width?: number; height?: number }) {
  if (values.length < 2) return null
  const max = Math.max(...values)
  const min = Math.min(...values)
  const span = max - min || 1
  const pad = 3
  const x = (i: number) => pad + (i * (width - pad * 2)) / (values.length - 1)
  const y = (v: number) => (max === min ? height / 2 : pad + (1 - (v - min) / span) * (height - pad * 2))
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')
  const last = values.length - 1
  return (
    <svg className="app-sparkline" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden focusable="false">
      <path d={d} style={{ stroke: color }} />
      <circle cx={x(last)} cy={y(values[last])} r={2.5} style={{ fill: color }} />
    </svg>
  )
}
