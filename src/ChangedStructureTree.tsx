import { useEffect, useMemo, useRef } from 'react'
import { Tree, type NodeRendererProps, type TreeApi } from 'react-arborist'
import type { ChangedStructureNode, ChangedStructureTreeNode } from './changed-structure'
import type { FileStatus } from './model'
import { useTreeDimensions } from './use-tree-dimensions'

const statusColor: Record<FileStatus, string> = {
  added: '#41d69b',
  deleted: '#ff6b6b',
  modified: '#ffc857',
  renamed: '#b18cff',
}

export default function ChangedStructureTree({ data, expandedFolders, selectedId, onActivate, onContextMenu }: {
  data: ChangedStructureTreeNode[]
  expandedFolders: Set<string>
  selectedId: string | null
  onActivate: (item: ChangedStructureNode) => void
  onContextMenu: (item: ChangedStructureNode, bounds: DOMRect) => void
}) {
  const tree = useRef<TreeApi<ChangedStructureTreeNode> | undefined>(undefined)
  const syncing = useRef(new Set<string>())
  const dimensions = useTreeDimensions()
  const itemsById = useMemo(() => {
    const items = new Map<string, ChangedStructureTreeNode>()
    const collect = (nodes: ChangedStructureTreeNode[]) => nodes.forEach((node) => {
      items.set(node.id, node)
      collect(node.children)
    })
    collect(data)
    return items
  }, [data])
  const folderIds = [...itemsById.values()].filter((item) => item.kind === 'folder').map((item) => item.id)

  useEffect(() => {
    folderIds.forEach((id) => {
      const api = tree.current
      if (!api || api.isOpen(id) === expandedFolders.has(id)) return
      syncing.current.add(id)
      if (expandedFolders.has(id)) api.open(id)
      else api.close(id)
    })
  }, [expandedFolders, folderIds])

  function StructureRow({ node, style }: NodeRendererProps<ChangedStructureTreeNode>) {
    const item = node.data
    return <div
      className={`arborist-row structure-tree-row${item.fileId === selectedId ? ' selected' : ''}`}
      style={{ ...style, borderLeftColor: item.kind === 'folder' ? '#496579' : statusColor[item.status!] }}
      title={item.path || 'Repository changes'}
      onPointerDownCapture={(event) => {
        if (!(event.target as Element).closest('button.tree-disclosure')) onActivate(item)
      }}
      onClick={(event) => {
        event.stopPropagation()
        if (event.detail === 0) onActivate(item)
      }}
      onContextMenu={(event) => {
        event.preventDefault()
        onContextMenu(item, event.currentTarget.getBoundingClientRect())
      }}
    >
      {node.isLeaf ? <span className="tree-disclosure tree-leaf" aria-hidden="true">◇</span> : <button type="button" className="tree-disclosure" aria-label={`${node.isOpen ? 'Collapse' : 'Expand'} ${item.label}`} onPointerDownCapture={(event) => {
        event.stopPropagation()
        node.toggle()
      }} onClick={(event) => {
        event.stopPropagation()
        if (event.detail === 0) node.toggle()
      }}>{node.isOpen ? '▾' : '▸'}</button>}
      <div className="structure-label">
        <strong>{item.label}</strong>
        {item.kind === 'file' && <span className="structure-status">{item.status}</span>}
        <small className="structure-summary">
          {item.kind === 'folder' && <span>{item.changedFileCount} {item.changedFileCount === 1 ? 'file' : 'files'}</span>}
          <i>+{item.linesAdded}</i><em>-{item.linesDeleted}</em>
        </small>
      </div>
    </div>
  }

  return <div className="arborist-surface" ref={dimensions.ref}>
    <Tree
      ref={tree}
      data={data}
      childrenAccessor={(item) => item.children.length > 0 ? item.children : null}
      width={dimensions.width}
      height={dimensions.height}
      rowHeight={36}
      indent={18}
      initialOpenState={Object.fromEntries(folderIds.map((id) => [id, expandedFolders.has(id)]))}
      disableDrag
      disableDrop
      disableEdit
      disableSelect
      disableMultiSelection
      aria-label="Changed file and folder tree"
      onToggle={(id) => {
        if (syncing.current.delete(id)) return
        const item = itemsById.get(id)
        if (item) onActivate(item)
      }}
      onActivate={(node) => onActivate(node.data)}
    >
      {StructureRow}
    </Tree>
  </div>
}
