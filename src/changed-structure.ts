import type { ChangedFile, FileStatus } from './model.ts'

export type ChangedStructureNode = {
  id: string
  parentId: string | null
  kind: 'folder' | 'file'
  path: string
  label: string
  depth: number
  changedFileCount: number
  linesAdded: number
  linesDeleted: number
  collapsed: boolean
  fileId: string | null
  status: FileStatus | null
}

export type ChangedStructureTreeNode = ChangedStructureNode & { children: ChangedStructureTreeNode[] }

type MutableNode = ChangedStructureNode & { children: string[] }

function folderChildren(files: ChangedFile[]) {
  const children = new Map<string, Set<string>>([['folder:', new Set()]])
  for (const file of files) {
    const path = file.newPath ?? file.oldPath
    if (!path) continue
    const parts = path.split('/')
    let parentId = 'folder:'
    for (let index = 1; index < parts.length; index++) {
      const id = `folder:${parts.slice(0, index).join('/')}`
      if (!children.has(id)) children.set(id, new Set())
      children.get(parentId)!.add(id)
      parentId = id
    }
    children.get(parentId)!.add(`file:${file.id}`)
  }
  return children
}

export function folderExpansionChain(files: ChangedFile[], folderPath: string) {
  const children = folderChildren(files)
  const chain: string[] = []
  let id = `folder:${folderPath}`
  while (children.has(id)) {
    chain.push(id)
    const directChildren = [...children.get(id)!]
    if (directChildren.length !== 1 || !directChildren[0].startsWith('folder:')) break
    id = directChildren[0]
  }
  return chain
}

export function folderIdsInSubtree(files: ChangedFile[], folderPath: string) {
  const folders = new Set<string>([folderPath])
  for (const file of files) {
    const path = file.newPath ?? file.oldPath
    if (!path || (folderPath && path !== folderPath && !path.startsWith(`${folderPath}/`))) continue
    const parts = path.split('/').slice(0, -1)
    for (let index = 1; index <= parts.length; index++) {
      const path = parts.slice(0, index).join('/')
      if (!folderPath || path === folderPath || path.startsWith(`${folderPath}/`)) folders.add(path)
    }
  }
  return [...folders]
    .sort((left, right) => left.split('/').length - right.split('/').length || left.localeCompare(right))
    .map((path) => `folder:${path}`)
}

export function buildChangedStructure(files: ChangedFile[], expandedFolders: Set<string>): ChangedStructureNode[] {
  const nodes = new Map<string, MutableNode>()
  nodes.set('folder:', {
    id: 'folder:', parentId: null, kind: 'folder', path: '', label: 'Changed files', depth: 0,
    changedFileCount: 0, linesAdded: 0, linesDeleted: 0, collapsed: false, fileId: null, status: null, children: [],
  })

  for (const file of files) {
    const path = file.newPath ?? file.oldPath
    if (!path) continue
    const parts = path.split('/')
    let parentId = 'folder:'
    let folderPath = ''
    nodes.get(parentId)!.changedFileCount++
    nodes.get(parentId)!.linesAdded += file.linesAdded ?? 0
    nodes.get(parentId)!.linesDeleted += file.linesDeleted ?? 0

    for (const part of parts.slice(0, -1)) {
      folderPath = folderPath ? `${folderPath}/${part}` : part
      const id = `folder:${folderPath}`
      if (!nodes.has(id)) {
        nodes.set(id, {
          id, parentId, kind: 'folder', path: folderPath, label: part, depth: folderPath.split('/').length,
          changedFileCount: 0, linesAdded: 0, linesDeleted: 0, collapsed: false, fileId: null, status: null, children: [],
        })
        nodes.get(parentId)!.children.push(id)
      }
      nodes.get(id)!.changedFileCount++
      nodes.get(id)!.linesAdded += file.linesAdded ?? 0
      nodes.get(id)!.linesDeleted += file.linesDeleted ?? 0
      parentId = id
    }

    const id = `file:${file.id}`
    nodes.set(id, {
      id, parentId, kind: 'file', path, label: parts.at(-1)!, depth: parts.length,
      changedFileCount: 1, linesAdded: file.linesAdded ?? 0, linesDeleted: file.linesDeleted ?? 0,
      collapsed: false, fileId: file.id, status: file.status, children: [],
    })
    nodes.get(parentId)!.children.push(id)
  }

  for (const node of nodes.values()) {
    node.children.sort((leftId, rightId) => {
      const left = nodes.get(leftId)!
      const right = nodes.get(rightId)!
      return Number(left.kind === 'file') - Number(right.kind === 'file') || left.label.localeCompare(right.label)
    })
    node.collapsed = node.kind === 'folder' && node.children.length > 0 && !expandedFolders.has(node.id)
  }

  const visible: ChangedStructureNode[] = []
  function visit(id: string) {
    const { children, ...node } = nodes.get(id)!
    visible.push(node)
    if (!node.collapsed) children.forEach(visit)
  }
  visit('folder:')
  return visible
}

export function buildChangedStructureTree(files: ChangedFile[]) {
  const flat = buildChangedStructure(files, new Set(folderIdsInSubtree(files, '')))
  const byId = new Map<string, ChangedStructureTreeNode>()
  flat.forEach((node) => byId.set(node.id, { ...node, children: [] }))
  const roots: ChangedStructureTreeNode[] = []
  flat.forEach((node) => {
    const item = byId.get(node.id)!
    const parent = node.parentId ? byId.get(node.parentId) : null
    if (parent) parent.children.push(item)
    else roots.push(item)
  })
  return roots
}
