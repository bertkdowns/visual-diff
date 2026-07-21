import { useEffect } from 'react'
import type { DeclarationNode, SourceFile } from './model'
import { LazyGitDiffViewer } from './LazyGitDiffViewer'

export function SourceDiffDialog({ node, base, target, onClose }: {
  node: DeclarationNode
  base: SourceFile | null
  target: SourceFile | null
  onClose: () => void
}) {
  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  const headingId = 'source-diff-heading'
  return (
    <div className="diff-backdrop" onMouseDown={onClose}>
      <section className="source-diff-dialog" role="dialog" aria-modal="true" aria-labelledby={headingId} onMouseDown={(event) => event.stopPropagation()}>
        <header>
          <div><small>{node.kind}</small><h2 id={headingId}>Changes to {node.label}</h2></div>
          <button type="button" onClick={onClose} aria-label="Close source diff">×</button>
        </header>
        <LazyGitDiffViewer oldFile={base} newFile={target} hunks={node.hunks} />
      </section>
    </div>
  )
}
