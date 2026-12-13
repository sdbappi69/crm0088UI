import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Avatar, Button, Input, Select, Space, Table, Tag, Tooltip, Typography } from 'antd'
import { BankOutlined, PlusOutlined, UserOutlined } from '@ant-design/icons'
import { PageHeader } from '../../components/ui/PageHeader'
import { Guard } from '../../auth/RequirePermission'
import { useServiceTypes, useUsers } from '../admin/api'
import { useTerms } from '../terms/useTerm'
import { useClients } from './api'
import { ClientForm } from './ClientForm'
import { CLIENT_STATUS_COLOR, CLIENT_STATUS_LABEL, ENTITY_LABEL } from './labels'
import type { Client, ClientQuery, ClientStatus, EntityType } from '../../api/types'

const NUM_KEYS = ['page', 'size', 'year'] as const
const STR_KEYS = ['q', 'status', 'type', 'tag', 'assignedUserId', 'entityType', 'serviceType', 'sort'] as const

/** The filter lives in the URL, so a filtered list can be bookmarked and shared (R2.4). */
function queryFromParams(p: URLSearchParams): ClientQuery {
  const out: Record<string, string | number> = {}
  for (const k of STR_KEYS) if (p.get(k)) out[k] = p.get(k)!
  for (const k of NUM_KEYS) if (p.get(k)) out[k] = Number(p.get(k))
  return { page: 0, size: 25, ...out } as ClientQuery
}

