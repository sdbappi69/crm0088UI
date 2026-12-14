import { lazy, Suspense, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Alert, App, Button, Card, Col, Descriptions, Dropdown, Form, Input, InputNumber, List, Modal, Popconfirm, Result, Row, Segmented, Select, Skeleton, Space, Tabs, Tag, Timeline, Tooltip, Typography } from 'antd'
import { BankOutlined, DeleteOutlined, EditOutlined, MoreOutlined, PushpinFilled, PushpinOutlined, UserAddOutlined, UserOutlined } from '@ant-design/icons'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusTag } from '../../components/ui/StatusTag'
import { EmptyState } from '../../components/ui/EmptyState'
import { AvatarStack } from '../../components/ui/UserAvatar'
import { Guard } from '../../auth/RequirePermission'
import { useCan } from '../../auth/permissions'
import { useAuth } from '../../auth/AuthProvider'
import { useApiError } from '../../api/errors'
import { useFmt, fromNow } from '../../utils/format'
import { useCustomFields, useServiceTypes, useUsers } from '../admin/api'
import { useTerms } from '../terms/useTerm'
import { clientsApi, useClient, useClientMutation, useClientNotes, useClients, useConflict, usePortalUsers, useRelationships, useTimeline } from './api'
import { ClientForm } from './ClientForm'
import { TinField } from './TinField'
import { CLIENT_STATUS_LABEL, ENTITY_LABEL, RELATIONSHIP_LABEL } from './labels'
import type { Client, ClientStatus, RelationshipType } from '../../api/types'

const DocumentsBrowser = lazy(() => import('../documents/DocumentsBrowser'))

/** R2: one client with everything about them, in tabs. */
export default function ClientProfile() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const client = useClient(id)
  const t = useTerms()
  const [editing, setEditing] = useState(false)
  const navigate = useNavigate()
  const showError = useApiError()
  const status = useClientMutation((s: ClientStatus) => clientsApi.setStatus(id, s))
  const remove = useClientMutation(() => clientsApi.remove(id))
  const canDocs = useCan('DOCS_VIEW')
  const users = useUsers({ size: 100 })
  if (client.isPending) return <Skeleton active />
  if (!client.data) return <Result status="404" title={`${t.client} not found`} subTitle={`It does not exist, or it is not one of your ${t.lc.clients}.`} extra={<Link to="/clients">Back to {t.lc.clients}</Link>} />
  const c = client.data
  const tab = params.get('tab') ?? 'overview'
  const next: ClientStatus[] = (['ACTIVE', 'INACTIVE', 'ARCHIVED', 'PROSPECTIVE'] as ClientStatus[]).filter((s) => s !== c.status)

  return (
    <div>
      <PageHeader
        eyebrow={t.client}
        title={
          <span className="p-profile-head">
            <span className="p-profile-icon" aria-hidden>{c.type === 'BUSINESS' ? <BankOutlined /> : <UserOutlined />}</span>
            <span>{c.displayName}</span>
          </span>
        }
        description={
          <span className="p-profile-meta">
            <Tag className="tabular app-strong">{c.clientNumber}</Tag>
            <Tag>{c.type === 'BUSINESS' ? ENTITY_LABEL[c.business!.entityType] : 'Individual'}</Tag>
            <StatusTag kind="client" status={c.status}>{CLIENT_STATUS_LABEL[c.status]}</StatusTag>
            {c.assignedUserIds.length > 0 && <AvatarStack people={c.assignedUserIds.map((uid) => ({ id: uid, name: users.data?.items.find((u) => u.id === uid)?.name ?? 'Former employee' }))} />}
          </span>
        }
        breadcrumbs={[{ title: t.clients, to: '/clients' }, { title: c.displayName }]}
        actions={
          <Guard p="CLIENTS_EDIT" hide>
            <Space>
              <Button icon={<EditOutlined />} onClick={() => setEditing(true)}>Edit</Button>
              <Dropdown
                trigger={['click']}
                menu={{
                  items: [
                    ...next.map((s) => ({ key: s, label: `Mark ${CLIENT_STATUS_LABEL[s].toLowerCase()}` })),
                    ...(c.status === 'PROSPECTIVE' ? [{ type: 'divider' as const }, { key: 'delete', label: `Delete ${t.lc.client}`, danger: true }] : []),
                  ],
                  onClick: ({ key }) => {
                    if (key === 'delete') remove.mutateAsync(undefined).then(() => navigate('/clients')).catch((e) => showError(e, { title: `Cannot delete this ${t.lc.client}` }))
                    else status.mutateAsync(key as ClientStatus).catch((e) => showError(e))
                  },
                }}
              >
                <Button icon={<MoreOutlined />} aria-label="More actions" />
              </Dropdown>
            </Space>
          </Guard>
        }
      />
      <Tabs
        activeKey={tab}
        onChange={(k) => setParams({ tab: k }, { replace: true })}
        destroyOnHidden
        items={[
          { key: 'overview', label: 'Overview', children: <Overview c={c} /> },
          { key: 'engagements', label: t.engagements, children: <LinkCard text={`See every ${t.lc.engagement} of this ${t.lc.client}.`} to={`/engagements?clientId=${c.id}`} label={`Open ${t.lc.engagements}`} /> },
          { key: 'notes', label: 'Notes', children: <Notes clientId={c.id} /> },
          ...(canDocs ? [{ key: 'documents', label: 'Documents', children: <Suspense fallback={<Skeleton active />}><DocumentsBrowser clientId={c.id} /></Suspense> }] : []),
          { key: 'messages', label: 'Messages', children: <LinkCard text={`Conversations with this ${t.lc.client}.`} to={`/messages?clientId=${c.id}`} label="Open messages" /> },
          { key: 'timeline', label: 'Timeline', children: <ClientTimeline clientId={c.id} /> },
        ]}
      />
      <ClientForm open={editing} client={c} onClose={() => setEditing(false)} />
    </div>
  )
}

