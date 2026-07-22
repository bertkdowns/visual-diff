// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App.tsx'
import type { FileComparison, GraphComparison, RevisionComparison } from './model.ts'

const { flowRenderCounts } = vi.hoisted(() => ({ flowRenderCounts: new Map<string, number>() }))

vi.mock('@xyflow/react', () => ({
  Background: () => null,
  Controls: () => null,
  MiniMap: () => null,
  ReactFlow: ({ nodes, children, viewport, onMove, onNodeMouseEnter, onNodeContextMenu, onNodeClick }: { nodes: Array<{ id: string; data: { label: React.ReactNode } }>; children: React.ReactNode; viewport?: { x: number; y: number; zoom?: number }; onMove?: (event: null, viewport: { x: number; y: number; zoom: number }) => void; onNodeMouseEnter?: (event: React.MouseEvent, node: unknown) => void; onNodeContextMenu?: (event: React.MouseEvent, node: unknown) => void; onNodeClick?: (event: React.MouseEvent, node: unknown) => void }) => {
    const kind = nodes[0]?.id.startsWith('base:') ? 'base' : nodes[0]?.id.startsWith('target:') ? 'target' : 'folder'
    flowRenderCounts.set(kind, (flowRenderCounts.get(kind) ?? 0) + 1)
    return <div data-testid="flow" data-flow-kind={kind} data-viewport-x={viewport?.x} data-viewport-y={viewport?.y} onPointerMove={() => onMove?.(null, { x: 12, y: 8, zoom: viewport?.zoom ?? 0.8 })}>{nodes.map((node) => <div data-node-id={node.id} onClick={(event) => onNodeClick?.(event, node)} onMouseEnter={(event) => onNodeMouseEnter?.(event, node)} onContextMenu={(event) => onNodeContextMenu?.(event, node)} key={node.id}>{node.data.label}</div>)}{children}</div>
  },
}))

vi.mock('@git-diff-view/react', () => ({
  DiffModeEnum: { Split: 'split' },
  DiffView: ({ data }: { data: { hunks: string[] } }) => <div data-testid="git-diff-view"><span>Base</span><span>Target</span><pre>{data.hunks.join('\n')}</pre></div>,
}))

const summary: RevisionComparison = {
  base: 'base-sha',
  target: 'target-sha',
  baseLabel: 'main',
  targetLabel: 'feature/compact-view',
  files: [{ id: 'app.ts', status: 'modified', oldPath: 'app.ts', newPath: 'app.ts', supported: true, linesAdded: 3, linesDeleted: 1 }],
}

const comparison: GraphComparison = {
  kind: 'graph',
  file: summary.files[0],
  hunks: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: ['-return 1', '+return 2'] }],
  base: {
    revision: 'base-sha', path: 'app.ts', absent: false, warning: null, errors: [], content: 'return 1\n',
    nodes: [
      { id: 'base:greet', parentId: null, kind: 'function_declaration', label: 'greet', startLine: 1, endLine: 1, change: 'unchanged', correspondenceId: 'target:greet', relocated: true, emphasis: 'direct', collapsed: false, hunks: [] },
      { id: 'base:helper', parentId: null, kind: 'function_declaration', label: 'unchangedHelper', startLine: 2, endLine: 2, change: 'unchanged', correspondenceId: 'target:helper', relocated: false, emphasis: 'direct', collapsed: false, hunks: [] },
    ],
  },
  target: {
    revision: 'target-sha', path: 'app.ts', absent: false, warning: null, errors: [], content: 'return 2\n',
    nodes: [
      { id: 'target:greet', parentId: null, kind: 'function_declaration', label: 'greet', startLine: 1, endLine: 1, change: 'unchanged', correspondenceId: 'base:greet', relocated: true, emphasis: 'direct', collapsed: false, hunks: [] },
      { id: 'target:helper', parentId: null, kind: 'function_declaration', label: 'unchangedHelper', startLine: 2, endLine: 2, change: 'unchanged', correspondenceId: 'base:helper', relocated: false, emphasis: 'direct', collapsed: false, hunks: [] },
    ],
  },
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  flowRenderCounts.clear()
})

