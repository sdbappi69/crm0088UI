import type { ReactNode } from 'react'
import { Empty } from 'antd'
import { PageHeader } from './PageHeader'

/** A page that is routed and permission-checked but whose screen arrives in a later milestone. */
export function Placeholder({ title, subtitle, children }: { title: ReactNode; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <div>
      <PageHeader title={title} subtitle={subtitle} />
      <div className="p-card" style={{ padding: 48 }}>
        <Empty description="Nothing here yet." />
        {children}
      </div>
    </div>
  )
}
