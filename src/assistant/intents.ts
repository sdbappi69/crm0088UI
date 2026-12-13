import type { AssistantParams, Permission } from '../api/types'
import type { AvailabilityKey } from '../config/availability'

/**
 * Frontend side of the assistant intent catalog (../tax0088API/src/main/resources/assistant/intents.yml).
 * Every backend intent id has exactly one entry here with the same permissions; `npm run check:assistant`
 * fails otherwise. An entry turns validated params into a URL of this app.
 *
 * This file has no runtime imports, so scripts/check-assistant-contract.mjs can load it with Node directly.
 */
export interface IntentDef {
  /** Router patterns (router.tsx) this intent can open. Empty for intents without a page. */
  routes: string[]
  permissions: Permission[]
  /** The URL for these params, or null when a required param is missing. Omitted for intents without a page. */
  path?: (p: AssistantParams) => string | null
  /**
   * Availability keys (src/config/availability.ts) the target page or main action depends on. When one is not
   * available, the intent is too: no navigation, no chip, no highlight, and the reply "That isn't available yet."
   */
  requires?: AvailabilityKey[]
}

const enc = (v: string | number) => encodeURIComponent(String(v))
const has = (v: unknown): v is string | number => v !== undefined && v !== null && String(v) !== ''

/** "?a=1&b=2" from the params that are set, or "". */
function qs(values: Record<string, unknown>): string {
  const parts = Object.entries(values)
    .filter(([, v]) => has(v))
    .map(([k, v]) => `${k}=${enc(v as string)}`)
  return parts.length ? `?${parts.join('&')}` : ''
}

export const INTENTS: Record<string, IntentDef> = {
  'dashboard.open': { routes: ['/dashboard'], permissions: [], path: () => '/dashboard' },

  'settings.open': { routes: ['/settings'], permissions: [], path: (p) => `/settings${qs({ tab: p.tab })}` },
  'settings.ai': { routes: ['/settings'], permissions: ['AI_SETTINGS_MANAGE'], path: () => '/settings?tab=ai' },

  'account.profile': { routes: ['/account'], permissions: [], path: () => '/account' },
  'account.preferences': { routes: ['/account'], permissions: [], path: () => '/account?tab=preferences' },

  // No page: the panel switches the theme itself, or answers in text.
  'ui.theme.set': { routes: [], permissions: [] },
  'help.capabilities': { routes: [], permissions: [] },
}

/**
 * The intent and params for where the user is, sent as chat context. Ids and enum values only: never text
 * from the page or the URL query (a search box can hold personal data).
 */
export function contextFor(pattern: string | null, _routeParams: Record<string, string>, tab: string | null): { intent: string | null; params: AssistantParams } {
  const t: AssistantParams = tab ? { tab } : {}
  switch (pattern) {
    case '/dashboard': return { intent: 'dashboard.open', params: {} }
    case '/settings': return { intent: 'settings.open', params: { ...t } }
    case '/account': return { intent: tab === 'preferences' ? 'account.preferences' : 'account.profile', params: {} }
    default: return { intent: null, params: {} }
  }
}
