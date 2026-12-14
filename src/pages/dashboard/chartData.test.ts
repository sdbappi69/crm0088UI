import { describe, expect, it } from 'vitest'
import type { AdminInsights, TaskStatus } from '../../api/types'
import { TASK_STATUSES } from '../../features/engagements/workflow'
import { ACCENT, dayCategories, onTimeSummary, phaseHref, pipelinePhases, serviceSlices, statusSlices, statusSlot } from './chartData'

const mix = (counts: Record<string, number>): AdminInsights['serviceMix'] => Object.entries(counts).map(([key, count]) => ({ key, name: key, count }))
const CATALOG = ['INDIVIDUAL_TAX', 'BUSINESS_TAX', 'BOOKKEEPING', 'PAYROLL_SERVICE', 'TAX_PLANNING', 'IRS_NOTICE', 'OTHER']

describe('service colors follow the catalog, not the counts', () => {
  it('gives each service the slot of its catalog index', () => {
    const s = serviceSlices(mix({ INDIVIDUAL_TAX: 1, BUSINESS_TAX: 9, BOOKKEEPING: 3 }), CATALOG)
    expect(s.map((x) => x.color)).toEqual(['var(--app-chart-1)', 'var(--app-chart-2)', 'var(--app-chart-3)'])
  })
  it('keeps the survivors colors when a filter removes a service', () => {
    const all = serviceSlices(mix({ INDIVIDUAL_TAX: 4, BUSINESS_TAX: 4, BOOKKEEPING: 1 }), CATALOG)
    const filtered = serviceSlices(mix({ INDIVIDUAL_TAX: 0, BUSINESS_TAX: 0, BOOKKEEPING: 1 }), CATALOG)
    expect(filtered.find((x) => x.key === 'BOOKKEEPING')!.color).toBe(all.find((x) => x.key === 'BOOKKEEPING')!.color)
  })
  it('leaves services past the sixth and "No service" without a slot (they fold into Other)', () => {
    const s = serviceSlices([...mix({ OTHER: 2 }), { key: null, name: 'No service', count: 1 }], CATALOG, (k) => `/engagements?serviceType=${k}`)
    expect(s.map((x) => x.color)).toEqual([null, null])
    expect(s[0].href).toBe('/engagements?serviceType=OTHER')
    expect(s[1].href).toBeUndefined()
  })
})

describe('workflow phases on the charts', () => {
  const pipeline = TASK_STATUSES.filter((s) => s !== 'COMPLETED' && s !== 'ARCHIVED').map((status, i) => ({ status, count: i + 1 }))
  it('groups the pipeline into six phases that keep every engagement', () => {
    const rows = pipelinePhases(pipeline, 7)
    expect(rows.map((r) => r.phase)).toEqual(['INTAKE', 'PREPARING', 'WAITING', 'REVIEW', 'FINALIZING', 'COMPLETED'])
    expect(rows.slice(0, 5).reduce((a, r) => a + r.count, 0)).toBe(pipeline.reduce((a, p) => a + p.count, 0))
    expect(rows[5].count).toBe(7)
    expect(phaseHref(rows[0])).toBe('/engagements?status=NOT_STARTED')
    expect(phaseHref(rows[5])).toBe('/engagements?status=COMPLETED')
  })
  it('gives a status the same slot in the firm and the personal view', () => {
    const mine = statusSlices([{ status: 'IN_PROGRESS', count: 2 }, { status: 'WAITING_FOR_CLIENT', count: 1 }] as { status: TaskStatus; count: number }[], 'client')
    expect(mine.find((s) => s.key === 'PREPARING')!.color).toBe(`var(--app-chart-${statusSlot('IN_PROGRESS')})`)
    expect(mine.find((s) => s.key === 'WAITING')!.label).toBe('Waiting on client')
    expect(statusSlot('RETURNED_FOR_CORRECTION')).toBe(statusSlot('IN_PROGRESS'))
  })
})

describe('days, on time and accents', () => {
  it('marks today and the weekend days', () => {
    const days = dayCategories([{ date: '2026-12-14', count: 1 }, { date: '2026-12-19', count: 0 }, { date: '2026-12-20', count: 2 }], '2026-12-14')
    expect(days.map((d) => [d.short, d.today, d.weekend])).toEqual([['Today', true, false], ['Sat', false, true], ['Sun', false, true]])
    expect(days[0].long).toBe('Monday, Dec 14')
  })
  it('summarizes on time work', () => {
    expect(onTimeSummary({ onTime: 41, late: 6, windowDays: 90 })).toMatchObject({ all: 47, detail: '41 of 47 tasks on time', late: 6 })
    expect(onTimeSummary({ onTime: 0, late: 0, windowDays: 90 }).all).toBe(0)
  })
  it('uses only chart slots 1 to 6 for accents', () => {
    for (const a of Object.values(ACCENT)) expect([1, 2, 3, 4, 5, 6]).toContain(a)
  })
})
