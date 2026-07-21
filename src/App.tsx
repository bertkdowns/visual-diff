import { useEffect, useMemo, useState } from 'react'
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
import type { ChangeKind, DeclarationNode, FileComparison, RevisionComparison, SyntaxSnapshot } from './model'

const changeColor: Record<ChangeKind, string> = {
  added: '#41d69b',
  removed: '#ff6b6b',
  unchanged: '#71879a',
}
const changeSymbol: Record<ChangeKind, string> = { added: '+', removed: '-', unchanged: '=' }

type PositionedNode = Node<{ label: React.ReactNode; declaration: DeclarationNode }>

function paneGraph(snapshot: SyntaxSnapshot, expanded: Set<string>) {
  const byId = new Map(snapshot.nodes.map((node) => [node.id, node]))
  const hidden = new Set<string>()
  for (const node of snapshot.nodes) {
    let parentId = node.parentId
    while (parentId) {
      const parent = byId.get(parentId)
      if (parent?.collapsed && !expanded.has(parent.id)) hidden.add(node.id)
      parentId = parent?.parentId ?? null
    }
  }

  const visible = snapshot.nodes.filter((node) => !hidden.has(node.id))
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
      position: { x: 28 + depth * 210, y: 28 + index * 102 },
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
            {declaration.hunks[0] && <pre>{declaration.hunks.flatMap((hunk) => hunk.lines).slice(0, 8).join('\n')}</pre>}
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

function SnapshotPane({ title, snapshot, graph, viewport, onViewport, onFocus, onSelect, onToggle }: {
  title: string
  snapshot: SyntaxSnapshot
  graph: ReturnType<typeof paneGraph>
  viewport: Viewport
  onViewport: (viewport: Viewport) => void
  onFocus: (node: DeclarationNode | null) => void
  onSelect: (node: DeclarationNode) => void
  onToggle: (id: string) => void
}) {
  const handleEnter: NodeMouseHandler<PositionedNode> = (_event, node) => onFocus(node.data.declaration)
  const handleClick: NodeMouseHandler<PositionedNode> = (_event, node) => {
    onSelect(node.data.declaration)
    if (node.data.declaration.collapsed) onToggle(node.id)
  }

  return (
    <section className="snapshot-pane" aria-label={`${title} syntax snapshot`}>
      <div className="snapshot-heading">
        <span>{title}</span><code>{snapshot.path ?? 'file absent'}</code>
        {snapshot.warning && <strong role="alert" title={snapshot.errors.map((error) => `L${error.startLine}-${error.endLine}`).join(', ')}>Parse warning</strong>}
      </div>
      {snapshot.absent ? <div className="empty-pane">File absent at this revision</div> : (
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
  const [error, setError] = useState<string | null>(null)
  const [baseViewport, setBaseViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 0.8 })
  const [targetViewport, setTargetViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 0.8 })
  const [focused, setFocused] = useState<DeclarationNode | null>(null)
  const [showAllLinks, setShowAllLinks] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  useEffect(() => {
    fetch('/api/session')
      .then((response) => response.json() as Promise<RevisionComparison>)
      .then((value) => {
        setSummary(value)
        setSelectedId(value.initialFileId ?? value.files.find((file) => file.supported)?.id ?? value.files[0]?.id ?? null)
      })
      .catch((reason) => setError(String(reason)))
  }, [])

  useEffect(() => {
    if (!selectedId) return
    const controller = new AbortController()
    setComparison(null)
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
        if (!(reason instanceof DOMException && reason.name === 'AbortError')) setError(String(reason))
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

  function toggleNode(id: string) {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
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

  if (error) return <main className="fatal"><h1>Syntax Diff</h1><p>{error}</p></main>
  if (!summary) return <main className="loading">Reading Git revisions…</main>

  const linkCount = comparison?.kind === 'graph'
    ? comparison.base.nodes.filter((node) => node.correspondenceId).length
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
    <main className="app-shell">
      <header className="topbar">
        <div><p>SYNTAX DIFF</p><h1>{summary.files.length} changed {summary.files.length === 1 ? 'file' : 'files'}</h1></div>
        <div className="revision-pair"><code>{summary.base.slice(0, 10)}</code><span>to</span><code>{summary.target.slice(0, 10)}</code></div>
        <div className="legend"><span><i className="added" />+ added</span><span><i className="removed" />- removed</span><span><i className="unchanged" />= unchanged</span></div>
      </header>
      <aside className="file-nav" aria-label="Changed files">
        {summary.files.map((file) => (
          <button className={file.id === selectedId ? 'selected' : ''} key={file.id} onClick={() => setSelectedId(file.id)}>
            <span>{file.newPath ?? file.oldPath}</span>
            <small>{file.supported ? file.status : 'unsupported'}</small>
          </button>
        ))}
      </aside>
      <section className="workspace">
        <div className="workspace-tools">
          <span>{comparison ? `${linkCount} exact correspondences` : 'Parsing selected file…'}</span>
          <button type="button" aria-pressed={showAllLinks} onClick={() => setShowAllLinks((value) => !value)}>All links</button>
        </div>
        {comparison && comparison.kind !== 'graph' && <div className="fallback"><h2>{comparison.kind}</h2><p>{comparison.message}</p>{comparison.kind === 'tooLarge' && <pre>{comparison.hunks.flatMap((hunk) => hunk.lines).slice(0, 80).join('\n')}</pre>}</div>}
        {comparison?.kind === 'graph' && (
          <div className="linked-view">
            <SnapshotPane title="BASE" snapshot={comparison.base} graph={baseGraph} viewport={baseViewport} onViewport={moveBase} onFocus={setFocused} onSelect={selectDeclaration} onToggle={toggleNode} />
            <SnapshotPane title="TARGET" snapshot={comparison.target} graph={targetGraph} viewport={targetViewport} onViewport={moveTarget} onFocus={setFocused} onSelect={selectDeclaration} onToggle={toggleNode} />
            {correspondenceLines.length > 0 && <svg className="correspondence-overlay" aria-label="Visible node correspondences">
              {correspondenceLines.map((line) => <line key={line.id} x1="49%" x2="51%" y1={line.baseY} y2={line.targetY} />)}
            </svg>}
          </div>
        )}
      </section>
    </main>
  )
}

export default App
