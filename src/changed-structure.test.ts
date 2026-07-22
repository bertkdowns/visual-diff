import { describe, expect, it } from 'vitest'
import type { ChangedFile } from './model.ts'
import { buildChangedStructure, buildChangedStructureTree, folderExpansionChain, folderIdsInSubtree } from './changed-structure.ts'

const files: ChangedFile[] = [
  { id: 'README.md', status: 'modified', oldPath: 'README.md', newPath: 'README.md', supported: false, linesAdded: 2, linesDeleted: 1 },
  { id: 'src/app.ts', status: 'modified', oldPath: 'src/app.ts', newPath: 'src/app.ts', supported: true, linesAdded: 3, linesDeleted: 1 },
  { id: 'src/lib/parser.py', status: 'added', oldPath: null, newPath: 'src/lib/parser.py', supported: true, linesAdded: 5, linesDeleted: 0 },
]

describe('buildChangedStructure', () => {
  it('contains only changed files and their ancestor folders', () => {
    const structure = buildChangedStructure(files, new Set(['folder:']))

    expect(structure.map((node) => [node.kind, node.path])).toEqual([
      ['folder', ''],
      ['folder', 'src'],
      ['file', 'README.md'],
    ])
    expect(structure.find((node) => node.path === 'src')).toMatchObject({ changedFileCount: 2, linesAdded: 8, linesDeleted: 1, collapsed: true })
    expect(structure[0]).toMatchObject({ changedFileCount: 3, linesAdded: 10, linesDeleted: 2 })
  })

  it('reveals direct children when a folder is expanded', () => {
    const structure = buildChangedStructure(files, new Set(['folder:', 'folder:src']))

    expect(structure.map((node) => node.path)).toEqual(['', 'src', 'src/lib', 'src/app.ts', 'README.md'])
    expect(structure.some((node) => node.path === 'src/lib/parser.py')).toBe(false)
    expect(structure.find((node) => node.path === 'src/app.ts')).toMatchObject({ kind: 'file', fileId: 'src/app.ts', status: 'modified', linesAdded: 3, linesDeleted: 1 })
  })

  it('returns every nested folder id for recursive context-menu actions', () => {
    expect(folderIdsInSubtree(files, 'src')).toEqual(['folder:src', 'folder:src/lib'])
    expect(folderIdsInSubtree(files, '')).toEqual(['folder:', 'folder:src', 'folder:src/lib'])
  })

  it('continues expansion through folders with exactly one changed child', () => {
    const chainFiles: ChangedFile[] = [
      { id: 'src/lib/deep/example.ts', status: 'modified', oldPath: 'src/lib/deep/example.ts', newPath: 'src/lib/deep/example.ts', supported: true },
    ]

    expect(folderExpansionChain(chainFiles, 'src')).toEqual(['folder:src', 'folder:src/lib', 'folder:src/lib/deep'])
    expect(folderExpansionChain(files, 'src')).toEqual(['folder:src'])
  })

  it('builds a nested tree from the same repository information', () => {
    const tree = buildChangedStructureTree(files)

    expect(tree[0]).toMatchObject({
      id: 'folder:', changedFileCount: 3, linesAdded: 10, linesDeleted: 2,
      children: [
        { id: 'folder:src', children: [{ id: 'folder:src/lib', children: [{ id: 'file:src/lib/parser.py' }] }, { id: 'file:src/app.ts' }] },
        { id: 'file:README.md' },
      ],
    })
  })
})
