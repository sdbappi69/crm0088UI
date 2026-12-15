import type { ReactNode } from 'react'
import { Tag, Tooltip } from 'antd'
import { useAiActive } from '../ai/useAiActive'
import { StatusTag } from './ui/StatusTag'

export function AiIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden style={{ display: 'inline-block', verticalAlign: '-2px' }} className="p-ai-icon">
      <path d="M12 2.5l1.9 5.2 5.2 1.9-5.2 1.9L12 16.7l-1.9-5.2-5.2-1.9 5.2-1.9L12 2.5z" fill="currentColor" />
      <path d="M19 14.5l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9.9-2.3z" fill="currentColor" opacity=".7" />
    </svg>
  )
}

/**
 * Marks anything produced by AI. AI suggests; a person confirms.
 * Shown only while AI is active for the workspace. A `flag` badge marks a deterministic review flag (a count of
 * rule checks, for example): without AI it stays as a plain tag with no AI icon, wording or tooltip.
 */
export function AiBadge({ label = 'AI', tip, flag = false }: { label?: string; tip?: ReactNode; flag?: boolean }) {
  const active = useAiActive()
  if (!active) {
    return flag ? <StatusTag tone="warning" className="p-flag-tag">{label}</StatusTag> : null
  }
  const tag = (
    <Tag className="p-ai-tag app-me-0" icon={<AiIcon size={12} />}>
      {label}
    </Tag>
  )
  return tip ? <Tooltip title={tip}>{tag}</Tooltip> : tag
}

/**
 * A panel for AI output. Without AI it renders as a plain panel titled `plainTitle`, for content that is not AI
 * at all (validator findings, for example). AI-only content should be wrapped in <AiOnly> instead.
 */
export function AiPanel({ title, plainTitle, children, extra }: { title: ReactNode; plainTitle?: ReactNode; children: ReactNode; extra?: ReactNode }) {
  const active = useAiActive()
  return (
    <div className={active ? 'p-ai-panel' : 'p-review-panel'}>
      <div className="p-ai-panel-head">
        <span className={active ? 'p-ai-panel-title' : 'p-review-panel-title'}>
          {active && <AiIcon />} {active ? title : (plainTitle ?? title)}
        </span>
        {extra}
      </div>
      <div>{children}</div>
    </div>
  )
}
