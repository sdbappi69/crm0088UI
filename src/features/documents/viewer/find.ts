/** Find helpers shared by the text, CSV and spreadsheet viewers. Case-insensitive, plain text (no regex). */

export interface CellMatch {
  row: number
  col: number
}

const norm = (s: string) => s.toLocaleLowerCase()

/** Every cell that contains the term, in reading order (row by row, left to right). */
export function findInRows(rows: readonly (readonly unknown[])[], term: string): CellMatch[] {
  const t = norm(term.trim())
  if (!t) return []
  const out: CellMatch[] = []
  rows.forEach((r, row) => r.forEach((c, col) => {
    if (c != null && norm(String(c)).includes(t)) out.push({ row, col })
  }))
  return out
}

/** Start offsets of every match in a string, without overlaps. */
export function findInText(text: string, term: string): number[] {
  const t = norm(term)
  if (!t.trim()) return []
  const s = norm(text)
  const out: number[] = []
  for (let i = s.indexOf(t); i !== -1; i = s.indexOf(t, i + t.length)) out.push(i)
  return out
}

/** Split text into plain and matched parts for highlighting. */
export function splitMatches(text: string, term: string): { text: string; hit: boolean }[] {
  const hits = findInText(text, term)
  if (!hits.length) return [{ text, hit: false }]
  const parts: { text: string; hit: boolean }[] = []
  let at = 0
  for (const h of hits) {
    if (h > at) parts.push({ text: text.slice(at, h), hit: false })
    parts.push({ text: text.slice(h, h + term.length), hit: true })
    at = h + term.length
  }
  if (at < text.length) parts.push({ text: text.slice(at), hit: false })
  return parts
}

/** Next or previous index in a cyclic list of n matches. */
export const step = (current: number, n: number, dir: 1 | -1) => (n === 0 ? -1 : (current + dir + n) % n)

/** Wrap every match under root in <mark class="p-find-hit"> and return the marks in document order. */
export function highlightDom(root: HTMLElement, term: string): HTMLElement[] {
  for (const m of Array.from(root.querySelectorAll('mark.p-find-hit'))) {
    m.replaceWith(document.createTextNode(m.textContent ?? ''))
  }
  root.normalize()
  const t = term.trim()
  if (!t) return []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text)
  const marks: HTMLElement[] = []
  for (const node of nodes) {
    const parts = splitMatches(node.data, t)
    if (parts.length === 1 && !parts[0].hit) continue
    const frag = document.createDocumentFragment()
    for (const p of parts) {
      if (p.hit) {
        const m = document.createElement('mark')
        m.className = 'p-find-hit'
        m.textContent = p.text
        marks.push(m)
        frag.appendChild(m)
      } else frag.appendChild(document.createTextNode(p.text))
    }
    node.replaceWith(frag)
  }
  return marks
}
