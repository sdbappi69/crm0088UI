import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AutoComplete, Input } from 'antd'
import { useTerms } from '../terms/useTerm'
import { useClients } from './api'
import { clientOptionLabel, useDebounced } from './search'

/**
 * Header search across the clients the user may see (R2.6). Shows number, name and last 4 only. onDone runs after a
 * pick, or on blur while empty (the phone header collapses the search back to its icon).
 */
export function GlobalClientSearch({ onDone }: { onDone?: () => void } = {}) {
  const t = useTerms()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const dq = useDebounced(q.trim())
  const list = useClients({ q: dq, size: 8 }, dq.length >= 2)
  return (
    <AutoComplete
      value={q}
      onChange={setQ}
      options={dq.length >= 2 ? (list.data?.items ?? []).map((c) => ({ value: c.id, label: clientOptionLabel(c) })) : []}
      onSelect={(id: string) => {
        setQ('')
        navigate(`/clients/${id}`)
        onDone?.()
      }}
      onBlur={() => {
        if (!q) onDone?.()
      }}
      notFoundContent={dq.length >= 2 && !list.isFetching ? 'No matches' : undefined}
      popupMatchSelectWidth={340}
      className="app-global-search"
    >
      <Input placeholder={`Search ${t.lc.clients}`} aria-label={`Search ${t.lc.clients}`} allowClear />
    </AutoComplete>
  )
}
