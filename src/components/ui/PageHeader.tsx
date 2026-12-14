import { StatusTag } from './StatusTag'
import type { ReactNode } from 'react'
import { Breadcrumb, Tooltip } from 'antd'
import { Link } from 'react-router'
import { glassClass } from './glassClass'

export interface PageHeaderProps {
  /** Small uppercase label above the title, for example "CLIENTS · 42 ACTIVE". */
  eyebrow?: ReactNode
  title: ReactNode
  /** One or two sentences in the secondary text color (max 64ch). */
  description?: ReactNode
  /** Same as description (older name). */
  subtitle?: ReactNode
  actions?: ReactNode
  breadcrumbs?: { title: string; to?: string }[]
  /** Rendered under the header row (tabs, filters, notices). */
  extra?: ReactNode
  /** Data comes from the mock API while the app runs against the backend (the backend has no route for it yet). */
  demoData?: boolean
}

/** The top of every page: optional breadcrumb, eyebrow, serif h1 title, description and right-aligned actions. */
export function PageHeader({ eyebrow, title, description, subtitle, actions, breadcrumbs, extra, demoData }: PageHeaderProps) {
  const desc = description ?? subtitle
  return (
    <header className={`app-page-header ${glassClass(1)}`}>
      {breadcrumbs && <Breadcrumb items={breadcrumbs.map((b) => ({ title: b.to ? <Link to={b.to}>{b.title}</Link> : b.title }))} />}
      <div className="app-page-header-row">
        <div className="app-page-header-main">
          {eyebrow && <span className="app-eyebrow">{eyebrow}</span>}
          <h1 className="app-h1">
            {title}
            {demoData && (
              <Tooltip title="The backend does not have this yet. This page shows sample data from the built-in demo, not your workspace's data.">
                <StatusTag tone="warning">Demo data</StatusTag>
              </Tooltip>
            )}
          </h1>
          {desc && <p className="app-page-header-desc">{desc}</p>}
        </div>
        {actions && <div className="app-page-actions">{actions}</div>}
      </div>
      {extra}
    </header>
  )
}