function LinkCard({ text, to, label }: { text: string; to: string; label: string }) {
  return (
    <div className="p-card">
      <Typography.Paragraph type="secondary">{text}</Typography.Paragraph>
      <Link to={to}>{label}</Link>
    </div>
  )
}

function Overview({ c }: { c: Client }) {
  const users = useUsers({ size: 100 })
  const services = useServiceTypes()
  const fields = useCustomFields()
  const f = useFmt()
  const t = useTerms()
  const staffName = (id: string) => users.data?.items.find((u) => u.id === id)?.name ?? 'Former employee'
  const cf = (fields.data ?? []).filter((d) => c.customFields[d.key] !== undefined && c.customFields[d.key] !== null)
  const primary = <T extends { primary: boolean }>(l: T[]) => [...l].sort((a, b) => Number(b.primary) - Number(a.primary))
  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} lg={14}>
        <Card title="Details" size="small">
          <Descriptions column={1} size="small">
            {c.type === 'INDIVIDUAL' ? (
              <>
                <Descriptions.Item label="Date of birth">{f.date(c.individual?.dateOfBirth)}</Descriptions.Item>
                <Descriptions.Item label="SSN"><TinField client={c} /></Descriptions.Item>
              </>
            ) : (
              <>
                <Descriptions.Item label="Legal name">{c.business?.legalName}</Descriptions.Item>
                {c.business?.dba && <Descriptions.Item label="Doing business as">{c.business.dba}</Descriptions.Item>}
                <Descriptions.Item label="State of formation">{c.business?.stateOfFormation ?? '-'}</Descriptions.Item>
                <Descriptions.Item label="EIN"><TinField client={c} /></Descriptions.Item>
              </>
            )}
            <Descriptions.Item label="Email">{primary(c.emails).map((e) => <div key={e.value}><a href={`mailto:${e.value}`}>{e.value}</a> <span className="p-muted">{e.label}</span></div>)}</Descriptions.Item>
            <Descriptions.Item label="Phone">{primary(c.phones).map((p) => <div key={p.value}><a href={`tel:${p.value}`}>{p.value}</a> <span className="p-muted">{p.label}</span></div>)}</Descriptions.Item>
            <Descriptions.Item label="Address">{c.addresses.map((a, i) => <div key={i}>{a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} {a.zip}</div>)}</Descriptions.Item>
            <Descriptions.Item label={`Assigned`}>{c.assignedUserIds.map((id) => <Tag key={id}>{staffName(id)}</Tag>)}</Descriptions.Item>
            <Descriptions.Item label="Services">{c.serviceTypeKeys.map((k) => <Tag key={k}>{services.data?.find((s) => s.key === k)?.name ?? k}</Tag>)}</Descriptions.Item>
            <Descriptions.Item label="Tags">{c.tags.map((x) => <Tag key={x}>{x}</Tag>)}</Descriptions.Item>
            {c.caseNumber && <Descriptions.Item label="Case number">{c.caseNumber}</Descriptions.Item>}
            {cf.map((d) => (
              <Descriptions.Item key={d.key} label={d.label}>{typeof c.customFields[d.key] === 'boolean' ? (c.customFields[d.key] ? 'Yes' : 'No') : String(c.customFields[d.key])}</Descriptions.Item>
            ))}
            <Descriptions.Item label={`${t.client} since`}>{f.date(c.createdAt)}</Descriptions.Item>
          </Descriptions>
        </Card>
      </Col>
      <Col xs={24} lg={10}>
        <Space direction="vertical" style={{ width: '100%' }} size={16}>
          <ConflictCard c={c} />
          <Relationships c={c} />
          <PortalUsers c={c} />
        </Space>
      </Col>
    </Row>
  )
}