describe('Syntax Diff browser', () => {
  it('shows the repository summary and loads the first supported file into linked panes', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => ({
      ok: true,
      json: async () => String(input).startsWith('/api/file') ? comparison : summary,
    })))

    render(<App />)

    expect(await screen.findByText('1 changed file')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Changed file and folder graph' })).toBeInTheDocument()
    expect((await screen.findAllByText('greet'))).toHaveLength(2)
    expect(screen.queryByText('unchangedHelper')).not.toBeInTheDocument()
    expect(screen.getByText('BASE')).toBeInTheDocument()
    expect(screen.getByText('TARGET')).toBeInTheDocument()
    expect(document.title).toBe('main → feature/compact-view | Syntax Diff')
  })

  it('switches folder and file views independently between flow and tree renderers', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => ({
      ok: true,
      json: async () => String(input).startsWith('/api/file') ? comparison : summary,
    })))
    render(<App />)
    await screen.findByText('1 changed file')

    const folderToggle = screen.getByRole('group', { name: 'Folder view style' })
    const fileToggle = await screen.findByRole('group', { name: 'File view style' })
    fireEvent.click(within(folderToggle).getByRole('button', { name: 'Tree' }))

    expect(within(folderToggle).getByRole('button', { name: 'Tree' })).toHaveAttribute('aria-pressed', 'true')
    expect(await screen.findByRole('tree', { name: 'Changed file and folder tree' })).toBeInTheDocument()
    expect(screen.queryByRole('tree', { name: 'BASE declaration tree for app.ts' })).not.toBeInTheDocument()
    expect(screen.getAllByTestId('flow')).toHaveLength(2)

    fireEvent.click(within(fileToggle).getByRole('button', { name: 'Tree' }))
    expect(await screen.findByRole('tree', { name: 'BASE declaration tree for app.ts' })).toBeInTheDocument()
    expect(await screen.findByRole('tree', { name: 'TARGET declaration tree for app.ts' })).toBeInTheDocument()
    expect(screen.getAllByText('greet')).toHaveLength(2)
    expect(screen.getByText('modified')).toBeInTheDocument()
    expect(screen.getAllByText('+3').length).toBeGreaterThan(0)
    expect(screen.getAllByText('-1').length).toBeGreaterThan(0)

    fireEvent.click(within(folderToggle).getByRole('button', { name: 'Flow' }))
    expect(screen.queryByRole('tree', { name: 'Changed file and folder tree' })).not.toBeInTheDocument()
    expect(screen.getByRole('tree', { name: 'BASE declaration tree for app.ts' })).toBeInTheDocument()
    expect(screen.getAllByTestId('flow')).toHaveLength(1)

    fireEvent.click(within(fileToggle).getByRole('button', { name: 'Flow' }))
    expect(screen.getAllByTestId('flow')).toHaveLength(3)
  })

  it('switches the right workspace from structure to the complete raw file diff', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => ({
      ok: true,
      json: async () => String(input).startsWith('/api/file') ? comparison : summary,
    })))
    render(<App />)
    await screen.findByText('1 changed file')

    fireEvent.click(await screen.findByRole('button', { name: 'Diff' }))

    expect(screen.getByRole('button', { name: 'Diff' })).toHaveAttribute('aria-pressed', 'true')
    expect(await screen.findByRole('region', { name: 'Raw file diff' })).toBeInTheDocument()
    expect(await screen.findByTestId('git-diff-view')).toHaveTextContent('return 1')
    expect(screen.getByTestId('git-diff-view')).toHaveTextContent('return 2')
    expect(screen.queryByRole('region', { name: 'BASE syntax snapshot' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Structure' }))
    expect(await screen.findByRole('region', { name: 'BASE syntax snapshot' })).toBeInTheDocument()
  })

  it('does not move either viewport when a corresponding node is hovered', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => ({
      ok: true,
      json: async () => String(input).startsWith('/api/file') ? comparison : summary,
    })))
    render(<App />)
    const labels = await screen.findAllByText('greet')

    fireEvent.mouseEnter(labels[0].closest('[data-node-id]')!)

    expect(screen.getAllByTestId('flow').map((flow) => flow.dataset.viewportY).filter(Boolean)).toEqual(['0', '0'])
  })

  it('does not rerender the folder flow while a file canvas is panned', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => ({
      ok: true,
      json: async () => String(input).startsWith('/api/file') ? comparison : summary,
    })))
    render(<App />)
    await screen.findAllByText('greet')
    flowRenderCounts.clear()

    fireEvent.pointerMove(document.querySelector('[data-flow-kind="base"]')!)

    expect(flowRenderCounts.get('folder') ?? 0).toBe(0)
  })

  it('resizes the changed-file sidebar with the keyboard', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => ({
      ok: true,
      json: async () => String(input).startsWith('/api/file') ? comparison : summary,
    })))
    const { container } = render(<App />)
    await screen.findByText('1 changed file')

    fireEvent.keyDown(screen.getByRole('separator', { name: 'Resize changed structure graph' }), { key: 'ArrowRight' })

    expect(container.querySelector<HTMLElement>('.app-shell')?.style.getPropertyValue('--sidebar-width')).toBe('266px')
  })

  it('expands a focused viewer to half the width only when it is smaller', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => ({
      ok: true,
      json: async () => String(input).startsWith('/api/file') ? comparison : summary,
    })))
    const { container } = render(<App />)
    await screen.findByText('1 changed file')
    const shell = container.querySelector<HTMLElement>('.app-shell')!

    fireEvent.click(screen.getByRole('region', { name: 'Changed file and folder graph' }))
    expect(shell.style.getPropertyValue('--sidebar-width')).toBe('512px')

    fireEvent.keyDown(screen.getByRole('separator', { name: 'Resize changed structure graph' }), { key: 'ArrowRight' })
    expect(shell.style.getPropertyValue('--sidebar-width')).toBe('528px')
    fireEvent.click(container.querySelector('.workspace')!)
    expect(shell.style.getPropertyValue('--sidebar-width')).toBe('512px')
  })

  it('focuses either viewer when a drag starts inside it', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => ({
      ok: true,
      json: async () => String(input).startsWith('/api/file') ? comparison : summary,
    })))
    const { container } = render(<App />)
    await screen.findByText('1 changed file')
    const shell = container.querySelector<HTMLElement>('.app-shell')!

    fireEvent.pointerDown(screen.getByRole('region', { name: 'Changed file and folder graph' }), { pointerId: 1, clientX: 100 })
    fireEvent.pointerMove(screen.getByRole('region', { name: 'Changed file and folder graph' }), { pointerId: 1, clientX: 140 })
    expect(shell.style.getPropertyValue('--sidebar-width')).toBe('512px')
    screen.getAllByTestId('flow').slice(-2).forEach((flow) => expect(Number(flow.dataset.viewportX)).toBeCloseTo(-65.5))

    fireEvent.pointerDown(container.querySelector('.workspace')!, { pointerId: 2, clientX: 800 })
    fireEvent.pointerMove(container.querySelector('.workspace')!, { pointerId: 2, clientX: 760 })
    expect(shell.style.getPropertyValue('--sidebar-width')).toBe('512px')
    screen.getAllByTestId('flow').slice(-2).forEach((flow) => expect(Number(flow.dataset.viewportX)).toBeCloseTo(-65.5))
  })

  it('keeps repository navigation visible when one file comparison fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => String(input).startsWith('/api/file')
      ? { ok: false, status: 404, json: async () => ({ message: 'missing' }) }
      : { ok: true, status: 200, json: async () => summary }))

    render(<App />)

    expect(await screen.findByText('Comparison request failed (404).')).toBeInTheDocument()
    expect(screen.getByText('1 changed file')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Changed file and folder graph' })).toBeInTheDocument()
  })

  it('opens recursive folder actions from the structure graph context menu', async () => {
    const nestedSummary: RevisionComparison = {
      ...summary,
      files: [
        { id: 'src/a.ts', status: 'modified', oldPath: 'src/a.ts', newPath: 'src/a.ts', supported: true },
        { id: 'src/lib/b.py', status: 'added', oldPath: null, newPath: 'src/lib/b.py', supported: true },
      ],
    }
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => ({
      ok: true,
      json: async () => String(input).startsWith('/api/file') ? comparison : nestedSummary,
    })))
    render(<App />)
    await screen.findByText('2 changed files')
    expect(screen.getAllByText('2 files')).toHaveLength(2)

    fireEvent.contextMenu(document.querySelector('[data-node-id="folder:src"]')!)

    fireEvent.click(screen.getByRole('menuitem', { name: 'Expand all' }))
    expect(document.querySelector('[data-node-id="file:src/lib/b.py"]')).toBeInTheDocument()

    fireEvent.contextMenu(document.querySelector('[data-node-id="folder:src"]')!)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Collapse all' }))
    expect(document.querySelector('[data-node-id="file:src/lib/b.py"]')).not.toBeInTheDocument()

    fireEvent.click(within(screen.getByRole('group', { name: 'Folder view style' })).getByRole('button', { name: 'Tree' }))
    await screen.findByRole('tree', { name: 'Changed file and folder tree' })
    fireEvent.pointerDown(screen.getByTitle('src'), { pointerId: 3 })
    expect(await screen.findByTitle('src/a.ts')).toBeInTheDocument()
  })

  it('opens a side-by-side Git hunk when a changed declaration is clicked', async () => {
    const hunk = { oldStart: 4, oldLines: 1, newStart: 4, newLines: 1, lines: ['-  return 1', '+  return 2'] }
    const changedComparison: GraphComparison = {
      ...comparison,
      base: { ...comparison.base, nodes: [{ ...comparison.base.nodes[0], id: 'base:calculate', label: 'calculate', change: 'removed', correspondenceId: null, relocated: false, hunks: [hunk] }] },
      target: { ...comparison.target, nodes: [{ ...comparison.target.nodes[0], id: 'target:calculate', label: 'calculate', change: 'added', correspondenceId: null, relocated: false, hunks: [hunk] }] },
    }
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => ({
      ok: true,
      json: async () => String(input).startsWith('/api/file') ? changedComparison : summary,
    })))
    render(<App />)
    await screen.findAllByText('calculate')

    fireEvent.click(document.querySelector('[data-node-id="base:calculate"]')!)

    expect(screen.getByRole('dialog', { name: 'Changes to calculate' })).toBeInTheDocument()
    expect(await screen.findByTestId('git-diff-view')).toHaveTextContent('return 1')
    expect(screen.getByTestId('git-diff-view')).toHaveTextContent('return 2')
    expect(screen.getByText('Base')).toBeInTheDocument()
    expect(screen.getByText('Target')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Close source diff' }))
    fireEvent.click(within(await screen.findByRole('group', { name: 'File view style' })).getByRole('button', { name: 'Tree' }))
    const baseTree = await screen.findByRole('tree', { name: 'BASE declaration tree for app.ts' })
    fireEvent.click(within(baseTree).getByText('calculate').closest('.arborist-row')!)
    expect(screen.getByRole('dialog', { name: 'Changes to calculate' })).toBeInTheDocument()
  })

  it('renders unsupported text files with the Git diff viewer', async () => {
    const unsupportedSummary: RevisionComparison = {
      ...summary,
      files: [{ id: 'README.md', status: 'modified', oldPath: 'README.md', newPath: 'README.md', supported: false, linesAdded: 1, linesDeleted: 1 }],
    }
    const sourceDiff: FileComparison = {
      kind: 'sourceDiff', reason: 'unsupported', file: unsupportedSummary.files[0],
      oldFile: { fileName: 'README.md', content: 'Before\n' },
      newFile: { fileName: 'README.md', content: 'After\n' },
      hunks: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: ['-Before', '+After'] }],
    }
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => ({
      ok: true,
      json: async () => String(input).startsWith('/api/file') ? sourceDiff : unsupportedSummary,
    })))

    render(<App />)

    expect(await screen.findByRole('region', { name: 'File source diff' })).toBeInTheDocument()
    expect(await screen.findByTestId('git-diff-view')).toHaveTextContent('Before')
    expect(screen.queryByText('unsupported')).not.toBeInTheDocument()
  })
})
