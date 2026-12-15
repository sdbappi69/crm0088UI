import { cssVar } from './core'

export interface LegendItem {
  key: string
  label: string
  color: string
  value?: string
  dashed?: boolean
}

/** Swatch (12 px, radius xs), label and value in text tokens. Only for two or more series: one series needs none. */
export function Legend({ items, label = 'Legend' }: { items: LegendItem[]; label?: string }) {
  if (items.length < 2) return null
  return (
    <ul className="app-legend" aria-label={label}>
      {items.map((i) => (
        <li key={i.key}>
          <span className={`app-swatch${i.dashed ? ' app-swatch-dashed' : ''}`} style={cssVar(i.color)} aria-hidden />
          <span className="app-legend-label">{i.label}</span>
          {i.value !== undefined && <span className="app-legend-value">{i.value}</span>}
        </li>
      ))}
    </ul>
  )
}
