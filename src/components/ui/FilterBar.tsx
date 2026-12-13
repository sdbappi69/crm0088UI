import type { ReactNode } from 'react'

interface Props {
  /** The search pill (keep the page's own debounced input; give it className="app-search"). */
  search?: ReactNode
  /** Filter controls. */
  children?: ReactNode
  /** Right-aligned primary action. */
  actions?: ReactNode
  label?: string
}

/** The toolbar above a list: search pill, filters, and the primary action on the right. Wraps under 1024 px. */
export function FilterBar({ search, children, actions, label = 'Filters' }: Props) {
  return (
    <div className="app-filterbar" role="search" aria-label={label}>
      <div className="app-filterbar-main">
        {search}
        {children}
      </div>
      {actions && <div className="app-filterbar-actions">{actions}</div>}
    </div>
  )
}
