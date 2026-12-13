import { useState } from 'react'
import { useParams } from 'react-router'
import { Button, Descriptions, Result, Skeleton, Space, Table, Tabs } from 'antd'
import { useQuery } from '@tanstack/react-query'
import { PageHeader } from '../../components/ui/PageHeader'
import { adminKeys, useRoles, useUserActivity, usersApi } from '../admin/api'
import { useAuth } from '../../auth/AuthProvider'
import { useFmt } from '../../utils/format'
import type { AuditEvent, UserStatus } from '../../api/types'
import { EmployeeForm, RoleTags, StatusDialog, StatusTag } from './shared'
import { actionLabel } from '../audit/labels'

/** One employee: details, roles and their recent activity (R1.6, R14.3). */
export default function EmployeeDetail() {
  const { id = '' } = useParams()
  const { me } = useAuth()
  const f = useFmt()
  const user = useQuery({ queryKey: [...adminKeys.users(), id], queryFn: () => usersApi.get(id) })
  const roles = useRoles()
  const [page, setPage] = useState({ page: 0, size: 20 })
  const activity = useUserActivity(id, page)
  const [editing, setEditing] = useState(false)
  const [target, setTarget] = useState<UserStatus | null>(null)
  if (user.isPending) return <Skeleton active />
  if (!user.data) return <Result status="404" title="Employee not found" />
  const u = user.data
  const self = u.id === me?.user.id
  return (
    <div>
      <PageHeader
        title={u.name}
        subtitle={u.email}
        breadcrumbs={[{ title: 'Employees', to: '/employees' }, { title: u.name }]}
        actions={
          !self && (
            <Space wrap>
              <Button onClick={() => setEditing(true)}>Edit roles</Button>
              {u.status === 'ACTIVE' && <Button onClick={() => setTarget('SUSPENDED')}>Suspend</Button>}
              {(u.status === 'SUSPENDED' || u.status === 'DEACTIVATED') && <Button onClick={() => setTarget('ACTIVE')}>Reactivate</Button>}
              {u.status !== 'DEACTIVATED' && (
                <Button danger onClick={() => setTarget('DEACTIVATED')}>
                  Deactivate
                </Button>
              )}
            </Space>
          )
        }
      />
      <Tabs
        items={[
          {
            key: 'details',
            label: 'Details',
            children: (
              <div className="p-card" style={{ padding: 16 }}>
                <Descriptions column={{ xs: 1, md: 2 }}>
                  <Descriptions.Item label="Status"><StatusTag s={u.status} /></Descriptions.Item>
                  <Descriptions.Item label="Roles"><RoleTags ids={u.roleIds} roles={roles.data ?? []} /></Descriptions.Item>
                  <Descriptions.Item label="Added">{f.date(u.createdAt)}</Descriptions.Item>
                  <Descriptions.Item label="Last active">{f.dateTime(u.lastActiveAt)}</Descriptions.Item>
                </Descriptions>
              </div>
            ),
          },
          {
            key: 'activity',
            label: 'Activity',
            children: (
              <div className="p-card" style={{ padding: 16 }}>
                <Table<AuditEvent>
                  rowKey="id"
                  loading={activity.isPending}
                  dataSource={activity.data?.items ?? []}
                  scroll={{ x: 640 }}
                  pagination={{ current: page.page + 1, pageSize: page.size, total: activity.data?.total ?? 0, onChange: (p, s) => setPage({ page: p - 1, size: s }) }}
                  columns={[
                    { title: 'When', dataIndex: 'at', width: 180, render: (v: string) => f.dateTime(v) },
                    { title: 'Action', dataIndex: 'action', render: (v: string) => actionLabel(v) },
                    { title: 'Detail', dataIndex: 'detail' },
                  ]}
                />
              </div>
            ),
          },
        ]}
      />
      <EmployeeForm open={editing} user={u} roles={roles.data ?? []} onClose={() => setEditing(false)} />
      <StatusDialog user={u} target={target} onClose={() => setTarget(null)} />
    </div>
  )
}
