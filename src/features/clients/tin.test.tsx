import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatTinInput, maskEin, maskSsn, validateEin, validateSsn } from './tin'
import { useTinReveal } from './useTinReveal'

describe('TIN masking and validation (R2.3)', () => {
  it('shows only the last four digits', () => {
    expect(maskSsn('1234')).toBe('***-**-1234')
    expect(maskEin('6789')).toBe('**-***6789')
    expect(maskSsn(null)).toBe('Not on file')
  })
  it('formats typed digits', () => {
    expect(formatTinInput('123456789', 'SSN')).toBe('123-45-6789')
    expect(formatTinInput('1234', 'SSN')).toBe('123-4')
    expect(formatTinInput('12a3456789', 'EIN')).toBe('12-3456789')
  })
  it('rejects impossible numbers', () => {
    expect(validateSsn('123-45-6789')).toBeNull()
    expect(validateSsn('000-12-3456')).toMatch(/not a valid/)
    expect(validateSsn('912-34-5678')).toMatch(/not a valid/)
    expect(validateSsn('12345')).toMatch(/9 digits/)
    expect(validateEin('12-3456789')).toBeNull()
    expect(validateEin('07-1234567')).toMatch(/prefix/)
  })
})

describe('TIN reveal timer', () => {
  let root: Root
  let host: HTMLDivElement
  let state: ReturnType<typeof useTinReveal>
  const Probe = ({ load }: { load: () => Promise<{ value: string }> }) => {
    state = useTinReveal(load)
    return null
  }
  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.useFakeTimers()
    host = document.createElement('div')
    root = createRoot(host)
  })
  afterEach(() => {
    act(() => root.unmount())
    vi.useRealTimers()
  })

  it('shows the full number for 30 seconds, counts down, then hides it', async () => {
    const load = vi.fn(async () => ({ value: '123-45-6789' }))
    act(() => root.render(createElement(Probe, { load })))
    await act(() => state.reveal())
    expect(load).toHaveBeenCalledOnce()
    expect(state.value).toBe('123-45-6789')
    expect(state.secondsLeft).toBe(30)
    act(() => vi.advanceTimersByTime(10_000))
    expect(state.secondsLeft).toBe(20)
    act(() => vi.advanceTimersByTime(20_100))
    expect(state.value).toBeNull()
    expect(state.secondsLeft).toBe(0)
  })

  it('can be hidden early', async () => {
    act(() => root.render(createElement(Probe, { load: async () => ({ value: '12-3456789' }) })))
    await act(() => state.reveal())
    act(() => state.hide())
    expect(state.value).toBeNull()
  })
})
