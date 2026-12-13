import type { FolderTemplateNode } from '../../api/types'

export type Path = number[]

export const at = (tree: FolderTemplateNode[], path: Path): FolderTemplateNode => path.slice(1).reduce((n, i) => n.children[i], tree[path[0]])
const clone = (t: FolderTemplateNode[]) => structuredClone(t)
export const siblingsOf = (tree: FolderTemplateNode[], path: Path) => (path.length === 1 ? tree : at(tree, path.slice(0, -1)).children)

/** Pure tree edits, exported for tests. */
export const treeOps = {
  add(tree: FolderTemplateNode[], parent: Path | null, name: string): FolderTemplateNode[] {
    const t = clone(tree)
    const node: FolderTemplateNode = { name, visibility: 'CLIENT', children: [] }
    if (!parent) t.push(node)
    else {
      const p = at(t, parent)
      p.children.push({ ...node, visibility: p.visibility })
    }
    return t
  },
  remove(tree: FolderTemplateNode[], path: Path) {
    const t = clone(tree)
    siblingsOf(t, path).splice(path[path.length - 1], 1)
    return t
  },
  move(tree: FolderTemplateNode[], path: Path, by: -1 | 1) {
    const t = clone(tree)
    const s = siblingsOf(t, path)
    const i = path[path.length - 1]
    const j = i + by
    if (j < 0 || j >= s.length) return tree
    ;[s[i], s[j]] = [s[j], s[i]]
    return t
  },
  set(tree: FolderTemplateNode[], path: Path, patch: Partial<FolderTemplateNode>) {
    const t = clone(tree)
    Object.assign(at(t, path), patch)
    return t
  },
}

