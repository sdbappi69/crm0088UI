import dayjs from 'dayjs'
import type { AdminInsights, DayCount, MyInsights, OnTime, TaskStatus } from '../../api/types'
import { PHASES, phaseIndex, phaseOf, STATUS_LABEL, type Phase } from '../../features/engagements/workflow'
import { ordColor, slotColor, type Slot } from '../../components/charts/core'
import type { ColumnCategory } from '../../components/charts/Columns'
import type { DonutSlice } from '../../components/charts/fold'
import type { Accent } from '../../components/ui/StatCard'

/**
 * Turns the insights API into chart props. Pure, so the color and grouping rules are unit tested
 * (chartData.test.ts): color follows the entity (a service's catalog index, a status's phase), never its rank.
 */

/** Fixed accent per metric (never by tile position). */
export const ACCENT = {
  activeClients: 1,
  newDocuments: 2,
  deadlines: 3,
  overdue: 3,
  awaitingReview: 4,
  outstandingRequests: 5,
  unreadMessages: 6,
  pendingSignatures: 6,
  completed: 1,
  reviews: 4,
} as const satisfies Record<string, Accent>

/** x labels for week series: "Sep 21", and "Week of Sep 21, 2026" for the tooltip and table. */
export const weekLabels = (weekStarts: readonly string[]) => weekStarts.map((d) => ({ short: dayjs(d).format('MMM D'), long: `Week of ${dayjs(d).format('MMM D, YYYY')}` }))

/** Day columns for the deadlines chart: weekday and day under each column, today outlined, weekends banded. */
export function dayCategories(days: readonly DayCount[], today: string, href?: (d: DayCount) => string): ColumnCategory[] {
  return days.map((d) => {
    const day = dayjs(d.date)
    return {
      key: d.date,
      short: d.date === today ? 'Today' : day.format('ddd'),
      short2: day.format('MMM D'),
      long: day.format('dddd, MMM D'),
      today: d.date === today,
      weekend: day.day() === 0 || day.day() === 6,
      href: href?.(d),
    }
  })
}

export interface PhaseRow {
  phase: Phase
  count: number
  statuses: { status: TaskStatus; count: number }[]
}

/** Open engagements per phase in workflow order, plus the completed phase from the counts (completed in range). */
export function pipelinePhases(pipeline: AdminInsights['pipeline'], completed: number): PhaseRow[] {
  return PHASES.map((p) => {
    if (p.key === 'COMPLETED') return { phase: p.key, count: completed, statuses: [{ status: 'COMPLETED' as TaskStatus, count: completed }] }
    const statuses = p.statuses.map((status) => ({ status, count: pipeline.find((x) => x.status === status)?.count ?? 0 }))
    return { phase: p.key, count: statuses.reduce((a, s) => a + s.count, 0), statuses }
  })
}

/** Where a pipeline bar leads: the engagements list filtered to the phase's first status. */
export const phaseHref = (row: PhaseRow) => `/engagements?status=${PHASES.find((p) => p.key === row.phase)!.statuses[0]}`
export const phaseColor = (phase: Phase) => ordColor(phaseIndex(phase))
/** A status's categorical slot: its phase index, so a status has one color in every view. */
export const statusSlot = (status: TaskStatus) => phaseIndex(phaseOf(status)) as Slot

/** My open tasks per phase (open phases only), colored by phase slot. */
export function statusSlices(byStatus: MyInsights['byStatus'], client: string): DonutSlice[] {
  return PHASES.filter((p) => p.key !== 'COMPLETED').map((p) => {
    const inside = byStatus.filter((b) => p.statuses.includes(b.status))
    return {
      key: p.key,
      label: p.label(client),
      value: inside.reduce((a, b) => a + b.count, 0),
      color: slotColor(phaseIndex(p.key) as Slot),
      href: '/tasks',
      detail: inside.filter((b) => b.count > 0).map((b) => ({ key: b.status, label: STATUS_LABEL[b.status], value: String(b.count) })),
    }
  })
}

/**
 * Service mix slices in catalog order. The slot is the service's index in the firm's catalog (useServiceTypes order,
 * falling back to the API's catalog order), so a filter never repaints a survivor. Services past the sixth and
 * engagements with no service have no slot and fold into Other.
 */
export function serviceSlices(mix: AdminInsights['serviceMix'], catalog: readonly string[] | undefined, href?: (key: string) => string): DonutSlice[] {
  const order = catalog?.length ? catalog : mix.flatMap((m) => (m.key ? [m.key] : []))
  return mix.map((m) => {
    const i = m.key ? order.indexOf(m.key) : -1
    return { key: m.key ?? 'none', label: m.name, value: m.count, color: i >= 0 && i < 6 ? slotColor((i + 1) as Slot) : null, href: m.key && href ? href(m.key) : undefined }
  })
}

/** The on time share, its sentence and whether there is anything to show. */
export function onTimeSummary(o: OnTime | undefined) {
  const all = (o?.onTime ?? 0) + (o?.late ?? 0)
  return { all, share: all ? (o!.onTime / all) : 0, detail: `${o?.onTime ?? 0} of ${all} tasks on time`, late: o?.late ?? 0, days: o?.windowDays ?? 90 }
}

/** Documents per week summed over the sources (the New documents sparkline). */
export const docsPerWeek = (d: AdminInsights['documentsBySource']) => d.CLIENT.map((c, i) => c + (d.STAFF[i] ?? 0) + (d.SYSTEM[i] ?? 0))

export const sumOf = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)
