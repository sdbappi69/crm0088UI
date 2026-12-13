import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Skeleton } from 'antd'

interface Props {
  label: string
  value: ReactNode
  /** A short line under the number, for example "3 due this week". */
  sub?: ReactNode
  icon?: ReactNode
  /** The one highlighted tile of a row: the signature gradient with white text. */
  featured?: boolean
  /** Number color for counts that need attention (only when the count is above zero). */
  tone?: 'danger' | 'warning'
  /** Makes the card a link to the list it summarizes. */
  to?: string
  onClick?: () => void
  loading?: boolean
}

/** KPI tile: eyebrow label, serif number, optional sub line and an icon chip. */
export function StatCard({ label, value, sub, icon, featured, tone, to, onClick, loading }: Props) {
  const cls = `app-stat${featured ? ' app-stat-featured' : ''}${tone ? ` app-stat-${tone}` : ''}`
  const body = (
    <>
      <span className="app-stat-body">
        <span className="app-eyebrow app-stat-label">{label}</span>
        {loading ? <Skeleton.Input active size="small" /> : <span className="app-kpi app-stat-value">{value}</span>}
        {sub && <span className="app-stat-sub">{sub}</span>}
      </span>
      {icon && <span className="app-stat-icon" aria-hidden>{icon}</span>}
    </>
  )
  if (to) return <Link to={to} className={cls}>{body}</Link>
  if (onClick) return <button type="button" className={cls} onClick={onClick}>{body}</button>
  return <div className={cls}>{body}</div>
}