/** R2.8: possible conflicts of interest and the decision on them. */
function ConflictCard({ c }: { c: Client }) {
  const { me } = useAuth()
  const enabled = !!me?.firm && (me.firm.industry === 'LAW' || c.status === 'PROSPECTIVE')
  const q = useConflict(c.id, true)
  const decide = useClientMutation((b: { decision: 'CLEARED' | 'CONFLICT'; note?: string }) => clientsApi.conflictDecision(c.id, b))
  const showError = useApiError()
  const [note, setNote] = useState('')
  const r = q.data
  if (!r || (r.status === 'NOT_REQUIRED' && !r.matches.length && !enabled)) return null
  return (
    <Card size="small" title="Conflict check" extra={<StatusTag kind="conflict" status={r.status}>{r.status === 'NOT_REQUIRED' ? 'Not required' : r.status.charAt(0) + r.status.slice(1).toLowerCase()}</StatusTag>}>
      {r.matches.length ? (
        <List size="small" dataSource={r.matches} renderItem={(m) => <List.Item><Link to={`/clients/${m.clientId}`}>{m.displayName}</Link> <span className="p-muted">{m.reason}</span></List.Item>} />
      ) : (
        <Typography.Text type="secondary">No possible conflicts found.</Typography.Text>
      )}
      {r.decidedBy && <Typography.Paragraph type="secondary" style={{ marginTop: 8, marginBottom: 0 }}>Decided by {r.decidedBy}{r.note ? `: ${r.note}` : ''}</Typography.Paragraph>}
      {r.status === 'PENDING' && (
        <Guard p="CLIENTS_EDIT" hide>
          <Space direction="vertical" style={{ width: '100%', marginTop: 8 }}>
            <Input.TextArea aria-label="Decision note" placeholder="Note (required for a conflict)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
            <Space>
              <Button onClick={() => decide.mutateAsync({ decision: 'CLEARED', note }).catch((e) => showError(e))}>Mark cleared</Button>
              <Button danger onClick={() => decide.mutateAsync({ decision: 'CONFLICT', note }).catch((e) => showError(e))}>Mark conflict</Button>
            </Space>
          </Space>
        </Guard>
      )}
    </Card>
  )
}

