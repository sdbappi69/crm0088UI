import { useState, type CSSProperties } from 'react'
import { Select } from 'antd'
import { useTerms } from '../terms/useTerm'
import { useClients } from './api'
import { clientOptionLabel, useDebounced } from './search'
import type { Client } from '../../api/types'

/** Searchable client select (number, name, email, last 4). Results are scoped to the clients the user may see. */
export function ClientPicker({ value, label, onChange, style, className, placeholder }: { value?: string; label?: string; onChange: (id: string | undefined, c?: Client) => void; style?: CSSProperties; className?: string; placeholder?: string }) {
  const t = useTerms()
  const [q, setQ] = useState('')
  const dq = useDebounced(q)
  const list = useClients({ q: dq || undefined, size: 20 })
  const items = list.data?.items ?? []
  const options = items.map((c) => ({ value: c.id, label: clientOptionLabel(c) }))
  if (value && label && !options.some((o) => o.value === value)) options.unshift({ value, label })
  return (
    <Select
      showSearch={{ filterOption: false, onSearch: setQ }}
      allowClear
      value={value}
      placeholder={placeholder ?? `Search ${t.lc.clients} by name, number or last 4`}
      aria-label={`Choose a ${t.lc.client}`}
      loading={list.isFetching}
      options={options}
      onChange={(v) => onChange(v, items.find((c) => c.id === v))}
      style={style}
      className={className}
      notFoundContent={list.isFetching ? 'Searching...' : 'No matches'}
    />
  )
}
