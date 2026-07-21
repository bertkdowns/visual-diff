# Concepts and Open Questions

## Proposed Pipeline

1. Resolve two user-supplied Git refs to immutable revisions.
2. Discover changed files and classify file additions, removals, renames, and binary files.
3. Load blobs directly from Git without checking out either revision.
4. Select a grammar and produce a syntax snapshot for each text blob.
5. Establish node correspondence across snapshots.
6. Classify unmatched and corresponding nodes.
7. Reduce or group the result into a comprehensible graph.
8. Serve the graph data to a local browser UI and clean up when the CLI exits.

Repository operations invoke the installed system `git` executable with argument arrays, never interpolated shell commands. Git is the authority for ref resolution, changed-file status, rename evidence, attributes, and blob content.

The two CLI arguments resolve directly to endpoint commits and those exact revisions are compared. A future explicit `--merge-base` mode may support branch-introduced-change workflows, but ref type never changes comparison semantics implicitly.

MVP revisions must resolve to commits. Uncommitted working-tree and staged-index snapshots are future explicit modes rather than implicit ref values.

## The Hard Problem

Parsing is deterministic; correspondence is not. Position-based matching fails when siblings are inserted. Text hashes fail when a node is edited. Type-only matching is ambiguous. A useful matcher will likely combine exact subtree hashes, parent correspondence, field names, sibling order, stable declarations such as function names, and a bounded tree-edit-distance fallback.

For the MVP, correspondence is deliberately limited to exact parsed syntax: the complete Tree-sitter subtree shape and token text must agree. Operators and comments are significant, while whitespace not represented by the grammar is ignored. An edited construct is represented as a removed base node and an added target node rather than a modified node. Inferred construct identity, including confidence and supporting evidence for edits, renames, and moves, is deferred until the exact matcher and linked view prove useful.

The MVP uses exact subtree anchors only. It does not add type/order alignment or fuzzy construct correspondence around those anchors. Concrete UX failures should justify any later heuristic layer.

Exact correspondence is one-to-one. The matcher pairs larger exact subtrees before their descendants. When identical candidates remain, it prefers nodes beneath already-corresponding parents and then the closest sibling order; context disambiguates exact candidates but never makes non-identical syntax correspond.

Exact candidates are indexed with bottom-up SHA-256 Merkle fingerprints. A fingerprint includes grammar identity, node type, field relationship, named/anonymous status, ordered child fingerprints, and leaf token bytes.

An exact subtree remains classified as unchanged when it moves. A separate structural-relocation indicator records a changed corresponding parent or sibling position; movement is metadata rather than a mutually exclusive change classification.

MVP node correspondence is file-local within one Git-paired navigator entry. Exact declarations moved between files are removed and added; repository-wide exact relocation is a future indexing feature.

## Resolved Comparison Model

The primary representation is a linked snapshot view: base and target syntax snapshots remain distinct and appear side by side. Corresponding nodes can be connected across snapshots, and navigating one viewport keeps the other viewport appropriately synchronized. This preserves both sources as evidence and leaves room to represent moves and renames without manufacturing a canonical merged tree.

A single merged tree remains a possible future view, not the initial data model.

The linked panes use semantic viewport synchronization. They share zoom, panning aligns the nearest visible corresponding subtree rather than copying raw pixel offsets, and selecting a node centers its counterpart when one exists.

Both declaration trees use top-to-bottom source order. Correspondence links cross horizontally between panes; layout must not reorder declarations merely to reduce edge crossings.

Maximal unchanged declaration subtrees collapse into summary nodes by default. Changed declarations and their minimal ancestor paths remain visible, and collapsed summaries retain exact correspondence for viewport synchronization and can be expanded.

Cross-pane correspondence links appear for the hovered or selected declaration and its ancestor path. An explicit toggle reveals every visible link; all links are not continuously shown by default.

Change classification is encoded redundantly with color, a compact `+`, `-`, or `=` marker, and accessible text. Structural relocation uses a separate arrow badge rather than another mutually exclusive change color.

The CLI discovers all files changed between the two revisions. The browser presents a changed-file navigator and renders one file's linked snapshot view at a time; `--file` remains an optional way to focus the initial result. The product does not combine the whole repository into one syntax graph.

