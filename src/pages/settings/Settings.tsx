import { lazy, Suspense, useState } from 'react'
import { useSearchParams } from 'react-router'
import { App, Avatar, Button, Card, Descriptions, Form, Input, Modal, Popconfirm, Select, Space, Table, Tabs, Tag, Typography } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { PageHeader } from '../../components/PageHeader'
import { AiIcon } from '../../components/Ai'
import { useAuditLog, useAiStatus, useRoles, useTeam, useTeamMutations } from '../../api/hooks'
import { useApiError } from '../../api/errors'
import { useAuth } from '../../auth/AuthProvider'
import { usePermissionCheck } from '../../auth/permissions'
import { Forbidden, Guard } from '../../auth/RequirePermission'
import { RequireAvailable } from '../../auth/RequireAvailable'
import { TAB_PERMISSIONS } from '../../auth/routePermissions'
import { unavailableKeyForUrl } from '../../config/availability'
import { env } from '../../config/env'
import { ROLE_LABEL, ROLES } from '../../mocks/permissions'
import { fromNow, useFmt } from '../../utils/format'
import type { Role } from '../../api/types'

const AiSettingsTab = lazy(() => import('./AiSettingsTab'))

/** Workspace details from GET /me. */
function Workspace() {
  const { me } = useAuth()
  const f = useFmt()
  const t = me?.tenant
  return (
    <Descriptions
      bordered
      size="small"
      column={1}
      style={{ maxWidth: 760 }}
      title="Workspace"
      items={[
        { label: 'Name', children: t?.name ?? '-' },
        { label: 'Type', children: t?.type === 'FIRM' ? 'Firm with clients' : 'Single business' },
        { label: 'Plan', children: t?.plan === 'FREE_TRIAL' ? 'Free trial' : (t?.plan ?? '-') },
        ...(t?.trialEndsOn ? [{ label: 'Trial ends', children: f.date(t.trialEndsOn) }] : []),
        { label: 'Created', children: f.date(t?.createdAt) },
        { label: 'Sign-in', children: env.authProvider === 'entra' ? 'Microsoft Entra External ID' : 'Local demo sign-in (development only)' },
      ]}
    />
  )
}

