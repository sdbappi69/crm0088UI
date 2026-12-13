import { useNavigate } from 'react-router'
import { Badge, Button, Dropdown, Spin, Typography } from 'antd'
import { EmptyState } from '../../components/ui/EmptyState'
import { BellOutlined } from '@ant-design/icons'
import { useNotificationMutations, useNotifications, useUnreadCount } from './api'
import { fromNow } from '../../utils/format'

/** Header bell: unread count (polls every 15 s while the tab is visible, D6) and the latest notifications. */
export function NotificationBell({ allLink }: { allLink: string }) {
  const navigate = useNavigate()
  const count = useUnreadCount()
  const list = useNotifications({ size: 8 })
  const { read, readAll } = useNotificationMutations()
  const n = count.data?.count ?? 0
  const items = list.data?.items ?? []
  return (
    <Dropdown
      trigger={['click']}
      placement="bottomRight"
      onOpenChange={(o) => o && void list.refetch()}
      popupRender={() => (
        <div className="p-bell-panel" role="dialog" aria-label="Notifications">
          <div className="p-bell-head">
            <b>Notifications</b>
            <Button type="link" size="small" disabled={!n} onClick={() => readAll.mutate()}>
              Mark all read
            </Button>
          </div>
          {list.isPending ? (
            <div className="app-center app-empty-compact">
              <Spin />
            </div>
          ) : items.length === 0 ? (
            <EmptyState compact art="inbox" title="Nothing new" description="You are all caught up." />
          ) : (
            <ul className="p-bell-list">
              {items.map((x) => (
                <li key={x.id}>
                  <button
                    type="button"
                    className={`p-bell-item ${x.readAt ? '' : 'p-unread'}`}
                    onClick={() => {
                      if (!x.readAt) read.mutate(x.id)
                      if (x.link) navigate(x.link)
                    }}
                  >
                    <span className={`p-truncate ${x.readAt ? 'app-regular' : 'app-strong'}`}>{x.title}</span>
                    <Typography.Text type="secondary" className="app-small">{fromNow(x.createdAt)}</Typography.Text>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="p-bell-foot">
            <Button type="link" block onClick={() => navigate(allLink)}>
              See all notifications
            </Button>
          </div>
        </div>
      )}
    >
      <Button className="app-round-btn" aria-label={n ? `Notifications, ${n} unread` : 'Notifications'} icon={<Badge count={n} size="small" overflowCount={99}><BellOutlined className="app-bell-icon" /></Badge>} />
    </Dropdown>
  )
}
