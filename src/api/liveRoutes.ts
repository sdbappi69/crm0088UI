import type { HttpMethod } from './http'
import { compileRoute, matchRoute } from './routes'

/**
 * Routes the Spring Boot backend implements (all under /api): the whole shared Phase 1 contract, built in parallel
 * in ../crm0088API. Everything else is answered by the mock API while VITE_MOCK_FALLBACK is not 'false'.
 * Remove a line here if the backend does not ship that endpoint, so the UI falls back to demo data instead of a 404.
 */
const LIVE: [HttpMethod, string][] = [
  ['GET', '/app-info'],
  ['GET', '/me'],
  ['GET', '/me/preferences'],
  ['PUT', '/me/preferences'],

  // Identity, users, roles, firm settings
  ['GET', '/roles'], ['POST', '/roles'], ['PUT', '/roles/:id'], ['DELETE', '/roles/:id'],
  ['GET', '/users'], ['GET', '/users/:id'], ['POST', '/users'], ['PUT', '/users/:id'], ['POST', '/users/:id/status'], ['GET', '/users/:id/activity'],
  ['GET', '/settings/firm'], ['PUT', '/settings/firm'],
  ...crud('/settings/custom-fields'),
  ...crud('/settings/service-types'),
  ...crud('/settings/folder-templates'),
  ...crud('/settings/workflow-templates'),
  ...crud('/settings/request-templates'),
  ...crud('/settings/message-templates'),
  ['POST', '/settings/message-templates/:id/render'],
  ...crud('/settings/questionnaires'),
  ['GET', '/settings/doc-types'], ['PUT', '/settings/doc-types'],
  ['GET', '/settings/support-grants'], ['POST', '/settings/support-grants'], ['DELETE', '/settings/support-grants/:id'],

  // Clients
  ['GET', '/clients'], ['POST', '/clients'], ['GET', '/clients/:id'], ['PUT', '/clients/:id'], ['POST', '/clients/:id/status'], ['DELETE', '/clients/:id'],
  ['POST', '/clients/:id/reveal-tin'],
  ['GET', '/clients/:id/relationships'], ['POST', '/clients/:id/relationships'], ['DELETE', '/clients/:id/relationships/:relId'],
  ['GET', '/clients/:id/notes'], ['POST', '/clients/:id/notes'], ['PUT', '/clients/:id/notes/:noteId'], ['DELETE', '/clients/:id/notes/:noteId'],
  ['GET', '/clients/:id/timeline'],
  ['GET', '/clients/:id/portal-users'], ['POST', '/clients/:id/portal-users'], ['DELETE', '/clients/:id/portal-users/:userId'],
  ['POST', '/clients/:id/conflict-check'], ['POST', '/clients/:id/conflict-check/decision'],

  // Folders and documents
  ['GET', '/clients/:id/folders'], ['POST', '/clients/:id/folders'], ['PUT', '/folders/:id'], ['DELETE', '/folders/:id'], ['POST', '/clients/:id/folders/copy-year'],
  ['GET', '/documents'], ['POST', '/documents'], ['GET', '/documents/recycle-bin'], ['POST', '/documents/bulk-download'],
  ['GET', '/documents/:id'], ['PUT', '/documents/:id'], ['DELETE', '/documents/:id'], ['POST', '/documents/:id/restore'],
  ['POST', '/documents/:id/versions'], ['POST', '/documents/:id/versions/:v/restore'],
  ['GET', '/documents/:id/content'], ['POST', '/documents/:id/print-audit'], ['GET', '/documents/:id/history'],
  ['GET', '/documents/:id/comments'], ['POST', '/documents/:id/comments'], ['DELETE', '/documents/:id/comments/:commentId'],
  ['GET', '/storage/usage'], ['GET', '/retention/due'], ['POST', '/retention/dispose'],

  // Engagements, tasks and workflow
  ['GET', '/engagements'], ['POST', '/engagements'], ['GET', '/engagements/:id'], ['PUT', '/engagements/:id'],
  ['GET', '/engagements/:id/history'], ['GET', '/engagements/:id/comments'], ['POST', '/engagements/:id/comments'], ['POST', '/engagements/:id/actions/:action'],
  ['GET', '/tasks'], ['POST', '/tasks'], ['GET', '/tasks/:id'], ['PUT', '/tasks/:id'], ['DELETE', '/tasks/:id'],
  ['POST', '/tasks/:id/status'], ['POST', '/tasks/:id/transfer'], ['PUT', '/tasks/:id/checklist/:itemId'], ['GET', '/tasks/:id/history'],

  // Document requests
  ['GET', '/document-requests'], ['POST', '/document-requests'], ['GET', '/document-requests/:id'], ['PUT', '/document-requests/:id'],
  ['POST', '/document-requests/:id/items/:itemId/review'], ['POST', '/document-requests/:id/remind'], ['POST', '/document-requests/:id/cancel'],

  // Messaging
  ['GET', '/conversations'], ['POST', '/conversations'], ['GET', '/conversations/:id/messages'], ['POST', '/conversations/:id/messages'],
  ['POST', '/conversations/:id/read'], ['POST', '/conversations/:id/reassign'], ['GET', '/messages/search'],

  // E-signatures
  ['GET', '/signatures'], ['POST', '/signatures'], ['GET', '/signatures/:id'], ['PUT', '/signatures/:id'],
  ['POST', '/signatures/:id/send'], ['POST', '/signatures/:id/remind'], ['POST', '/signatures/:id/cancel'], ['GET', '/signatures/:id/audit-trail'],

  // Onboarding
  ['POST', '/onboarding/invitations'], ['GET', '/onboarding/invitations'], ['POST', '/onboarding/invitations/:id/revoke'], ['POST', '/onboarding/invitations/:id/resend'],
  ['GET', '/onboarding'], ['GET', '/onboarding/:id'], ['POST', '/onboarding/:id/complete'], ['POST', '/onboarding/:id/cancel'],
  ['GET', '/public/onboarding/:token'], ['POST', '/public/onboarding/:token/register'],

  // Portal
  ['GET', '/portal/profiles'], ['GET', '/portal/clients/:clientId/profile'], ['PUT', '/portal/clients/:clientId/profile'],
  ['GET', '/portal/clients/:clientId/folders'], ['GET', '/portal/clients/:clientId/documents'], ['POST', '/portal/clients/:clientId/documents'], ['GET', '/portal/documents/:id/content'],
  ['GET', '/portal/clients/:clientId/engagements'],
  ['GET', '/portal/clients/:clientId/requests'], ['POST', '/portal/requests/:id/items/:itemId/upload'],
  ['GET', '/portal/clients/:clientId/conversations'], ['POST', '/portal/clients/:clientId/conversations'], ['GET', '/portal/conversations/:id/messages'], ['POST', '/portal/conversations/:id/messages'], ['POST', '/portal/conversations/:id/read'],
  ['GET', '/portal/clients/:clientId/signatures'], ['GET', '/portal/signatures/:id'], ['GET', '/portal/signatures/:id/document'],
  ['POST', '/portal/signatures/:id/consent'], ['POST', '/portal/signatures/:id/sign'], ['POST', '/portal/signatures/:id/decline'],
  ['GET', '/portal/clients/:clientId/onboarding'], ['GET', '/portal/onboarding/:id/questionnaire'], ['POST', '/portal/onboarding/:id/answers'],

  // Notifications
  ['GET', '/notifications'], ['GET', '/notifications/unread-count'], ['POST', '/notifications/:id/read'], ['POST', '/notifications/read-all'],
  ['GET', '/notifications/preferences'], ['PUT', '/notifications/preferences'],

  // Dashboard
  ['GET', '/dashboard/admin'], ['GET', '/dashboard/me'],
  ['GET', '/dashboard/admin/insights'], ['GET', '/dashboard/me/insights'],

  // Audit, security, export, platform
  ['GET', '/audit'], ['GET', '/security/logins'],
  ['POST', '/exports'], ['GET', '/exports'], ['GET', '/exports/:id/download'],
  ['GET', '/platform/firms'], ['POST', '/platform/firms/:id/enter'],

  // AI (off in Phase 1). These never fall back to mock answers in live mode (see transportFor in http.ts).
  ['GET', '/ai/status'],
  ['GET', '/ai/assistant/catalog'], ['POST', '/ai/assistant/chat'],
  ['GET', '/settings/ai'], ['PUT', '/settings/ai'], ['PUT', '/settings/ai/key'], ['DELETE', '/settings/ai/key'], ['POST', '/settings/ai/test'], ['GET', '/settings/ai/models'],
]

function crud(path: string): [HttpMethod, string][] {
  return [['GET', path], ['POST', path], ['PUT', `${path}/:id`], ['DELETE', `${path}/:id`]]
}

const compiled = LIVE.map(([method, path]) => compileRoute(method, path))

export function isLiveRoute(method: HttpMethod, path: string): boolean {
  return compiled.some((r) => matchRoute(r, method, path) !== null)
}

/** Every contract route, for the report and the route-coverage unit test. */
export const CONTRACT_ROUTES = LIVE
