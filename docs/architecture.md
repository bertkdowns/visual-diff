# Architecture Sketch

## Modules

### Revision Discovery

Resolves two committed revisions and returns serializable changed-file entries using system Git status and rename evidence. It owns Git output parsing and path handling.

### File Comparison

Its external interface is intentionally small:

```ts
compareFile(fileEntry): Promise<FileComparison>
```

The implementation hides revision blob loading, safety limits, Tree-sitter parsing, Merkle fingerprints, contextual one-to-one correspondence, structural relocation, TypeScript declaration projection, Git hunk attachment, collapse summaries, and warnings. This interface is the primary fixture-test surface.

`FileComparison` is a discriminated result with `graph`, `unsupported`, `tooLarge`, and `binary` variants. A `graph` may carry per-snapshot parse warnings because partial output remains useful. Only environmental failures or violated invariants reject the operation.

### Browser Session

Owns the fixed loopback HTTP server, lazy comparison cache, browser launch, and process cleanup. It exposes revision metadata, file discovery results, and serialized file comparisons; it contains no matching rules.

### Browser UI

Renders serializable comparison results and sends navigation/viewport interactions. It does not parse source, invoke Git, or infer correspondence.

The linked snapshot view uses two independent React Flow panes. A lightweight overlay draws focused cross-pane links; the pane controller owns semantic-anchor viewport synchronization.

## Dependency Direction

The CLI composes Revision Discovery, File Comparison, and Browser Session. The Browser UI depends only on wire data. Git and grammar details do not cross into React.

## MVP Implementation

The CLI now composes system-Git revision discovery, the deep file-comparison module, a lazy in-memory session, and a loopback Node HTTP server. The browser renders changed-file navigation and independent React Flow snapshot panes from serialized comparison results. Vite remains build-time tooling only.

## Verification

- Black-box temporary Git repositories cover revision discovery, statuses, renames, and unusual paths.
- Table-driven source pairs exercise the public `compareFile` interface and assert serialized comparison results.
- Invariants enforce deterministic one-to-one correspondence and prohibit links from error-containing subtrees.
- A small Playwright suite covers navigation, lazy loading, semantic viewport synchronization, keyboard access, and change labels.
