import { cloneElement, isValidElement, type ReactElement } from 'react'
import { Tooltip } from 'antd'
import type { AiFeatureKey } from '../api/types'
import { outageText, useAiOutage } from './outage'
import { useAiActive } from './useAiActive'

/**
 * Wraps one AI control. Not rendered at all unless AI is active and the feature is on. While AI is active but
 * temporarily failing (daily limit, provider down, offline), it stays visible, disabled, with the reason.
 */
export function AiGate({ feature, block = false, children }: { feature: AiFeatureKey; block?: boolean; children: ReactElement<{ disabled?: boolean }> }) {
  const active = useAiActive(feature)
  const outage = useAiOutage()
  if (!active) return null
  if (!outage || !isValidElement(children)) return children
  return (
    <Tooltip title={outageText(outage)}>
      <span style={{ display: block ? 'block' : 'inline-block', cursor: 'not-allowed' }} data-ai-outage={outage.kind}>
        {cloneElement(children, { disabled: true })}
      </span>
    </Tooltip>
  )
}
