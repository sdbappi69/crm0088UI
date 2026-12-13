import type { Permission, UserKind } from '../api/types'
import { compileRoute, matchRoute } from '../api/routes'

/**
 * Permissions each app route needs (all of them), plus routes that need any one of a set (ROUTE_ANY). Used by the
 * router (RequirePermission), the menus and the assistant registry. The backend enforces the same permissions on
 * the API calls behind each page.
 */
export const ROUTE_PERMISSIONS: Record<string, Permission[]> = {
  '/dashboard': [],
  '/clients': ['CLIENTS_VIEW'],
  '/clients/:id': ['CLIENTS_VIEW'],
  '/engagements': ['ENGAGEMENTS_VIEW'],
  '/engagements/:id': ['ENGAGEMENTS_VIEW'],
  '/tasks': ['TASKS_VIEW'],
  '/documents': ['DOCS_VIEW'],
  '/documents/:id': ['DOCS_VIEW'],
  '/messages': [],
  '/messages/:id': [],
  '/requests': ['CLIENTS_VIEW'],
  '/requests/:id': ['CLIENTS_VIEW'],
  '/signatures': ['SIGNATURES_MANAGE'],
  '/signatures/new': ['SIGNATURES_MANAGE'],
  '/signatures/:id': ['SIGNATURES_MANAGE'],
  '/onboarding': ['ONBOARDING_MANAGE'],
  '/employees': ['USERS_MANAGE'],
  '/employees/:id': ['USERS_MANAGE'],
  '/notifications': [],
  '/settings': [],
  '/account': [],
}

/** Tab-level rules for pages with tabs (?tab=). */
export const TAB_PERMISSIONS: Record<string, Record<string, Permission[]>> = {
  '/settings': {
    firm: ['SETTINGS_MANAGE'],
    roles: ['ROLES_MANAGE'],
    fields: ['SETTINGS_MANAGE'],
    services: ['SETTINGS_MANAGE'],
    folders: ['FOLDERS_MANAGE'],
    workflows: ['WORKFLOW_TEMPLATES_MANAGE'],
    requests: ['SETTINGS_MANAGE'],
    messages: ['MESSAGE_TEMPLATES_MANAGE'],
    questionnaires: ['ONBOARDING_MANAGE'],
    doctypes: ['SETTINGS_MANAGE'],
    support: ['SUPPORT_ACCESS_MANAGE'],
    security: ['AUDIT_VIEW'],
    audit: ['AUDIT_VIEW'],
    data: ['SETTINGS_MANAGE'],
    ai: ['AI_SETTINGS_MANAGE'],
  },
}

/** Routes that need at least one of these permissions. */
export const ROUTE_ANY: Record<string, Permission[]> = {
  '/messages': ['MESSAGES_CLIENT', 'MESSAGES_INTERNAL', 'MESSAGES_ADMIN_ACCESS'],
  '/messages/:id': ['MESSAGES_CLIENT', 'MESSAGES_INTERNAL', 'MESSAGES_ADMIN_ACCESS'],
  '/settings': [...new Set(Object.values(TAB_PERMISSIONS['/settings']).flat())].filter((p) => p !== 'AI_SETTINGS_MANAGE'),
}

/** Portal routes (CLIENT users, PORTAL_ACCESS) and the platform page (PLATFORM users). */
export const PORTAL_ROUTES = ['/portal', '/portal/documents', '/portal/requests', '/portal/messages', '/portal/messages/:id', '/portal/signatures', '/portal/signatures/:id', '/portal/profile', '/portal/onboarding/:id']
export const PLATFORM_ROUTES = ['/platform']

const compiled = Object.keys(ROUTE_PERMISSIONS).map((path) => ({ path, route: compileRoute('GET', path) }))

/** The route pattern a URL path belongs to, preferring static segments ("/signatures/new" over "/signatures/:id"). */
export function routePatternFor(pathname: string): string | null {
  const hits = compiled.filter((c) => matchRoute(c.route, 'GET', pathname) !== null)
  if (!hits.length) return null
  hits.sort((a, b) => (a.path.match(/:/g)?.length ?? 0) - (b.path.match(/:/g)?.length ?? 0))
  return hits[0].path
}

/** Permissions a URL (path plus optional ?tab=) needs, all of them. Unknown paths need nothing extra. */
export function permissionsForUrl(url: string): Permission[] {
  const [pathname, search = ''] = url.split('?')
  const pattern = routePatternFor(pathname)
  if (!pattern) return []
  const tab = new URLSearchParams(search).get('tab')
  return [...ROUTE_PERMISSIONS[pattern], ...((tab && TAB_PERMISSIONS[pattern]?.[tab]) || [])]
}

/** Whether a user holding these permissions may open the URL (all-of plus any-of rules). */
export function canOpenUrl(url: string, held: readonly Permission[]): boolean {
  const pattern = routePatternFor(url.split('?')[0])
  if (!permissionsForUrl(url).every((p) => held.includes(p))) return false
  const any = pattern ? ROUTE_ANY[pattern] : undefined
  return !any || any.some((p) => held.includes(p))
}

/** Where each kind of user lands (routing by kind from GET /me). */
export function homeFor(kind: UserKind | undefined, inSupportSession = false): string {
  if (kind === 'CLIENT') return '/portal'
  if (kind === 'PLATFORM' && !inSupportSession) return '/platform'
  return '/dashboard'
}
