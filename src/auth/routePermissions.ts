import type { Permission } from '../api/types'
import { compileRoute, matchRoute } from '../api/routes'

/**
 * Permissions each app route needs. The same permissions as the assistant intents in
 * ../tax0088API/src/main/resources/assistant/intents.yml. Used by the router (RequirePermission) and the menu.
 */
export const ROUTE_PERMISSIONS: Record<string, Permission[]> = {
  '/dashboard': ['DASHBOARD_VIEW'],
  '/notes': ['NOTES_VIEW'],
  '/notes/new': ['NOTES_EDIT'],
  '/notes/:id': ['NOTES_VIEW'],
  '/notes/:id/edit': ['NOTES_EDIT'],
  '/settings': ['SETTINGS_VIEW'],
  '/account': [],
}

/** Tab-level rules, the same as tabPermissions in intents.yml (NavigationValidator on the backend). */
export const TAB_PERMISSIONS: Record<string, Record<string, Permission[]>> = {
  '/settings': { team: ['TEAM_MANAGE'], audit: ['AUDIT_VIEW'], ai: ['AI_SETTINGS_MANAGE'] },
}

const compiled = Object.keys(ROUTE_PERMISSIONS).map((path) => ({ path, route: compileRoute('GET', path) }))

/** The route pattern a URL path belongs to, preferring static segments ("/notes/new" over "/notes/:id"). */
export function routePatternFor(pathname: string): string | null {
  const hits = compiled.filter((c) => matchRoute(c.route, 'GET', pathname) !== null)
  if (!hits.length) return null
  hits.sort((a, b) => (a.path.match(/:/g)?.length ?? 0) - (b.path.match(/:/g)?.length ?? 0))
  return hits[0].path
}

/** Permissions a URL (path plus optional ?tab=) needs. Unknown paths need nothing extra (they show Not found). */
export function permissionsForUrl(url: string): Permission[] {
  const [pathname, search = ''] = url.split('?')
  const pattern = routePatternFor(pathname)
  if (!pattern) return []
  const tab = new URLSearchParams(search).get('tab')
  return [...ROUTE_PERMISSIONS[pattern], ...((tab && TAB_PERMISSIONS[pattern]?.[tab]) || [])]
}
