import type { ChangedFile, FileComparison, RevisionComparison } from '../src/model.ts'

type CompareFile = (file: ChangedFile, base: string, target: string) => Promise<FileComparison>

export function createComparisonSession(revisions: RevisionComparison, compareFile: CompareFile) {
  const cache = new Map<string, Promise<FileComparison>>()

  return {
    summary: revisions,
    getFile(id: string) {
      const file = revisions.files.find((candidate) => candidate.id === id)
      if (!file) return Promise.reject(new Error(`Unknown changed file: ${id}`))
      const existing = cache.get(id)
      if (existing) return existing
      const comparison = compareFile(file, revisions.base, revisions.target)
      cache.set(id, comparison)
      return comparison
    },
  }
}
