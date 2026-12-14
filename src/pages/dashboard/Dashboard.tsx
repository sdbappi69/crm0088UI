import { useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { DatePicker, InputNumber, Segmented, Select, Skeleton } from 'antd'
import {
  AuditOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  EditOutlined,
  ExclamationCircleOutlined,
  FileAddOutlined,
  FileSearchOutlined,
  HistoryOutlined,
  MessageOutlined,
  ProjectOutlined,
  RightOutlined,
  TeamOutlined,
  CheckSquareOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { useAuth } from '../../auth/AuthProvider'
import { useCan } from '../../auth/permissions'
import { canOpenUrl } from '../../auth/routePermissions'
import { useFmt } from '../../utils/format'
import { useServiceTypes, useUsers } from '../../features/admin/api'
import { ClientPicker } from '../../features/clients/ClientPicker'
import { useAdminDashboard, useAdminInsights, useMyDashboard, useMyInsights } from '../../features/engagements/api'
import { STATUS_LABEL, TASK_STATUSES } from '../../features/engagements/workflow'
import { useTerms } from '../../features/terms/useTerm'
import { StatCard } from '../../components/ui/StatCard'
import { StatusTag } from '../../components/ui/StatusTag'
import { EmptyState } from '../../components/ui/EmptyState'
import { UserAvatar } from '../../components/ui/UserAvatar'
import type { AdminDashboard, AdminDashboardQuery, DashboardListRow, TaskStatus } from '../../api/types'
import type { Tone } from '../../theme/tokens'
import { ACCENT, docsPerWeek, sumOf } from './chartData'
import { ClientsCard, DeadlinesCard, DocumentsCard, MyCompletedCard, MyStatusCard, OnTimeCard, PipelineCard, ServiceMixCard, ThroughputCard, WorkloadCard } from './DashboardCharts'

/** R13: the firm dashboard for DASHBOARD_ADMIN, and everyone's own dashboard. */
export default function Dashboard() {
  const isAdmin = useCan('DASHBOARD_ADMIN')
  const [params, setParams] = useSearchParams()
  const view = isAdmin && params.get('view') !== 'me' ? 'firm' : 'me'
  const toggle = isAdmin && (
    <Segmented aria-label="Dashboard" value={view} onChange={(v) => setParams(v === 'me' ? { view: 'me' } : {}, { replace: true })} options={[{ value: 'firm', label: 'Firm' }, { value: 'me', label: 'My work' }]} />
  )
  return view === 'firm' ? <AdminView toggle={toggle} /> : <MyView toggle={toggle} />
}

/** "Good morning" by the hour of the (possibly frozen) clock. */
function greetingWord(hour: number) {
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** The page header of the dashboard: serif greeting, a sub line from the counts, the view switch and filters. */
function Greeting({ review, overdue, toggle, filters }: { review?: number; overdue?: number; toggle: ReactNode; filters?: ReactNode }) {
  const { me } = useAuth()
  const [hour] = useState(() => new Date().getHours())
  const first = me?.user.name.split(' ')[0] ?? ''
  const sub =
    review === undefined || overdue === undefined
      ? ' '
      : review + overdue === 0
        ? 'Nothing needs review and nothing is overdue.'
        : `${plural(review, 'task')} ${review === 1 ? 'needs' : 'need'} review, ${overdue} overdue.`
  return (
    <section className="app-tray dash-section" aria-labelledby="dash-greeting">
      <div className="dash-greeting">
        <div className="dash-greeting-text">
          <span className="app-eyebrow">{me?.firm?.name ?? 'Dashboard'}</span>
          <h1 className="app-h1" id="dash-greeting">
            {greetingWord(hour)}, {first}
          </h1>
          <p className="dash-greeting-sub tabular">{sub}</p>
        </div>
        {toggle}
      </div>
      {filters}
    </section>
  )
}

type ListKind = 'review' | 'overdue' | 'deadline' | 'request' | 'document' | 'completed' | 'activity' | 'task' | 'message'

const LIST: Record<ListKind, { icon: ReactNode; tag?: { tone: Tone; label: string; icon?: ReactNode } }> = {
  review: { icon: <AuditOutlined />, tag: { tone: 'review', label: 'Review' } },
  overdue: { icon: <ExclamationCircleOutlined />, tag: { tone: 'danger', label: 'Overdue' } },
  deadline: { icon: <CalendarOutlined /> },
  request: { icon: <FileSearchOutlined />, tag: { tone: 'info', label: 'Open' } },
  document: { icon: <FileAddOutlined /> },
  completed: { icon: <CheckCircleOutlined />, tag: { tone: 'success', label: 'Completed' } },
  activity: { icon: <HistoryOutlined /> },
  task: { icon: <CheckSquareOutlined /> },
  message: { icon: <MessageOutlined /> },
}

/** A list card: title, "View all" link, 56 px rows with an icon, two lines, a status and a chevron. */
function RowList({ title, rows, empty, kind, viewAll, loading }: { title: string; rows: DashboardListRow[] | undefined; empty: string; kind: ListKind; viewAll?: string; loading?: boolean }) {
  const { me } = useAuth()
  const f = useFmt()
  const id = `dash-${title.replace(/\W+/g, '-').toLowerCase()}`
  const meta = LIST[kind]
  return (
    <section className="app-surface dash-list" aria-labelledby={id}>
      <div className="dash-list-head">
        <h2 id={id}>{title}</h2>
        {viewAll && canOpenUrl(viewAll, me?.permissions ?? []) && (
          <Link to={viewAll} aria-label={`View all ${title.toLowerCase()}`}>
            View all
          </Link>
        )}
      </div>
      {loading ? (
        <div className="dash-rows"><Skeleton active paragraph={{ rows: 3 }} title={false} /></div>
      ) : !rows?.length ? (
        <EmptyState compact art={kind === 'document' ? 'folder' : kind === 'message' ? 'inbox' : 'document'} title={empty} description={null} />
      ) : (
        <ul className="dash-rows">
          {rows.map((r) => (
            <li key={r.id}>
              <Link to={r.link} className="dash-row">
                {kind === 'activity' ? (
                  <UserAvatar id={r.title.split(':')[0]} name={r.title.split(':')[0]} size="md" />
                ) : (
                  <span className={`dash-row-icon${meta.tag ? ` app-tone-${meta.tag.tone}` : ''}`} aria-hidden>
                    {meta.icon}
                  </span>
                )}
                <span className="dash-row-main">
                  <span className="dash-row-title">{r.title}</span>
                  {(r.subtitle || r.at) && (
                    <span className="dash-row-sub">
                      {r.subtitle}
                      {r.subtitle && r.at ? ' · ' : ''}
                      {r.at && kind !== 'overdue' ? (r.at.length > 10 ? f.dateTime(r.at) : f.date(r.at)) : null}
                    </span>
                  )}
                </span>
                <span className="dash-row-meta">
                  {kind === 'overdue' && r.at && (
                    <span className="dash-overdue">
                      <ClockCircleOutlined aria-hidden /> {f.date(r.at)}
                    </span>
                  )}
                  {meta.tag && kind !== 'overdue' && <StatusTag tone={meta.tag.tone}>{meta.tag.label}</StatusTag>}
                  <RightOutlined className="dash-row-chev" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** What a chart card needs from a query: skeleton on the first load, an error (only without data) and a retry. */
const stateOf = (q: { isPending: boolean; isError: boolean; data?: unknown; refetch: () => unknown }) => ({ loading: q.isPending, error: q.isError && !q.data ? true : undefined, onRetry: () => void q.refetch() })

function AdminView({ toggle }: { toggle: ReactNode }) {
  const t = useTerms()
  const users = useUsers({ status: 'ACTIVE', size: 200 })
  const services = useServiceTypes()
  const [q, setQ] = useState<AdminDashboardQuery>({})
  const d = useAdminDashboard(q)
  const ins = useAdminInsights(q)
  const set = (patch: Partial<AdminDashboardQuery>) => setQ((p) => ({ ...p, ...patch }))
  const c: Partial<AdminDashboard['counts']> = d.data?.counts ?? {}
  const lists = d.data?.lists
  const loading = d.isPending
  const data = ins.data
  const ranged = !!(q.from || q.to)
  const catalog = useMemo(() => services.data?.map((s) => s.key), [services.data])
  const insState = stateOf(ins)
  const filters = (
    <div className="dash-filters" role="group" aria-label="Dashboard filters">
      <Select allowClear showSearch={{ optionFilterProp: 'label' }} placeholder="Every employee" aria-label="Employee" className="dash-filter-employee" value={q.employeeId} onChange={(v) => set({ employeeId: v })} options={(users.data?.items ?? []).filter((u) => u.kind === 'STAFF').map((u) => ({ value: u.id, label: u.name }))} />
      <ClientPicker value={q.clientId} onChange={(v) => set({ clientId: v })} className="dash-filter-client" placeholder={`Every ${t.lc.client}`} />
      <Select allowClear placeholder="Every service" aria-label="Service" className="dash-filter-service" value={q.serviceType} onChange={(v) => set({ serviceType: v })} options={(services.data ?? []).map((s) => ({ value: s.key, label: s.name }))} />
      <DatePicker.RangePicker aria-label="Date range" allowEmpty={[true, true]} onChange={(r) => set({ from: r?.[0] ? dayjs(r[0]).format('YYYY-MM-DD') : undefined, to: r?.[1] ? dayjs(r[1]).format('YYYY-MM-DD') : undefined })} />
      <InputNumber placeholder={t.year} aria-label={t.year} min={1990} max={2100} className="dash-filter-year" value={q.year} onChange={(v) => set({ year: v ?? undefined })} />
      <Select<TaskStatus> allowClear placeholder="Any status" aria-label="Status" className="dash-filter-status" value={q.status} onChange={(v) => set({ status: v })} options={TASK_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))} />
    </div>
  )
  return (
    <>
      <Greeting review={c.awaitingReview} overdue={c.overdueTasks} toggle={toggle} filters={filters} />
      <div className="dash-tiles" aria-busy={loading}>
        <StatCard featured label={`Open ${t.lc.engagements}`} value={c.openEngagements ?? '-'} sub={c.upcomingDeadlines14d !== undefined ? `${plural(c.upcomingDeadlines14d, 'deadline')} in 14 days` : undefined} to="/engagements" icon={<ProjectOutlined />} trend={data?.engagementsOpened} loading={loading} />
        <StatCard label={`Active ${t.lc.clients}`} value={c.activeClients ?? '-'} to="/clients?status=ACTIVE" icon={<TeamOutlined />} accent={ACCENT.activeClients} loading={loading} />
        <StatCard label="Awaiting review" value={c.awaitingReview ?? '-'} to="/engagements?status=READY_FOR_REVIEW" icon={<AuditOutlined />} tone={c.awaitingReview ? 'warning' : undefined} accent={ACCENT.awaitingReview} loading={loading} />
        <StatCard label="Overdue tasks" value={c.overdueTasks ?? '-'} to="/tasks" icon={<ExclamationCircleOutlined />} tone={c.overdueTasks ? 'danger' : undefined} accent={ACCENT.overdue} loading={loading} />
        <StatCard label="New documents (7 days)" value={c.newDocuments7d ?? '-'} to="/documents" icon={<FileAddOutlined />} accent={ACCENT.newDocuments} trend={data && docsPerWeek(data.documentsBySource)} loading={loading} />
        <StatCard label="Outstanding requests" value={c.outstandingRequests ?? '-'} to="/requests" icon={<FileSearchOutlined />} accent={ACCENT.outstandingRequests} loading={loading} />
        <StatCard label={`Unread ${t.lc.client} messages`} value={c.unreadClientMessages ?? '-'} to="/messages?unread=true" icon={<MessageOutlined />} tone={c.unreadClientMessages ? 'warning' : undefined} accent={ACCENT.unreadMessages} loading={loading} />
        <StatCard label="Pending signatures" value={c.pendingSignatures ?? '-'} to="/signatures" icon={<EditOutlined />} accent={ACCENT.pendingSignatures} loading={loading} />
        <StatCard label="Deadlines in 14 days" value={c.upcomingDeadlines14d ?? '-'} to="/engagements" icon={<CalendarOutlined />} accent={ACCENT.deadlines} loading={loading} />
        <StatCard label="Completed" value={c.completedEngagements ?? '-'} to="/engagements?status=COMPLETED" icon={<CheckCircleOutlined />} accent={ACCENT.completed} trend={data?.engagementsCompleted} loading={loading} />
      </div>
      <div className="dash-grid dash-section">
        <ThroughputCard className="dash-w8 dash-t1" data={data} ranged={ranged} {...insState} />
        <OnTimeCard className="dash-w4 dash-t1" onTime={data?.onTime} {...insState} />
        <PipelineCard className="dash-w7 dash-t2" data={data} completed={c.completedEngagements ?? 0} {...insState} loading={ins.isPending || d.isPending} />
        <ServiceMixCard className="dash-w5 dash-t1" data={data} catalog={catalog} {...insState} />
        <DocumentsCard className="dash-w8 dash-t1" data={data} ranged={ranged} {...insState} />
        <ClientsCard className="dash-w4 dash-t1" data={data} {...insState} />
        <DeadlinesCard className="dash-w12 dash-t1" id="dash-deadlines" title="Deadlines, next 14 days" days={data?.deadlines} today={data?.asOf} overdue={data?.overdue} {...insState} />
        <WorkloadCard className="dash-w12 dash-t2" workload={d.data?.workload} {...stateOf(d)} />
      </div>
      <div className="dash-lists dash-section">
        <RowList kind="review" title="Awaiting review" rows={lists?.awaitingReview} empty="Nothing waiting for review" viewAll="/engagements?status=READY_FOR_REVIEW" loading={loading} />
        <RowList kind="overdue" title="Overdue tasks" rows={lists?.overdueTasks} empty="Nothing overdue" viewAll="/tasks" loading={loading} />
        <RowList kind="deadline" title="Upcoming deadlines" rows={lists?.upcomingDeadlines} empty="No deadlines in the next 14 days" viewAll="/engagements" loading={loading} />
        <RowList kind="request" title="Outstanding requests" rows={lists?.outstandingRequests} empty="No open requests" viewAll="/requests" loading={loading} />
        <RowList kind="document" title="New documents" rows={lists?.newDocuments} empty="No new documents this week" viewAll="/documents" loading={loading} />
        <RowList kind="completed" title={`Completed ${t.lc.engagements}`} rows={lists?.completedEngagements} empty="Nothing completed in this range" viewAll="/engagements?status=COMPLETED" loading={loading} />
        <RowList kind="activity" title="Recent activity" rows={lists?.recentActivity} empty="No activity" viewAll="/settings?tab=audit" loading={loading} />
      </div>
    </>
  )
}

function MyView({ toggle }: { toggle: ReactNode }) {
  const d = useMyDashboard()
  const ins = useMyInsights()
  const c = d.data?.counts
  const loading = d.isPending
  const data = ins.data
  const insState = stateOf(ins)
  const done = data ? sumOf(data.completedByMe) : undefined
  return (
    <>
      <Greeting review={c?.reviews} overdue={c?.overdue} toggle={toggle} />
      <div className="dash-tiles dash-tiles-5">
        <StatCard featured label="My open tasks" value={c?.openTasks ?? '-'} to="/tasks" icon={<CheckSquareOutlined />} loading={loading} />
        <StatCard label="Overdue" value={c?.overdue ?? '-'} to="/tasks" icon={<ExclamationCircleOutlined />} tone={c?.overdue ? 'danger' : undefined} accent={ACCENT.overdue} loading={loading} />
        <StatCard label="Reviews for me" value={c?.reviews ?? '-'} to="/tasks" icon={<AuditOutlined />} tone={c?.reviews ? 'warning' : undefined} accent={ACCENT.reviews} loading={loading} />
        <StatCard label="Unread messages" value={c?.unreadMessages ?? '-'} to="/messages?unread=true" icon={<MessageOutlined />} accent={ACCENT.unreadMessages} loading={loading} />
        <StatCard label={`Completed (${data?.completedByMe.length ?? 8} weeks)`} value={done ?? '-'} icon={<CheckCircleOutlined />} accent={ACCENT.completed} trend={data?.completedByMe} loading={ins.isPending} />
      </div>
      <div className="dash-grid dash-section">
        <MyStatusCard className="dash-w5 dash-t1" data={data} openTasks={c?.openTasks} {...insState} />
        <MyCompletedCard className="dash-w7 dash-t1" data={data} {...insState} />
        <DeadlinesCard className="dash-w8 dash-t1" id="dash-my-deadlines" title="Due in the next 14 days" days={data?.deadlines} today={data?.asOf} overdue={c?.overdue} {...insState} />
        <OnTimeCard className="dash-w4 dash-t1" onTime={data?.onTime} {...insState} />
      </div>
      <div className="dash-lists">
        <RowList kind="task" title="My open tasks" rows={d.data?.openTasks} empty="Nothing open. Nice work." viewAll="/tasks" loading={loading} />
        <RowList kind="overdue" title="Overdue" rows={d.data?.overdue} empty="Nothing overdue" viewAll="/tasks" loading={loading} />
        <RowList kind="review" title="Reviews for me" rows={d.data?.reviews} empty="No reviews waiting" viewAll="/tasks" loading={loading} />
      </div>
    </>
  )
}
