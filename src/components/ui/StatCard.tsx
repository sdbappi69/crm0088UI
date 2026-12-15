import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Skeleton } from 'antd'
// Sparkline has no d3, so this stays out of the chart chunk (StatCard is in the main bundle).
import { Sparkline } from '../charts/Sparkline'
import { trendText } from '../charts/trend'

export type Accent = 1 | 2 | 3 | 4 | 5 | 6

interface Props {
  label: string
  value: ReactNode
  /** A short line under the number, for example "3 due this week". */
  sub?: ReactNode
  icon?: ReactNode
  /** The one highlighted tile of a row: the signature gradient with white text. */
  featured?: boolean
  /** Number color for counts that need attention (only when the count is above zero). Wins over accent. */
  tone?: 'danger' | 'warning'
  /**
   * Chart slot that tints the icon chip (slot at low alpha, icon in the slot color, or its fallback tone where that
   * would fall under 3:1). Fixed per metric, never by position.
   */
  accent?: Accent
  /** Weekly history drawn as a sparkline in the accent color, with its trend as text for screen readers. */
  trend?: readonly number[]
  /** Makes the card a link to the list it summarizes. */
  to?: string
  onClick?: () => void
  loading?: boolean
}

/** KPI tile: eyebrow label, serif number, optional sub line, an icon chip and an optional sparkline. */
export function StatCard({ label, value, sub, icon, featured, tone, accent, trend, to, onClick, loading }: Props) {
  const tint = !featured && !tone && accent ? ` app-stat-accent-${accent}` : ''
  const cls = `app-stat${featured ? ' app-stat-featured' : ''}${tone ? ` app-stat-${tone}` : ''}${tint}`
  const line = featured ? 'var(--app-stat-spark-featured)' : `var(--app-chart-${accent ?? 1})`
  const body = (
    <>
      <span className="app-stat-body">
        <span className="app-eyebrow app-stat-label">{label}</span>
        {loading ? (
          <Skeleton.Input active size="small" />
        ) : (
          <span className="app-stat-value-row">
            <span className="app-kpi app-stat-value">{value}</span>
            {trend && trend.length > 1 && (
              <span className="app-stat-spark">
                <Sparkline values={trend} color={line} />
              </span>
            )}
          </span>
        )}
        {sub && <span className="app-stat-sub">{sub}</span>}
        {!loading && trend && trend.length > 1 && <span className="p-sr-only">, {trendText(trend)}</span>}
      </span>
      {icon && <span className="app-stat-icon" aria-hidden>{icon}</span>}
    </>
  )
  if (to) return <Link to={to} className={cls}>{body}</Link>
  if (onClick) return <button type="button" className={cls} onClick={onClick}>{body}</button>
  return <div className={cls}>{body}</div>
}
