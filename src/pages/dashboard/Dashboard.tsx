import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { DatePicker, Empty, InputNumber, List, Segmented, Select, Space, Table, Typography } from 'antd'
import dayjs from 'dayjs'
import { PageHeader } from '../../components/PageHeader'
import { useAuth } from '../../auth/AuthProvider'
import { useCan } from '../../auth/permissions'
import { useFmt } from '../../utils/format'
import { useServiceTypes, useUsers } from '../../features/admin/api'
import { ClientPicker } from '../../features/clients/ClientPicker'
import { useAdminDashboard, useMyDashboard } from '../../features/engagements/api'
import { STATUS_LABEL, TASK_STATUSES } from '../../features/engagements/workflow'
import { useTerms } from '../../features/terms/useTerm'
import type { AdminDashboard, AdminDashboardQuery, DashboardListRow, TaskStatus } from '../../api/types'

/** R13: the firm dashboard for DASHBOARD_ADMIN, and everyone's own dashboard. */
export default function Dashboard() {
  const { me } = useAuth()
  const isAdmin = useCan('DASHBOARD_ADMIN')
  const [params, setParams] = useSearchParams()
  const view = isAdmin && params.get('view') !== 'me' ? 'firm' : 'me'
  return (
    <>
      <PageHeader
        title={`Welcome, ${me?.user.name.split(' ')[0] ?? ''}`}
        subtitle={me?.firm?.name}
        actions={isAdmin && (
          <Segmented aria-label="Dashboard" value={view} onChange={(v) => setParams(v === 'me' ? { view: 'me' } : {}, { replace: true })} options={[{ value: 'firm', label: 'Firm' }, { value: 'me', label: 'My work' }]} />
        )}
      />
      {view === 'firm' ? <AdminView /> : <MyView />}
    </>
  )
}

function Tile({ label, value, to, tone }: { label: string; value: number | undefined; to?: string; tone?: 'danger' | 'warn' }) {
  const body = (
    <>
      <div className={`dash-tile-value${tone && value ? ` dash-${tone}` : ''}`}>{value ?? '-'}</div>
      <div className="dash-tile-label">{label}</div>
    </>
  )
  return to ? <Link to={to} className="dash-tile p-card">{body}</Link> : <div className="dash-tile p-card">{body}</div>
}

function RowList({ title, rows, empty }: { title: string; rows: DashboardListRow[] | undefined; empty: string }) {
  const f = useFmt()
  return (
    <section className="p-card dash-list" aria-label={title}>
      <Typography.Title level={5} style={{ marginTop: 0 }}>{title}</Typography.Title>
      <List
        size="small"
        dataSource={rows ?? []}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={empty} /> }}
        renderItem={(r) => (
          <List.Item>
            <div style={{ minWidth: 0 }}>
              <Link to={r.link}>{r.title}</Link>
              {r.subtitle && <div><Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.subtitle}</Typography.Text></div>}
            </div>
            {r.at && <Typography.Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{r.at.length > 10 ? f.dateTime(r.at) : f.date(r.at)}</Typography.Text>}
          </List.Item>
        )}
      />
    </section>
  )
}

