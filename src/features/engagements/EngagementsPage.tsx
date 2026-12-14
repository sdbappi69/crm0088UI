import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Button, Input, InputNumber, Segmented, Select, Table, Tag, Typography } from 'antd'
import { AppstoreOutlined, PlusOutlined, UnorderedListOutlined } from '@ant-design/icons'
import { PageHeader } from '../../components/ui/PageHeader'
import { FilterBar } from '../../components/ui/FilterBar'
import { StatusTag } from '../../components/ui/StatusTag'
import { EmptyState } from '../../components/ui/EmptyState'
import { DueDate } from '../../components/ui/DueDate'
import { UserAvatar } from '../../components/ui/UserAvatar'
import { useCan } from '../../auth/permissions'
import { useFmt } from '../../utils/format'
import { useServiceTypes, useUsers, useWorkflowTemplates } from '../admin/api'
import { ClientPicker } from '../clients/ClientPicker'
import { useTerms } from '../terms/useTerm'
import { useEngagements } from './api'
import EngagementDetail from './EngagementDetail'
import { EngagementForm } from './EngagementForm'
import { PRIORITY } from './work'
import { STATUS_LABEL, TASK_STATUSES } from './workflow'
import type { Engagement, EngagementQuery, TaskStatus } from '../../api/types'

/** R8: engagements. /engagements/:id shows one engagement. */
export default function EngagementsPage() {
  const { id } = useParams()
  return id ? <EngagementDetail key={id} id={id} /> : <EngagementsList />
}

const overdue = (e: Engagement) => !!e.dueDate && e.dueDate < new Date().toISOString().slice(0, 10) && e.status !== 'COMPLETED' && e.status !== 'ARCHIVED'

