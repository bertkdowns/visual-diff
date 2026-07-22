import { describe, expect, it } from 'vitest'
import type { DeclarationNode } from './model.ts'
import { buildDeclarationTree, declarationExpansionChain, visibleDeclarations } from './declaration-visibility.ts'

function node(id: string, parentId: string | null): DeclarationNode {
  return {
    id, parentId, kind: 'function_declaration', label: id, startLine: 1, endLine: 1,
    change: 'unchanged', correspondenceId: null, relocated: false, emphasis: 'direct', collapsed: true, hunks: [],
  }
}

describe('declarationExpansionChain', () => {
  it('continues through single-child declarations and stops at a branch', () => {
    const nodes = [node('class', null), node('method', 'class'), node('callback', 'method'), node('left', 'callback'), node('right', 'callback')]

    expect(declarationExpansionChain(nodes, 'class')).toEqual(['class', 'method', 'callback'])
  })


  it('projects the same relevant declarations as flat and nested views', () => {
    const classNode = { ...node('class', null), change: 'removed' as const }
    const method = { ...node('method', 'class'), change: 'removed' as const }
    const unrelated = node('unrelated', null)
    const nodes = [classNode, method, unrelated]

    expect(visibleDeclarations(nodes, new Set()).map((item) => item.id)).toEqual(['class'])
    expect(visibleDeclarations(nodes, new Set(['class'])).map((item) => item.id)).toEqual(['class', 'method'])
    expect(buildDeclarationTree(nodes)).toMatchObject([{ id: 'class', children: [{ id: 'method' }] }])
  })
})
