import type { ReactNode } from 'react'
import { Tag, Tooltip } from 'antd'
import { ExperimentOutlined } from '@ant-design/icons'

/**
 * Marks a demo result so it is never mistaken for a real one: actions the backend does not support yet run in the
 * browser against the mock store (src/config/availability.ts).
 */
export function DemoTag({ tip = 'Demo: made in the browser, not by the backend.' }: { tip?: ReactNode }) {
  return (
    <Tooltip title={tip}>
      <Tag className="p-demo-tag" icon={<ExperimentOutlined />} color="gold" style={{ marginInlineEnd: 0 }}>
        Demo
      </Tag>
    </Tooltip>
  )
}

/** A title with the Demo tag, for demo dialogs and drawers. */
export function DemoTitle({ children }: { children: ReactNode }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      {children} <DemoTag />
    </span>
  )
}
