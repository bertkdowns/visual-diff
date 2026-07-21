// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App.tsx'
import type { FileComparison, GraphComparison, RevisionComparison } from './model.ts'

vi.mock('@xyflow/react', () => ({
  Background: () => null,
  Controls: () => null,
  MiniMap: () => null,
  ReactFlow: ({ nodes, children, viewport, onNodeMouseEnter, onNodeContextMenu, onNodeClick }: { nodes: Array<{ id: string; data: { label: React.ReactNode } }>; children: React.ReactNode; viewport?: { y: number }; onNodeMouseEnter?: (event: React.MouseEvent, node: unknown) => void; onNodeContextMenu?: (event: React.MouseEvent, node: unknown) => void; onNodeClick?: (event: React.MouseEvent, node: unknown) => void }) => (
    <div data-testid="flow" data-viewport-y={viewport?.y}>{nodes.map((node) => <div data-node-id={node.id} onClick={(event) => onNodeClick?.(event, node)} onMouseEnter={(event) => onNodeMouseEnter?.(event, node)} onContextMenu={(event) => onNodeContextMenu?.(event, node)} key={node.id}>{node.data.label}</div>)}{children}</div>
  ),
}))

vi.mock('@git-diff-view/react', () => ({
  DiffModeEnum: { Split: 'split' },
  DiffView: ({ data }: { data: { hunks: string[] } }) => <div data-testid="git-diff-view"><span>Base</span><span>Target</span><pre>{data.hunks.join('\n')}</pre></div>,
}))

const summary: RevisionComparison = {
  base: 'base-sha',
  target: 'target-sha',
  files: [{ id: 'app.ts', status: 'modified', oldPath: 'app.ts', newPath: 'app.ts', supported: true }],
}

const comparison: GraphComparison = {
  kind: 'graph',
  file: summary.files[0],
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

  it('allocates 60% to the structure viewer and 80% to the diff viewer when focused', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => ({
      ok: true,
      json: async () => String(input).startsWith('/api/file') ? comparison : summary,
    })))
    const { container } = render(<App />)
    await screen.findByText('1 changed file')
    const shell = container.querySelector<HTMLElement>('.app-shell')!

    fireEvent.click(screen.getByRole('region', { name: 'Changed file and folder graph' }))
    expect(shell.style.getPropertyValue('--sidebar-width')).toBe('614.4px')

    fireEvent.click(container.querySelector('.workspace')!)
    expect(shell.style.getPropertyValue('--sidebar-width')).toBe('204.8px')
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
