# Syntax Diff

Syntax Diff is a local CLI and browser app for comparing code structure at two committed Git revisions. It uses Tree-sitter for concrete syntax and React Flow for a linked, side-by-side declaration view.

## Develop

Requires Node.js 22 or newer and system Git.

```sh
npm install
npm test
npm run build
npm run cli -- main feature/my-change
```

Use `--file src/example.ts` to focus an initially selected changed file, `--port 41721` to override the fixed port, or `--no-open` to suppress browser launch.

## MVP Behavior

- Discovers all files changed between two directly resolved endpoint commits, including Git-detected renames.
- Parses TypeScript, TSX, and Python lazily; unsupported, binary, and oversized files remain visible with explicit fallback states.
- Matches exact syntax with full-tree SHA-256 Merkle fingerprints. Edited declarations remain removed/added; exact moves are marked as structural relocation.
- Projects nested symbols and import/export statements into separate base and target panes.
- Collapses unchanged declaration subtrees, attaches Git source hunks to changed declarations, and synchronizes pane navigation through exact anchors.
- Serves only on `127.0.0.1:41720` by default and fails clearly on port conflicts.

## Package

`npm run build` creates browser assets in `dist/` and the prebuilt npm executable in `dist-cli/`. The intended published command is:

```sh
npx syntax-diff <base> <target>
```

See [`docs/library-review.md`](docs/library-review.md), [`docs/concepts.md`](docs/concepts.md), [`docs/directions.md`](docs/directions.md), and [`docs/architecture.md`](docs/architecture.md).
