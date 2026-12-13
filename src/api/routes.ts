import type { HttpMethod } from './http'

/**
 * Shared path matching for "/notes/:id" style patterns.
 * Used by the mock API (src/mocks/handlers.ts) and by the live-route list (liveRoutes.ts).
 */
export interface CompiledRoute {
  method: HttpMethod
  pattern: RegExp
  keys: string[]
}

export function compileRoute(method: HttpMethod, path: string): CompiledRoute {
  const keys: string[] = []
  const pattern = new RegExp('^' + path.replace(/:([a-zA-Z]+)/g, (_, k: string) => (keys.push(k), '([^/]+)')) + '$')
  return { method, pattern, keys }
}

/** Strip the query string so "/notes?q=x" matches "/notes". */
export const cleanPath = (path: string) => path.split('?')[0]

/** Returns the decoded path params when the route matches, otherwise null. */
export function matchRoute(route: CompiledRoute, method: HttpMethod, path: string): Record<string, string> | null {
  if (route.method !== method) return null
  const m = cleanPath(path).match(route.pattern)
  if (!m) return null
  const params: Record<string, string> = {}
  route.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])))
  return params
}
