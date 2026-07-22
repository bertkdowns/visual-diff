import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import {
  Background,
  Controls,
  ReactFlow,
  type Edge,
  type Node,
  type NodeMouseHandler,
  type Viewport,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './App.css'
import { ChangedStructureGraph } from './ChangedStructureGraph'
import { SourceDiffDialog } from './SourceDiffDialog'
import { LazyGitDiffViewer } from './LazyGitDiffViewer'
import { declarationExpansionChain, declarationIdsInSubtree, visibleDeclarations } from './declaration-visibility'
import type { ChangeKind, DeclarationNode, FileComparison, RevisionComparison, SyntaxSnapshot } from './model'

const changeColor: Record<ChangeKind, string> = {
  added: '#41d69b',
  removed: '#ff6b6b',
  unchanged: '#71879a',
}
const changeSymbol: Record<ChangeKind, string> = { added: '+', removed: '-', unchanged: '=' }
const DeclarationTree = lazy(() => import('./DeclarationTree'))

type PositionedNode = Node<{ label: React.ReactNode; declaration: DeclarationNode }>

function paneGraph(snapshot: SyntaxSnapshot, expanded: Set<string>) {
  const byId = new Map(snapshot.nodes.map((node) => [node.id, node]))
  const visible = visibleDeclarations(snapshot.nodes, expanded)
  const nodes: PositionedNode[] = visible.map((declaration, index) => {
    let depth = 0
    let parentId = declaration.parentId
    while (parentId) {
      depth++
      parentId = byId.get(parentId)?.parentId ?? null
    }
    const muted = declaration.emphasis === 'context'
    return {
      id: declaration.id,
      position: { x: 22 + depth * 196, y: 20 + index * 76 },
      data: {
        declaration,
        label: (
          <div className="declaration-content">
            <div className="declaration-heading">
              <b aria-label={declaration.change}>{changeSymbol[declaration.change]}</b>
              <strong>{declaration.label}</strong>
              {declaration.relocated && <span className="relocated" aria-label="structurally relocated">↪</span>}
            </div>
            <span>{declaration.kind} · L{declaration.startLine}-{declaration.endLine}</span>
            {declaration.collapsed && <small>{expanded.has(declaration.id) ? 'click node to collapse' : 'click node to expand unchanged subtree'}</small>}
          </div>
        ),
      },
      style: {
        borderColor: changeColor[declaration.change],
        borderStyle: muted ? 'dashed' : 'solid',
        opacity: muted ? 0.62 : 1,
      },
    }
  })
  const visibleIds = new Set(visible.map((node) => node.id))
  const edges: Edge[] = visible.flatMap((node) => node.parentId && visibleIds.has(node.parentId)
    ? [{ id: `${node.parentId}>${node.id}`, source: node.parentId, target: node.id }]
    : [])
  return { nodes, edges }
}

function syncViewport(viewport: Viewport, sourceNodes: PositionedNode[], targetNodes: PositionedNode[]): Viewport {
  const targetById = new Map(targetNodes.map((node) => [node.id, node]))
  const graphTop = -viewport.y / viewport.zoom
  const anchor = [...sourceNodes]
    .filter((node) => node.data.declaration.correspondenceId && targetById.has(node.data.declaration.correspondenceId))
    .sort((left, right) => Math.abs(left.position.y - graphTop) - Math.abs(right.position.y - graphTop))[0]
  if (!anchor) return viewport
  const counterpart = targetById.get(anchor.data.declaration.correspondenceId!)
  if (!counterpart) return viewport
  return { ...viewport, y: viewport.y + (anchor.position.y - counterpart.position.y) * viewport.zoom }
}

function SnapshotPane({ title, snapshot, graph, viewport, viewMode, expanded, focused, onViewport, onFocus, onSelect, onInspect, onToggle }: {
  title: string
  snapshot: SyntaxSnapshot
  graph: ReturnType<typeof paneGraph>
  viewport: Viewport
  viewMode: 'flow' | 'tree'
  expanded: Set<string>
  focused: DeclarationNode | null
  onViewport: (viewport: Viewport) => void
  onFocus: (node: DeclarationNode | null) => void
  onSelect: (node: DeclarationNode) => void
  onInspect: (node: DeclarationNode) => void
  onToggle: (id: string, snapshot: SyntaxSnapshot) => void
}) {
  const handleEnter: NodeMouseHandler<PositionedNode> = (_event, node) => onFocus(node.data.declaration)
  const handleClick: NodeMouseHandler<PositionedNode> = (_event, node) => {
    const declaration = node.data.declaration
    if (declaration.change !== 'unchanged' && declaration.hunks.length > 0) onInspect(declaration)
    else onSelect(declaration)
    if (declaration.collapsed) onToggle(node.id, snapshot)
  }

  return (
    <section className="snapshot-pane" aria-label={`${title} syntax snapshot`}>
      <div className="snapshot-heading">
        <span>{title}</span><code>{snapshot.path ?? 'file absent'}</code>
        {snapshot.warning && <strong role="alert" title={snapshot.errors.map((error) => `L${error.startLine}-${error.endLine}`).join(', ')}>Parse warning</strong>}
      </div>
      {snapshot.absent ? <div className="empty-pane">File absent at this revision</div> : viewMode === 'tree' ? (
        <Suspense fallback={<div className="tree-loading">Loading tree view…</div>}><DeclarationTree title={title} snapshot={snapshot} expanded={expanded} focused={focused} onFocus={onFocus} onSelect={onSelect} onInspect={onInspect} onToggle={onToggle} /></Suspense>
      ) : (
        <ReactFlow
          nodes={graph.nodes}
          edges={graph.edges}
          viewport={viewport}
          onMove={(_event, next) => onViewport(next)}
          onNodeMouseEnter={handleEnter}
          onNodeMouseLeave={() => onFocus(null)}
          onNodeClick={handleClick}
          nodesDraggable={false}
          nodesConnectable={false}
          minZoom={0.25}
          maxZoom={1.5}
        >
          <Background color="#263846" gap={24} size={1} />
          <Controls showInteractive={false} />
        </ReactFlow>
      )}
    </section>
  )
}

function App() {
  const [summary, setSummary] = useState<RevisionComparison | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [comparison, setComparison] = useState<FileComparison | null>(null)
  const [sessionError, setSessionError] = useState<string | null>(null)
  const [comparisonError, setComparisonError] = useState<string | null>(null)
  const [baseViewport, setBaseViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 0.8 })
  const [targetViewport, setTargetViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 0.8 })
  const [focused, setFocused] = useState<DeclarationNode | null>(null)
  const [showAllLinks, setShowAllLinks] = useState(false)
  const [folderViewMode, setFolderViewMode] = useState<'flow' | 'tree'>('flow')
  const [fileViewMode, setFileViewMode] = useState<'flow' | 'tree'>('flow')
  const [workspaceMode, setWorkspaceMode] = useState<'structure' | 'diff'>('structure')
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [sidebarWidth, setSidebarWidth] = useState(250)
  const [inspectedDeclaration, setInspectedDeclaration] = useState<DeclarationNode | null>(null)
  const previousSidebarWidth = useRef(sidebarWidth)

  useLayoutEffect(() => {
    const widthDelta = sidebarWidth - previousSidebarWidth.current
    previousSidebarWidth.current = sidebarWidth
    if (widthDelta === 0 || window.innerWidth <= 800) return
    const viewportOffset = -widthDelta / 4
    setBaseViewport((viewport) => ({ ...viewport, x: viewport.x + viewportOffset }))
    setTargetViewport((viewport) => ({ ...viewport, x: viewport.x + viewportOffset }))
  }, [sidebarWidth])

  useEffect(() => {
    fetch('/api/session')
      .then((response) => response.json() as Promise<RevisionComparison>)
      .then((value) => {
        setSummary(value)
        setSelectedId(value.initialFileId ?? value.files.find((file) => file.supported)?.id ?? value.files[0]?.id ?? null)
      })
      .catch((reason) => setSessionError(String(reason)))
  }, [])

  useEffect(() => {
    if (!summary) return
    const previousTitle = document.title
    document.title = `${summary.baseLabel} → ${summary.targetLabel} | Syntax Diff`
    return () => { document.title = previousTitle }
  }, [summary])

  useEffect(() => {
    if (!selectedId) return
    const controller = new AbortController()
    setComparison(null)
    setComparisonError(null)
    setInspectedDeclaration(null)
    setFocused(null)
    setExpanded(new Set())
    setBaseViewport({ x: 0, y: 0, zoom: 0.8 })
    setTargetViewport({ x: 0, y: 0, zoom: 0.8 })
    fetch(`/api/file?id=${encodeURIComponent(selectedId)}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`Comparison request failed (${response.status}).`)
        return response.json() as Promise<FileComparison>
      })
      .then(setComparison)
      .catch((reason) => {
        if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
          setComparisonError(reason instanceof Error ? reason.message : String(reason))
        }
      })
    return () => controller.abort()
  }, [selectedId])

  const baseGraph = useMemo(
    () => comparison?.kind === 'graph' ? paneGraph(comparison.base, expanded) : { nodes: [], edges: [] },
    [comparison, expanded],
  )
  const targetGraph = useMemo(
    () => comparison?.kind === 'graph' ? paneGraph(comparison.target, expanded) : { nodes: [], edges: [] },
    [comparison, expanded],
  )

  function toggleNode(id: string, snapshot: SyntaxSnapshot) {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(id)) declarationIdsInSubtree(snapshot.nodes, id).forEach((nodeId) => next.delete(nodeId))
      else declarationExpansionChain(snapshot.nodes, id).forEach((nodeId) => next.add(nodeId))
      return next
    })
  }

  function resizeSidebar(clientX: number) {
    const maximum = Math.max(180, window.innerWidth * 0.8)
    setSidebarWidth(Math.min(maximum, Math.max(180, clientX)))
  }

  function handleResizePointer(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    resizeSidebar(event.clientX)
  }

  function handleResizeKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home') return
    event.preventDefault()
    if (event.key === 'Home') setSidebarWidth(250)
    else setSidebarWidth((width) => Math.min(window.innerWidth * 0.8, Math.max(180, width + (event.key === 'ArrowRight' ? 16 : -16))))
  }

  function focusSidebar(target: EventTarget | null) {
    if (!(target as Element).closest('.sidebar-resizer')) {
      setSidebarWidth((width) => Math.max(width, window.innerWidth * 0.5))
    }
  }

  function focusWorkspace() {
    setSidebarWidth((width) => Math.min(width, window.innerWidth * 0.5))
  }

  function moveBase(next: Viewport) {
    setBaseViewport(next)
    setTargetViewport(syncViewport(next, baseGraph.nodes, targetGraph.nodes))
  }

  function moveTarget(next: Viewport) {
    setTargetViewport(next)
    setBaseViewport(syncViewport(next, targetGraph.nodes, baseGraph.nodes))
  }

  function selectDeclaration(node: DeclarationNode) {
    setFocused(node)
    if (!node.correspondenceId) return
    const counterpart = node.id.startsWith('base:')
      ? targetGraph.nodes.find((candidate) => candidate.id === node.correspondenceId)
      : baseGraph.nodes.find((candidate) => candidate.id === node.correspondenceId)
    if (!counterpart) return
    if (node.id.startsWith('base:')) setTargetViewport((viewport) => ({ ...viewport, y: 250 - counterpart.position.y * viewport.zoom }))
    else setBaseViewport((viewport) => ({ ...viewport, y: 250 - counterpart.position.y * viewport.zoom }))
  }

  if (sessionError) return <main className="fatal"><h1>Syntax Diff</h1><p>{sessionError}</p></main>
  if (!summary) return <main className="loading">Reading Git revisions…</main>

  const linkCount = comparison?.kind === 'graph'
    ? baseGraph.nodes.filter((node) => node.data.declaration.correspondenceId).length
    : 0
  const correspondenceLines = comparison?.kind === 'graph' ? baseGraph.nodes.flatMap((node) => {
    const counterpartId = node.data.declaration.correspondenceId
    const counterpart = counterpartId ? targetGraph.nodes.find((candidate) => candidate.id === counterpartId) : null
    const isFocused = focused?.id === node.id || focused?.id === counterpartId
    if (!counterpart || (!showAllLinks && !isFocused)) return []
    return [{
      id: `${node.id}>${counterpart.id}`,
      baseY: 34 + baseViewport.y + (node.position.y + 36) * baseViewport.zoom,
      targetY: 34 + targetViewport.y + (counterpart.position.y + 36) * targetViewport.zoom,
    }]
  }) : []

  return (
    <main className="app-shell" style={{ '--sidebar-width': `${sidebarWidth}px` } as CSSProperties}>
      <header className="topbar">
        <div><p>SYNTAX DIFF</p><h1>{summary.files.length} changed {summary.files.length === 1 ? 'file' : 'files'}</h1></div>
        <div className="revision-pair"><code title={summary.base}>{summary.baseLabel}</code><span>to</span><code title={summary.target}>{summary.targetLabel}</code></div>
        <div className="legend"><span><i className="added" />+ added</span><span><i className="removed" />- removed</span><span><i className="unchanged" />= unchanged</span></div>
      </header>
      <div className="sidebar" onPointerDownCapture={(event) => focusSidebar(event.target)} onClickCapture={(event) => focusSidebar(event.target)}>
        <div className="sidebar-tools">
          <span>Folders</span>
          <div className="view-toggle" role="group" aria-label="Folder view style">
            <button type="button" aria-pressed={folderViewMode === 'flow'} onPointerDown={() => setFolderViewMode('flow')} onClick={() => setFolderViewMode('flow')}>Flow</button>
            <button type="button" aria-pressed={folderViewMode === 'tree'} onPointerDown={() => setFolderViewMode('tree')} onClick={() => setFolderViewMode('tree')}>Tree</button>
          </div>
        </div>
        <ChangedStructureGraph files={summary.files} selectedId={selectedId} sidebarWidth={sidebarWidth} viewMode={folderViewMode} onSelectFile={setSelectedId} />
        <div
          className="sidebar-resizer"
          role="separator"
          aria-label="Resize changed structure graph"
          aria-orientation="vertical"
          aria-valuemin={180}
          aria-valuemax={Math.round(typeof window === 'undefined' ? 720 : window.innerWidth * 0.8)}
          aria-valuenow={Math.round(sidebarWidth)}
          tabIndex={0}
          onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
          onPointerMove={handleResizePointer}
          onPointerUp={(event) => event.currentTarget.releasePointerCapture(event.pointerId)}
          onKeyDown={handleResizeKey}
        />
      </div>
      <section className="workspace" onPointerDownCapture={focusWorkspace} onClickCapture={focusWorkspace}>
        <div className="workspace-tools">
          <span>{comparison?.kind === 'graph' && workspaceMode === 'structure' ? `${linkCount} exact correspondences` : comparison ? 'Raw file diff' : 'Parsing selected file…'}</span>
          <div className="workspace-actions">
            {comparison?.kind === 'graph' && <div className="view-toggle" role="group" aria-label="Workspace content">
              <button type="button" aria-pressed={workspaceMode === 'structure'} onPointerDown={() => setWorkspaceMode('structure')} onClick={() => setWorkspaceMode('structure')}>Structure</button>
              <button type="button" aria-pressed={workspaceMode === 'diff'} onPointerDown={() => setWorkspaceMode('diff')} onClick={() => setWorkspaceMode('diff')}>Diff</button>
            </div>}
            {comparison?.kind === 'graph' && workspaceMode === 'structure' && <div className="view-toggle" role="group" aria-label="File view style">
              <button type="button" aria-pressed={fileViewMode === 'flow'} onPointerDown={() => setFileViewMode('flow')} onClick={() => setFileViewMode('flow')}>Flow</button>
              <button type="button" aria-pressed={fileViewMode === 'tree'} onPointerDown={() => setFileViewMode('tree')} onClick={() => setFileViewMode('tree')}>Tree</button>
            </div>}
            {comparison?.kind === 'graph' && workspaceMode === 'structure' && fileViewMode === 'flow' && <button type="button" aria-pressed={showAllLinks} onClick={() => setShowAllLinks((value) => !value)}>All links</button>}
          </div>
        </div>
        {comparisonError && <div className="viewport-error" role="alert"><h2>Could not compare this file</h2><p>{comparisonError}</p><small>Select another changed file to continue.</small></div>}
        {comparison?.kind === 'sourceDiff' && <section className="source-diff-viewport" aria-label="File source diff"><LazyGitDiffViewer oldFile={comparison.oldFile} newFile={comparison.newFile} hunks={comparison.hunks} /></section>}
        {comparison?.kind === 'graph' && workspaceMode === 'diff' && <section className="source-diff-viewport" aria-label="Raw file diff"><LazyGitDiffViewer
          oldFile={comparison.base.path ? { fileName: comparison.base.path, content: comparison.base.content } : null}
          newFile={comparison.target.path ? { fileName: comparison.target.path, content: comparison.target.content } : null}
          hunks={comparison.hunks}
        /></section>}
        {comparison && comparison.kind !== 'graph' && comparison.kind !== 'sourceDiff' && <div className="fallback"><h2>{comparison.kind}</h2><p>{comparison.message}</p>{comparison.kind === 'tooLarge' && <pre>{comparison.hunks.flatMap((hunk) => hunk.lines).slice(0, 80).join('\n')}</pre>}</div>}
        {comparison?.kind === 'graph' && workspaceMode === 'structure' && (
          <div className="linked-view">
            <SnapshotPane title="BASE" snapshot={comparison.base} graph={baseGraph} viewport={baseViewport} viewMode={fileViewMode} expanded={expanded} focused={focused} onViewport={moveBase} onFocus={setFocused} onSelect={selectDeclaration} onInspect={setInspectedDeclaration} onToggle={toggleNode} />
            <SnapshotPane title="TARGET" snapshot={comparison.target} graph={targetGraph} viewport={targetViewport} viewMode={fileViewMode} expanded={expanded} focused={focused} onViewport={moveTarget} onFocus={setFocused} onSelect={selectDeclaration} onInspect={setInspectedDeclaration} onToggle={toggleNode} />
            {fileViewMode === 'flow' && correspondenceLines.length > 0 && <svg className="correspondence-overlay" aria-label="Visible node correspondences">
              {correspondenceLines.map((line) => <line key={line.id} x1="49%" x2="51%" y1={line.baseY} y2={line.targetY} />)}
            </svg>}
          </div>
        )}
      </section>
      {inspectedDeclaration && comparison?.kind === 'graph' && <SourceDiffDialog
        node={inspectedDeclaration}
        base={comparison.base.path ? { fileName: comparison.base.path, content: comparison.base.content } : null}
        target={comparison.target.path ? { fileName: comparison.target.path, content: comparison.target.content } : null}
        onClose={() => setInspectedDeclaration(null)}
      />}
    </main>
  )
}

export default App
