import type { Industry, Terminology } from '../../api/types'

/**
 * Industry terminology presets (D8). A firm picks an industry and may override any label; the UI reads the
 * effective labels from GET /me (firm.terminology) through useTerm(). No React here, so the mock server and Node
 * scripts can use it.
 */
export const TERM_PRESETS: Record<Industry, Terminology> = {
  ACCOUNTING: { client: 'Client', clients: 'Clients', engagement: 'Engagement', engagements: 'Engagements', caseworker: 'Accountant', year: 'Tax year' },
  LAW: { client: 'Client', clients: 'Clients', engagement: 'Matter', engagements: 'Matters', caseworker: 'Attorney', year: 'Year' },
  GENERIC: { client: 'Client', clients: 'Clients', engagement: 'Project', engagements: 'Projects', caseworker: 'Caseworker', year: 'Year' },
}

export const INDUSTRY_LABEL: Record<Industry, string> = { ACCOUNTING: 'Accounting and tax', LAW: 'Law firm', GENERIC: 'Other professional services' }

/** Preset plus overrides; blank overrides fall back to the preset. */
export function termsFor(industry: Industry, overrides: Partial<Terminology> = {}): Terminology {
  const base = TERM_PRESETS[industry] ?? TERM_PRESETS.ACCOUNTING
  const out = { ...base }
  for (const k of Object.keys(base) as (keyof Terminology)[]) {
    const v = overrides[k]?.trim()
    if (v) out[k] = v
  }
  return out
}

/** Only the labels that differ from the preset (what the backend stores as overrides). */
export function overridesOf(industry: Industry, t: Terminology): Partial<Terminology> {
  const base = TERM_PRESETS[industry]
  const out: Partial<Terminology> = {}
  for (const k of Object.keys(base) as (keyof Terminology)[]) if (t[k]?.trim() && t[k].trim() !== base[k]) out[k] = t[k].trim()
  return out
}

/** "Engagement" -> "engagement" for use inside a sentence (keeps acronyms such as "IRS" as they are). */
export const lower = (s: string) => (/^[A-Z]{2,}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1))
