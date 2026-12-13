import type { AssistantCatalogEntry, AssistantChatResponse, AssistantParamType, AssistantParams, AssistantSuggestion } from '../api/types'

/**
 * The assistant without a model. Used for navigation-only mode (AI off, offline, errors) and by the mock chat
 * handler. It scores the text against the intent catalog and builds the same response shape as the backend.
 * It never changes data: it only picks a page, the steps and the controls to highlight.
 */

/* ---------- matching ---------- */

const STOP = new Set(
  'a an the to of for in on at by my our me i im we you your please can could would will want need like show see go take let do does how what where is are be this that it its with and or some me get open view find'.split(' '),
)
/** Words people use for the same thing. Add your module's terms here (for example memo: 'note'). */
const SYNONYMS: Record<string, string> = { memo: 'note', create: 'new', write: 'new', add: 'new', teammate: 'user', colleague: 'user', members: 'user' }

/** Lowercase, no accents, letter-digit codes joined ("Q-4" and "q 4" become "q4"), simple plural stemming. */
export function normalize(text: string): string[] {
  const flat = text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/\b([wgi])[\s-]?(\d)(?=s?\b)/g, '$1$2')
    .replace(/[^a-z0-9\s]/g, ' ')
  return flat
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((t) => (SYNONYMS[t] ?? t).split(' '))
    .map((t) => (t.length > 3 && t.endsWith('ies') ? t.slice(0, -3) + 'y' : t.length > 3 && t.endsWith('xes') ? t.slice(0, -2) : t.length > 2 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t))
}

const meaningful = (tokens: string[]) => tokens.filter((t) => !STOP.has(t))

export interface Scored {
  entry: AssistantCatalogEntry
  score: number
}

