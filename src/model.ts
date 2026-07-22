export type ChangeKind = 'added' | 'removed' | 'unchanged'

export type FileStatus = 'added' | 'deleted' | 'modified' | 'renamed'

export type ChangedFile = {
  id: string
  status: FileStatus
  oldPath: string | null
  newPath: string | null
  supported: boolean
  similarity?: number
  linesAdded?: number | null
  linesDeleted?: number | null
}

export type RevisionComparison = {
  base: string
  target: string
  baseLabel: string
  targetLabel: string
  files: ChangedFile[]
  initialFileId?: string
}

export type SourceHunk = {
  oldStart: number
  oldLines: number
  newStart: number
  newLines: number
  lines: string[]
}

export type DeclarationNode = {
  id: string
  parentId: string | null
  kind: string
  label: string
  startLine: number
  endLine: number
  change: ChangeKind
  correspondenceId: string | null
  relocated: boolean
  emphasis: 'direct' | 'context'
  collapsed: boolean
  hunks: SourceHunk[]
}

export type SyntaxSnapshot = {
  revision: string
  path: string | null
  absent: boolean
  warning: string | null
  errors: Array<{ startLine: number; endLine: number }>
  content: string
  nodes: DeclarationNode[]
}

export type SourceFile = { fileName: string; content: string }

export type GraphComparison = {
  kind: 'graph'
  file: ChangedFile
  hunks: SourceHunk[]
  base: SyntaxSnapshot
  target: SyntaxSnapshot
}

export type FileComparison = GraphComparison | {
  kind: 'binary'
  file: ChangedFile
  message: string
} | {
  kind: 'sourceDiff'
  reason: 'unsupported'
  file: ChangedFile
  oldFile: SourceFile | null
  newFile: SourceFile | null
  hunks: SourceHunk[]
} | {
  kind: 'tooLarge'
  file: ChangedFile
  message: string
  hunks: SourceHunk[]
}
