# `@git-diff-view/react` 0.1.7 Integration Research

Research limited to the official `MrWangJustToDo/git-diff-view` repository at tag `v0.1.7` and npm registry metadata for version `0.1.7`.

## Recommendation

Use the direct `data` API with complete old/new file contents when available, one self-contained unified-diff string per file in `hunks`, explicit lowlight language IDs, and the pure CSS build:

```tsx
import { DiffModeEnum, DiffView } from "@git-diff-view/react";
import "@git-diff-view/react/styles/diff-view-pure.css";

<DiffView
  data={{
    oldFile: { fileName: "file.ts", fileLang: "typescript", content: oldContent },
    newFile: { fileName: "file.ts", fileLang: "typescript", content: newContent },
    hunks: [unifiedDiff],
  }}
  diffViewMode={DiffModeEnum.Split}
  diffViewTheme="dark"
  diffViewHighlight
/>
```

The package README uses the same named imports and props. The React entry point also re-exports the core API, including `DiffModeEnum`; there is no default React export. [React README](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/react/readme.md#basic-usage) [React entry point](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/react/src/index.ts)

## API And Data Shape

- `data` is `{ oldFile?, newFile?, hunks: string[] }`. Each file object accepts optional `fileName`, `fileLang`, and `content`, each nullable. Alternatively, pass a preprocessed `DiffFile` through `diffFile`. [React prop type](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/react/src/components/DiffView.tsx#L24-L43)
- Dark split view is `diffViewMode={DiffModeEnum.Split}` plus `diffViewTheme="dark"`; `diffViewHighlight` enables syntax highlighting. The enum also exposes `SplitGitHub`, `SplitGitLab`, and `Unified`; the component's effective default is `SplitGitHub`. [Mode enum](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/utils/src/symbol.ts#L23-L30) [component defaults](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/react/src/components/DiffView.tsx#L360-L372)
- Import exactly one shipped stylesheet. The documented choices are `@git-diff-view/react/styles/diff-view.css` or `@git-diff-view/react/styles/diff-view-pure.css`; the package exports `./styles/*`. Prefer the pure build to avoid Tailwind conflicts. [styling docs](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/react/readme.md#styling) [npm metadata](https://registry.npmjs.org/@git-diff-view/react/0.1.7)

## Unified-Diff String Format

Each `hunks[]` value is independently sent to `DiffParser.parse`, so it must be a self-contained unified-diff text, not merely a bare hunk body. It may begin with optional Git metadata, but it must contain `---` and then `+++` file marker lines before its hunk headers. Official fixtures that split one file into several array entries repeat those two marker lines in every entry. [per-entry parsing](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/core/src/diff-file.ts#L275-L279) [header parser](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/core/src/parse/diff-parse.ts#L184-L230) [multi-entry fixture](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/svelte/src/data.ts#L38-L53)

Minimal valid shape:

```diff
--- a/file.ts
+++ b/file.ts
@@ -1,2 +1,2 @@
 const unchanged = true;
-const value = 1;
+const value = 2;
```

Formatting requirements from the parser:

- A header is `@@ -oldStart,oldCount +newStart,newCount @@` with exactly the shown separators; either `,count` may be omitted and then defaults to `1`. Text after the closing `@@` is accepted as an optional section heading. [hunk regex and parsing](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/core/src/parse/diff-parse.ts#L23-L24) [hunk-header parser](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/core/src/parse/diff-parse.ts#L259-L285)
- Every body line needs its unified-diff prefix: space for context, `-` for deletion, or `+` for addition. `\ No newline at end of file` is recognized and attached to the preceding line. An empty hunk is rejected. [line parsing](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/core/src/parse/diff-parse.ts#L287-L400)
- One string may contain multiple `@@` sections. A full `git diff` file patch, including `diff --git` and `index` lines, is accepted by official examples. Do not put patches for multiple files into one entry because `DiffView` models one old/new file pair. [official full-patch example](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/ui/next-app-example/src/app/Test/page.tsx#L6-L20)

## Are Full Contents Required?

No. The public type makes both file objects and their `content` optional, and the implementation substitutes empty strings. If neither content is supplied, core reconstructs both sides from diff lines and inserts placeholders for lines absent from the patch; it explicitly marks that result as composed from the diff and disables expansion. If one side is supplied, it derives the other side from that content plus the patch. [optional data and defaults](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/react/src/components/DiffView.tsx#L24-L29) [construction](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/react/src/components/DiffView.tsx#L260-L279) [content reconstruction](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/core/src/diff-file.ts#L325-L450)

Supply full old and new contents when available. They preserve unchanged regions outside patch context, allow omitted-context expansion, improve whole-file syntax highlighting, and let development builds detect content/patch mismatches. Hunk-only rendering is supported but cannot recover source text that the patch omitted. [expansion limitation](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/core/src/diff-file.ts#L370-L389) [mismatch checks](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/core/src/diff-file.ts#L459-L474)

## Language Names

`fileLang` is a lowlight/highlight.js language identifier, not a MIME type. Supported names are the package's `DiffHighlighterLang` union, including `typescript`, `ts`, `tsx`, `javascript`, `js`, `jsx`, `python`, `json`, `css`, `markdown`, `yaml`, and the rest of lowlight's registered languages. If omitted, the code uses the filename extension verbatim; if an explicit name is not registered, it warns in development and falls back to automatic detection. Prefer explicit IDs such as `typescript` or `tsx`. [complete language union](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/lowlight/src/lang.ts#L3-L200) [extension inference](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/core/src/parse/diff-tool.ts#L106-L110) [highlighter behavior](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/lowlight/src/index.ts#L97-L126)

## React 19 And Browser Constraints

- Version `0.1.7` declares `react` and `react-dom` peers `^16.8.0 || ^17.0.0 || ^18.0.0 || ^19.0.0`, and upstream develops it against React `^19.2.0`. This workspace's React `19.2.7` satisfies the declared peer range. [npm metadata](https://registry.npmjs.org/@git-diff-view/react/0.1.7) [workspace package](../package.json)
- The distributed React entry is marked `'use client'`. Upstream's RSC example preprocesses with `@git-diff-view/core` on the server, serializes a full bundle, and reconstructs it in a client component; importing `DiffView` itself as a server component is not the demonstrated path. [package build metadata](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/react/package.json#L37-L63) [RSC server example](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/ui/next-app-example/src/app/Test/page.tsx#L8-L28) [RSC client example](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/ui/next-app-example/src/app/Test/view.tsx)
- No browser-version or `engines` requirement is declared in the package metadata. The rendered component does directly use the browser's `ResizeObserver` for split-row height synchronization and widget sizing, so older browsers need a `ResizeObserver` polyfill. [package metadata](https://registry.npmjs.org/@git-diff-view/react/0.1.7) [observer implementation](https://github.com/MrWangJustToDo/git-diff-view/blob/v0.1.7/packages/react/src/hooks/useSyncHeight.ts#L27-L90)