function AdminView() {
  const t = useTerms()
  const users = useUsers({ status: 'ACTIVE', size: 200 })
  const services = useServiceTypes()
  const [q, setQ] = useState<AdminDashboardQuery>({})
  const d = useAdminDashboard(q)
  const set = (patch: Partial<AdminDashboardQuery>) => setQ((p) => ({ ...p, ...patch }))
  const c: Partial<AdminDashboard['counts']> = d.data?.counts ?? {}
  const lists = d.data?.lists
  return (
    <>
      <div className="p-card" style={{ marginBottom: 16 }}>
        <Space wrap aria-label="Dashboard filters">
          <Select allowClear showSearch={{ optionFilterProp: 'label' }} placeholder="Every employee" aria-label="Employee" style={{ width: 190 }} value={q.employeeId} onChange={(v) => set({ employeeId: v })} options={(users.data?.items ?? []).filter((u) => u.kind === 'STAFF').map((u) => ({ value: u.id, label: u.name }))} />
          <ClientPicker value={q.clientId} onChange={(v) => set({ clientId: v })} style={{ width: 230 }} placeholder={`Every ${t.lc.client}`} />
          <Select allowClear placeholder="Every service" aria-label="Service" style={{ width: 180 }} value={q.serviceType} onChange={(v) => set({ serviceType: v })} options={(services.data ?? []).map((s) => ({ value: s.key, label: s.name }))} />
          <DatePicker.RangePicker aria-label="Date range" allowEmpty={[true, true]} onChange={(r) => set({ from: r?.[0] ? dayjs(r[0]).format('YYYY-MM-DD') : undefined, to: r?.[1] ? dayjs(r[1]).format('YYYY-MM-DD') : undefined })} />
          <InputNumber placeholder={t.year} aria-label={t.year} min={1990} max={2100} style={{ width: 110 }} value={q.year} onChange={(v) => set({ year: v ?? undefined })} />
          <Select<TaskStatus> allowClear placeholder="Any status" aria-label="Status" style={{ width: 170 }} value={q.status} onChange={(v) => set({ status: v })} options={TASK_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))} />
        </Space>
      </div>
      <div className="dash-tiles" aria-busy={d.isPending}>
        <Tile label={`Active ${t.lc.clients}`} value={c.activeClients} to="/clients?status=ACTIVE" />
        <Tile label={`Open ${t.lc.engagements}`} value={c.openEngagements} to="/engagements" />
        <Tile label="New documents (7 days)" value={c.newDocuments7d} to="/documents" />
        <Tile label="Outstanding requests" value={c.outstandingRequests} to="/requests" />
        <Tile label={`Unread ${t.lc.client} messages`} value={c.unreadClientMessages} to="/messages?unread=true" tone="warn" />
        <Tile label="Pending signatures" value={c.pendingSignatures} to="/signatures" />
        <Tile label="Awaiting review" value={c.awaitingReview} to="/engagements?status=READY_FOR_REVIEW" tone="warn" />
        <Tile label="Overdue tasks" value={c.overdueTasks} to="/tasks" tone="danger" />
        <Tile label="Deadlines in 14 days" value={c.upcomingDeadlines14d} to="/engagements" />
        <Tile label="Completed" value={c.completedEngagements} to="/engagements?status=COMPLETED" />
      </div>
      <section className="p-card" style={{ marginBottom: 16 }} aria-labelledby="dash-workload">
        <Typography.Title level={5} id="dash-workload" style={{ marginTop: 0 }}>Workload</Typography.Title>
        <Table
          size="small"
          rowKey="userId"
          loading={d.isPending}
          pagination={false}
          scroll={{ x: 560 }}
          dataSource={d.data?.workload ?? []}
          columns={[
            { title: 'Employee', render: (_, r) => <Link to={`/employees/${r.userId}`}>{r.name}</Link> },
            { title: 'Assigned', dataIndex: 'assigned', width: 100, align: 'right' },
            { title: 'In progress', dataIndex: 'inProgress', width: 110, align: 'right' },
            { title: 'Awaiting review', dataIndex: 'awaitingReview', width: 140, align: 'right' },
            { title: 'Overdue', dataIndex: 'overdue', width: 100, align: 'right', render: (v: number) => (v ? <Typography.Text type="danger">{v}</Typography.Text> : v) },
            { title: 'Total open', dataIndex: 'total', width: 110, align: 'right' },
          ]}
        />
      </section>
      <div className="dash-lists">
        <RowList title="Awaiting review" rows={lists?.awaitingReview} empty="Nothing waiting for review" />
        <RowList title="Overdue tasks" rows={lists?.overdueTasks} empty="Nothing overdue" />
        <RowList title="Upcoming deadlines" rows={lists?.upcomingDeadlines} empty="No deadlines in the next 14 days" />
        <RowList title="Outstanding requests" rows={lists?.outstandingRequests} empty="No open requests" />
        <RowList title="New documents" rows={lists?.newDocuments} empty="No new documents this week" />
        <RowList title={`Completed ${t.lc.engagements}`} rows={lists?.completedEngagements} empty="Nothing completed in this range" />
        <RowList title="Recent activity" rows={lists?.recentActivity} empty="No activity" />
      </div>
    </>
  )
}

function MyView() {
  const d = useMyDashboard()
  const c = d.data?.counts
  return (
    <>
      <div className="dash-tiles">
        <Tile label="My open tasks" value={c?.openTasks} to="/tasks" />
        <Tile label="Overdue" value={c?.overdue} to="/tasks" tone="danger" />
        <Tile label="Reviews for me" value={c?.reviews} to="/tasks" tone="warn" />
        <Tile label="Unread messages" value={c?.unreadMessages} to="/messages?unread=true" />
      </div>
      <div className="dash-lists">
        <RowList title="My open tasks" rows={d.data?.openTasks} empty="Nothing open. Nice work." />
        <RowList title="Overdue" rows={d.data?.overdue} empty="Nothing overdue" />
        <RowList title="Reviews for me" rows={d.data?.reviews} empty="No reviews waiting" />
      </div>
    </>
  )
}
