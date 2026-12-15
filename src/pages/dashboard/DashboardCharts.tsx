import { Link } from 'react-router'
import { ClockCircleOutlined, ExclamationCircleOutlined } from '@ant-design/icons'
import type { AdminDashboard, AdminInsights, DayCount, MyInsights, OnTime } from '../../api/types'
import { ChartCard, Columns, Donut, HBars, Legend, LineArea, Ring, slotColor, type HBarRow, type Series } from '../../components/charts'
import { StatusTag } from '../../components/ui/StatusTag'
import { UserAvatar } from '../../components/ui/UserAvatar'
import { STATUS_LABEL, PHASES } from '../../features/engagements/workflow'
import { useTerms } from '../../features/terms/useTerm'
import { dayCategories, onTimeSummary, phaseColor, phaseHref, pipelinePhases, serviceSlices, statusSlices, sumOf, weekLabels } from './chartData'

/** What every card takes from its query: loading on the first fetch, the error with a retry. */
export interface QueryState {
  loading: boolean
  error: unknown
  onRetry: () => void
}

const n = (v: number) => v.toLocaleString('en-US')
const pct = (v: number, of: number) => (of ? `${Math.round((v / of) * 100)}%` : '0%')
const weeksText = (weeks: readonly string[], ranged: boolean) => (ranged && weeks.length ? `${weeks.length} weeks from ${weekLabels(weeks)[0].short}` : `Last ${weeks.length || 12} weeks`)

/* ---------- Firm view ---------- */

export function ThroughputCard({ data, ranged, className, ...q }: QueryState & { data?: AdminInsights; ranged: boolean; className?: string }) {
  const t = useTerms()
  const labels = weekLabels(data?.weekStarts ?? [])
  const series: Series[] = data
    ? [
        { key: 'opened', label: 'Opened', color: slotColor(1), values: data.engagementsOpened },
        { key: 'completed', label: 'Completed', color: slotColor(2), values: data.engagementsCompleted },
        { key: 'tasks', label: 'Tasks completed', color: slotColor(3), values: data.tasksCompleted, dashed: true },
      ]
    : []
  const sub = weeksText(data?.weekStarts ?? [], ranged)
  const rows = labels.map((l, i) => ({ key: data!.weekStarts[i], week: l.long, opened: data!.engagementsOpened[i], completed: data!.engagementsCompleted[i], tasks: data!.tasksCompleted[i] }))
  return (
    <ChartCard
      id="dash-throughput"
      title="Throughput"
      subtitle={sub}
      shape="line"
      className={className}
      {...q}
      empty={!!data && series.every((s) => sumOf(s.values) === 0)}
      emptyTitle={`No ${t.lc.engagements} opened or completed in these weeks`}
      emptyText="Weeks fill in as work is opened and finished."
      legend={<Legend label="Throughput legend" items={series.map((s) => ({ key: s.key, label: s.label, color: s.color, value: n(sumOf(s.values)), dashed: s.dashed }))} />}
      table={{
        rowKey: 'key',
        rows,
        columns: [
          { title: 'Week', dataIndex: 'week' },
          { title: `${t.engagements} opened`, dataIndex: 'opened', align: 'right' },
          { title: `${t.engagements} completed`, dataIndex: 'completed', align: 'right' },
          { title: 'Tasks completed', dataIndex: 'tasks', align: 'right' },
        ],
      }}
    >
      <LineArea labels={labels} series={series} title={`Throughput, ${t.lc.engagements} and tasks per week, ${sub.toLowerCase()}`} />
    </ChartCard>
  )
}

