import { useAuth } from '../../auth/AuthProvider'
import type { TermKey, Terminology } from '../../api/types'
import { lower, TERM_PRESETS } from './presets'

/** The effective labels for the signed-in user's firm (GET /me), or the accounting preset before sign-in. */
export function useTerms(): Terminology & { lc: Terminology } {
  const { me } = useAuth()
  const t = me?.firm?.terminology ?? TERM_PRESETS.ACCOUNTING
  return { ...t, lc: Object.fromEntries(Object.entries(t).map(([k, v]) => [k, lower(v)])) as unknown as Terminology }
}

/**
 * One label: useTerm('engagement') -> "Engagement" (or "Matter" for a law firm); plural keys give plural forms
 * (useTerm('engagements')). { lower: true } gives the in-sentence form.
 */
export function useTerm(key: TermKey, opts: { lower?: boolean } = {}): string {
  const t = useTerms()
  return opts.lower ? t.lc[key] : t[key]
}
