import { key } from '../config/storageKeys'

/**
 * The mock store for demo actions (src/config/availability.ts), kept in sessionStorage so changes last for the
 * browser session. Mock routes write it; it never reaches the backend.
 */

export interface DemoState {
  /** Profile name and phone, by user email. */
  profiles?: Record<string, { name?: string; phone?: string }>
}

const KEY = key('demo.store')

export function readDemo(): DemoState {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as DemoState
  } catch {
    return {}
  }
}

export function writeDemo(patch: (s: DemoState) => DemoState): DemoState {
  const next = patch(readDemo())
  sessionStorage.setItem(KEY, JSON.stringify(next))
  return next
}
