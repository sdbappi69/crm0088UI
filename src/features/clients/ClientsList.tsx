import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button, Input, Select, Table, Tag } from 'antd'
import { BankOutlined, PlusOutlined, UserOutlined } from '@ant-design/icons'
import { PageHeader } from '../../components/ui/PageHeader'
import { FilterBar } from '../../components/ui/FilterBar'
import { StatusTag } from '../../components/ui/StatusTag'
import { EmptyState } from '../../components/ui/EmptyState'
import { AvatarStack } from '../../components/ui/UserAvatar'
import { Guard } from '../../auth/RequirePermission'
import { useServiceTypes, useUsers } from '../admin/api'
import { useTerms } from '../terms/useTerm'
import { useClients } from './api'
import { ClientForm } from './ClientForm'
import { CLIENT_STATUS_LABEL, ENTITY_LABEL } from './labels'
import type { Client, ClientQuery, ClientStatus, EntityType } from '../../api/types'
import { SearchInput } from '../../components/ui/SearchInput'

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

  const total = list.data?.total
  const newButton = (
    <Guard p="CLIENTS_EDIT">
      <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>New {t.lc.client}</Button>
    </Guard>
  )

  return (
    <div>
      <PageHeader
        eyebrow={total === undefined ? 'Practice' : `Practice · ${total} ${total === 1 ? t.lc.client : t.lc.clients}`}
        title={t.clients}
        description={`Search by name, ${t.lc.client} number, email, phone or the last 4 digits of an SSN or EIN.`}
        actions={newButton}
      />
      <FilterBar
        label={`Filter ${t.lc.clients}`}
        search={<SearchInput value={query.q} placeholder={`Search ${t.lc.clients}`} aria-label={`Search ${t.lc.clients}`} onSearch={(v) => set({ q: v })} />}
        trailing={filtered && <Button type="link" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>}
      >
        <Select allowClear placeholder="Any status" aria-label="Status" className="app-w-140" value={query.status} onChange={(v) => set({ status: v })} options={(Object.keys(CLIENT_STATUS_LABEL) as ClientStatus[]).map((s) => ({ value: s, label: CLIENT_STATUS_LABEL[s] }))} />
        <Select allowClear placeholder="Any type" aria-label="Type" className="app-w-130" value={query.type} onChange={(v) => set({ type: v, entityType: v === 'INDIVIDUAL' ? undefined : query.entityType })} options={[{ value: 'INDIVIDUAL', label: 'Individuals' }, { value: 'BUSINESS', label: 'Businesses' }]} />
        {query.type !== 'INDIVIDUAL' && <Select allowClear placeholder="Any entity" aria-label="Entity type" className="app-w-170" value={query.entityType} onChange={(v) => set({ entityType: v })} options={(Object.keys(ENTITY_LABEL) as EntityType[]).map((k) => ({ value: k, label: ENTITY_LABEL[k] }))} />}
        <Select allowClear showSearch optionFilterProp="label" placeholder="Anyone assigned" aria-label="Assigned to" className="app-w-180" value={query.assignedUserId} onChange={(v) => set({ assignedUserId: v })} options={staff.map((u) => ({ value: u.id, label: u.name }))} />
        <Select allowClear placeholder="Any service" aria-label="Service" className="app-w-180" value={query.serviceType} onChange={(v) => set({ serviceType: v })} options={(services.data ?? []).map((s) => ({ value: s.key, label: s.name }))} />
        <Select allowClear placeholder={`Any ${t.lc.year}`} aria-label={t.year} className="app-w-120" value={query.year} onChange={(v) => set({ year: v })} options={years.map((y) => ({ value: y, label: String(y) }))} />
        <Input allowClear placeholder="Tag" aria-label="Tag" className="app-w-120" defaultValue={query.tag} key={`tag-${query.tag ?? ''}`} onPressEnter={(e) => set({ tag: (e.target as HTMLInputElement).value || undefined })} />
      </FilterBar>
      <Table<Client>
        rowKey="id"
        loading={list.isPending}
        dataSource={list.data?.items ?? []}
        scroll={{ x: 900 }}
        onRow={(c) => ({ onDoubleClick: () => navigate(`/clients/${c.id}`) })}
        locale={{
          emptyText: list.isPending ? <span /> : filtered ? (
            <EmptyState compact title={`No ${t.lc.clients} match these filters`} onClear={() => setParams({}, { replace: true })} />
          ) : (
            <EmptyState compact art="folder" title={`No ${t.lc.clients} yet`} description={`Add your first ${t.lc.client} to start a profile, documents and ${t.lc.engagements}.`} action={newButton} />
          ),
        }}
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
              <span className="app-cell-two">
                <span className="dash-row-icon" aria-hidden>{c.type === 'BUSINESS' ? <BankOutlined /> : <UserOutlined />}</span>
                <span>
                  <Link to={`/clients/${c.id}`} className="app-strong">{c.displayName}</Link>
                  <span className="app-cell-sub tabular">
                    {c.clientNumber}
                    {c.type === 'BUSINESS' && c.business ? ` · ${ENTITY_LABEL[c.business.entityType]}` : ''}
                  </span>
                </span>
              </span>
            ),
          },
          { title: 'Status', dataIndex: 'status', width: 130, render: (s: ClientStatus) => <StatusTag kind="client" status={s}>{CLIENT_STATUS_LABEL[s]}</StatusTag> },
          { title: 'Email', render: (_, c) => (c.emails.find((e) => e.primary) ?? c.emails[0])?.value ?? <span className="p-muted">None</span> },
          {
            title: 'Assigned',
            render: (_, c) => (c.assignedUserIds.length ? <AvatarStack people={c.assignedUserIds.map((id) => ({ id, name: nameOf(id) }))} max={3} /> : <span className="p-muted">Nobody</span>),
          },
          { title: 'Tags', dataIndex: 'tags', render: (tags: string[]) => tags.map((x) => <Tag key={x} onClick={() => set({ tag: x })} className="p-clickable">{x}</Tag>) },
        ]}
      />
      <ClientForm open={creating} client={null} onClose={() => setCreating(false)} onSaved={(c) => navigate(`/clients/${c.id}`)} />
    </div>
  )
}
