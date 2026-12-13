import type { ReactNode } from 'react'
import type { AiFeatureKey } from '../api/types'
import { useAiActive } from './useAiActive'

/** Renders children only while AI is active (and the feature is on). Otherwise nothing: no space, no tooltip. */
export function AiOnly({ feature, fallback = null, children }: { feature?: AiFeatureKey; fallback?: ReactNode; children: ReactNode }) {
  return <>{useAiActive(feature) ? children : fallback}</>
}
