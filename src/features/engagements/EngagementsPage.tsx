import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Button, Empty, Input, InputNumber, Segmented, Select, Space, Table, Tag, Typography } from 'antd'
import { AppstoreOutlined, PlusOutlined, UnorderedListOutlined } from '@ant-design/icons'
import { PageHeader } from '../../components/ui/PageHeader'
import { useCan } from '../../auth/permissions'
import { useFmt } from '../../utils/format'
import { useServiceTypes, useUsers, useWorkflowTemplates } from '../admin/api'
import { ClientPicker } from '../clients/ClientPicker'
import { useTerms } from '../terms/useTerm'
import { useEngagements } from './api'
import EngagementDetail from './EngagementDetail'
import { EngagementForm } from './EngagementForm'
import { PRIORITY } from './work'
import { STATUS_COLOR, STATUS_LABEL, TASK_STATUSES } from './workflow'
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
        title={t.engagements}
        subtitle={`Work for each ${t.lc.client}, stage by stage.`}
        actions={canCreate && <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>New {t.lc.engagement}</Button>}
      />
      <div className="p-card">
        <Space wrap style={{ marginBottom: 12 }}>
          <Segmented
            aria-label="View"
            value={board ? 'board' : 'list'}
            onChange={(v) => set('view', v === 'board' ? 'board' : undefined)}
            options={[{ value: 'list', label: 'List', icon: <UnorderedListOutlined /> }, { value: 'board', label: 'Board', icon: <AppstoreOutlined /> }]}
          />
          <Input.Search allowClear defaultValue={query.q} placeholder={`Number, title or ${t.lc.client}`} aria-label={`Search ${t.lc.engagements}`} onSearch={(v) => set('q', v || undefined)} style={{ width: 240 }} />
          <Select allowClear placeholder="Any status" aria-label="Status" style={{ width: 170 }} value={query.status} onChange={(v) => set('status', v)} options={TASK_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))} />
          <Select allowClear placeholder="Any stage" aria-label="Stage" style={{ width: 200 }} value={query.stageKey} onChange={(v) => set('stageKey', v)} options={stageCols.map((s) => ({ value: s.key, label: s.name }))} />
          <Select allowClear placeholder="Any service" aria-label="Service" style={{ width: 180 }} value={query.serviceType} onChange={(v) => set('serviceType', v)} options={(services.data ?? []).map((s) => ({ value: s.key, label: s.name }))} />
          <InputNumber placeholder={t.year} aria-label={t.year} min={1990} max={2100} style={{ width: 110 }} value={query.year} onChange={(v) => set('year', v ? String(v) : undefined)} />
          <Select allowClear showSearch={{ optionFilterProp: 'label' }} placeholder="Anyone" aria-label="Assignee" style={{ width: 180 }} value={query.assigneeUserId} onChange={(v) => set('assigneeUserId', v)} options={(users.data?.items ?? []).filter((u) => u.kind === 'STAFF').map((u) => ({ value: u.id, label: u.name }))} />
          <ClientPicker value={query.clientId} onChange={(v) => set('clientId', v)} style={{ width: 240 }} placeholder={`Any ${t.lc.client}`} />
        </Space>
        {board ? (
          <div className="eng-board" role="list" aria-label="Board by stage">
            {stageCols.filter((c) => !query.stageKey || c.key === query.stageKey).map((c) => {
              const col = items.filter((e) => e.stageKey === c.key)
              return (
                <section key={c.key} className="eng-col" role="listitem" aria-label={`${c.name}, ${col.length}`}>
                  <header className="eng-col-head"><span>{c.name}</span><Tag>{col.length}</Tag></header>
                  {col.length === 0 && <Typography.Text type="secondary" style={{ fontSize: 12 }}>Nothing here</Typography.Text>}
                  {col.map((e) => (
                    <Link key={e.id} to={`/engagements/${e.id}`} className="eng-card">
                      <div className="eng-card-top"><strong>{e.engagementNumber}</strong><Tag color={STATUS_COLOR[e.status]}>{STATUS_LABEL[e.status]}</Tag></div>
                      <div>{e.clientName}</div>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>{e.title}</Typography.Text>
                      <div className="eng-card-foot">
                        <span>{userName(e.assigneeUserId) ?? 'Role queue'}</span>
                        {e.dueDate && <span style={{ color: overdue(e) ? 'var(--p-danger, #dc2626)' : undefined }}>{f.date(e.dueDate)}</span>}
                      </div>
                    </Link>
                  ))}
                </section>
              )
            })}
            {items.length === 0 && !list.isPending && <Empty description={`No ${t.lc.engagements} match`} />}
          </div>
        ) : (
          <Table<Engagement>
            rowKey="id"
            loading={list.isPending}
            dataSource={items}
            scroll={{ x: 980 }}
            onRow={(r) => ({ onClick: () => navigate(`/engagements/${r.id}`), style: { cursor: 'pointer' } })}
            pagination={{ current: (query.page ?? 0) + 1, pageSize: 25, total: list.data?.total ?? 0, showSizeChanger: false, onChange: (p) => set('page', String(p - 1)) }}
            locale={{ emptyText: <Empty description={`No ${t.lc.engagements} match`} /> }}
            columns={[
              { title: 'Number', width: 130, render: (_, r) => <Link to={`/engagements/${r.id}`} onClick={(ev) => ev.stopPropagation()}>{r.engagementNumber}</Link> },
              { title: t.client, dataIndex: 'clientName' },
              { title: 'Title', dataIndex: 'title' },
              { title: t.year, dataIndex: 'year', width: 80 },
              { title: 'Stage', dataIndex: 'stageName', width: 200 },
              { title: 'Status', width: 170, render: (_, r) => <Tag color={STATUS_COLOR[r.status]}>{STATUS_LABEL[r.status]}</Tag> },
              { title: 'Assigned to', width: 150, render: (_, r) => userName(r.assigneeUserId) ?? <Typography.Text type="secondary">Role queue</Typography.Text> },
              { title: 'Due', width: 150, render: (_, r) => (r.dueDate ? <span style={{ color: overdue(r) ? 'var(--p-danger, #dc2626)' : undefined }}>{f.date(r.dueDate)}{r.priority !== 'NORMAL' && <Tag color={PRIORITY[r.priority].color} style={{ marginInlineStart: 6 }}>{PRIORITY[r.priority].label}</Tag>}</span> : '') },
            ]}
          />
        )}
      </div>
      {creating && <EngagementForm clientId={query.clientId} onClose={() => setCreating(false)} onSaved={(e) => { setCreating(false); navigate(`/engagements/${e.id}`) }} />}
    </>
  )
}