export function OnTimeCard({ onTime, className, ...q }: QueryState & { onTime?: OnTime; className?: string }) {
  const s = onTimeSummary(onTime)
  return (
    <ChartCard
      id="dash-on-time"
      title="On time"
      subtitle={`Last ${s.days} days`}
      shape="ring"
      height={200}
      className={className}
      {...q}
      empty={!!onTime && s.all === 0}
      emptyTitle="No completed tasks with due dates yet"
      emptyText="Tasks that are finished on or before their due date count as on time."
      table={{
        rowKey: 'key',
        rows: [
          { key: 'on', label: 'On time', count: onTime?.onTime ?? 0 },
          { key: 'late', label: 'Late', count: s.late },
        ],
        columns: [
          { title: 'Completed tasks', dataIndex: 'label' },
          { title: 'Count', dataIndex: 'count', align: 'right' },
          { title: 'Share', align: 'right', render: (_, r) => pct(r.count, s.all) },
        ],
      }}
    >
      <Ring value={s.share} title="Tasks completed on time" detail={`${s.detail}${s.late ? `, ${s.late} late` : ''}`}>
        <p className="dash-ring-detail tabular">{s.detail}</p>
        {s.late > 0 && (
          <p className="dash-ring-late tabular">
            <ClockCircleOutlined aria-hidden /> {n(s.late)} late
          </p>
        )}
      </Ring>
    </ChartCard>
  )
}

export function PipelineCard({ data, completed, className, ...q }: QueryState & { data?: AdminInsights; completed: number; className?: string }) {
  const t = useTerms()
  const phases = data ? pipelinePhases(data.pipeline, completed) : []
  const label = (key: string) => PHASES.find((p) => p.key === key)!.label(t.lc.client)
  const title = t.engagement === 'Engagement' ? 'Return pipeline' : `${t.engagement} pipeline`
  const rows: HBarRow[] = phases.map((p) => ({
    key: p.phase,
    label: label(p.phase),
    text: label(p.phase),
    segments: [{ key: p.phase, label: t.engagements, value: p.count, color: phaseColor(p.phase) }],
    href: phaseHref(p),
    detail: p.phase === 'COMPLETED' ? [] : p.statuses.map((s) => ({ key: s.status, label: STATUS_LABEL[s.status], value: n(s.count) })),
  }))
  return (
    <ChartCard
      id="dash-pipeline"
      title={title}
      subtitle={`Open ${t.lc.engagements} by phase, and completed in the range`}
      viewAll={{ to: '/engagements', label: `View all ${t.lc.engagements}` }}
      shape="bars"
      height={240}
      className={className}
      {...q}
      empty={!!data && phases.every((p) => p.count === 0)}
      emptyTitle={`No ${t.lc.engagements} yet`}
      emptyText={`Each phase fills in as ${t.lc.engagements} move through the workflow.`}
      table={{
        rowKey: 'phase',
        rows: phases,
        columns: [
          { title: 'Phase', render: (_, r) => label(r.phase) },
          { title: 'Statuses', render: (_, r) => r.statuses.map((s) => `${STATUS_LABEL[s.status]} ${s.count}`).join(', ') },
          { title: t.engagements, dataIndex: 'count', align: 'right' },
        ],
      }}
    >
      <HBars rows={rows} title={`${title}: ${t.lc.engagements} by phase`} unit={t.lc.engagements} labelWidth={176} />
    </ChartCard>
  )
}

export function ServiceMixCard({ data, catalog, className, ...q }: QueryState & { data?: AdminInsights; catalog?: string[]; className?: string }) {
  const t = useTerms()
  const slices = data ? serviceSlices(data.serviceMix, catalog, (key) => `/engagements?serviceType=${encodeURIComponent(key)}`) : []
  const all = sumOf(slices.map((s) => s.value))
  return (
    <ChartCard
      id="dash-service-mix"
      title="Service mix"
      subtitle={`Open ${t.lc.engagements} by service`}
      shape="donut"
      height={200}
      className={className}
      {...q}
      empty={!!data && all === 0}
      emptyTitle={`No open ${t.lc.engagements}`}
      emptyText="The mix shows once work is open."
      table={{
        rowKey: 'key',
        rows: slices.filter((s) => s.value > 0),
        columns: [
          { title: 'Service', dataIndex: 'label' },
          { title: 'Open', dataIndex: 'value', align: 'right' },
          { title: 'Share', align: 'right', render: (_, r) => pct(r.value, all) },
        ],
      }}
    >
      <Donut slices={slices} title={`Service mix of open ${t.lc.engagements}`} unit={t.lc.engagements} centerLabel={`open ${t.lc.engagements}`} />
    </ChartCard>
  )
}

