import type { HttpMethod } from './http'
import { compileRoute, matchRoute } from './routes'

/**
 * Routes the Spring Boot backend implements (all under /api).
 * Everything else is answered by the mock API while VITE_MOCK_FALLBACK is not 'false'.
 * Add a line here when the backend ships a new endpoint.
 */
const LIVE: [HttpMethod, string][] = [
  ['GET', '/app-info'],
  ['GET', '/me'],
  ['POST', '/onboarding'],
  ['GET', '/me/preferences'],
  ['PUT', '/me/preferences'],

  ['GET', '/notes'],
  ['POST', '/notes'],
  ['GET', '/notes/:id'],
  ['PUT', '/notes/:id'],
  ['DELETE', '/notes/:id'],

  ['GET', '/settings/team'],
  ['POST', '/settings/team/invite'],
  ['PUT', '/settings/team/:id'],
  ['DELETE', '/settings/team/:id'],
  ['GET', '/settings/roles'],
  ['GET', '/settings/audit-log'],

  // AI. These never fall back to mock answers in live mode (see transportFor in http.ts).
  ['GET', '/ai/status'],
  ['POST', '/ai/notes/:id/summary'],
  ['GET', '/ai/assistant/catalog'],
  ['POST', '/ai/assistant/chat'],
  ['GET', '/settings/ai'],
  ['PUT', '/settings/ai'],
  ['PUT', '/settings/ai/key'],
  ['DELETE', '/settings/ai/key'],
  ['POST', '/settings/ai/test'],
  ['GET', '/settings/ai/models'],
]

const compiled = LIVE.map(([method, path]) => compileRoute(method, path))

export function isLiveRoute(method: HttpMethod, path: string): boolean {
  return compiled.some((r) => matchRoute(r, method, path) !== null)
}
