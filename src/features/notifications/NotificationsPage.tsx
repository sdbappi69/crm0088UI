import { useState } from 'react'
import { useNavigate } from 'react-router'
import { App, Button, List, Segmented, Switch, Table, Tabs, Tag, Typography } from 'antd'
import { PageHeader } from '../../components/ui/PageHeader'
import { useNotificationMutations, useNotificationPrefs, useNotifications, notificationsApi, notificationKeys } from './api'
import { NOTIFICATION_LABEL, NOTIFICATION_TYPES } from './labels'
import { useFmt } from '../../utils/format'
import { useQueryClient } from '@tanstack/react-query'
import type { NotificationPreferences, NotificationType } from '../../api/types'
import { EmptyState } from '../../components/ui/EmptyState'

/** R13.1 to R13.4: the full notification list and per-type in-app and email preferences. */
export default function NotificationsPage() {
  return (
    <div>
      <PageHeader title="Notifications" subtitle="What happened in your work. Emails only say that something happened, never the details." />
      <Tabs
        items={[
          { key: 'all', label: 'Notifications', children: <NotificationList /> },
          { key: 'prefs', label: 'Preferences', children: <Preferences /> },
        ]}
      />
    </div>
  )
}

function NotificationList() {
  const [unread, setUnread] = useState(false)
  const [page, setPage] = useState(0)
  const list = useNotifications({ unread: unread || undefined, page, size: 20 }, true)
  const { read, readAll } = useNotificationMutations()
  const navigate = useNavigate()
  const f = useFmt()
  return (
    <div className="p-card" style={{ padding: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>
        <Segmented
          aria-label="Show"
          value={unread ? 'unread' : 'all'}
          onChange={(v) => {
            setUnread(v === 'unread')
            setPage(0)
          }}
          options={[
            { value: 'all', label: 'All' },
            { value: 'unread', label: 'Unread' },
          ]}
        />
        <Button onClick={() => readAll.mutate()} loading={readAll.isPending}>
          Mark all read
        </Button>
      </div>
      <List
        loading={list.isPending}
        dataSource={list.data?.items ?? []}
        locale={{ emptyText: <EmptyState compact title={unread ? 'No unread notifications.' : 'No notifications yet.'} /> }}
        pagination={{ current: page + 1, pageSize: 20, total: list.data?.total ?? 0, onChange: (p) => setPage(p - 1), hideOnSinglePage: true }}
        renderItem={(n) => (
          <List.Item
            actions={[
              !n.readAt && (
                <Button key="r" type="link" size="small" onClick={() => read.mutate(n.id)}>
                  Mark read
                </Button>
              ),
            ]}
          >
            <List.Item.Meta
              title={
                <a
                  href={n.link ?? '#'}
                  onClick={(e) => {
                    e.preventDefault()
                    if (!n.readAt) read.mutate(n.id)
                    if (n.link) navigate(n.link)
                  }}
                  className={n.readAt ? 'app-regular' : 'app-unread'}
                >
                  {n.title}
                </a>
              }
              description={
                <span>
                  <Tag>{NOTIFICATION_LABEL[n.type]}</Tag>
                  {n.body && <span style={{ marginInlineEnd: 8 }}>{n.body}</span>}
                  <Typography.Text type="secondary">{f.dateTime(n.createdAt)}</Typography.Text>
                </span>
              }
            />
          </List.Item>
        )}
      />
    </div>
  )
}

function Preferences() {
  const prefs = useNotificationPrefs()
  const qc = useQueryClient()
  const { message } = App.useApp()
  const save = async (next: NotificationPreferences) => {
    qc.setQueryData(notificationKeys.prefs, next)
    try {
      await notificationsApi.savePreferences(next)
      message.success('Preferences saved')
    } catch {
      message.error('Could not save your preferences.')
      void qc.invalidateQueries({ queryKey: notificationKeys.prefs })
    }
  }
  const data = prefs.data ?? {}
  const set = (t: NotificationType, k: 'inApp' | 'email', v: boolean) => save({ ...data, [t]: { ...(data[t] ?? { inApp: true, email: true }), [k]: v } })
  return (
    <div className="p-card" style={{ padding: 16 }}>
      <Table<{ type: NotificationType }>
        rowKey="type"
        loading={prefs.isPending}
        pagination={false}
        dataSource={NOTIFICATION_TYPES.map((type) => ({ type }))}
        columns={[
          { title: 'Notification', render: (_, r) => NOTIFICATION_LABEL[r.type] },
          { title: 'In the app', width: 110, render: (_, r) => <Switch aria-label={`${NOTIFICATION_LABEL[r.type]} in the app`} checked={data[r.type]?.inApp ?? true} onChange={(v) => set(r.type, 'inApp', v)} /> },
          { title: 'Email', width: 90, render: (_, r) => <Switch aria-label={`${NOTIFICATION_LABEL[r.type]} by email`} checked={data[r.type]?.email ?? true} onChange={(v) => set(r.type, 'email', v)} /> },
        ]}
      />
    </div>
  )
}
