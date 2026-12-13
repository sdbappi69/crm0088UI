import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { http } from '../../api/http'
import { enc, q } from '../../api/endpoints'
import type { AppNotification, NotificationPreferences, Page, PageQuery } from '../../api/types'

export const notificationsApi = {
  list: (p: { unread?: boolean } & PageQuery = {}) => http.get<Page<AppNotification>>('/notifications', q(p)),
  unreadCount: () => http.get<{ count: number }>('/notifications/unread-count'),
  read: (id: string) => http.post<AppNotification>(`/notifications/${enc(id)}/read`),
  readAll: () => http.post<void>('/notifications/read-all'),
  preferences: () => http.get<NotificationPreferences>('/notifications/preferences'),
  savePreferences: (body: NotificationPreferences) => http.put<NotificationPreferences>('/notifications/preferences', body),
}

/** D6: no WebSockets in Phase 1. Notifications and messages poll every 15 seconds while the tab is visible. */
export const POLL_MS = 15_000

export const notificationKeys = {
  all: ['notifications'] as const,
  list: (p: object) => ['notifications', 'list', p] as const,
  count: ['notifications', 'count'] as const,
  prefs: ['notifications', 'prefs'] as const,
}

export const useUnreadCount = () =>
  useQuery({ queryKey: notificationKeys.count, queryFn: notificationsApi.unreadCount, refetchInterval: POLL_MS, refetchIntervalInBackground: false, refetchOnWindowFocus: true })

export const useNotifications = (p: { unread?: boolean } & PageQuery, poll = false) =>
  useQuery({ queryKey: notificationKeys.list(p), queryFn: () => notificationsApi.list(p), placeholderData: keepPreviousData, refetchInterval: poll ? POLL_MS : false, refetchIntervalInBackground: false })

export const useNotificationPrefs = () => useQuery({ queryKey: notificationKeys.prefs, queryFn: notificationsApi.preferences })

export function useNotificationMutations() {
  const qc = useQueryClient()
  const done = () => qc.invalidateQueries({ queryKey: notificationKeys.all })
  return {
    read: useMutation({ mutationFn: notificationsApi.read, onSuccess: done }),
    readAll: useMutation({ mutationFn: notificationsApi.readAll, onSuccess: done }),
    savePrefs: useMutation({ mutationFn: notificationsApi.savePreferences, onSuccess: done }),
  }
}
