import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { IdleTimer } from './idleTimer'

describe('IdleTimer (R14.2)', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const make = () => {
    const calls = { warn: [] as number[], timeout: 0, reset: 0 }
    const t = new IdleTimer({ timeoutMs: 15 * 60_000, warnBeforeMs: 60_000, onWarn: (ms) => calls.warn.push(ms), onTimeout: () => calls.timeout++, onReset: () => calls.reset++ })
    t.start()
    return { t, calls }
  }

  it('warns one minute before and signs out at the timeout', () => {
    const { calls } = make()
    vi.advanceTimersByTime(13 * 60_000 + 59_000)
    expect(calls.warn).toEqual([])
    vi.advanceTimersByTime(1_000)
    expect(calls.warn[0]).toBe(60_000)
    vi.advanceTimersByTime(59_000)
    expect(calls.timeout).toBe(0)
    vi.advanceTimersByTime(1_000)
    expect(calls.timeout).toBe(1)
    vi.advanceTimersByTime(10 * 60_000)
    expect(calls.timeout).toBe(1)
  })

  it('activity resets the clock, but not while the warning shows', () => {
    const { t, calls } = make()
    vi.advanceTimersByTime(10 * 60_000)
    t.activity()
    vi.advanceTimersByTime(13 * 60_000)
    expect(calls.warn).toEqual([])
    vi.advanceTimersByTime(60_000)
    expect(t.isWarning).toBe(true)
    t.activity()
    vi.advanceTimersByTime(60_000)
    expect(calls.timeout).toBe(1)
  })

  it('"Stay signed in" closes the warning and starts over', () => {
    const { t, calls } = make()
    vi.advanceTimersByTime(14 * 60_000 + 30_000)
    expect(t.isWarning).toBe(true)
    t.stay()
    expect(calls.reset).toBe(1)
    vi.advanceTimersByTime(13 * 60_000)
    expect(calls.timeout).toBe(0)
    expect(t.isWarning).toBe(false)
  })
})
