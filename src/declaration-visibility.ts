import type { DeclarationNode } from './model'

export type DeclarationViewNode = {
  id: string
  declaration: DeclarationNode
  depth: number
  children: DeclarationViewNode[]
}

export function relevantDeclarations(nodes: DeclarationNode[]) {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const relevant = new Set<string>()
  for (const node of nodes) {
    if (node.kind !== 'file' && node.change === 'unchanged' && !node.relocated) continue
    let current: DeclarationNode | undefined = node
    while (current) {
      relevant.add(current.id)
      current = current.parentId ? byId.get(current.parentId) : undefined
    }
  }
  return nodes.filter((node) => relevant.has(node.id))
}

export function visibleDeclarations(nodes: DeclarationNode[], expanded: Set<string>) {
  const relevant = relevantDeclarations(nodes)
  const byId = new Map(nodes.map((node) => [node.id, node]))
  return relevant.filter((node) => {
    let parentId = node.parentId
    while (parentId) {
      const parent = byId.get(parentId)
      if (parent?.collapsed && !expanded.has(parent.id)) return false
      parentId = parent?.parentId ?? null
    }
    return true
  })
}

export function buildDeclarationTree(nodes: DeclarationNode[]) {
  const relevant = relevantDeclarations(nodes)
  const byId = new Map<string, DeclarationViewNode>()
  relevant.forEach((declaration) => byId.set(declaration.id, { id: declaration.id, declaration, depth: 0, children: [] }))
  const roots: DeclarationViewNode[] = []
  relevant.forEach((declaration) => {
    const item = byId.get(declaration.id)!
    const parent = declaration.parentId ? byId.get(declaration.parentId) : null
    if (!parent) roots.push(item)
    else {
      item.depth = parent.depth + 1
      parent.children.push(item)
    }
  })
  return roots
}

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
