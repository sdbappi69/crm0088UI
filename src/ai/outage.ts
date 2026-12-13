import { useSyncExternalStore } from 'react'
import dayjs from 'dayjs'

/**
 * Temporary AI failures while AI is active: the daily limit (429), the provider not answering (502) or no
 * connection. AI controls stay visible but disabled, with the reason, until it passes. Not-configured (503) and
 * feature-off (403) are not outages: they refetch the AI status, which hides the controls.
 */
export type AiOutageKind = 'limit' | 'unavailable' | 'offline'

export interface AiOutage {
  kind: AiOutageKind
  /** When AI is expected back (epoch ms). For the limit: resetsAt, Retry-After, or local midnight. */
  until: number
  /** true when the time came from the server (resetsAt or Retry-After), so it can be shown. */
  known: boolean
}

/** "7:00 PM" today, otherwise "Dec 2, 7:00 PM", in the user's local time. */
function at(ms: number) {
  const d = dayjs(ms)
  return d.isSame(dayjs(), 'day') ? d.format('h:mm A') : d.format('MMM D, h:mm A')
}

/** Tooltip and hint text for an outage. */
export function outageText(o: AiOutage): string {
  if (o.kind === 'limit') return `Your workspace reached today's AI limit.${o.known ? ` It resets at ${at(o.until)}.` : ''}`
  if (o.kind === 'unavailable') return 'AI is not responding right now. Try again later.'
  return 'You are offline.'
}

let current: AiOutage | null = null
const OFFLINE: AiOutage = { kind: 'offline', until: Number.MAX_SAFE_INTEGER, known: false }
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
let timer: ReturnType<typeof setTimeout> | undefined

function endOfDay() {
  const d = new Date()
  d.setHours(24, 0, 0, 0)
  return d.getTime()
}

/** Records an outage. `until` is the server's reset time when it sent one; otherwise a default is used. */
export function reportAiOutage(kind: AiOutageKind, until?: number) {
  const known = until !== undefined && until > Date.now()
  current = { kind, until: known ? until! : kind === 'limit' ? endOfDay() : Date.now() + 60_000, known }
  emit()
  clearTimeout(timer)
  // setTimeout caps at about 24.8 days; a reset is never that far away, but stay safe.
  timer = setTimeout(emit, Math.min(current.until - Date.now() + 50, 2 ** 31 - 1))
}

function snapshot(): AiOutage | null {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return OFFLINE
  return current && current.until > Date.now() ? current : null
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  window.addEventListener('online', fn)
  window.addEventListener('offline', fn)
  return () => {
    listeners.delete(fn)
    window.removeEventListener('online', fn)
    window.removeEventListener('offline', fn)
  }
}

/** The current temporary AI failure, or null. */
export function useAiOutage(): AiOutage | null {
  return useSyncExternalStore(subscribe, snapshot, () => null)
}