/** Ranks catalog entries for the text. Title words count 3, example words 2, description words 1. */
export function rank(text: string, catalog: AssistantCatalogEntry[], hasName: boolean): Scored[] {
  const q = meaningful(normalize(text))
  const phrase = ` ${normalize(text).join(' ')} `
  return catalog
    .filter((e) => e.available)
    .map((entry) => {
      const title = new Set(normalize(entry.title))
      const examples = new Set(entry.examples.flatMap(normalize))
      const desc = new Set(normalize(entry.description))
      let score = q.reduce((sum, t) => sum + (title.has(t) ? 3 : examples.has(t) ? 2 : desc.has(t) ? 1 : 0), 0)
      if (entry.examples.some((ex) => phrase.includes(` ${normalize(ex).join(' ')} `))) score += 3
      // Leftover words (a title, a name) point at intents that take a record id.
      if (hasName && entry.params.some((p) => p.type.endsWith('_ID'))) score += 2
      return { entry, score }
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
}

/** Words that are not part of any intent's wording, in their original spelling: usually a record's title. */
export function leftoverText(text: string, catalog: AssistantCatalogEntry[]): string {
  const vocab = new Set(catalog.flatMap((e) => [...normalize(e.title), ...e.examples.flatMap(normalize), ...normalize(e.description)]))
  return text
    .split(/[^\p{L}\p{N}'-]+/u)
    .filter((w) => {
      const n = normalize(w)
      return n.length > 0 && n.every((t) => !STOP.has(t) && !vocab.has(t) && !/^\d+$/.test(t))
    })
    .join(' ')
    .trim()
}

/* ---------- resolving params ---------- */

/** A record found by its title or name (mock mode, or a list the panel already has). */
export interface FoundRecord {
  id: string
  name: string
}

export interface LocalDeps {
  catalog: AssistantCatalogEntry[]
  /** Where the user is (from contextFor in intents.ts). */
  context: { intent: string | null; params: AssistantParams }
  /**
   * Find records by the leftover words of the message, one function per *_ID param type. Mock mode only; without
   * one, navigation-only mode opens the list page from ID_FALLBACK instead.
   */
  lookups?: Partial<Record<AssistantParamType, (text: string) => FoundRecord[]>>
  /** "2026-Q4" */
  currentQuarter: string
}

/** For each *_ID param type: the list intent to open when the record cannot be resolved, and its search param. */
export const ID_FALLBACK: Partial<Record<AssistantParamType, { intent: string; searchParam?: string; noun: string }>> = {
  NOTE_ID: { intent: 'notes.list', searchParam: 'query', noun: 'note' },
}

/** Words that pick an ENUM value. Values not listed here match their own name ("team", "audit"). */
const ENUM_WORDS: Record<string, string[]> = {
  team: ['team', 'user', 'role'], audit: ['audit', 'log'], ai: ['ai', 'openai', 'key'], workspace: ['workspace', 'company'],
  DARK: ['dark'], LIGHT: ['light'], SYSTEM: ['system', 'auto'],
}

function enumValue(values: string[], text: string): string | undefined {
  const phrase = ` ${normalize(text).join(' ')} `
  return values.find((v) => (ENUM_WORDS[v] ?? [v.toLowerCase().replace(/-/g, ' ')]).some((w) => phrase.includes(` ${normalize(w).join(' ')} `)))
}

const empty = (reply: string, extra: Partial<AssistantChatResponse> = {}): AssistantChatResponse => ({ reply, actions: [], steps: [], suggestions: [], denied: null, ...extra })

function followUps(entry: AssistantCatalogEntry, byId: Map<string, AssistantCatalogEntry>, params: AssistantParams): AssistantSuggestion[] {
  return entry.followUps
    .map((id) => byId.get(id))
    .filter((f): f is AssistantCatalogEntry => !!f && f.permitted && f.available && f.params.every((p) => !p.required || params[p.name] !== undefined))
    .slice(0, 4)
    .map((f) => ({ label: f.title, kind: 'INTENT', intent: f.id, params: Object.fromEntries(f.params.filter((p) => params[p.name] !== undefined).map((p) => [p.name, params[p.name]])) }))
}

export const HELP_SUGGESTIONS: AssistantSuggestion[] = [
  { label: 'Show my notes', kind: 'MESSAGE' },
  { label: 'Write a new note', kind: 'MESSAGE' },
  { label: 'Switch to dark mode', kind: 'MESSAGE' },
]

/** One assistant turn for the last user message. */
export function localTurn(text: string, deps: LocalDeps): AssistantChatResponse {
  const byId = new Map(deps.catalog.map((e) => [e.id, e]))
  const name = leftoverText(text, deps.catalog)
  const ranked = rank(text, deps.catalog, name.length > 0)
  if (!ranked.length || ranked[0].score < 3) {
    return empty("I'm not sure where that is. Try naming a page or a task, for example \"show my notes\" or \"write a new note\".", { suggestions: HELP_SUGGESTIONS })
  }
  let entry = ranked[0].entry
  if (!entry.permitted) return empty('', { denied: { intent: entry.id, title: entry.title, reason: entry.deniedReason ?? "You don't have access to that." } })

  if (entry.id === 'help.capabilities') {
    return empty(
      'I take you to the right page and explain the steps. I never change data myself. For example, ask me to:\n1. Show my notes\n2. Write a new note\n3. Open a note by its title\n4. Switch to dark mode',
      { suggestions: HELP_SUGGESTIONS },
    )
  }

  const params: AssistantParams = {}
  let note = ''
  const fallback = (id: string, p: AssistantParams, why: string) => {
    const f = byId.get(id)
    if (!f || !f.permitted || !f.available) return false
    entry = f
    Object.keys(params).forEach((k) => delete params[k])
    Object.assign(params, p)
    note = why
    return true
  }

  for (const def of entry.params) {
    if (params[def.name] !== undefined) continue
    const ctx = deps.context.params[def.name]
    if (def.type.endsWith('_ID')) {
      // The record on screen, unless the message names another one.
      if (ctx !== undefined && !name) { params[def.name] = ctx; continue }
      const find = deps.lookups?.[def.type]
      const fb = ID_FALLBACK[def.type]
      if (name && find) {
        const hits = find(name)
        if (hits.length === 1) { params[def.name] = hits[0].id; continue }
        if (hits.length > 1) return empty(`I found ${hits.length} matching "${name}". Which one did you mean?`, { suggestions: hits.slice(0, 4).map((h) => ({ label: `${text.replace(name, h.name)}`.slice(0, 60), kind: 'MESSAGE' })) })
        if (fb) return empty(`I couldn't find a ${fb.noun} matching "${name}".`, { suggestions: [{ label: `Show ${fb.noun}s`, kind: 'INTENT', intent: fb.intent, params: {} }] })
      }
      if (!def.required) continue
      // No way to look the record up: open the closest list instead.
      if (fb && fallback(fb.intent, name && fb.searchParam ? { [fb.searchParam]: name } : {}, name ? `Here is the list, filtered by "${name}".` : 'Here is the list. Pick the one you want.')) break
      return empty(`I need to know which ${fb?.noun ?? 'record'} you mean.`)
    }
    if (def.type === 'YEAR') {
      const y = text.match(/\b(20\d\d)\b/)?.[1]
      if (y) params[def.name] = y
      continue
    }
    if (def.type === 'QUARTER') {
      const q = text.match(/\bq\s?([1-4])\b/i)?.[1]
      const y = text.match(/\b(20\d\d)\b/)?.[1] ?? deps.currentQuarter.slice(0, 4)
      params[def.name] = q ? `${y}-Q${q}` : deps.currentQuarter
      continue
    }
    if (def.type === 'ENUM' && def.values) {
      const v = enumValue(def.values, text) ?? (ctx !== undefined && def.values.includes(String(ctx)) ? String(ctx) : undefined)
      if (v) params[def.name] = v
      else if (def.required && entry.id !== 'ui.theme.set') return empty(`Which one: ${def.values.join(', ')}?`)
      continue
    }
    if (def.type === 'TEXT' && name) params[def.name] = name
  }

  if (entry.id === 'ui.theme.set') {
    const mode = (params.mode as string | undefined) ?? 'DARK'
    return empty(`Switched to ${mode.toLowerCase()} mode.`, { actions: [{ type: 'SET_THEME', mode: mode as 'LIGHT' | 'DARK' | 'SYSTEM' }] })
  }

  return {
    reply: note || `Taking you there: ${entry.title}.`,
    actions: [{ type: 'NAVIGATE', intent: entry.id, params }, ...(entry.highlights?.length ? [{ type: 'HIGHLIGHT' as const, targets: entry.highlights }] : [])],
    steps: entry.guide ?? [],
    suggestions: followUps(entry, byId, params),
    denied: null,
  }
}
