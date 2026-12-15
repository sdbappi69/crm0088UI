/**
 * Calendar math for the dashboard insights (the mock side of docs/api/dashboard-insights.md): week buckets are ISO
 * weeks starting Monday 00:00 and days are calendar days, both in the firm's zone (the backend's app.dashboard.zone,
 * America/New_York by default). Pure functions, unit tested in insights.test.ts.
 */
import type { DayCount } from '../api/types'

export const ZONE = 'America/New_York'
export const WEEKS = { admin: 12, me: 8, min: 4, max: 26 } as const
export const ON_TIME_DAYS = 90

const DAY = 86_400_000
const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

/** The calendar date (yyyy-MM-dd) of an instant in the zone. A plain yyyy-MM-dd is already a calendar date. */
export const zoneDate = (at: string | Date): string => (typeof at === 'string' && at.length === 10 ? at : ymd.format(new Date(at)))

/** Calendar arithmetic on yyyy-MM-dd (noon UTC keeps it clear of any offset). */
export const plusDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10)

/** The Monday of the date's week. */
export const mondayOf = (date: string) => plusDays(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7))

/** The Mondays of `weeks` whole weeks ending with the week of `today`, oldest first. */
export const weekStartsEnding = (today: string, weeks: number) => {
  const last = mondayOf(today)
  return Array.from({ length: weeks }, (_, i) => plusDays(last, -(weeks - 1 - i) * 7))
}

/** The Mondays of every week that touches [from, to] (either end may be open: then `weeks` weeks from the other end). */
export function weekStartsFor(today: string, weeks: number, from?: string, to?: string): string[] {
  if (!from && !to) return weekStartsEnding(today, weeks)
  const last = mondayOf(to ?? plusDays(from!, (weeks - 1) * 7))
  const first = mondayOf(from ?? plusDays(last, -(weeks - 1) * 7))
  const n = Math.round((Date.parse(`${last}T12:00:00Z`) - Date.parse(`${first}T12:00:00Z`)) / (7 * DAY)) + 1
  return Array.from({ length: Math.max(0, n) }, (_, i) => plusDays(first, i * 7))
}

/** Counts items per week: `at` gives an instant (or null to skip); returns one zero-filled number per week. */
export function perWeek<T>(starts: string[], items: readonly T[], at: (item: T) => string | null | undefined): number[] {
  const out = starts.map(() => 0)
  const index = new Map(starts.map((s, i) => [s, i]))
  for (const it of items) {
    const when = at(it)
    if (!when) continue
    const i = index.get(mondayOf(zoneDate(when)))
    if (i !== undefined) out[i]++
  }
  return out
}

/** Items due on each of the `days` days starting today, zero-filled. */
export function perDay<T>(today: string, days: number, items: readonly T[], due: (item: T) => string | null | undefined): DayCount[] {
  return Array.from({ length: days }, (_, i) => {
    const date = plusDays(today, i)
    return { date, count: items.filter((x) => due(x) === date).length }
  })
}

/** On time when the completion date in the zone is on or before the due date; only completions in the window count. */
export function onTimeOf<T>(today: string, items: readonly T[], completedAt: (item: T) => string | null | undefined, dueDate: (item: T) => string | null | undefined) {
  const since = plusDays(today, -(ON_TIME_DAYS - 1))
  let onTime = 0
  let late = 0
  for (const it of items) {
    const at = completedAt(it)
    const due = dueDate(it)
    if (!at || !due) continue
    const done = zoneDate(at)
    if (done < since || done > today) continue
    if (done <= due) onTime++
    else late++
  }
  return { onTime, late, windowDays: ON_TIME_DAYS }
}
