/** TIN display and input helpers (R2.3). Full numbers are never kept in client state longer than the reveal. */
export const maskSsn = (last4?: string | null) => (last4 ? `***-**-${last4}` : 'Not on file')
export const maskEin = (last4?: string | null) => (last4 ? `**-***${last4}` : 'Not on file')

/** Formats typed digits as 123-45-6789 (SSN) or 12-3456789 (EIN). */
export function formatTinInput(v: string, kind: 'SSN' | 'EIN'): string {
  const d = v.replace(/\D/g, '').slice(0, 9)
  if (kind === 'EIN') return d.length > 2 ? `${d.slice(0, 2)}-${d.slice(2)}` : d
  if (d.length > 5) return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`
  if (d.length > 3) return `${d.slice(0, 3)}-${d.slice(3)}`
  return d
}

export function validateSsn(v: string): string | null {
  const d = v.replace(/\D/g, '')
  if (!d) return null
  if (d.length !== 9) return 'An SSN has 9 digits'
  if (d.startsWith('000') || d.startsWith('666') || d.startsWith('9') || d.slice(3, 5) === '00' || d.slice(5) === '0000') return 'This is not a valid SSN'
  return null
}

export function validateEin(v: string): string | null {
  const d = v.replace(/\D/g, '')
  if (!d) return null
  if (d.length !== 9) return 'An EIN has 9 digits'
  if (['00', '07', '08', '09', '17', '18', '19', '28', '29', '49', '69', '70', '78', '79', '89', '96', '97'].includes(d.slice(0, 2))) return 'This is not a valid EIN prefix'
  return null
}

/** How long a revealed TIN stays on screen. */
export const REVEAL_MS = 30_000