function Relationships({ c }: { c: Client }) {
  const rels = useRelationships(c.id)
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm()
  const [search, setSearch] = useState('')
  const others = useClients({ q: search || undefined, size: 20 }, open)
  const add = useClientMutation((b: Parameters<typeof clientsApi.addRelationship>[1]) => clientsApi.addRelationship(c.id, b))
  const remove = useClientMutation((relId: string) => clientsApi.removeRelationship(c.id, relId))
  const showError = useApiError()
  const [mode, setMode] = useState<'client' | 'other'>('client')
  return (
    <Card size="small" title="Relationships" extra={<Guard p="CLIENTS_EDIT" hide><Button size="small" type="link" onClick={() => setOpen(true)}>Add</Button></Guard>}>
      <List
        size="small"
        loading={rels.isPending}
        dataSource={rels.data ?? []}
        locale={{ emptyText: 'No relationships.' }}
        renderItem={(r) => (
          <List.Item
            actions={[
              <Guard key="d" p="CLIENTS_EDIT" hide>
                <Popconfirm title="Remove this relationship?" onConfirm={() => remove.mutateAsync(r.id).catch((e) => showError(e))}>
                  <Button size="small" type="text" danger icon={<DeleteOutlined />} aria-label="Remove relationship" />
                </Popconfirm>
              </Guard>,
            ]}
          >
            <span>
              {r.relatedClientId ? <Link to={`/clients/${r.relatedClientId}`}>{r.relatedName}</Link> : r.relatedName} <Tag>{RELATIONSHIP_LABEL[r.type]}</Tag>
              {r.ownershipPct !== null && <span className="p-muted">{r.ownershipPct}%</span>}
            </span>
          </List.Item>
        )}
      />
      <Modal
        open={open}
        title="Add relationship"
        okText="Add"
        destroyOnHidden
        onCancel={() => setOpen(false)}
        okButtonProps={{ loading: add.isPending }}
        onOk={async () => {
          const v = await form.validateFields().catch(() => null)
          if (!v) return
          try {
            await add.mutateAsync({ relatedClientId: mode === 'client' ? v.relatedClientId : null, relatedName: mode === 'other' ? v.relatedName : null, type: v.type, ownershipPct: v.ownershipPct ?? null, notes: v.notes ?? null })
            setOpen(false)
          } catch (e) {
            showError(e, { form })
          }
        }}
      >
        <Form form={form} layout="vertical" preserve={false} initialValues={{ type: 'SPOUSE' as RelationshipType }}>
          <Segmented style={{ marginBottom: 12 }} value={mode} onChange={(v) => setMode(v as 'client' | 'other')} options={[{ value: 'client', label: 'Existing client' }, { value: 'other', label: 'Someone else' }]} />
          {mode === 'client' ? (
            <Form.Item name="relatedClientId" label="Client" rules={[{ required: true, message: 'Pick a client' }]}>
              <Select showSearch filterOption={false} onSearch={setSearch} options={(others.data?.items ?? []).filter((x) => x.id !== c.id).map((x) => ({ value: x.id, label: `${x.displayName} (${x.clientNumber})` }))} />
            </Form.Item>
          ) : (
            <Form.Item name="relatedName" label="Name" rules={[{ required: true, whitespace: true }]}><Input /></Form.Item>
          )}
          <Row gutter={12}>
            <Col span={14}><Form.Item name="type" label="Relationship"><Select options={(Object.keys(RELATIONSHIP_LABEL) as RelationshipType[]).map((k) => ({ value: k, label: RELATIONSHIP_LABEL[k] }))} /></Form.Item></Col>
            <Col span={10}><Form.Item name="ownershipPct" label="Ownership %"><InputNumber min={0} max={100} style={{ width: '100%' }} /></Form.Item></Col>
          </Row>
          <Form.Item name="notes" label="Notes"><Input /></Form.Item>
        </Form>
      </Modal>
    </Card>
  )
}

