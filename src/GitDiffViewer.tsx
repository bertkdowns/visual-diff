import { DiffModeEnum, DiffView } from '@git-diff-view/react'
import '@git-diff-view/react/styles/diff-view-pure.css'
import type { SourceFile, SourceHunk } from './model'
import { unifiedHunks } from './git-diff-data'

function languageForFile(path: string) {
  const extension = path.split('.').at(-1)?.toLowerCase()
  if (extension === 'ts') return 'typescript'
  if (extension === 'py') return 'python'
  return extension
}

export function GitDiffViewer({ oldFile, newFile, hunks }: {
  oldFile: SourceFile | null
  newFile: SourceFile | null
  hunks: SourceHunk[]
}) {
  return (
    <div className="git-diff-viewer">
      <DiffView
        data={{
          oldFile: oldFile ? { ...oldFile, fileLang: languageForFile(oldFile.fileName) } : undefined,
          newFile: newFile ? { ...newFile, fileLang: languageForFile(newFile.fileName) } : undefined,
          hunks: unifiedHunks(oldFile, newFile, hunks),
        }}
        diffViewMode={DiffModeEnum.Split}
        diffViewTheme="dark"
        diffViewHighlight
        diffViewWrap
      />
    </div>
  )
}