/** R2.4, R2.5: clients with search and filters. */
export default function ClientsList() {
  const [params, setParams] = useSearchParams()
  const query = useMemo(() => queryFromParams(params), [params])
  const set = (patch: Partial<ClientQuery>) => {
    const next = { ...query, page: 0, ...patch } as Record<string, unknown>
    const sp = new URLSearchParams()
    for (const [k, v] of Object.entries(next)) if (v !== undefined && v !== null && v !== '' && !(k === 'page' && v === 0) && !(k === 'size' && v === 25)) sp.set(k, String(v))
    setParams(sp, { replace: true })
  }
  const list = useClients(query)
  const users = useUsers({ size: 100 })
  const services = useServiceTypes()
  const t = useTerms()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const staff = (users.data?.items ?? []).filter((u) => u.kind === 'STAFF')
  const nameOf = (id: string) => staff.find((u) => u.id === id)?.name ?? 'Former employee'
  const years = Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - i)
  const filtered = STR_KEYS.some((k) => k !== 'sort' && query[k as keyof ClientQuery]) || !!query.year

  return (
    <div>
      <PageHeader
        title={t.clients}
        subtitle={`Search by name, ${t.lc.client} number, email, phone or the last 4 digits of an SSN or EIN.`}
        actions={
          <Guard p="CLIENTS_EDIT">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>New {t.lc.client}</Button>
          </Guard>
        }
      />
      <div className="p-card" style={{ padding: 16 }}>
        <Space wrap style={{ marginBottom: 12 }}>
          <Input.Search key={query.q ?? ''} defaultValue={query.q} allowClear placeholder="Search" aria-label={`Search ${t.lc.clients}`} style={{ width: 260 }} onSearch={(v) => set({ q: v || undefined })} />
          <Select allowClear placeholder="Any status" aria-label="Status" style={{ width: 140 }} value={query.status} onChange={(v) => set({ status: v })} options={(Object.keys(CLIENT_STATUS_LABEL) as ClientStatus[]).map((s) => ({ value: s, label: CLIENT_STATUS_LABEL[s] }))} />
          <Select allowClear placeholder="Any type" aria-label="Type" style={{ width: 130 }} value={query.type} onChange={(v) => set({ type: v, entityType: v === 'INDIVIDUAL' ? undefined : query.entityType })} options={[{ value: 'INDIVIDUAL', label: 'Individuals' }, { value: 'BUSINESS', label: 'Businesses' }]} />
          {query.type !== 'INDIVIDUAL' && <Select allowClear placeholder="Any entity" aria-label="Entity type" style={{ width: 170 }} value={query.entityType} onChange={(v) => set({ entityType: v })} options={(Object.keys(ENTITY_LABEL) as EntityType[]).map((k) => ({ value: k, label: ENTITY_LABEL[k] }))} />}
          <Select allowClear showSearch optionFilterProp="label" placeholder="Anyone assigned" aria-label="Assigned to" style={{ width: 180 }} value={query.assignedUserId} onChange={(v) => set({ assignedUserId: v })} options={staff.map((u) => ({ value: u.id, label: u.name }))} />
          <Select allowClear placeholder="Any service" aria-label="Service" style={{ width: 180 }} value={query.serviceType} onChange={(v) => set({ serviceType: v })} options={(services.data ?? []).map((s) => ({ value: s.key, label: s.name }))} />
          <Select allowClear placeholder={`Any ${t.lc.year}`} aria-label={t.year} style={{ width: 120 }} value={query.year} onChange={(v) => set({ year: v })} options={years.map((y) => ({ value: y, label: String(y) }))} />
          <Input allowClear placeholder="Tag" aria-label="Tag" style={{ width: 120 }} defaultValue={query.tag} key={`tag-${query.tag ?? ''}`} onPressEnter={(e) => set({ tag: (e.target as HTMLInputElement).value || undefined })} />
          {filtered && <Button type="link" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>}
        </Space>
        <Table<Client>
          rowKey="id"
          loading={list.isPending}
          dataSource={list.data?.items ?? []}
          scroll={{ x: 900 }}
          onRow={(c) => ({ onDoubleClick: () => navigate(`/clients/${c.id}`) })}
          locale={{ emptyText: filtered ? `No ${t.lc.clients} match these filters.` : `No ${t.lc.clients} yet.` }}
          onChange={(_, __, sorter) => {
            const s = Array.isArray(sorter) ? sorter[0] : sorter
            set({ sort: s?.order ? `${String(s.field)},${s.order === 'ascend' ? 'asc' : 'desc'}` : undefined, page: query.page })
          }}
          pagination={{ current: (query.page ?? 0) + 1, pageSize: query.size, total: list.data?.total ?? 0, showSizeChanger: true, showTotal: (n) => `${n} ${n === 1 ? t.lc.client : t.lc.clients}`, onChange: (p, s) => set({ page: p - 1, size: s }) }}
          columns={[
            {
              title: 'Name',
              dataIndex: 'displayName',
              sorter: true,
              render: (_, c) => (
                <Space>
                  <Avatar size="small" icon={c.type === 'BUSINESS' ? <BankOutlined /> : <UserOutlined />} />
                  <div style={{ minWidth: 0 }}>
                    <Link to={`/clients/${c.id}`}>{c.displayName}</Link>
                    <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
                      {c.clientNumber}
                      {c.type === 'BUSINESS' && c.business ? ` · ${ENTITY_LABEL[c.business.entityType]}` : ''}
                    </Typography.Text>
                  </div>
                </Space>
              ),
            },
            { title: 'Status', dataIndex: 'status', width: 120, render: (s: ClientStatus) => <Tag color={CLIENT_STATUS_COLOR[s]}>{CLIENT_STATUS_LABEL[s]}</Tag> },
            { title: 'Email', render: (_, c) => (c.emails.find((e) => e.primary) ?? c.emails[0])?.value ?? <span className="p-muted">None</span> },
            {
              title: 'Assigned',
              render: (_, c) =>
                c.assignedUserIds.length ? (
                  <Avatar.Group max={{ count: 3 }} size="small">
                    {c.assignedUserIds.map((id) => (
                      <Tooltip key={id} title={nameOf(id)}>
                        <Avatar size="small" style={{ background: 'var(--p-primary)' }}>{nameOf(id)[0]}</Avatar>
                      </Tooltip>
                    ))}
                  </Avatar.Group>
                ) : (
                  <span className="p-muted">Nobody</span>
                ),
            },
            { title: 'Tags', dataIndex: 'tags', render: (tags: string[]) => tags.map((x) => <Tag key={x} onClick={() => set({ tag: x })} style={{ cursor: 'pointer' }}>{x}</Tag>) },
          ]}
        />
      </div>
      <ClientForm open={creating} client={null} onClose={() => setCreating(false)} onSaved={(c) => navigate(`/clients/${c.id}`)} />
    </div>
  )
}