/** Users and roles (TeamController). Only an Owner may grant, change or remove the Owner role. */
function Team() {
  const { me } = useAuth()
  const { data, isLoading } = useTeam()
  const roles = useRoles()
  const { invite, changeRole, remove } = useTeamMutations()
  const showError = useApiError()
  const { message } = App.useApp()
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<{ name: string; email: string; role: Role }>()
  const isOwner = me?.role === 'OWNER'
  const roleOptions = ROLES.filter((r) => isOwner || r !== 'OWNER').map((r) => ({ value: r, label: ROLE_LABEL[r] }))
  const canEdit = (r: Role, id: string) => id !== me?.id && (isOwner || r !== 'OWNER')
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <Typography.Text type="secondary">People who can sign in to this workspace and what each role can do.</Typography.Text>
        <Guard p="TEAM_MANAGE">
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)} data-assist="settings.team.invite">
            Invite user
          </Button>
        </Guard>
      </div>
      <Table
        rowKey="id"
        loading={isLoading}
        dataSource={data}
        pagination={false}
        scroll={{ x: 760 }}
        columns={[
          {
            title: 'User',
            render: (_, m) => (
              <Space>
                <Avatar style={{ background: 'var(--p-primary)' }}>{m.name[0]}</Avatar>
                <div>
                  <b>{m.name}</b>
                  {m.id === me?.id && <Tag style={{ marginInlineStart: 6 }}>You</Tag>}
                  <div className="p-muted" style={{ fontSize: 12 }}>{m.email}</div>
                </div>
              </Space>
            ),
          },
          {
            title: 'Role',
            dataIndex: 'role',
            width: 190,
            render: (r: Role, m) =>
              canEdit(r, m.id) ? (
                <Select
                  size="small"
                  aria-label={`Role for ${m.name}`}
                  style={{ width: 150 }}
                  value={r}
                  options={roleOptions}
                  onChange={(role) =>
                    changeRole.mutateAsync({ id: m.id, role }).then(
                      () => message.success(`${m.name} is now ${ROLE_LABEL[role]}.`),
                      (e) => showError(e, { title: 'Cannot change the role' }),
                    )
                  }
                />
              ) : (
                <Tag color={r === 'OWNER' ? 'gold' : undefined}>{ROLE_LABEL[r]}</Tag>
              ),
          },
          { title: 'Last active', dataIndex: 'lastActive', width: 140, render: (d) => (d ? <span className="p-muted">{fromNow(d)}</span> : '-') },
          {
            title: '',
            width: 100,
            render: (_, m) =>
              canEdit(m.role, m.id) && (
                <Popconfirm
                  title={`Remove ${m.name}?`}
                  description="They can no longer sign in to this workspace."
                  okText="Remove"
                  okButtonProps={{ danger: true }}
                  onConfirm={() =>
                    remove.mutateAsync(m.id).then(
                      () => message.success(`${m.name} removed.`),
                      (e) => showError(e, { title: 'Cannot remove this user' }),
                    )
                  }
                >
                  <Button size="small" danger>
                    Remove
                  </Button>
                </Popconfirm>
              ),
          },
        ]}
      />
      {roles.data && (
        <Card size="small" title="What each role can do" style={{ marginTop: 16 }}>
          {roles.data.map((r) => (
            <div key={r.role} className="p-list-item" style={{ alignItems: 'flex-start' }}>
              <Tag color={r.role === 'OWNER' ? 'gold' : undefined} style={{ minWidth: 72, textAlign: 'center' }}>{r.label}</Tag>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.permissions.join(', ')}</Typography.Text>
            </div>
          ))}
        </Card>
      )}
      <Modal title="Invite user" open={open} onCancel={() => setOpen(false)} onOk={() => form.submit()} confirmLoading={invite.isPending} okText="Send invite" destroyOnHidden>
        <Form
          form={form}
          layout="vertical"
          initialValues={{ role: 'MANAGER' }}
          onFinish={(v) =>
            invite.mutateAsync(v).then(
              () => {
                message.success(`${v.email} added. They can sign in with that email.`)
                setOpen(false)
              },
              (e) => showError(e, { form }),
            )
          }
        >
          <Form.Item name="name" label="Name" rules={[{ required: true, whitespace: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="role" label="Role" extra="Viewers can read; Managers also add and edit notes; Admins manage the team and AI.">
            <Select options={roleOptions} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}

function Audit() {
  const { data, isLoading } = useAuditLog()
  const f = useFmt()
  return (
    <Table
      rowKey="id"
      loading={isLoading}
      dataSource={data}
      scroll={{ x: 800 }}
      pagination={{ pageSize: 25, hideOnSinglePage: true, showSizeChanger: false }}
      locale={{ emptyText: 'No changes recorded yet.' }}
      columns={[
        { title: 'When', dataIndex: 'at', width: 180, render: f.dateTime },
        { title: 'User', dataIndex: 'actor', width: 160 },
        { title: 'Action', dataIndex: 'action', width: 200, render: (a) => <Tag>{a}</Tag> },
        { title: 'Record', dataIndex: 'entity' },
        { title: 'Detail', dataIndex: 'detail' },
      ]}
    />
  )
}

/**
 * Settings tabs: workspace, team (TEAM_MANAGE), audit (AUDIT_VIEW) and ai (AI_SETTINGS_MANAGE, only while the AI
 * module is on). Same tab keys and permissions as the settings.open intent. Typing ?tab= without access shows 403.
 */
export default function Settings() {
  const [params, setParams] = useSearchParams()
  const can = usePermissionCheck()
  const ai = useAiStatus()
  const aiModule = env.aiEnabled && ai.data?.moduleEnabled !== false
  const tab = params.get('tab') ?? 'workspace'
  const allowed = (key: string) => can(TAB_PERMISSIONS['/settings'][key] ?? []) && !unavailableKeyForUrl(`/settings?tab=${key}`) && (key !== 'ai' || aiModule)
  const items = [
    { key: 'workspace', label: 'Workspace', children: <Workspace /> },
    { key: 'team', label: 'Users & roles', children: <Team /> },
    { key: 'audit', label: 'Audit log', children: <Audit /> },
    {
      key: 'ai',
      label: (
        <span>
          <AiIcon /> AI
        </span>
      ),
      children: (
        <Suspense fallback={null}>
          <AiSettingsTab />
        </Suspense>
      ),
    },
  ].filter((t) => allowed(t.key))
  const blockedKey = unavailableKeyForUrl(`/settings?tab=${tab}`)
  return (
    <>
      <PageHeader title="Settings" subtitle="Workspace details, users and roles, the audit log and AI." />
      <Card>
        {blockedKey && can(TAB_PERMISSIONS['/settings'][tab] ?? []) ? (
          <RequireAvailable k={blockedKey}>{null}</RequireAvailable>
        ) : allowed(tab) && items.some((t) => t.key === tab) ? (
          <Tabs activeKey={tab} onChange={(k) => setParams({ tab: k })} items={items} className="p-settings-tabs" />
        ) : (
          <Forbidden />
        )}
      </Card>
    </>
  )
}
