import { describe, expect, it, vi } from 'vitest'
import type { FileComparison, RevisionComparison } from '../src/model.ts'
import { createComparisonSession } from './comparison-session.ts'

const revisions: RevisionComparison = {
  base: 'base-sha',
  target: 'target-sha',
  baseLabel: 'main',
  targetLabel: 'feature',
  files: [{ id: 'app.ts', status: 'modified', oldPath: 'app.ts', newPath: 'app.ts', supported: true }],
}

describe('comparison session', () => {
  it('compares a file lazily and caches the result', async () => {
    const comparison: FileComparison = { kind: 'binary', file: revisions.files[0], message: 'fixture' }
    const compareFile = vi.fn(async () => comparison)
    const session = createComparisonSession(revisions, compareFile)

    expect(compareFile).not.toHaveBeenCalled()
    expect(await session.getFile('app.ts')).toBe(comparison)
    expect(await session.getFile('app.ts')).toBe(comparison)
    expect(compareFile).toHaveBeenCalledTimes(1)
    expect(compareFile).toHaveBeenCalledWith(revisions.files[0], 'base-sha', 'target-sha')
  })
})
