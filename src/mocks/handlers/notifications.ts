/**
 * Notifications (R13): every user, staff or client, sees only their own. Preferences per event type control the
 * in-app row and the email (R13.3).
 */
import type { NotificationPreferences, NotificationType } from '../../api/types'
import { db, nowIso } from '../db'
import { NOTIFICATION_TYPES } from '../../features/notifications/labels'
import { bool, invalid, notFound, paged, route, user } from '../server'

export { NOTIFICATION_TYPES }

const mine = () => {
  const u = user()
  return db().notifications.filter((n) => n.userId === u.id)
}
const strip = ({ userId: _u, firmId: _f, ...n }: ReturnType<typeof mine>[number]) => n // eslint-disable-line @typescript-eslint/no-unused-vars

route('GET', '/notifications', ({ query }) => paged(mine().filter((n) => !bool(query.unread) || !n.readAt).map(strip), query, 20))
route('GET', '/notifications/unread-count', () => ({ count: mine().filter((n) => !n.readAt).length }))
route('POST', '/notifications/:id/read', ({ params }) => {
  const n = mine().find((x) => x.id === params.id) ?? notFound('Notification')
  n.readAt ??= nowIso()
  return strip(n)
})
route('POST', '/notifications/read-all', () => {
  const at = nowIso()
  mine().forEach((n) => (n.readAt ??= at))
  return { count: 0 }
})

function prefsOf(userId: string): Required<NotificationPreferences> {
  const saved = db().notificationPrefs[userId] ?? {}
  return Object.fromEntries(NOTIFICATION_TYPES.map((t) => [t, saved[t] ?? { inApp: true, email: true }])) as Required<NotificationPreferences>
}

route('GET', '/notifications/preferences', () => prefsOf(user().id))
route('PUT', '/notifications/preferences', ({ body }) => {
  const u = user()
  const next: NotificationPreferences = {}
  for (const [k, v] of Object.entries(body ?? {})) {
    if (!NOTIFICATION_TYPES.includes(k as NotificationType)) invalid([`${k}: unknown notification type`])
    const p = v as { inApp?: unknown; email?: unknown }
    next[k as NotificationType] = { inApp: p?.inApp !== false, email: p?.email !== false }
  }
  db().notificationPrefs[u.id] = { ...prefsOf(u.id), ...next }
  return prefsOf(u.id)
})
