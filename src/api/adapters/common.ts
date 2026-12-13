/** null to undefined, for optional frontend fields. */
export const opt = <T>(v: T | null | undefined): T | undefined => (v === null ? undefined : v)
/** null to '', for required string fields the UI renders directly. */
export const str = (v: string | null | undefined): string => v ?? ''
export const list = <T>(v: T[] | null | undefined): T[] => v ?? []

/** Trim, and turn blanks into undefined so optional backend fields stay null instead of "". */
export const clean = (v: string | null | undefined): string | undefined => {
  const t = v?.trim()
  return t ? t : undefined
}
