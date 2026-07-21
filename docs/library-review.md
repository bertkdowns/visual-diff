# Library Review

Reviewed against the upstream documentation on 2026-07-21.

## Tree-sitter

Tree-sitter is an incremental parser generator and runtime that produces concrete syntax trees. It is fast, error-tolerant, language-independent at the runtime level, and has official Node and WASM bindings.

Useful capabilities:

- Named and anonymous nodes, byte ranges, row/column positions, fields, child traversal, and source text.
- Incremental reparsing after explicit edit descriptions.
- Queries for selecting language-specific syntax patterns.
- Many separately distributed language grammars.

Important limits for this product:

- A grammar package is required for every supported language.
- Incremental parsing optimizes edits to one evolving document; it does not establish identity between arbitrary trees from two Git revisions.
- Concrete trees contain punctuation and grammar details. Named nodes reduce noise but remain grammar-specific.
- Native Node bindings fit the CLI, while WASM would be relevant if parsing moved into a static browser app.

The MVP uses `tree-sitter` with the TypeScript and Python grammar packages. Exact fingerprints include all concrete nodes and tokens, while the graph projects language-specific declarations.

## React Flow

React Flow (`@xyflow/react`) renders interactive node-edge diagrams with pan, zoom, selection, custom React nodes, custom edges, controls, minimaps, keyboard accessibility, and state hooks.

Useful capabilities:

- Node styles and custom components can encode change classifications.
- Viewport controls and `fitView` make large trees navigable.
- Subflows and expand/collapse examples may support file and syntax hierarchy.
- TypeScript types cover nodes, edges, viewport, and event APIs.

Important limits for this product:

- React Flow does not calculate graph layout. The prototype uses Dagre, which React Flow recommends for straightforward directed trees.
- Rendering every token in a large repository will overwhelm both layout and comprehension; progressive disclosure is a product requirement, not only a performance optimization.
- React Flow is an editor-oriented canvas. Read-only defaults and accessible non-canvas summaries need deliberate design.

## Sources

- [Tree-sitter introduction](https://tree-sitter.github.io/tree-sitter/)
- [Using Tree-sitter parsers](https://tree-sitter.github.io/tree-sitter/using-parsers/)
- [Node Tree-sitter](https://github.com/tree-sitter/node-tree-sitter)
- [React Flow](https://reactflow.dev/)
- [React Flow layouting](https://reactflow.dev/learn/layouting/layouting)
