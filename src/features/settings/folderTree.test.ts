import { describe, expect, it } from 'vitest'
import { treeOps } from './folderTree'
import type { FolderTemplateNode } from '../../api/types'

const tree: FolderTemplateNode[] = [
  { name: 'Permanent', visibility: 'CLIENT', children: [] },
  { name: '{year}', visibility: 'CLIENT', children: [{ name: 'Workpapers', visibility: 'INTERNAL', children: [] }] },
]

describe('folder template tree editor (R4.1)', () => {
  it('adds children that inherit internal visibility', () => {
    const t = treeOps.add(tree, [1, 0], 'Drafts')
    expect(t[1].children[0].children[0]).toEqual({ name: 'Drafts', visibility: 'INTERNAL', children: [] })
    expect(tree[1].children[0].children).toEqual([])
  })

  it('moves, renames and removes', () => {
    expect(treeOps.move(tree, [1], -1).map((n) => n.name)).toEqual(['{year}', 'Permanent'])
    expect(treeOps.move(tree, [0], -1)).toBe(tree)
    expect(treeOps.set(tree, [0], { name: 'Permanent files' })[0].name).toBe('Permanent files')
    expect(treeOps.remove(tree, [1, 0])[1].children).toEqual([])
  })
})
