import { lazy, memo, Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Background, Controls, ReactFlow, type Edge, type Node, type NodeMouseHandler, type ReactFlowInstance } from '@xyflow/react'
import { buildChangedStructure, buildChangedStructureTree, folderExpansionChain, folderIdsInSubtree, type ChangedStructureNode } from './changed-structure'
import type { ChangedFile, FileStatus } from './model'

const ChangedStructureTree = lazy(() => import('./ChangedStructureTree'))

type StructureFlowNode = Node<{ structure: ChangedStructureNode; label: React.ReactNode }>

const statusColor: Record<FileStatus, string> = {
  added: '#41d69b',
  deleted: '#ff6b6b',
  modified: '#ffc857',
  renamed: '#b18cff',
}

function ChangedStructureGraphComponent({ files, selectedId, sidebarWidth, viewMode, onSelectFile }: {
  files: ChangedFile[]
  selectedId: string | null
  sidebarWidth: number
  viewMode: 'flow' | 'tree'
  onSelectFile: (id: string) => void
}) {
  const [expandedFolders, setExpandedFolders] = useState(() => new Set(['folder:']))
  const [contextMenu, setContextMenu] = useState<{ node: ChangedStructureNode; x: number; y: number } | null>(null)
  const [flow, setFlow] = useState<ReactFlowInstance<StructureFlowNode> | null>(null)
  const previousWidth = useRef(sidebarWidth)

  useLayoutEffect(() => {
    const widthDelta = sidebarWidth - previousWidth.current
    previousWidth.current = sidebarWidth
    if (!flow || widthDelta === 0 || window.innerWidth <= 800) return
    const viewport = flow.getViewport()
    void flow.setViewport({ ...viewport, x: viewport.x + widthDelta / 2 })
  }, [flow, sidebarWidth])
  const structure = useMemo(() => buildChangedStructure(files, expandedFolders), [files, expandedFolders])
  const structureTree = useMemo(() => buildChangedStructureTree(files), [files])
  const nodes: StructureFlowNode[] = structure.map((item, index) => ({
    id: item.id,
    position: { x: 20 + item.depth * 246, y: 14 + index * 52 },
    data: {
      structure: item,
      label: item.kind === 'folder'
        ? <div className="structure-label" title={item.path || 'Repository changes'}><b>{item.collapsed ? '▸' : '▾'}</b><strong>{item.label}</strong><small className="structure-summary"><span>{item.changedFileCount} {item.changedFileCount === 1 ? 'file' : 'files'}</span><i>+{item.linesAdded}</i><em>-{item.linesDeleted}</em></small></div>
        : <div className="structure-label" title={item.path}><b>◇</b><strong>{item.label}</strong><small className="structure-summary"><span>{item.status}</span><i>+{item.linesAdded}</i><em>-{item.linesDeleted}</em></small></div>,
    },
    style: {
      borderColor: item.kind === 'folder' ? '#496579' : statusColor[item.status!],
      background: item.fileId === selectedId ? '#173246' : '#101d27',
      boxShadow: item.fileId === selectedId ? '0 0 0 2px #73b7df' : undefined,
    },
  }))
  const visibleIds = new Set(nodes.map((node) => node.id))
  const edges: Edge[] = structure.flatMap((item) => item.parentId && visibleIds.has(item.parentId)
    ? [{ id: `${item.parentId}>${item.id}`, source: item.parentId, target: item.id }]
    : [])

  function activate(item: ChangedStructureNode) {
    setContextMenu(null)
    if (item.kind === 'file' && item.fileId) {
      onSelectFile(item.fileId)
      return
    }
    setExpandedFolders((current) => {
      const next = new Set(current)
      if (next.has(item.id)) folderIdsInSubtree(files, item.path).forEach((id) => next.delete(id))
      else folderExpansionChain(files, item.path).forEach((id) => next.add(id))
      return next
    })
  }

  const handleNodeClick: NodeMouseHandler<StructureFlowNode> = (_event, node) => activate(node.data.structure)

  function openContextMenu(item: ChangedStructureNode, bounds: DOMRect) {
    if (item.kind !== 'folder') return
    setContextMenu({
      node: item,
      x: Math.max(8, Math.min(bounds.right + 4, window.innerWidth - 178)),
      y: Math.max(8, Math.min(bounds.top, window.innerHeight - 108)),
    })
  }

  const handleContextMenu: NodeMouseHandler<StructureFlowNode> = (event, node) => {
    event.preventDefault()
    openContextMenu(node.data.structure, event.currentTarget.getBoundingClientRect())
  }

  function updateSubtree(expand: boolean) {
    if (!contextMenu) return
    const ids = folderIdsInSubtree(files, contextMenu.node.path)
    setExpandedFolders((current) => {
      const next = new Set(current)
      ids.forEach((id) => expand ? next.add(id) : next.delete(id))
      return next
    })
    setContextMenu(null)
  }

  return (
    <section className="structure-graph" aria-label="Changed file and folder graph">
      {viewMode === 'flow' ? <ReactFlow
        nodes={nodes}
        edges={edges}
        onInit={setFlow}
        onNodeClick={handleNodeClick}
        onNodeContextMenu={handleContextMenu}
        onPaneClick={() => setContextMenu(null)}
        nodesDraggable={false}
        nodesConnectable={false}
        minZoom={0.35}
        maxZoom={1.5}
        fitView
      >
        <Background color="#263846" gap={24} size={1} />
        <Controls showInteractive={false} />
      </ReactFlow> : <Suspense fallback={<div className="tree-loading">Loading tree view…</div>}><ChangedStructureTree data={structureTree} expandedFolders={expandedFolders} selectedId={selectedId} onActivate={activate} onContextMenu={openContextMenu} /></Suspense>}
      {contextMenu && <div className="structure-context-menu" role="menu" style={{ left: contextMenu.x, top: contextMenu.y }}>
        <div>{contextMenu.node.path || 'Changed files'}</div>
        <button type="button" role="menuitem" onClick={() => updateSubtree(true)}>Expand all</button>
        <button type="button" role="menuitem" onClick={() => updateSubtree(false)}>Collapse all</button>
      </div>}
    </section>
  )
}

export const ChangedStructureGraph = memo(ChangedStructureGraphComponent)
