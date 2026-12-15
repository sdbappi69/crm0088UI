import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, Table, Tag, Typography } from 'antd'
import { LoginOutlined } from '@ant-design/icons'
import { useQueryClient } from '@tanstack/react-query'
import { PageHeader } from '../../components/ui/PageHeader'
import { platformApi, usePlatformFirms } from '../../features/admin/api'
import { useAuth } from '../../auth/AuthProvider'
import { useFmt } from '../../utils/format'
import { useApiError } from '../../api/errors'
import type { PlatformFirm } from '../../api/types'
import { SearchInput } from '../../components/ui/SearchInput'

/**
 * R14.9: the platform administrator sees firms by name and status only. Entering a firm needs an active support
 * grant from that firm; the session is read-only and every request is audited in the firm.
 */
export default function Platform() {
  const firms = usePlatformFirms()
  const { refreshMe } = useAuth()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const showError = useApiError()
  const f = useFmt()
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const rows = (firms.data ?? []).filter((x) => x.name.toLowerCase().includes(q.trim().toLowerCase()))

  const enter = async (firm: PlatformFirm) => {
    setBusy(firm.id)
    try {
      await platformApi.enter(firm.id)
      qc.clear()
      await refreshMe()
      navigate('/dashboard')
    } catch (e) {
      showError(e)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <PageHeader eyebrow="Platform" title="Firms" subtitle="You see firms, not their data. You can enter a firm only while it has granted support access; the session is read-only and recorded in the firm's audit log." />
      <div className="p-card">
        <SearchInput placeholder="Search firms" aria-label="Search firms" className="app-mb-3" onSearch={(v) => setQ(v ?? '')} />
        <Table<PlatformFirm>
          rowKey="id"
          loading={firms.isPending}
          dataSource={rows}
          pagination={false}
          scroll={{ x: 640 }}
          columns={[
            { title: 'Firm', dataIndex: 'name', render: (v: string) => <Typography.Text strong>{v}</Typography.Text> },
            { title: 'Industry', dataIndex: 'industry', render: (v: string) => <Tag>{v.charAt(0) + v.slice(1).toLowerCase()}</Tag> },
            { title: 'Employees', dataIndex: 'userCount', align: 'right' },
            { title: 'Clients', dataIndex: 'clientCount', align: 'right' },
            {
              title: 'Support access',
              render: (_, r) => (r.activeGrant ? <span>Granted until {f.dateTime(r.activeGrant.expiresAt)}</span> : <Typography.Text type="secondary">Not granted</Typography.Text>),
            },
            {
              title: '',
              align: 'right',
              render: (_, r) => (
                <Button icon={<LoginOutlined />} disabled={!r.activeGrant} loading={busy === r.id} onClick={() => enter(r)}>
                  Enter firm
                </Button>
              ),
            },
          ]}
        />
      </div>
    </div>
  )
}
