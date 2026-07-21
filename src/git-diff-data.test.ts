import { describe, expect, it } from 'vitest'
import { unifiedHunks } from './git-diff-data.ts'

describe('unifiedHunks', () => {
  it('wraps every Git hunk with the file markers required by git-diff-view', () => {
    const result = unifiedHunks(
      { fileName: 'src/example.ts', content: 'const value = 1\n' },
      { fileName: 'src/example.ts', content: 'const value = 2\n' },
      [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: ['-const value = 1', '+const value = 2'] }],
    )

    expect(result).toEqual([[
      '--- a/src/example.ts',
      '+++ b/src/example.ts',
      '@@ -1,1 +1,1 @@',
      '-const value = 1',
      '+const value = 2',
    ].join('\n')])
  })
})
