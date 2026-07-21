import type { DeclarationNode } from './model'

export function declarationExpansionChain(nodes: DeclarationNode[], id: string) {
  const chain: string[] = []
  let current = id
  while (true) {
    chain.push(current)
    const children = nodes.filter((node) => node.parentId === current)
    if (children.length !== 1) return chain
    current = children[0].id
  }
}

export function declarationIdsInSubtree(nodes: DeclarationNode[], id: string) {
  const ids: string[] = []
  const pending = [id]
  while (pending.length > 0) {
    const current = pending.pop()!
    ids.push(current)
    nodes.forEach((node) => {
      if (node.parentId === current) pending.push(node.id)
    })
  }
  return ids
}
