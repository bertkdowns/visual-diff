// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App.tsx'
import type { GraphComparison, RevisionComparison } from './model.ts'

vi.mock('@xyflow/react', () => ({
  Background: () => null,
  Controls: () => null,
  MiniMap: () => null,
  ReactFlow: ({ nodes, children, viewport, onNodeMouseEnter }: { nodes: Array<{ id: string; data: { label: React.ReactNode } }>; children: React.ReactNode; viewport: { y: number }; onNodeMouseEnter?: (event: React.MouseEvent, node: unknown) => void }) => (
    <div data-testid="flow" data-viewport-y={viewport.y}>{nodes.map((node) => <div data-node-id={node.id} onMouseEnter={(event) => onNodeMouseEnter?.(event, node)} key={node.id}>{node.data.label}</div>)}{children}</div>
  ),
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
    revision: 'base-sha', path: 'app.ts', absent: false, warning: null, errors: [],
    nodes: [{ id: 'base:greet', parentId: null, kind: 'function_declaration', label: 'greet', startLine: 1, endLine: 1, change: 'unchanged', correspondenceId: 'target:greet', relocated: false, emphasis: 'direct', collapsed: false, hunks: [] }],
  },
  target: {
    revision: 'target-sha', path: 'app.ts', absent: false, warning: null, errors: [],
    nodes: [{ id: 'target:greet', parentId: null, kind: 'function_declaration', label: 'greet', startLine: 1, endLine: 1, change: 'unchanged', correspondenceId: 'base:greet', relocated: false, emphasis: 'direct', collapsed: false, hunks: [] }],
  },
}

afterEach(() => vi.unstubAllGlobals())

describe('Syntax Diff browser', () => {
  it('shows the repository summary and loads the first supported file into linked panes', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => ({
      ok: true,
      json: async () => String(input).startsWith('/api/file') ? comparison : summary,
    })))

    render(<App />)

    expect(await screen.findByText('1 changed file')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /app\.ts/i })).toBeInTheDocument()
    expect((await screen.findAllByText('greet'))).toHaveLength(2)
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

    expect(screen.getAllByTestId('flow').map((flow) => flow.dataset.viewportY)).toEqual(['0', '0'])
  })
})