export function DocumentsCard({ data, ranged, className, ...q }: QueryState & { data?: AdminInsights; ranged: boolean; className?: string }) {
  const t = useTerms()
  const labels = weekLabels(data?.weekStarts ?? [])
  const d = data?.documentsBySource
  const series: Series[] = d
    ? [
        { key: 'client', label: `From ${t.lc.clients}`, color: slotColor(1), values: d.CLIENT },
        { key: 'staff', label: 'Staff uploads', color: slotColor(2), values: d.STAFF },
        { key: 'system', label: 'System', color: slotColor(3), values: d.SYSTEM },
      ]
    : []
  const all = sumOf(series.flatMap((s) => s.values))
  const sub = `${n(all)} in the ${weeksText(data?.weekStarts ?? [], ranged).replace(/^Last/, 'last')}`
  const categories = labels.map((l, i) => ({ key: data!.weekStarts[i], short: l.short, long: l.long }))
  return (
    <ChartCard
      id="dash-documents"
      title="Documents received"
      subtitle={sub}
      viewAll={{ to: '/documents', label: 'View all documents' }}
      shape="columns"
      className={className}
      {...q}
      empty={!!data && all === 0}
      emptyTitle="No documents in these weeks"
      emptyText={`Uploads from ${t.lc.clients}, staff and the system show here by week.`}
      legend={<Legend label="Documents legend" items={series.map((s) => ({ key: s.key, label: s.label, color: s.color, value: n(sumOf(s.values)) }))} />}
      table={{
        rowKey: 'key',
        rows: categories.map((c, i) => ({ key: c.key, week: c.long, client: d!.CLIENT[i], staff: d!.STAFF[i], system: d!.SYSTEM[i], total: d!.CLIENT[i] + d!.STAFF[i] + d!.SYSTEM[i] })),
        columns: [
          { title: 'Week', dataIndex: 'week' },
          { title: `From ${t.lc.clients}`, dataIndex: 'client', align: 'right' },
          { title: 'Staff uploads', dataIndex: 'staff', align: 'right' },
          { title: 'System', dataIndex: 'system', align: 'right' },
          { title: 'Total', dataIndex: 'total', align: 'right' },
        ],
      }}
    >
      <Columns categories={categories} series={series} title="Documents received per week" unit="documents" />
    </ChartCard>
  )
}

export function ClientsCard({ data, className, ...q }: QueryState & { data?: AdminInsights; className?: string }) {
  const t = useTerms()
  const c = data?.clients
  const slices = c
    ? [
        { key: 'INDIVIDUAL', label: 'Individual', value: c.individual, color: slotColor(1), href: '/clients?status=ACTIVE&type=INDIVIDUAL' },
        { key: 'BUSINESS', label: 'Business', value: c.business, color: slotColor(2), href: '/clients?status=ACTIVE&type=BUSINESS' },
      ]
    : []
  const active = (c?.individual ?? 0) + (c?.business ?? 0)
  return (
    <ChartCard
      id="dash-clients"
      title={t.clients}
      subtitle={`Active ${t.lc.clients} by type`}
      shape="donut"
      height={200}
      className={className}
      {...q}
      empty={!!c && active === 0}
      emptyTitle={`No active ${t.lc.clients} yet`}
      emptyText={c?.prospective ? `${n(c.prospective)} prospective ${c.prospective === 1 ? t.lc.client : t.lc.clients} waiting.` : undefined}
      footer={
        !!c?.prospective && (
          <Link to="/clients?status=PROSPECTIVE" className="dash-chart-footer-link">
            {n(c.prospective)} prospective
          </Link>
        )
      }
      table={{
        rowKey: 'key',
        rows: [...slices, ...(c ? [{ key: 'PROSPECTIVE', label: 'Prospective', value: c.prospective }] : [])],
        columns: [
          { title: 'Type', dataIndex: 'label' },
          { title: t.clients, dataIndex: 'value', align: 'right' },
          { title: 'Share of active', align: 'right', render: (_, r) => (r.key === 'PROSPECTIVE' ? '' : pct(r.value, active)) },
        ],
      }}
    >
      <Donut slices={slices} title={`Active ${t.lc.clients} by type`} unit={t.lc.clients} center={active} centerLabel={`active ${t.lc.clients}`} />
    </ChartCard>
  )
}

