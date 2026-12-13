import { useEffect, useState } from 'react'
import { maskEin, maskSsn } from './tin'
import type { Client } from '../../api/types'

/** Debounces a value by ms. */
export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/** Number, name and the last four TIN digits only: never the full TIN (R2.3). */
export const clientOptionLabel = (c: Client) => {
  const last4 = c.individual?.ssnLast4 ? maskSsn(c.individual.ssnLast4) : c.business?.einLast4 ? maskEin(c.business.einLast4) : ''
  return `${c.clientNumber} ${c.displayName}${last4 ? `  ${last4}` : ''}`
}
