import { execFileSync } from 'node:child_process'
import type { ChangedFile, SourceHunk } from '../src/model.ts'
import type { RevisionSource } from './file-comparison.ts'

function parseHunks(diff: string): SourceHunk[] {
  const hunks: SourceHunk[] = []
  let current: SourceHunk | null = null

  for (const line of diff.split('\n')) {
    const header = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/)
    if (header) {
      current = {
        oldStart: Number(header[1]),
        oldLines: Number(header[2] ?? 1),
        newStart: Number(header[3]),
        newLines: Number(header[4] ?? 1),
        lines: [],
      }
      hunks.push(current)
      continue
    }
    if (current && (line.startsWith('+') || line.startsWith('-') || line.startsWith(' '))) current.lines.push(line)
  }
  return hunks
}

export function createGitRevisionSource(repository: string): RevisionSource {
  return {
    async readBlob(revision, path) {
      return execFileSync('git', ['show', `${revision}:${path}`], { cwd: repository })
    },
    async readHunks(file: ChangedFile, base: string, target: string) {
      const paths = [...new Set([file.oldPath, file.newPath].filter((path): path is string => path !== null))]
      const diff = execFileSync('git', ['diff', '--no-color', '--no-ext-diff', '--unified=0', base, target, '--', ...paths], {
        cwd: repository,
        encoding: 'utf8',
      })
      return parseHunks(diff)
    },
  }
}
