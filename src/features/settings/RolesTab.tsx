import { useMemo, useState } from 'react'
import { App, Button, Checkbox, Form, Input, Modal, Popconfirm, Select, Space, Table, Tag, Tooltip, Typography } from 'antd'
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons'
import { adminKeys, rolesApi, useInvalidating, useRoles } from '../admin/api'
import { PERMISSION_GROUPS, PERMISSION_VERB } from '../../mocks/permissions'
import { useApiError } from '../../api/errors'
import { useAuth } from '../../auth/AuthProvider'
import type { Permission, Role } from '../../api/types'

/** Permissions the matrix shows (AI stays off in Phase 1, portal access belongs to the Client role only). */
const GROUPS = PERMISSION_GROUPS.filter((g) => g.key !== 'ai').map((g) => ({ ...g, permissions: g.permissions.filter((p) => p !== 'PORTAL_ACCESS') })).filter((g) => g.permissions.length)
const OWNER_KEEPS: Permission[] = ['ROLES_MANAGE', 'USERS_MANAGE']
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

type Row = { key: string; group?: string; permission?: Permission }

/** R1.4, R1.5: the role and permission matrix. Edits are kept as a draft until saved. */
export function RolesTab() {
  const roles = useRoles()
  const { refreshMe } = useAuth()
  const { message } = App.useApp()
  const showError = useApiError()
  const [draft, setDraft] = useState<Record<string, Permission[]>>({})
  const [editing, setEditing] = useState<Role | 'new' | null>(null)
  const [form] = Form.useForm<{ name: string; copyFrom?: string }>()
  const keys = [adminKeys.roles]
  const update = useInvalidating(({ id, body }: { id: string; body: { name: string; permissions: Permission[] } }) => rolesApi.update(id, body), keys)
  const create = useInvalidating(rolesApi.create, keys)
  const remove = useInvalidating(rolesApi.remove, keys)
  const staffRoles = (roles.data ?? []).filter((r) => r.key !== 'CLIENT')
  const permsOf = (r: Role) => draft[r.id] ?? r.permissions
  const dirty = staffRoles.filter((r) => draft[r.id] && [...draft[r.id]].sort().join() !== [...r.permissions].sort().join())

  const rows = useMemo<Row[]>(() => GROUPS.flatMap((g) => [{ key: `g-${g.key}`, group: g.label }, ...g.permissions.map((p) => ({ key: p, permission: p }))]), [])

  const toggle = (r: Role, p: Permission, on: boolean) => setDraft((d) => ({ ...d, [r.id]: on ? [...permsOf(r), p] : permsOf(r).filter((x) => x !== p) }))

  const saveAll = async () => {
    try {
      for (const r of dirty) await update.mutateAsync({ id: r.id, body: { name: r.name, permissions: draft[r.id] } })
      setDraft({})
      await refreshMe()
      message.success('Roles saved. People holding them get the new permissions on their next request.')
    } catch (e) {
      showError(e, { title: 'Could not save the roles' })
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <Typography.Text type="secondary" style={{ maxWidth: 640 }}>
          An employee gets every permission of every role they hold. The Client role is fixed to portal access. The firm owner role always keeps Manage roles and Manage employees.
        </Typography.Text>
        <Space wrap>
          <Button icon={<PlusOutlined />} onClick={() => setEditing('new')}>
            New role
          </Button>
          <Button onClick={() => setDraft({})} disabled={!dirty.length}>
            Discard changes
          </Button>
          <Button type="primary" disabled={!dirty.length} loading={update.isPending} onClick={saveAll}>
            Save {dirty.length ? `(${dirty.length})` : ''}
          </Button>
        </Space>
      </div>
      <Table<Row>
        rowKey="key"
        size="small"
        loading={roles.isPending}
        dataSource={rows}
        pagination={false}
        sticky
        scroll={{ x: 220 + staffRoles.length * 130 }}
        rowClassName={(r) => (r.group ? 'p-matrix-group' : '')}
        columns={[
          {
            title: 'Permission',
            fixed: 'left',
            width: 240,
            onCell: (r) => (r.group ? { colSpan: staffRoles.length + 1 } : {}),
            render: (_, r) => (r.group ? <b>{r.group}</b> : sentence(PERMISSION_VERB[r.permission!])),
          },
          ...staffRoles.map((role) => ({
            key: role.id,
            width: 130,
            align: 'center' as const,
            title: (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                <span style={{ whiteSpace: 'normal', lineHeight: 1.2 }}>{role.name}</span>
                <Space size={0}>
                  {role.system ? (
                    <Tag style={{ marginInlineEnd: 0, fontSize: 10 }}>System</Tag>
                  ) : (
                    <>
                      <Button size="small" type="text" icon={<EditOutlined />} aria-label={`Rename ${role.name}`} onClick={() => setEditing(role)} />
                      <Popconfirm title={`Delete ${role.name}?`} okText="Delete" okButtonProps={{ danger: true }} onConfirm={() => remove.mutateAsync(role.id).catch((e) => showError(e, { title: 'Cannot delete this role' }))}>
                        <Button size="small" type="text" danger icon={<DeleteOutlined />} aria-label={`Delete ${role.name}`} />
                      </Popconfirm>
                    </>
                  )}
                </Space>
              </div>
            ),
            onCell: (r: Row) => (r.group ? { colSpan: 0 } : {}),
            render: (_: unknown, r: Row) => {
              const p = r.permission!
              const locked = role.key === 'FIRM_OWNER' && OWNER_KEEPS.includes(p)
              const box = (
                <Checkbox
                  aria-label={`${role.name}: ${PERMISSION_VERB[p]}`}
                  checked={permsOf(role).includes(p)}
                  disabled={locked}
                  onChange={(e) => toggle(role, p, e.target.checked)}
                />
              )
              return locked ? <Tooltip title="The firm owner role always keeps this.">{box}</Tooltip> : box
            },
          })),
        ]}
      />
      <Modal
        open={editing !== null}
        title={editing === 'new' ? 'New role' : 'Rename role'}
        okText="Save"
        destroyOnHidden
        onCancel={() => setEditing(null)}
        onOk={async () => {
          const v = await form.validateFields().catch(() => null)
          if (!v) return
          try {
            if (editing === 'new') {
              const from = staffRoles.find((r) => r.id === v.copyFrom)
              await create.mutateAsync({ name: v.name, permissions: from ? permsOf(from) : [] })
            } else if (editing) await update.mutateAsync({ id: editing.id, body: { name: v.name, permissions: permsOf(editing) } })
            setEditing(null)
          } catch (e) {
            showError(e, { form })
          }
        }}
      >
        <Form form={form} layout="vertical" requiredMark={false} preserve={false} initialValues={{ name: editing && editing !== 'new' ? editing.name : '' }}>
          <Form.Item name="name" label="Role name" rules={[{ required: true, whitespace: true }]}>
            <Input maxLength={60} />
          </Form.Item>
          {editing === 'new' && (
            <Form.Item name="copyFrom" label="Start from the permissions of">
              <Select allowClear placeholder="No permissions" options={staffRoles.map((r) => ({ value: r.id, label: r.name }))} />
            </Form.Item>
          )}
        </Form>
      </Modal>
    </div>
  )
}
