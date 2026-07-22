import { execFileSync } from 'node:child_process'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { discoverRevisionComparison } from './revision-discovery.ts'

function git(repository: string, ...args: string[]) {
  return execFileSync('git', args, { cwd: repository, encoding: 'utf8' }).trim()
}

describe('discoverRevisionComparison', () => {
  it('resolves committed endpoints and discovers supported and unsupported changes', async () => {
    const repository = await mkdtemp(join(tmpdir(), 'syntax-diff-git-'))
    git(repository, 'init', '-q')
    await writeFile(join(repository, 'app.ts'), 'export const answer = 41\n')
    await writeFile(join(repository, 'notes.md'), '# Before\n')
    git(repository, 'add', '.')
    git(repository, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'base')
    const base = git(repository, 'rev-parse', 'HEAD')

    await writeFile(join(repository, 'app.ts'), 'export const answer = 42\n')
    await writeFile(join(repository, 'notes.md'), '# After\n')
    git(repository, 'add', '.')
    git(repository, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'target')
    const target = git(repository, 'rev-parse', 'HEAD')

    const result = await discoverRevisionComparison(repository, 'HEAD~1', 'HEAD')

    expect(result).toEqual({
      base,
      target,
      baseLabel: 'HEAD~1',
      targetLabel: 'HEAD',
      files: [
        { id: 'app.ts', status: 'modified', oldPath: 'app.ts', newPath: 'app.ts', supported: true, linesAdded: 1, linesDeleted: 1 },
        { id: 'notes.md', status: 'modified', oldPath: 'notes.md', newPath: 'notes.md', supported: false, linesAdded: 1, linesDeleted: 1 },
      ],
    })
  })

  it('keeps a Git-detected rename as one changed-file entry', async () => {
    const repository = await mkdtemp(join(tmpdir(), 'syntax-diff-rename-'))
    git(repository, 'init', '-q')
    await writeFile(join(repository, 'before.ts'), 'export function stable() { return 1 }\n')
    git(repository, 'add', '.')
    git(repository, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'base')
    git(repository, 'mv', 'before.ts', 'after.ts')
    git(repository, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qam', 'rename')

    const result = await discoverRevisionComparison(repository, 'HEAD~1', 'HEAD')

    expect(result.files).toEqual([{
      id: 'before.ts -> after.ts',
      status: 'renamed',
      oldPath: 'before.ts',
      newPath: 'after.ts',
      supported: true,
      similarity: 100,
      linesAdded: 0,
      linesDeleted: 0,
    }])
  })

  it('recognizes Python files as supported syntax', async () => {
    const repository = await mkdtemp(join(tmpdir(), 'syntax-diff-python-'))
    git(repository, 'init', '-q')
    await writeFile(join(repository, 'example.py'), 'def answer():\n    return 41\n')
    git(repository, 'add', '.')
    git(repository, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'base')
    await writeFile(join(repository, 'example.py'), 'def answer():\n    return 42\n')
    git(repository, 'add', '.')
    git(repository, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'target')

    const result = await discoverRevisionComparison(repository, 'HEAD~1', 'HEAD')

    expect(result.files[0]).toMatchObject({ id: 'example.py', supported: true })
  })
})
