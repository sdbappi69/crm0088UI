import type { ReactNode } from 'react'
import { Breadcrumb, Tag, Tooltip, Typography } from 'antd'
import { Link } from 'react-router'

interface Props {
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  breadcrumbs?: { title: string; to?: string }[]
  extra?: ReactNode
  /** Data comes from the mock API while the app runs against the backend (the backend has no route for it yet). */
  demoData?: boolean
}

export function PageHeader({ title, subtitle, actions, breadcrumbs, extra, demoData }: Props) {
  return (
    <div className="p-page-header">
      {breadcrumbs && (
        <Breadcrumb
          style={{ marginBottom: 6 }}
          items={breadcrumbs.map((b) => ({ title: b.to ? <Link to={b.to}>{b.title}</Link> : b.title }))}
        />
      )}
      <div className="p-page-header-row">
        <div style={{ minWidth: 0 }}>
          <Typography.Title level={3} style={{ margin: 0 }}>
            {title}
            {demoData && (
              <Tooltip title="The backend does not have this yet. This page shows sample data from the built-in demo, not your workspace's data.">
                <Tag color="gold" style={{ marginInlineStart: 10, verticalAlign: 'middle', fontWeight: 500 }}>Demo data</Tag>
              </Tooltip>
            )}
          </Typography.Title>
          {subtitle && (
            <Typography.Text type="secondary" style={{ display: 'block', marginTop: 4 }}>
              {subtitle}
            </Typography.Text>
          )}
        </div>
        {actions && <div className="p-page-actions">{actions}</div>}
      </div>
      {extra}
    </div>
  )
}
