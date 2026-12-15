import type { ReactNode } from 'react'
import { Button } from 'antd'

type Art = 'document' | 'folder' | 'inbox' | 'search'

/** Simple line drawings in currentColor (the brand), drawn for this app. */
function Illustration({ art }: { art: Art }) {
  const common = { width: 52, height: 52, viewBox: '0 0 52 52', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
  switch (art) {
    case 'folder':
      return (
        <svg {...common}>
          <path d="M6 16a4 4 0 0 1 4-4h9l4 5h19a4 4 0 0 1 4 4v17a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" />
          <path d="M6 23h40" />
          <path d="M20 32h12" />
        </svg>
      )
    case 'inbox':
      return (
        <svg {...common}>
          <path d="M8 28 13 12h26l5 16v10a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4z" />
          <path d="M8 28h10l3 5h10l3-5h10" />
          <path d="M20 19h12M22 24h8" />
        </svg>
      )
    case 'search':
      return (
        <svg {...common}>
          <circle cx="23" cy="23" r="12" />
          <path d="m32 32 10 10" />
          <path d="M18 23h10" />
        </svg>
      )
    default:
      return (
        <svg {...common}>
          <path d="M14 6h16l10 10v26a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" />
          <path d="M30 6v10h10" />
          <path d="M17 26h18M17 32h18M17 38h11" />
        </svg>
      )
  }
}

interface Props {
  title?: ReactNode
  description?: ReactNode
  art?: Art
  /** Primary action (a button or link). */
  action?: ReactNode
  secondary?: ReactNode
  /** Smaller variant for cards, lists and table bodies. */
  compact?: boolean
  /** "No matches" variant: shows a Clear filters button when given. */
  onClear?: () => void
}

/**
 * Empty and no-results states. Without a title it shows a generic message (pages pass their own copy, with client
 * and engagement words from useTerm); with onClear it is the "no matches" variant with a Clear filters button.
 */
export function EmptyState({ title, description, art, action, secondary, compact, onClear }: Props) {
  const noMatches = !!onClear
  const heading = title ?? (noMatches ? 'No matches' : 'Nothing here yet')
  const desc = description ?? (noMatches ? 'Nothing matches these filters. Clear them to see everything.' : 'New items show up here as soon as they are added.')
  return (
    <div className={`app-empty${compact ? ' app-empty-compact' : ''}`}>
      <div className="app-empty-art">
        <Illustration art={art ?? (noMatches ? 'search' : 'document')} />
      </div>
      <p className="app-empty-title">{heading}</p>
      {desc && <p className="app-empty-desc">{desc}</p>}
      {(action || secondary || onClear) && (
        <div className="app-empty-actions">
          {action}
          {secondary}
          {onClear && <Button onClick={onClear}>Clear filters</Button>}
        </div>
      )}
    </div>
  )
}
