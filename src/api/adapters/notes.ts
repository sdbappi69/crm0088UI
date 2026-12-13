import type { Note, NoteInput } from '../types'
import type { BeNote } from './backend'
import { clean, list, str } from './common'

export const fromNote = (n: BeNote): Note => ({
  id: n.id,
  title: n.title,
  body: str(n.body),
  tags: list(n.tags),
  createdByName: str(n.createdByName),
  updatedByName: str(n.updatedByName),
  createdAt: n.createdAt,
  updatedAt: n.updatedAt,
})

/** NoteRequest: title is required; tags are trimmed, lower-cased and de-duplicated (the backend does the same). */
export const toNoteRequest = (n: NoteInput): NoteInput => ({
  title: str(clean(n.title)),
  body: n.body ?? '',
  tags: normalizeTags(n.tags),
})

export function normalizeTags(tags: string[] | undefined): string[] {
  const out: string[] = []
  for (const t of tags ?? []) {
    const v = t.trim().toLowerCase()
    if (v && !out.includes(v)) out.push(v)
  }
  return out
}