/** R6.2, R6.6: client logins linked to this profile. */
function PortalUsers({ c }: { c: Client }) {
  const users = usePortalUsers(c.id)
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm<{ email: string; name: string }>()
  const link = useClientMutation((b: { email: string; name: string }) => clientsApi.linkPortalUser(c.id, b))
  const unlink = useClientMutation((uid: string) => clientsApi.unlinkPortalUser(c.id, uid))
  const showError = useApiError()
  const { message } = App.useApp()
  return (
    <Card size="small" title="Portal access" extra={<Guard p="CLIENTS_EDIT" hide><Button size="small" type="link" icon={<UserAddOutlined />} onClick={() => setOpen(true)}>Invite</Button></Guard>}>
      {c.portalUserIds.length === 0 ? (
        <Typography.Text type="secondary">Nobody can see this profile in the portal yet.</Typography.Text>
      ) : (
        <List
          size="small"
          dataSource={c.portalUserIds}
          renderItem={(id) => {
            const u = users.data?.items.find((x) => x.id === id)
            return (
              <List.Item actions={[<Guard key="u" p="CLIENTS_EDIT" hide><Popconfirm title="Remove portal access to this profile?" onConfirm={() => unlink.mutateAsync(id).catch((e) => showError(e))}><Button size="small" type="link" danger>Remove</Button></Popconfirm></Guard>]}>
                <span>{u?.name ?? 'Portal user'} <Typography.Text type="secondary">{u?.email}</Typography.Text> {u?.status === 'INVITED' && <StatusTag kind="user" status="INVITED">Invited</StatusTag>}</span>
              </List.Item>
            )
          }}
        />
      )}
      <Modal
        open={open}
        title="Invite to the portal"
        okText="Send invitation"
        destroyOnHidden
        onCancel={() => setOpen(false)}
        onOk={async () => {
          const v = await form.validateFields().catch(() => null)
          if (!v) return
          try {
            await link.mutateAsync(v)
            message.success('Invitation sent. The email only says they were invited and links to the sign-in page.')
            setOpen(false)
          } catch (e) {
            showError(e, { form })
          }
        }}
      >
        <Form form={form} layout="vertical" preserve={false} initialValues={{ email: c.emails[0]?.value ?? '', name: c.displayName }}>
          <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email' }]}><Input /></Form.Item>
          <Form.Item name="name" label="Name" rules={[{ required: true, whitespace: true }]}><Input /></Form.Item>
        </Form>
      </Modal>
    </Card>
  )
}

