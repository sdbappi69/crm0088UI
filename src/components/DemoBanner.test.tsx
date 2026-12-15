import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEMO_BANNER_TEXT, DemoBanner } from './DemoBanner'

describe('DemoBanner', () => {
  let root: Root
  let host: HTMLDivElement

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
  })
  afterEach(() => {
    act(() => root.unmount())
    host.remove()
  })

  it('shows the fictional-data notice as a status region with no close button', () => {
    act(() => root.render(createElement(DemoBanner, { show: true })))
    const banner = host.querySelector('[role="status"]')
    expect(banner).not.toBeNull()
    expect(banner!.textContent).toBe(DEMO_BANNER_TEXT)
    expect(DEMO_BANNER_TEXT).toBe('Demo environment. All data is fictional. Do not upload real client information.')
    expect(host.querySelector('button')).toBeNull()
    expect(banner!.querySelector('[aria-hidden="true"]')).not.toBeNull()
  })

  it('renders nothing when the banner is off (the default build)', () => {
    act(() => root.render(createElement(DemoBanner, { show: false })))
    expect(host.innerHTML).toBe('')
    act(() => root.render(createElement(DemoBanner)))
    expect(host.innerHTML).toBe('')
  })
})