function EngagementsList() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const t = useTerms()
  const f = useFmt()
  const canCreate = useCan('ENGAGEMENTS_EDIT')
  const [creating, setCreating] = useState(false)
  const services = useServiceTypes()
  const templates = useWorkflowTemplates()
  const users = useUsers({ status: 'ACTIVE', size: 200 })
  const board = params.get('view') === 'board'
  const query: EngagementQuery = {
    status: (params.get('status') as TaskStatus) || undefined,
    stageKey: params.get('stageKey') || undefined,
    serviceType: params.get('serviceType') || undefined,
    year: params.get('year') ? Number(params.get('year')) : undefined,
    assigneeUserId: params.get('assigneeUserId') || undefined,
    clientId: params.get('clientId') || undefined,
    q: params.get('q') || undefined,
    page: board ? 0 : Number(params.get('page') ?? 0),
    size: board ? 500 : 25,
  }
  const list = useEngagements(query)
  const filtered = !!(query.status || query.stageKey || query.serviceType || query.year || query.assigneeUserId || query.clientId || query.q)
  const set = (k: string, v: string | undefined) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    if (k !== 'page') next.delete('page')
    setParams(next, { replace: true })
  }
  // Stage columns in template order; stages with the same key share a column.
  const stageCols: { key: string; name: string }[] = []
  for (const tpl of templates.data ?? []) for (const s of tpl.stages) if (!stageCols.some((c) => c.key === s.key)) stageCols.push({ key: s.key, name: s.name })
  const items = list.data?.items ?? []
  const userName = (id: string | null) => users.data?.items.find((u) => u.id === id)?.name

  return (
    <>
      <PageHeader
        eyebrow={list.data ? `Practice · ${list.data.total} ${list.data.total === 1 ? t.lc.engagement : t.lc.engagements}` : 'Practice'}
        title={t.engagements}
        description={`Work for each ${t.lc.client}, stage by stage.`}
      />
      <FilterBar
        label={`Filter ${t.lc.engagements}`}
        search={<Input.Search allowClear defaultValue={query.q} placeholder={`Number, title or ${t.lc.client}`} aria-label={`Search ${t.lc.engagements}`} onSearch={(v) => set('q', v || undefined)} className="app-search" />}
        actions={
          <>
            <Segmented
              aria-label="View"
              value={board ? 'board' : 'list'}
              onChange={(v) => set('view', v === 'board' ? 'board' : undefined)}
              options={[{ value: 'list', label: 'List', icon: <UnorderedListOutlined /> }, { value: 'board', label: 'Board', icon: <AppstoreOutlined /> }]}
            />
            {canCreate && <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>New {t.lc.engagement}</Button>}
          </>
        }
      >
        <Select allowClear placeholder="Any status" aria-label="Status" className="app-w-170" value={query.status} onChange={(v) => set('status', v)} options={TASK_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))} />
        <Select allowClear placeholder="Any stage" aria-label="Stage" className="app-w-200" value={query.stageKey} onChange={(v) => set('stageKey', v)} options={stageCols.map((s) => ({ value: s.key, label: s.name }))} />
        <Select allowClear placeholder="Any service" aria-label="Service" className="app-w-180" value={query.serviceType} onChange={(v) => set('serviceType', v)} options={(services.data ?? []).map((s) => ({ value: s.key, label: s.name }))} />
        <InputNumber placeholder={t.year} aria-label={t.year} min={1990} max={2100} className="app-w-110" value={query.year} onChange={(v) => set('year', v ? String(v) : undefined)} />
        <Select allowClear showSearch={{ optionFilterProp: 'label' }} placeholder="Anyone" aria-label="Assignee" className="app-w-180" value={query.assigneeUserId} onChange={(v) => set('assigneeUserId', v)} options={(users.data?.items ?? []).filter((u) => u.kind === 'STAFF').map((u) => ({ value: u.id, label: u.name }))} />
        <ClientPicker value={query.clientId} onChange={(v) => set('clientId', v)} className="app-w-240" placeholder={`Any ${t.lc.client}`} />
      </FilterBar>
      {board ? (
        <div className="eng-board" role="list" aria-label="Board by stage">
          {stageCols.filter((c) => !query.stageKey || c.key === query.stageKey).map((c) => {
            const col = items.filter((e) => e.stageKey === c.key)
            return (
              <section key={c.key} className="eng-col" role="listitem" aria-label={`${c.name}, ${col.length}`}>
                <header className="eng-col-head"><span>{c.name}</span><Tag>{col.length}</Tag></header>
                {col.length === 0 && <Typography.Text type="secondary" className="app-small">Nothing here</Typography.Text>}
                {col.map((e) => (
                  <Link key={e.id} to={`/engagements/${e.id}`} className="eng-card">
                    <div className="eng-card-top"><strong className="tabular">{e.engagementNumber}</strong><StatusTag kind="task" status={e.status}>{STATUS_LABEL[e.status]}</StatusTag></div>
                    <div className="app-strong">{e.clientName}</div>
                    <Typography.Text type="secondary" className="app-small">{e.title}</Typography.Text>
                    <div className="eng-card-foot">
                      <span>{userName(e.assigneeUserId) ?? 'Role queue'}</span>
                      {e.dueDate && <DueDate overdue={overdue(e)}>{f.date(e.dueDate)}</DueDate>}
                    </div>
                  </Link>
                ))}
              </section>
            )
          })}
          {items.length === 0 && !list.isPending && <EmptyState compact title={`No ${t.lc.engagements} match`} />}
        </div>
      ) : (
        <Table<Engagement>
          rowKey="id"
          loading={list.isPending}
          dataSource={items}
          scroll={{ x: 1260 }}
          rowClassName={() => 'p-clickable'}
          onRow={(r) => ({ onClick: () => navigate(`/engagements/${r.id}`) })}
          pagination={{ current: (query.page ?? 0) + 1, pageSize: 25, total: list.data?.total ?? 0, showSizeChanger: false, onChange: (p) => set('page', String(p - 1)) }}
          locale={{
            emptyText: list.isPending ? <span /> : filtered ? (
              <EmptyState compact title={`No ${t.lc.engagements} match these filters`} onClear={() => setParams({}, { replace: true })} />
            ) : (
              <EmptyState compact art="folder" title={`No ${t.lc.engagements} yet`} description={`Start one for a ${t.lc.client} to track its stages, tasks and deadlines.`} />
            ),
          }}
          columns={[
            { title: 'Number', width: 150, render: (_, r) => <Link to={`/engagements/${r.id}`} onClick={(ev) => ev.stopPropagation()} className="app-cell-strong app-nowrap">{r.engagementNumber}</Link> },
            { title: t.client, dataIndex: 'clientName', width: 260, render: (_, r) => <span className="app-cell-two"><span><span className="app-strong">{r.clientName}</span><span className="app-cell-sub">{r.title}</span></span></span> },
            { title: t.year, dataIndex: 'year', width: 80, align: 'right', render: (y: number) => <span className="tabular">{y}</span> },
            { title: 'Stage', dataIndex: 'stageName', width: 180 },
            { title: 'Status', width: 190, render: (_, r) => <StatusTag kind="task" status={r.status}>{STATUS_LABEL[r.status]}</StatusTag> },
            { title: 'Assigned to', width: 180, render: (_, r) => (r.assigneeUserId && userName(r.assigneeUserId) ? <span className="app-cell-two"><UserAvatar id={r.assigneeUserId} name={userName(r.assigneeUserId)!} size="sm" /><span>{userName(r.assigneeUserId)}</span></span> : <Typography.Text type="secondary">Role queue</Typography.Text>) },
            { title: 'Due', width: 210, render: (_, r) => (r.dueDate ? <span className="app-row"><DueDate overdue={overdue(r)}>{f.date(r.dueDate)}</DueDate>{r.priority !== 'NORMAL' && <StatusTag kind="priority" status={r.priority}>{PRIORITY[r.priority].label}</StatusTag>}</span> : '') },
          ]}
        />
      )}
      {creating && <EngagementForm clientId={query.clientId} onClose={() => setCreating(false)} onSaved={(e) => { setCreating(false); navigate(`/engagements/${e.id}`) }} />}
    </>
  )
}
