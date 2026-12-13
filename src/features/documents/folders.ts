import type { Folder } from '../../api/types'

export interface FolderNode extends Folder {
  children: FolderNode[]
  internal: boolean
}

/**
 * The client's folders as a tree: Permanent pinned first, year folders newest first, then the rest by name.
 * `internal` is the effective visibility (an INTERNAL folder makes everything under it internal).
 */
export function buildTree(folders: Folder[]): FolderNode[] {
  const byId = new Map<string, FolderNode>(folders.map((f) => [f.id, { ...f, children: [], internal: false }]))
  const roots: FolderNode[] = []
  for (const n of byId.values()) {
    const parent = n.parentId ? byId.get(n.parentId) : undefined
    if (parent) parent.children.push(n)
    else roots.push(n)
  }
  const order = (a: FolderNode, b: FolderNode) => {
    const rank = (f: FolderNode) => (f.kind === 'PERMANENT' ? 0 : f.kind === 'YEAR' && !f.parentId ? 1 : 2)
    if (rank(a) !== rank(b)) return rank(a) - rank(b)
    if (rank(a) === 1) return (b.year ?? 0) - (a.year ?? 0)
    return a.name.localeCompare(b.name)
  }
  const walk = (list: FolderNode[], internal: boolean) => {
    list.sort(order)
    for (const n of list) {
      n.internal = internal || n.visibility === 'INTERNAL'
      walk(n.children, n.internal)
    }
  }
  walk(roots, false)
  return roots
}

/** "1.2 MB" */
export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let v = n / 1024
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v >= 10 ? Math.round(v) : v.toFixed(1)} ${units[i]}`
}

/** Names in a batch that already exist in the folder (case-insensitive), for a warning before upload. */
export function sameNameWarnings(files: { name: string }[], existing: { name: string }[]): string[] {
  const have = new Set(existing.map((d) => d.name.toLowerCase()))
  const seen = new Set<string>()
  const out: string[] = []
  for (const f of files) {
    const k = f.name.toLowerCase()
    if (have.has(k) || seen.has(k)) out.push(f.name)
    seen.add(k)
  }
  return out
}
