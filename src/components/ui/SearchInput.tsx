import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Input } from 'antd'
import { SearchOutlined } from '@ant-design/icons'

export interface SearchInputProps {
  /** The search in effect (for example from the URL). Changes from outside, such as Clear filters, show here. */
  value?: string
  /** Called 300 ms after typing stops, at once on Enter, clear and Escape. Empty text gives undefined. */
  onSearch: (value: string | undefined) => void
  placeholder?: string
  'aria-label': string
  className?: string
  disabled?: boolean
  debounceMs?: number
}

/**
 * The one list search: an antd Input with a search icon prefix, a clear button, a 300 ms debounce and Escape to
 * clear. Same height (the control height token) and pill radius as the filter controls next to it.
 */
export function SearchInput({ value, onSearch, placeholder = 'Search', className, disabled, debounceMs = 300, ...rest }: SearchInputProps) {
  const [text, setText] = useState(value ?? '')
  const sent = useRef(value ?? '')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = useRef(onSearch)
  useLayoutEffect(() => {
    latest.current = onSearch
  })

  // A new value from outside (Clear filters, back button) replaces what is shown, unless it is our own echo.
  useEffect(() => {
    const v = value ?? ''
    if (v !== sent.current) {
      sent.current = v
      setText(v)
    }
  }, [value])
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  const emit = (v: string) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const t = v.trim()
    if (t === sent.current) return
    sent.current = t
    latest.current(t || undefined)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') emit(text)
    if (e.key === 'Escape' && text) {
      // Clear the search only; a dialog around it stays open.
      e.stopPropagation()
      setText('')
      emit('')
    }
  }

  return (
    <Input
      {...rest}
      className={['app-search', className].filter(Boolean).join(' ')}
      prefix={<SearchOutlined className="app-search-prefix" aria-hidden />}
      allowClear
      disabled={disabled}
      placeholder={placeholder}
      value={text}
      enterKeyHint="search"
      autoComplete="off"
      onKeyDown={onKeyDown}
      onChange={(e) => {
        const v = e.target.value
        setText(v)
        if (v === '') return emit('')
        if (timer.current) clearTimeout(timer.current)
        timer.current = setTimeout(() => emit(v), debounceMs)
      }}
    />
  )
}
