import { describe, expect, it } from 'vitest'
import type { DeclarationNode } from './model.ts'
import { declarationExpansionChain } from './declaration-visibility.ts'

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
})
