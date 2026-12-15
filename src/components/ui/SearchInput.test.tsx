import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SearchInput } from './SearchInput'

/** Sets an input's value the way React notices (the native setter, then an input event). */
function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  setter.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
const key = (input: HTMLInputElement, k: string) => input.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))

describe('SearchInput', () => {
  let root: Root
  let host: HTMLDivElement
  let onSearch: ReturnType<typeof vi.fn<(value: string | undefined) => void>>
  const input = () => host.querySelector('input')!
  const render = (value?: string) =>
    act(() => root.render(createElement(SearchInput, { value, onSearch, 'aria-label': 'Search clients', placeholder: 'Search clients' })))

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.useFakeTimers()
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
    onSearch = vi.fn()
  })
  afterEach(() => {
    act(() => root.unmount())
    host.remove()
    vi.useRealTimers()
  })

  it('is a plain input with a search icon prefix, no search button', () => {
    render()
    expect(input().getAttribute('aria-label')).toBe('Search clients')
    expect(host.querySelector('.app-search-prefix')).not.toBeNull()
    // The only button is antd's clear control: no glued-on search button (Input.Search, enterButton).
    expect(host.querySelector('[class*="ant-input-search"]')).toBeNull()
    expect([...host.querySelectorAll('button')].every((b) => b.className.includes('clear'))).toBe(true)
  })

  it('searches 300 ms after typing stops, once', () => {
    render()
    act(() => type(input(), 'ja'))
    act(() => type(input(), 'jam'))
    act(() => vi.advanceTimersByTime(299))
    expect(onSearch).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(onSearch).toHaveBeenCalledTimes(1)
    expect(onSearch).toHaveBeenCalledWith('jam')
  })

  it('searches at once on Enter, and not again when the timer ends', () => {
    render()
    act(() => type(input(), '0198'))
    act(() => key(input(), 'Enter'))
    expect(onSearch).toHaveBeenCalledWith('0198')
    act(() => vi.advanceTimersByTime(500))
    expect(onSearch).toHaveBeenCalledTimes(1)
  })

  it('Escape clears the text and the search', () => {
    render('carter')
    expect(input().value).toBe('carter')
    act(() => key(input(), 'Escape'))
    expect(input().value).toBe('')
    expect(onSearch).toHaveBeenCalledWith(undefined)
  })

  it('emptying the field clears at once', () => {
    render('carter')
    act(() => type(input(), ''))
    expect(onSearch).toHaveBeenCalledWith(undefined)
  })

  it('shows a new value from outside (Clear filters) without searching again', () => {
    render('carter')
    render(undefined)
    expect(input().value).toBe('')
    expect(onSearch).not.toHaveBeenCalled()
  })
})
