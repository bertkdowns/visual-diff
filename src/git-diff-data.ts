import type { SourceFile, SourceHunk } from './model'

function marker(side: 'a' | 'b', file: SourceFile | null) {
  return file ? `${side}/${file.fileName}` : '/dev/null'
}

export function unifiedHunks(oldFile: SourceFile | null, newFile: SourceFile | null, hunks: SourceHunk[]) {
  return hunks.map((hunk) => [
    `--- ${marker('a', oldFile)}`,
    `+++ ${marker('b', newFile)}`,
    `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@`,
    ...hunk.lines,
  ].join('\n'))
}