The browser also projects changed paths into a collapsible repository structure graph in the resizable left column. It contains changed files and only the ancestor folders required to locate them; unchanged files and unrelated folders are absent. Folder nodes show recursive changed-file counts and support recursive expansion/collapse. Selecting a file node opens its linked syntax view.

Changed-file metadata is discovered eagerly, but supported files are parsed and matched on first selection. Results are cached in memory for the CLI session; resolved revisions are immutable, so no cache invalidation is needed within that session.

After discovery, the browser keeps a compact repository summary visible and automatically loads the first supported changed file. An optional `--file` argument selects that navigator entry initially.

Git's similarity-based rename detection may pair an old and new path into one navigator entry. That file-level evidence remains separate from syntax-node correspondence and is exposed as Git-derived rename information.

Wholly added or deleted files retain both snapshot panes. The absent side displays an explicit file-absent state, every declaration on the existing side is added or removed, and viewport synchronization and correspondence links are disabled for that entry.

The MVP parses TypeScript, TSX, and Python. All changed files remain visible in the navigator, but files without a supported grammar have an explicit unsupported state rather than being omitted or rendered as syntax.

Tree-sitter error recovery may produce a partial graph. Each affected snapshot displays a parse warning, error ranges remain available as source hunks, and any subtree containing `ERROR` or missing nodes is ineligible for exact correspondence. Trustworthy declarations outside those regions still render.

Each snapshot has default safety limits of 1 MiB and 25,000 concrete syntax nodes. Exceeding either limit uses a source-diff fallback while keeping the file in the navigator; an explicit CLI option may override the limits.

The MVP serves the browser UI from a fixed loopback-only localhost port without a session token. Repository data exists for the CLI process lifetime and is cleaned up when that process exits; LAN binding and persistent reports are outside the baseline.

If the default port is occupied, the CLI fails with an actionable message. A `--port` option provides an explicit override; the CLI neither scans for another port nor attempts to reuse an existing process.

The fixed default endpoint is `127.0.0.1:41720`.

The intended distribution is a prebuilt npm CLI package, invokable through `npx` or global installation. It ships bundled browser assets and declares the native Tree-sitter runtime and TypeScript grammar as package dependencies.

## Change Emphasis

Exact subtree correspondence means a changed token also leaves each containing ancestor unmatched. Those nodes retain strict removed or added classifications, but the linked view distinguishes direct change from ancestor context. Direct changed regions receive strong color; unmatched containers that contain corresponding descendants receive a muted outline. This presentation does not introduce a `modified` classification.

## Display Projection

The matcher consumes complete Tree-sitter structure and tokens, but the default graph projects changed high-level declarations only. Statements, expressions, punctuation, imports, ordinary assignments, and unaffected declaration leaves do not become first-class React Flow nodes; their changes are summarized by the containing high-level declaration.

For TypeScript, the projection contains functions, classes, methods, callable arrow-function variables and fields, type aliases, interfaces, enums, and namespaces beneath a file root. Ordinary variables and imports are excluded.

For Python, the projection contains classes and functions at every nesting level beneath a file root. Imports and assignments are excluded.

When internal syntax changes, removed and added high-level declarations open their attached Git hunks in a side-by-side source dialog with base/target line numbers; hunk text is not embedded in graph cards. Expanding a declaration into a lower-level syntax graph is a future feature rather than MVP scope.

Conventional line-diff hunks provide display context, not node correspondence. Removed lines attach to their enclosing base declarations and added lines to their enclosing target declarations; hunk alignment never creates a cross-snapshot syntax identity link.

Git produces zero-context unified hunks with precise old/new line ranges. The UI may read additional surrounding lines from the revision blobs, but display context does not alter hunk boundaries.

## Scenarios to Resolve

- A function moves unchanged to another file.
- A function is renamed but its body is unchanged.
- A parameter is inserted first, shifting every later child index.
- Formatting and comments change without named syntax changing.
- A file is renamed and edited in the same commit.
- Parsing succeeds with error nodes on one side.
- Generated or minified files produce tens of thousands of nodes.
- The two refs use different grammar versions or even different file languages.
