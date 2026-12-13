import { SyncOutlined } from '@ant-design/icons'
import { Typography } from 'antd'
import dayjs from 'dayjs'

/**
 * Quiet "Updated 8:42 PM" note for pages that refresh in the background. It always takes the same width,
 * so the header never shifts; the icon spins only while a refetch is running.
 */
export function RefreshStatus({ updatedAt, fetching }: { updatedAt: number; fetching: boolean }) {
  return (
    <Typography.Text type="secondary" className="p-refresh-status" aria-live="polite">
      {updatedAt > 0 && (
        <>
          <SyncOutlined spin={fetching} aria-label={fetching ? 'Refreshing' : undefined} /> Updated {dayjs(updatedAt).format('h:mm A')}
        </>
      )}
    </Typography.Text>
  )
}
