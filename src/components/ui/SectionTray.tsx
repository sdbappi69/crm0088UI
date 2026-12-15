import { useId, type ReactNode } from 'react'

interface Props {
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  /** Accessible name when there is no visible title. */
  label?: string
}

/** A tinted tray (24 px radius) that groups cards: dashboard sections and settings groups. */
export function SectionTray({ title, actions, children, className, label }: Props) {
  const id = useId()
  return (
    <section className={`app-tray ${className ?? ''}`} aria-labelledby={title ? id : undefined} aria-label={title ? undefined : label}>
      {(title || actions) && (
        <div className="app-section-head">
          {title && <h2 className="app-h2" id={id}>{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}
