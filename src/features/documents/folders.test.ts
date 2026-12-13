import { describe, expect, it } from 'vitest'
import { buildTree, formatBytes, sameNameWarnings } from './folders'
import type { Folder } from '../../api/types'

const folder = (p: Partial<Folder> & Pick<Folder, 'id' | 'name'>): Folder =>
  ({ clientId: 'c1', parentId: null, kind: 'CUSTOM', year: null, visibility: 'CLIENT', allowedRoleIds: [], path: p.name, ...p }) as Folder

describe('folder tree (R4.1)', () => {
  const tree = buildTree([
    folder({ id: 'y24', name: '2024', kind: 'YEAR', year: 2024 }),
    folder({ id: 'misc', name: 'Misc' }),
    folder({ id: 'perm', name: 'Permanent', kind: 'PERMANENT' }),
    folder({ id: 'y26', name: '2026', kind: 'YEAR', year: 2026 }),
    folder({ id: 'y25', name: '2025', kind: 'YEAR', year: 2025 }),
    folder({ id: 'work', name: 'Workpapers', parentId: 'y26', visibility: 'INTERNAL' }),
    folder({ id: 'wsub', name: 'Drafts', parentId: 'work' }),
    folder({ id: 'src', name: 'Source documents', parentId: 'y26' }),
  ])
  it('pins Permanent first, then years newest first, then other folders', () => {
    expect(tree.map((n) => n.id)).toEqual(['perm', 'y26', 'y25', 'y24', 'misc'])
  })
  it('marks everything inside an internal folder as internal', () => {
    const y26 = tree[1]
    const work = y26.children.find((n) => n.id === 'work')!
    expect(work.internal).toBe(true)
    expect(work.children[0].internal).toBe(true)
    expect(y26.children.find((n) => n.id === 'src')!.internal).toBe(false)
  })
})

describe('upload duplicate warnings (R3.4)', () => {
  it('warns about names already in the folder and repeated in the same batch, ignoring case', () => {
    const w = sameNameWarnings([{ name: 'W2.pdf' }, { name: 'new.pdf' }, { name: 'NEW.PDF' }], [{ name: 'w2.PDF' }])
    expect(w).toEqual(['W2.pdf', 'NEW.PDF'])
  })
  it('is empty when every name is new', () => {
    expect(sameNameWarnings([{ name: 'a.pdf' }], [{ name: 'b.pdf' }])).toEqual([])
  })
})

describe('formatBytes', () => {
  it('uses readable units', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toMatch(/^2(\.0)? KB$/)
  })
})
