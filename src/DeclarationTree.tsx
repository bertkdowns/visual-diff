import { useEffect, useRef } from 'react'
import { Tree, type NodeRendererProps, type TreeApi } from 'react-arborist'
import { buildDeclarationTree, type DeclarationViewNode } from './declaration-visibility'
import type { ChangeKind, DeclarationNode, SyntaxSnapshot } from './model'
import { useTreeDimensions } from './use-tree-dimensions'

const changeSymbol: Record<ChangeKind, string> = { added: '+', removed: '-', unchanged: '=' }

export function DeclarationTree({ title, snapshot, expanded, focused, onFocus, onSelect, onInspect, onToggle }: {
  title: string
  snapshot: SyntaxSnapshot
  expanded: Set<string>
  focused: DeclarationNode | null
  onFocus: (node: DeclarationNode | null) => void
  onSelect: (node: DeclarationNode) => void
  onInspect: (node: DeclarationNode) => void
  onToggle: (id: string, snapshot: SyntaxSnapshot) => void
}) {
  const dimensions = useTreeDimensions()
  const tree = useRef<TreeApi<DeclarationViewNode> | undefined>(undefined)
  const syncing = useRef(new Set<string>())
  const data = buildDeclarationTree(snapshot.nodes)
  const initialOpenState: Record<string, boolean> = {}
  const collectOpenState = (items: DeclarationViewNode[]) => items.forEach((item) => {
    initialOpenState[item.id] = !item.declaration.collapsed || expanded.has(item.id)
    collectOpenState(item.children)
  })
  collectOpenState(data)

  useEffect(() => {
    snapshot.nodes.filter((node) => node.collapsed).forEach((node) => {
      const api = tree.current
      if (!api || api.isOpen(node.id) === expanded.has(node.id)) return
      syncing.current.add(node.id)
      if (expanded.has(node.id)) api.open(node.id)
      else api.close(node.id)
    })
  }, [expanded, snapshot.nodes])

  function activate(declaration: DeclarationNode) {
    if (declaration.change !== 'unchanged' && declaration.hunks.length > 0) onInspect(declaration)
    else onSelect(declaration)
  }

  function DeclarationRow({ node, style }: NodeRendererProps<DeclarationViewNode>) {
    const declaration = node.data.declaration
    const isLinkedFocus = focused?.id === declaration.id
      || focused?.correspondenceId === declaration.id
      || declaration.correspondenceId === focused?.id
    return <div
      className={`arborist-row declaration-tree-row change-${declaration.change}${declaration.emphasis === 'context' ? ' context' : ''}${isLinkedFocus ? ' linked-focus' : ''}`}
      style={style}
      title={`${declaration.label} · ${declaration.kind} · lines ${declaration.startLine}-${declaration.endLine}`}
      onMouseEnter={() => onFocus(declaration)}
      onMouseLeave={() => onFocus(null)}
      onPointerDownCapture={(event) => {
        if (!(event.target as Element).closest('button.tree-disclosure')) activate(declaration)
      }}
      onClick={(event) => {
        event.stopPropagation()
        if (event.detail === 0) activate(declaration)
      }}
    >
      {node.isLeaf ? <span className="tree-disclosure tree-leaf" aria-hidden="true">·</span> : <button type="button" className="tree-disclosure" aria-label={`${node.isOpen ? 'Collapse' : 'Expand'} ${declaration.label}`} onPointerDownCapture={(event) => {
        event.stopPropagation()
        node.toggle()
      }} onClick={(event) => {
        event.stopPropagation()
        if (event.detail === 0) node.toggle()
      }}>{node.isOpen ? '▾' : '▸'}</button>}
      <div className="declaration-content">
        <div className="declaration-heading">
          <b aria-label={declaration.change}>{changeSymbol[declaration.change]}</b>
          <strong>{declaration.label}</strong>
          {declaration.relocated && <span className="relocated" aria-label="structurally relocated">↪</span>}
        </div>
        <span>{declaration.kind} · L{declaration.startLine}-{declaration.endLine}</span>
        {declaration.collapsed && <small>{node.isOpen ? 'click arrow to collapse' : 'click arrow to expand unchanged subtree'}</small>}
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
      rowHeight={56}
      indent={18}
      initialOpenState={initialOpenState}
      disableDrag
      disableDrop
      disableEdit
      disableSelect
      disableMultiSelection
      aria-label={`${title} declaration tree for ${snapshot.path ?? 'absent file'}`}
      onToggle={(id) => {
        if (syncing.current.delete(id)) return
        const declaration = snapshot.nodes.find((node) => node.id === id)
        if (declaration?.collapsed) onToggle(id, snapshot)
      }}
      onActivate={(node) => activate(node.data.declaration)}
    >
      {DeclarationRow}
    </Tree>
  </div>
}

export default DeclarationTree