/** Open tasks due per day for the next 14 days (firm or mine), with the overdue chip beside the title. */
export function DeadlinesCard({ id, title, days, today, overdue, className, ...q }: QueryState & { id: string; title: string; days?: DayCount[]; today?: string; overdue?: number; className?: string }) {
  const categories = days && today ? dayCategories(days, today, () => '/tasks') : []
  const due = sumOf((days ?? []).map((d) => d.count))
  return (
    <ChartCard
      id={id}
      title={title}
      subtitle={days ? `${n(due)} open ${due === 1 ? 'task' : 'tasks'} due` : undefined}
      extra={
        !!overdue && (
          <Link to="/tasks" className="dash-overdue-chip" aria-label={`${overdue} overdue, open tasks`}>
            <StatusTag tone="danger" icon={<ExclamationCircleOutlined />}>
              {n(overdue)} overdue
            </StatusTag>
          </Link>
        )
      }
      shape="columns"
      className={className}
      {...q}
      empty={!!days && due === 0}
      emptyTitle="Nothing due in the next 14 days"
      emptyText="Open tasks with a due date in the next two weeks show here by day."
      table={{
        rowKey: 'key',
        rows: categories.map((c, i) => ({ key: c.key, day: c.long, count: days![i].count })),
        columns: [
          { title: 'Day', dataIndex: 'day' },
          { title: 'Tasks due', dataIndex: 'count', align: 'right' },
        ],
      }}
    >
      <Columns categories={categories} series={[{ key: 'due', label: 'Tasks due', color: slotColor(1), values: (days ?? []).map((d) => d.count) }]} title={title} unit="tasks due" minStep={30} />
    </ChartCard>
  )
}

export function WorkloadCard({ workload, className, ...q }: QueryState & { workload?: AdminDashboard['workload']; className?: string }) {
  const rows: HBarRow[] = (workload ?? []).map((w) => {
    const other = Math.max(0, w.total - w.assigned - w.inProgress - w.awaitingReview)
    return {
      key: w.userId,
      label: (
        <>
          <UserAvatar id={w.userId} name={w.name} size="sm" />
          <span>{w.name}</span>
        </>
      ),
      text: w.name,
      href: `/employees/${w.userId}`,
      segments: [
        { key: 'assigned', label: 'Assigned', value: w.assigned, color: slotColor(1) },
        { key: 'progress', label: 'In progress', value: w.inProgress, color: slotColor(2) },
        { key: 'review', label: 'Awaiting review', value: w.awaitingReview, color: slotColor(3) },
        { key: 'other', label: 'Other open', value: other, color: slotColor(4) },
      ],
      trailing: w.overdue ? (
        <span className="dash-overdue">
          <ClockCircleOutlined aria-hidden /> {n(w.overdue)}
        </span>
      ) : null,
      trailingText: w.overdue ? `${n(w.overdue)} overdue` : undefined,
    }
  })
  const legend = ['Assigned', 'In progress', 'Awaiting review', 'Other open'].map((label, i) => ({ key: label, label, color: slotColor((i + 1) as 1 | 2 | 3 | 4) }))
  return (
    <ChartCard
      id="dash-workload"
      title="Workload"
      subtitle="Open tasks per employee, busiest first"
      shape="bars"
      className={className}
      {...q}
      empty={!!workload && workload.length === 0}
      emptyTitle="No employees match these filters"
      legend={<Legend label="Workload legend" items={legend} />}
      table={{
        rowKey: 'userId',
        rows: workload ?? [],
        columns: [
          {
            title: 'Employee',
            render: (_, r) => (
              <Link to={`/employees/${r.userId}`} className="app-cell-two">
                <UserAvatar id={r.userId} name={r.name} size="sm" />
                <span className="app-strong">{r.name}</span>
              </Link>
            ),
          },
          { title: 'Assigned', dataIndex: 'assigned', width: 100, align: 'right' },
          { title: 'In progress', dataIndex: 'inProgress', width: 110, align: 'right' },
          { title: 'Awaiting review', dataIndex: 'awaitingReview', width: 140, align: 'right' },
          { title: 'Overdue', dataIndex: 'overdue', width: 100, align: 'right', render: (v: number) => (v ? <span className="dash-overdue"><ClockCircleOutlined aria-hidden /> {v}</span> : v) },
          { title: 'Total open', dataIndex: 'total', width: 110, align: 'right' },
        ],
      }}
    >
      <HBars rows={rows} title="Workload: open tasks per employee" unit="open tasks" rowHeight={44} labelWidth={200} />
    </ChartCard>
  )
}

