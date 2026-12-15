import type { ReactNode } from 'react'
import { ClockCircleOutlined } from '@ant-design/icons'

/** A date that may be overdue: danger tone plus an icon and a hidden word, so it never relies on color alone. */
export function DueDate({ overdue, children }: { overdue?: boolean; children: ReactNode }) {
  if (!overdue) return <span className="tabular">{children}</span>
  return (
    <span className="dash-overdue tabular">
      <ClockCircleOutlined aria-hidden />
      <span className="p-sr-only">Overdue: </span>
      {children}
    </span>
  )
}
