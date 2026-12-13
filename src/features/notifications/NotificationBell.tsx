import { useNavigate } from 'react-router'
import { Badge, Button, Dropdown, Empty, Spin, Typography } from 'antd'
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
            <div style={{ padding: 24, textAlign: 'center' }}>
              <Spin />
            </div>
          ) : items.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nothing new." />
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
                    <span className="p-truncate" style={{ fontWeight: x.readAt ? 400 : 600 }}>{x.title}</span>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>{fromNow(x.createdAt)}</Typography.Text>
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
      <Button type="text" aria-label={n ? `Notifications, ${n} unread` : 'Notifications'} icon={<Badge count={n} size="small" overflowCount={99}><BellOutlined style={{ fontSize: 17 }} /></Badge>} />
    </Dropdown>
  )
}
