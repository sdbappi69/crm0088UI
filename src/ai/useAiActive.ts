import { useAiStatus } from '../api/hooks'
import type { AiFeatureKey } from '../api/types'

/**
 * The AI visibility rule. AI is shown only when GET /ai/status says active: true, and a feature only when its
 * flag is also true (the flag already includes the workspace's switch and the user's permission).
 * False while the status loads, so nothing flashes on and then off.
 */
export function useAiActive(feature?: AiFeatureKey): boolean {
  const { data } = useAiStatus()
  if (!data?.active) return false
  return feature ? !!data.features[feature] : true
}

/** The user may change Settings > AI (from the status, or false while it loads). */
export function useAiCanManage(): boolean {
  return !!useAiStatus().data?.canManage
}