/* ---------- My work ---------- */

export function MyStatusCard({ data, openTasks, className, ...q }: QueryState & { data?: MyInsights; openTasks?: number; className?: string }) {
  const t = useTerms()
  const slices = data ? statusSlices(data.byStatus, t.lc.client) : []
  const all = sumOf(slices.map((s) => s.value))
  return (
    <ChartCard
      id="dash-my-status"
      title="My tasks by status"
      subtitle="Open tasks by phase"
      viewAll={{ to: '/tasks', label: 'View all my tasks' }}
      shape="donut"
      height={200}
      className={className}
      {...q}
      empty={!!data && all === 0}
      emptyTitle="Nothing open. Nice work."
      emptyText="New tasks for you or your roles show here by phase."
      table={{
        rowKey: 'status',
        rows: (data?.byStatus ?? []).filter((b) => b.count > 0),
        columns: [
          { title: 'Status', render: (_, r) => STATUS_LABEL[r.status] },
          { title: 'Tasks', dataIndex: 'count', align: 'right' },
        ],
      }}
    >
      <Donut slices={slices} title="My open tasks by phase" unit="tasks" center={openTasks ?? all} centerLabel="open tasks" max={6} />
    </ChartCard>
  )
}

export function MyCompletedCard({ data, className, ...q }: QueryState & { data?: MyInsights; className?: string }) {
  const labels = weekLabels(data?.weekStarts ?? [])
  const values = data?.completedByMe ?? []
  const categories = labels.map((l, i) => ({ key: data!.weekStarts[i], short: l.short, long: l.long }))
  return (
    <ChartCard
      id="dash-my-completed"
      title="Completed per week"
      subtitle={`${n(sumOf(values))} tasks in the last ${values.length || 8} weeks`}
      shape="columns"
      className={className}
      {...q}
      empty={!!data && sumOf(values) === 0}
      emptyTitle="No tasks completed in these weeks"
      emptyText="Tasks you finish count in the week you finish them."
      table={{
        rowKey: 'key',
        rows: categories.map((c, i) => ({ key: c.key, week: c.long, count: values[i] })),
        columns: [
          { title: 'Week', dataIndex: 'week' },
          { title: 'Tasks completed', dataIndex: 'count', align: 'right' },
        ],
      }}
    >
      <Columns categories={categories} series={[{ key: 'done', label: 'Tasks completed', color: slotColor(1), values }]} title="Tasks I completed per week" unit="tasks" />
    </ChartCard>
  )
}
