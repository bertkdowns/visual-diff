import { lazy, Suspense } from 'react'
import type { SourceFile, SourceHunk } from './model'

const Viewer = lazy(() => import('./GitDiffViewer').then((module) => ({ default: module.GitDiffViewer })))

export function LazyGitDiffViewer(props: { oldFile: SourceFile | null; newFile: SourceFile | null; hunks: SourceHunk[] }) {
  return <Suspense fallback={<div className="diff-loading">Loading source diff…</div>}><Viewer {...props} /></Suspense>
}
