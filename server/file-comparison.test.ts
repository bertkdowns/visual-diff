import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ChangedFile } from '../src/model.ts'
import { createFileComparator, type RevisionSource } from './file-comparison.ts'
import { createGitRevisionSource } from './git-revision-source.ts'
import { discoverRevisionComparison } from './revision-discovery.ts'

function source(base: string, target: string): RevisionSource {
  return {
    async readBlob(revision) {
      return Buffer.from(revision === 'base' ? base : target)
    },
    async readHunks() {
      return []
    },
  }
}

const file: ChangedFile = {
  id: 'src/example.ts',
  status: 'modified',
  oldPath: 'src/example.ts',
  newPath: 'src/example.ts',
  supported: true,
}

describe('compareFile', () => {
  it('corresponds exact declarations and classifies a new declaration as added', async () => {
    const compareFile = createFileComparator(source(
      'export function greet() { return "hello" }\n',
      'export const answer = 42\nexport function greet() { return "hello" }\n',
    ))

    const result = await compareFile(file, 'base', 'target')

    expect(result.kind).toBe('graph')
    if (result.kind !== 'graph') return
    const baseGreet = result.base.nodes.find((node) => node.label === 'greet')
    const targetGreet = result.target.nodes.find((node) => node.label === 'greet')
    const answer = result.target.nodes.find((node) => node.label === 'answer')
    expect(baseGreet).toMatchObject({ change: 'unchanged', correspondenceId: targetGreet?.id, relocated: false })
    expect(targetGreet).toMatchObject({ change: 'unchanged', correspondenceId: baseGreet?.id })
    expect(answer).toMatchObject({ kind: 'lexical_declaration', change: 'added', correspondenceId: null })
  })

  it('attaches Git source hunks without corresponding edited declarations', async () => {
    const repository = await mkdtemp(join(tmpdir(), 'syntax-diff-compare-'))
    const git = (...args: string[]) => execFileSync('git', args, { cwd: repository, encoding: 'utf8' }).trim()
    git('init', '-q')
    await writeFile(join(repository, 'greet.ts'), 'export function greet() { return "hello" }\n')
    git('add', '.')
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'base')
    await writeFile(join(repository, 'greet.ts'), 'export function greet() { return "welcome" }\n')
    git('add', '.')
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'target')
    const revisions = await discoverRevisionComparison(repository, 'HEAD~1', 'HEAD')
    const compareFile = createFileComparator(createGitRevisionSource(repository))

    const result = await compareFile(revisions.files[0], revisions.base, revisions.target)

    expect(result.kind).toBe('graph')
    if (result.kind !== 'graph') return
    const baseGreet = result.base.nodes.find((node) => node.label === 'greet')
    const targetGreet = result.target.nodes.find((node) => node.label === 'greet')
    expect(baseGreet).toMatchObject({ change: 'removed', correspondenceId: null })
    expect(targetGreet).toMatchObject({ change: 'added', correspondenceId: null })
    expect(baseGreet?.hunks[0].lines).toContain('-export function greet() { return "hello" }')
    expect(targetGreet?.hunks[0].lines).toContain('+export function greet() { return "welcome" }')
  })

  it('marks an exact declaration as relocated when its declaration ancestor moves', async () => {
    const first = 'export function first() { return 1 }\n'
    const second = 'export function second() { return 2 }\n'
    const compareFile = createFileComparator(source(first + second, second + first))

    const result = await compareFile(file, 'base', 'target')

    expect(result.kind).toBe('graph')
    if (result.kind !== 'graph') return
    expect(result.target.nodes.find((node) => node.label === 'first')).toMatchObject({
      change: 'unchanged',
      relocated: true,
    })
  })

  it('parses Python classes, nested functions, imports, and added functions', async () => {
    const pythonFile: ChangedFile = {
      id: 'example.py', status: 'modified', oldPath: 'example.py', newPath: 'example.py', supported: true,
    }
    const stable = 'import os\n\nclass Greeter:\n    def greet(self):\n        return "hello"\n'
    const compareFile = createFileComparator(source(stable, `${stable}\ndef answer():\n    return 42\n`))

    const result = await compareFile(pythonFile, 'base', 'target')

    expect(result.kind).toBe('graph')
    if (result.kind !== 'graph') return
    expect(result.target.nodes.find((node) => node.label === 'Greeter')).toMatchObject({ kind: 'class_definition', change: 'unchanged' })
    expect(result.target.nodes.find((node) => node.label === 'greet')).toMatchObject({ kind: 'function_definition', change: 'unchanged' })
    expect(result.target.nodes.find((node) => node.label === 'answer')).toMatchObject({ kind: 'function_definition', change: 'added' })
  })
})
