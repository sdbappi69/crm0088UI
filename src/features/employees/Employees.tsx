import { useState } from 'react'
import { Link } from 'react-router'
import { Button, Dropdown, Select, Table, Typography } from 'antd'
import { MoreOutlined, UserAddOutlined } from '@ant-design/icons'
import { PageHeader } from '../../components/ui/PageHeader'
import { useRoles, useUsers } from '../admin/api'
import { useAuth } from '../../auth/AuthProvider'
import { fromNow } from '../../utils/format'
import type { AppUser, UserQuery, UserStatus } from '../../api/types'
import { EmployeeForm, RoleTags, StatusDialog, StatusTag } from './shared'
import { STATUS_LABEL, staffRoleOptions } from './labels'
import { SearchInput } from '../../components/ui/SearchInput'
import { FilterBar } from '../../components/ui/FilterBar'

/** R1.2, R1.6: employees of the firm with their roles and status. */
export default function Employees() {
  const { me } = useAuth()
  const [query, setQuery] = useState<UserQuery>({ page: 0, size: 20 })
  const users = useUsers(query)
  const roles = useRoles()
  const [editing, setEditing] = useState<AppUser | null | 'new'>(null)
  const [status, setStatus] = useState<{ user: AppUser; target: UserStatus } | null>(null)
  const roleList = roles.data ?? []

  return (
    <div>
      <PageHeader
        eyebrow="Firm"
        title="Employees"
        subtitle="Invite people, give them roles and suspend or deactivate access."
        actions={
          <Button type="primary" icon={<UserAddOutlined />} onClick={() => setEditing('new')}>
            Invite employee
          </Button>
        }
      />
      <FilterBar label="Filter employees" search={<SearchInput value={query.q} placeholder="Search name or email" aria-label="Search employees" onSearch={(q) => setQuery((p) => ({ ...p, q, page: 0 }))} />}>
          <Select
            allowClear
            placeholder="Any status"
            aria-label="Status"
            className="app-w-160"
            value={query.status}
            onChange={(s) => setQuery((p) => ({ ...p, status: s, page: 0 }))}
            options={(Object.keys(STATUS_LABEL) as UserStatus[]).map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
          />
          <Select allowClear placeholder="Any role" aria-label="Role" className="app-w-200" value={query.roleId} onChange={(r) => setQuery((p) => ({ ...p, roleId: r, page: 0 }))} options={staffRoleOptions(roleList)} />
      </FilterBar>
      <div className="p-card">
        <Table<AppUser>
          rowKey="id"
          loading={users.isPending}
          dataSource={users.data?.items ?? []}
          scroll={{ x: 760 }}
          pagination={{
            current: (query.page ?? 0) + 1,
            pageSize: query.size,
            total: users.data?.total ?? 0,
            showSizeChanger: true,
            onChange: (page, size) => setQuery((p) => ({ ...p, page: page - 1, size })),
          }}
          columns={[
            {
              title: 'Name',
              render: (_, u) => (
                <div style={{ minWidth: 0 }}>
                  <Link to={`/employees/${u.id}`}>{u.name}</Link>
                  <Typography.Text type="secondary" className="app-block app-small">{u.email}</Typography.Text>
                </div>
              ),
            },
            { title: 'Roles', render: (_, u) => <RoleTags ids={u.roleIds} roles={roleList} /> },
            { title: 'Status', dataIndex: 'status', render: (s: UserStatus) => <StatusTag s={s} /> },
            { title: 'Last active', dataIndex: 'lastActiveAt', render: (v: string | null) => (v ? fromNow(v) : <span className="p-muted">Never</span>) },
            {
              title: '',
              align: 'right',
              width: 56,
              render: (_, u) =>
                u.id === me?.user.id ? null : (
                  <Dropdown
                    trigger={['click']}
                    menu={{
                      items: [
                        { key: 'edit', label: 'Edit roles' },
                        ...(u.status !== 'ACTIVE' && u.status !== 'INVITED' ? [{ key: 'ACTIVE', label: 'Reactivate' }] : []),
                        ...(u.status === 'ACTIVE' ? [{ key: 'SUSPENDED', label: 'Suspend' }] : []),
                        ...(u.status !== 'DEACTIVATED' ? [{ key: 'DEACTIVATED', label: 'Deactivate', danger: true }] : []),
                      ],
                      onClick: ({ key }) => (key === 'edit' ? setEditing(u) : setStatus({ user: u, target: key as UserStatus })),
                    }}
                  >
                    <Button type="text" icon={<MoreOutlined />} aria-label={`Actions for ${u.name}`} />
                  </Dropdown>
                ),
            },
          ]}
        />
      </div>
      <EmployeeForm open={editing !== null} user={editing === 'new' ? null : editing} roles={roleList} onClose={() => setEditing(null)} />
      {status && <StatusDialog user={status.user} target={status.target} onClose={() => setStatus(null)} />}
    </div>
  )
}
