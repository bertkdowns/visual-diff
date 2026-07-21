import { execFileSync } from 'node:child_process'
import type { ChangedFile, FileStatus, RevisionComparison } from '../src/model.ts'
import { languageForPath } from './languages.ts'

function git(repository: string, args: string[]) {
  return execFileSync('git', args, { cwd: repository, encoding: 'utf8' })
}

function resolveRevision(repository: string, revision: string) {
  return git(repository, ['rev-parse', '--verify', `${revision}^{commit}`]).trim()
}

function isSupported(path: string | null) {
  return languageForPath(path) !== null
}

function parseChangedFiles(output: string): ChangedFile[] {
  const fields = output.split('\0')
  const files: ChangedFile[] = []

  for (let index = 0; index < fields.length - 1;) {
    const code = fields[index++]
    const kind = code[0]

    if (kind === 'R') {
      const oldPath = fields[index++]
      const newPath = fields[index++]
      files.push({
        id: `${oldPath} -> ${newPath}`,
        status: 'renamed',
        oldPath,
        newPath,
        supported: isSupported(newPath),
        similarity: Number(code.slice(1)),
      })
      continue
    }

    const path = fields[index++]
    const status: FileStatus = kind === 'A' ? 'added' : kind === 'D' ? 'deleted' : 'modified'
    files.push({
      id: path,
      status,
      oldPath: status === 'added' ? null : path,
      newPath: status === 'deleted' ? null : path,
      supported: isSupported(path),
    })
  }

  return files.sort((left, right) => Number(right.supported) - Number(left.supported) || left.id.localeCompare(right.id))
}

export async function discoverRevisionComparison(repository: string, baseRef: string, targetRef: string): Promise<RevisionComparison> {
  const base = resolveRevision(repository, baseRef)
  const target = resolveRevision(repository, targetRef)
  const output = git(repository, ['diff', '--name-status', '-z', '-M', base, target, '--'])
  return { base, target, files: parseChangedFiles(output) }
}
