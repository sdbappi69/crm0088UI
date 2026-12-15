import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Alert, Button, Segmented, Table, type TableColumnsType } from 'antd'
import { EmptyState } from '../ui/EmptyState'
import { glassClass } from '../ui/glassClass'
import './charts.css'

export type ChartShape = 'line' | 'columns' | 'bars' | 'donut' | 'ring'

/** A loading placeholder shaped like the chart it stands for (still under reduced motion). */
function ChartSkeleton({ shape, height }: { shape: ChartShape; height: number }) {
  if (shape === 'donut' || shape === 'ring')
    return (
      <div className="app-chart-skel app-chart-skel-round" style={{ height }} aria-hidden>
        <span />
      </div>
    )
  const n = shape === 'bars' ? 5 : 10
  return (
    <div className={`app-chart-skel app-chart-skel-${shape}`} style={{ height }} aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} style={{ ['--i' as string]: i }} />
      ))}
    </div>
  )
}

interface Props<T> {
  /** Id of the h2; the card is labelled by it. */
  id: string
  title: ReactNode
  subtitle?: ReactNode
  /** Beside the title, for example the overdue chip. */
  extra?: ReactNode
  viewAll?: { to: string; label: string }
  legend?: ReactNode
  /** The same data as an antd table: the Table view of the Chart | Table switch. */
  table: { columns: TableColumnsType<T>; rows: T[]; rowKey: string | ((r: T) => string) }
  loading?: boolean
  error?: unknown
  onRetry?: () => void
  /** No data at all: the empty state replaces the chart. */
  empty?: boolean
  emptyTitle: string
  emptyText?: string
  shape: ChartShape
  /** Height of the chart area (the skeleton matches it). */
  height?: number
  footer?: ReactNode
  className?: string
  children: ReactNode
}

/**
 * The frame of every dashboard chart: a glass-1 card with the title (h2), an optional subtitle and "View all" link,
 * the legend, a Chart | Table switch (the table sits on the near-opaque dense surface), and the loading, empty and
 * error states. Only the card is glass: nothing inside the chart is blurred.
 */
export function ChartCard<T extends object>({ id, title, subtitle, extra, viewAll, legend, table, loading, error, onRetry, empty, emptyTitle, emptyText, shape, height = 240, footer, className, children }: Props<T>) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const titleText = typeof title === 'string' ? title : id
  let body: ReactNode
  if (loading) body = <ChartSkeleton shape={shape} height={height} />
  else if (error)
    body = (
      <Alert
        className="app-chart-error"
        type="error"
        showIcon
        title="This chart could not be loaded."
        action={onRetry && <Button size="small" onClick={onRetry}>Retry</Button>}
      />
    )
  else if (empty) body = <EmptyState compact art="document" title={emptyTitle} description={emptyText ?? null} />
  else if (view === 'table')
    body = (
      <div className="app-chart-table">
        <Table<T> size="small" pagination={false} rowKey={table.rowKey} columns={table.columns} dataSource={table.rows} scroll={{ x: 'max-content' }} />
      </div>
    )
  else body = children
  const ready = !loading && !error && !empty
  return (
    <section className={`app-chart-card ${glassClass(1)}${className ? ` ${className}` : ''}`} aria-labelledby={id} aria-busy={loading || undefined}>
      <header className="app-chart-head">
        <div className="app-chart-titles">
          <div className="app-chart-title-row">
            <h2 id={id}>{title}</h2>
            {extra}
          </div>
          {subtitle && <p className="app-chart-sub">{subtitle}</p>}
        </div>
        <div className="app-chart-tools">
          {ready && (
            <Segmented
              size="small"
              aria-label={`${titleText}: show as`}
              value={view}
              onChange={(v) => setView(v as 'chart' | 'table')}
              options={[
                { value: 'chart', label: 'Chart' },
                { value: 'table', label: 'Table' },
              ]}
            />
          )}
          {viewAll && (
            <Link to={viewAll.to} className="app-chart-viewall" aria-label={viewAll.label}>
              View all
            </Link>
          )}
        </div>
      </header>
      {ready && view === 'chart' && legend}
      <div className="app-chart-body">{body}</div>
      {ready && footer}
    </section>
  )
}
