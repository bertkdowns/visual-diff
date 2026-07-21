# Product Directions

## Initial Hypothesis

The smallest useful experience is a repository-local command comparing changed files between two revisions. It opens a changed-file navigator and a read-only linked snapshot view for one file at a time, with unchanged structure collapsed and changed neighborhoods expanded. The two viewports stay synchronized while preserving independent base and target trees.

The working product, npm package, and executable name is **Syntax Diff** / `syntax-diff`.

## Candidate Milestones

### 1. Trustworthy Single-file Diff

- Establish exact-syntax correspondence; classify edits as removal plus addition.
- Add fixture-based matcher tests for insertion, deletion, update, rename, and movement.
- Show source ranges and code previews on node selection.
- Collapse unchanged subtrees.

### 2. Repository Navigation

- Use Git's changed-file and rename detection.
- Add a file list and change summary before rendering a syntax tree.
- Handle unsupported grammars, deleted files, and binary files explicitly.

### 3. Language Extensibility

- Introduce a grammar registry keyed by path and content hints.
- Normalize selected grammar concepts without pretending all languages share one AST.
- Decide how grammar packages are installed and versioned.

### Future Matching

- Infer construct identity across edits, renames, and moves.
- Attach confidence and evidence to heuristic correspondence.
- Add a `modified` classification only when that identity contract is trustworthy.

## Deliberately Deferred

- Hosted service, authentication, and remote repository cloning.
- Editing or merging code from the graph.
- Cross-file semantic analysis, symbol resolution, or call graphs.
- Claiming semantic equivalence; Tree-sitter describes syntax, not runtime behavior.
- Cross-file correspondence, fuzzy construct identity, merged-tree views, syntax-subtree expansion, report export, search, and working-tree comparisons.

## Remaining MVP Defaults

To keep implementation bounded, remaining choices use the smallest recommended path:

- Two independent React Flow panes with a lightweight overlay for focused correspondence links.
- Node.js 22 or newer, current Chromium/Firefox/Safari, and no legacy-browser polyfills.
- Navigator entries sorted by path, with supported files before unsupported files.
- No telemetry, persistence, editing, report export, or plugin interface.
- User-facing Git and port errors include the failed operation and an actionable next step; stack traces require debug mode.

## Design Session Log

The grill-with-docs interview starts with the comparison model. Resolved terms belong in `CONTEXT.md`; only costly and non-obvious architectural decisions should become ADRs.

- 2026-07-21: Chose two linked, side-by-side syntax snapshots as the primary model. A single merged tree is a possible future feature.
- 2026-07-21: Limited MVP node correspondence to exact syntax. Inferred construct identity is a future feature to avoid overbuilding the matcher.
- 2026-07-21: Defined exact syntax as complete Tree-sitter structure and token text. Operators and comments count; unrepresented whitespace does not.
- 2026-07-21: Kept strict change classifications while giving direct changed regions stronger emphasis than unmatched ancestor context.
- 2026-07-21: Kept the MVP matcher to exact subtree anchors only; no type/order or fuzzy correspondence.
- 2026-07-21: Chose contextual one-to-one pairing for duplicate exact subtrees, largest subtree first.
- 2026-07-21: Classified exact moved syntax as unchanged, with structural relocation shown separately.
- 2026-07-21: Chose an all-changed-files navigator with one file rendered at a time; `--file` is an optional focus filter.
- 2026-07-21: Initially limited parsing to TypeScript and TSX, then added Python declarations through the grammar registry while keeping unsupported changed files visible.
- 2026-07-21: Raised the canvas projection to changed high-level declarations, excluding imports, ordinary assignments, and unaffected declaration leaves.
- 2026-07-21: Added a collapsible changed-path graph containing only changed files and their ancestor folders.
- 2026-07-21: Kept the application shell navigable when an individual file comparison request fails.
- 2026-07-21: Replaced the filename list with the resizable changed-path graph and added recursive folder context actions and changed-file counts.
- 2026-07-21: Moved declaration hunks into a standard side-by-side source dialog opened from changed graph nodes.
- 2026-07-21: Chose semantic viewport synchronization using visible correspondence anchors and counterpart-focused selection.
- 2026-07-21: Chose a declaration-level graph backed by complete-tree matching; lower-level syntax is not rendered as first-class nodes.
- 2026-07-21: Chose compact inline source diffs inside changed declaration nodes; syntax-subtree expansion is deferred.
- 2026-07-21: Allowed line-diff hunks as per-side declaration context, never as evidence of node correspondence.
- 2026-07-21: Defined the TypeScript graph as nested symbol-bearing declarations plus imports and exports beneath a file root.
- 2026-07-21: Defined revision comparison as direct resolved endpoints; merge-base comparison is a future explicit mode.
- 2026-07-21: Accepted Git similarity-based rename detection for file pairing, separate from exact syntax correspondence.
- 2026-07-21: Chose partial graphs with per-snapshot warnings for parse errors; error-containing subtrees cannot correspond.
- 2026-07-21: Set default large-file fallback limits at 1 MiB or 25,000 concrete syntax nodes, with explicit override.
- 2026-07-21: Chose a simple fixed, loopback-only localhost server without session tokens, cleaned up on CLI exit.
- 2026-07-21: Chose clear failure on port conflicts with an explicit `--port` override.
- 2026-07-21: Set the fixed default server endpoint to `127.0.0.1:41720`.
- 2026-07-21: Chose top-to-bottom source-order declaration trees with horizontal cross-pane correspondence links.
- 2026-07-21: Chose collapsed summaries for maximal unchanged declaration subtrees, preserving them as sync anchors.
- 2026-07-21: Chose focus-driven correspondence links with an explicit all-visible-links toggle.
- 2026-07-21: Chose accessible color-plus-symbol change encoding and a separate relocation badge.
- 2026-07-21: Chose eager Git discovery with lazy per-file parsing/matching and an in-memory session cache.
- 2026-07-21: Chose deterministic SHA-256 Merkle fingerprints for exact subtree candidate indexing.
- 2026-07-21: Limited MVP node correspondence to paired file snapshots; cross-file moves are deferred.
- 2026-07-21: Kept an explicit empty counterpart pane for wholly added or deleted files.
- 2026-07-21: Chose a persistent repository summary with automatic selection of the first supported file or `--file` focus.
- 2026-07-21: Limited MVP inputs to committed revisions; working-tree and index snapshots are deferred.
- 2026-07-21: Chose a prebuilt npm CLI package with bundled browser assets as the MVP distribution.
- 2026-07-21: Adopted Syntax Diff and the currently unclaimed `syntax-diff` npm/executable name.
- 2026-07-21: Chose the system Git executable, invoked without a shell, as the repository data boundary.
- 2026-07-21: Chose Git zero-context unified diffs as the source of inline hunk ranges.
- 2026-07-21: Chose a deep `compareFile(fileEntry)` module as the main pipeline and fixture-test seam.
- 2026-07-21: Defined explicit `graph`, `unsupported`, `tooLarge`, and `binary` file-comparison result variants.
- 2026-07-21: Chose Git/source fixtures and matcher invariants plus a focused Playwright UI smoke suite.