/** R2.7: internal notes, never visible to the client. */
function Notes({ clientId }: { clientId: string }) {
  const notes = useClientNotes(clientId)
  const { me } = useAuth()
  const canEdit = useCan('CLIENTS_EDIT')
  const add = useClientMutation((b: { body: string; pinned: boolean }) => clientsApi.addNote(clientId, b))
  const update = useClientMutation(({ id, ...b }: { id: string; body?: string; pinned?: boolean }) => clientsApi.updateNote(clientId, id, b))
  const remove = useClientMutation((id: string) => clientsApi.removeNote(clientId, id))
  const showError = useApiError()
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null)
  return (
    <div style={{ maxWidth: 820 }}>
      <Alert type="info" showIcon title="Internal notes. Clients never see them." style={{ marginBottom: 12 }} />
      <Space.Compact style={{ width: '100%', marginBottom: 16 }}>
        <Input.TextArea aria-label="New note" autoSize={{ minRows: 2, maxRows: 6 }} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write a note" maxLength={4000} />
        <Button type="primary" disabled={!draft.trim()} loading={add.isPending} onClick={() => add.mutateAsync({ body: draft, pinned: false }).then(() => setDraft('')).catch((e) => showError(e))} style={{ height: 'auto' }}>Add note</Button>
      </Space.Compact>
      <List
        loading={notes.isPending}
        dataSource={notes.data ?? []}
        locale={{ emptyText: <EmptyState compact title="No notes yet" description="Notes are internal: clients never see them." /> }}
        renderItem={(n) => {
          const mine = n.authorId === me?.user.id || canEdit
          return (
            <List.Item
              actions={[
                <Tooltip key="p" title={n.pinned ? 'Unpin' : 'Pin to top'}>
                  <Button type="text" size="small" aria-label={n.pinned ? 'Unpin note' : 'Pin note'} icon={n.pinned ? <PushpinFilled className="app-brand-text" /> : <PushpinOutlined />} onClick={() => update.mutate({ id: n.id, pinned: !n.pinned })} />
                </Tooltip>,
                ...(mine
                  ? [
                      <Button key="e" type="text" size="small" icon={<EditOutlined />} aria-label="Edit note" onClick={() => setEditing({ id: n.id, body: n.body })} />,
                      <Popconfirm key="d" title="Delete this note?" okText="Delete" okButtonProps={{ danger: true }} onConfirm={() => remove.mutateAsync(n.id).catch((e) => showError(e))}>
                        <Button type="text" size="small" danger icon={<DeleteOutlined />} aria-label="Delete note" />
                      </Popconfirm>,
                    ]
                  : []),
              ]}
            >
              {editing?.id === n.id ? (
                <Space direction="vertical" style={{ width: '100%' }}>
                  <Input.TextArea aria-label="Edit note" autoSize value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value })} />
                  <Space>
                    <Button size="small" type="primary" onClick={() => update.mutateAsync({ id: n.id, body: editing.body }).then(() => setEditing(null)).catch((e) => showError(e))}>Save</Button>
                    <Button size="small" onClick={() => setEditing(null)}>Cancel</Button>
                  </Space>
                </Space>
              ) : (
                <List.Item.Meta title={<span className="app-pre app-regular">{n.body}</span>} description={`${n.authorName ?? ''} · ${fromNow(n.createdAt)}${n.updatedAt !== n.createdAt ? ' (edited)' : ''}`} />
              )}
            </List.Item>
          )
        }}
      />
    </div>
  )
}

const TIMELINE_TYPES = [
  { value: 'PROFILE', label: 'Profile' },
  { value: 'NOTE', label: 'Notes' },
  { value: 'DOCUMENT', label: 'Documents' },
  { value: 'MESSAGE', label: 'Messages' },
  { value: 'ENGAGEMENT', label: 'Work' },
  { value: 'AUDIT', label: 'Other' },
]

/** R2.9: everything that happened with this client, newest first. */
function ClientTimeline({ clientId }: { clientId: string }) {
  const [types, setTypes] = useState<string[]>([])
  const q = useTimeline(clientId, types)
  const f = useFmt()
  return (
    <div className="p-card app-max-900">
      <Select mode="multiple" allowClear placeholder="All activity" aria-label="Activity types" style={{ minWidth: 260, marginBottom: 16 }} value={types} onChange={setTypes} options={TIMELINE_TYPES} />
      {q.isPending ? (
        <Skeleton active />
      ) : !q.data?.length ? (
        <EmptyState compact title="Nothing yet" description="Activity with this client shows up here." />
      ) : (
        <Timeline
          items={q.data.map((e) => ({
            key: `${e.at}-${e.summary}`,
            children: (
              <div>
                <Tag>{TIMELINE_TYPES.find((x) => x.value === e.type)?.label ?? e.type}</Tag>
                {e.link ? <Link to={e.link}>{e.summary}</Link> : e.summary}
                <Typography.Text type="secondary" className="app-block app-small tabular">{e.actorName} · {f.dateTime(e.at)}</Typography.Text>
              </div>
            ),
          }))}
        />
      )}
    </div>
  )
}
