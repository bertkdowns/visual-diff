import { createHash } from 'node:crypto'
import Parser, { type SyntaxNode } from 'tree-sitter'
import type {
  ChangedFile,
  ChangeKind,
  DeclarationNode,
  FileComparison,
  SourceHunk,
  SyntaxSnapshot,
} from '../src/model.ts'
import { languageForPath, type LanguageConfig } from './languages.ts'

export type RevisionSource = {
  readBlob(revision: string, path: string): Promise<Buffer>
  readHunks(file: ChangedFile, base: string, target: string): Promise<SourceHunk[]>
}

type ParsedDeclaration = {
  id: string
  parentId: string | null
  kind: string
  label: string
  startLine: number
  endLine: number
  startIndex: number
  endIndex: number
  siblingIndex: number
  fingerprint: string
  hasError: boolean
  children: string[]
}

function fingerprint(node: SyntaxNode, grammar: string, field = ''): { hash: string; hasError: boolean; count: number } {
  let hasError = node.isError || node.isMissing
  let count = 1
  const hash = createHash('sha256')
  hash.update(`${grammar}\0${field}\0${node.type}\0${node.isNamed ? 'named' : 'anonymous'}\0`)

  if (node.childCount === 0) hash.update(node.text)
  node.children.forEach((child, index) => {
    const result = fingerprint(child, grammar, node.fieldNameForChild(index) ?? '')
    hash.update(result.hash)
    hasError ||= result.hasError
    count += result.count
  })
  return { hash: hash.digest('hex'), hasError, count }
}

function declarationLabel(node: SyntaxNode) {
  const named = node.childForFieldName('name')
  if (named) return named.text

  const declarator = node.namedChildren.find((child) => child.type === 'variable_declarator')
  const declaratorName = declarator?.childForFieldName('name')
  if (declaratorName) return declaratorName.text

  if (node.type === 'assignment') return node.childForFieldName('left')?.text ?? 'assignment'
  if (node.type === 'decorated_definition') {
    const definition = node.namedChildren.find((child) => child.type === 'function_definition' || child.type === 'class_definition')
    return definition?.childForFieldName('name')?.text ?? 'decorated definition'
  }

  if (node.type === 'import_statement' || node.type === 'export_statement') {
    return node.text.split('\n', 1)[0].slice(0, 80)
  }
  return node.type
}

function isProjectedDeclaration(node: SyntaxNode, config: LanguageConfig) {
  if (config.declarationKinds.has(node.type)) return true
  if (config.id === 'python') return false
  if (node.type !== 'variable_declarator' && node.type !== 'public_field_definition') return false
  const value = node.childForFieldName('value')
  return value?.type === 'arrow_function' || value?.type === 'function_expression' || value?.type === 'generator_function'
}

function projectedKind(node: SyntaxNode) {
  if (node.type === 'variable_declarator') return 'callable_declaration'
  if (node.type === 'public_field_definition') return 'callable_method'
  return node.type
}

function parseSnapshot(source: string, config: LanguageConfig, side: 'base' | 'target') {
  const parser = new Parser()
  parser.setLanguage(config.language)
  const tree = parser.parse(source, undefined, { bufferSize: Math.max(32 * 1024, Buffer.byteLength(source) + 1) })
  const rootFingerprint = fingerprint(tree.rootNode, config.id)
  const declarations: ParsedDeclaration[] = []
  const errors: Array<{ startLine: number; endLine: number }> = []

  function visit(node: SyntaxNode, parentId: string | null, siblingIndex: number) {
    if (node.isError || node.isMissing) errors.push({ startLine: node.startPosition.row + 1, endLine: node.endPosition.row + 1 })
    const isDeclaration = isProjectedDeclaration(node, config)
    const id = isDeclaration ? `${side}:${node.startIndex}:${node.endIndex}:${node.type}` : null
    const nextParent = id ?? parentId

    if (id) {
      const result = fingerprint(node, config.id)
      declarations.push({
        id,
        parentId,
        kind: projectedKind(node),
        label: declarationLabel(node),
        startLine: node.startPosition.row + 1,
        endLine: node.endPosition.row + 1,
        startIndex: node.startIndex,
        endIndex: node.endIndex,
        siblingIndex,
        fingerprint: result.hash,
        hasError: result.hasError,
        children: [],
      })
    }

    let declarationSibling = 0
    node.namedChildren.forEach((child) => {
      const childIsDeclaration = isProjectedDeclaration(child, config)
      visit(child, nextParent, childIsDeclaration ? declarationSibling++ : siblingIndex)
    })
  }

  const rootId = `${side}:root`
  declarations.push({
    id: rootId,
    parentId: null,
    kind: 'file',
    label: 'file',
    startLine: 1,
    endLine: tree.rootNode.endPosition.row + 1,
    startIndex: 0,
    endIndex: source.length,
    siblingIndex: 0,
    fingerprint: rootFingerprint.hash,
    hasError: rootFingerprint.hasError,
    children: [],
  })
  tree.rootNode.namedChildren.forEach((child, index) => visit(child, rootId, index))

  const byId = new Map(declarations.map((node) => [node.id, node]))
  declarations.forEach((node) => {
    if (node.parentId) byId.get(node.parentId)?.children.push(node.id)
  })
  return { declarations, count: rootFingerprint.count, hasError: rootFingerprint.hasError, errors }
}

function classifySnapshots(base: ParsedDeclaration[], target: ParsedDeclaration[], hunks: SourceHunk[]) {
  const baseById = new Map(base.map((node) => [node.id, node]))
  const targetById = new Map(target.map((node) => [node.id, node]))
  const targetsByFingerprint = new Map<string, ParsedDeclaration[]>()
  target.forEach((node) => {
    if (!node.hasError) targetsByFingerprint.set(node.fingerprint, [...(targetsByFingerprint.get(node.fingerprint) ?? []), node])
  })

  const baseToTarget = new Map<string, string>()
  const targetToBase = new Map<string, string>()
  const orderedBase = [...base].filter((node) => !node.hasError).sort((left, right) => (right.endIndex - right.startIndex) - (left.endIndex - left.startIndex))

  for (const baseNode of orderedBase) {
    const candidates = (targetsByFingerprint.get(baseNode.fingerprint) ?? []).filter((node) => !targetToBase.has(node.id))
    if (candidates.length === 0) continue
    const expectedParent = baseNode.parentId ? baseToTarget.get(baseNode.parentId) : null
    candidates.sort((left, right) => {
      const leftParent = Number(left.parentId === expectedParent)
      const rightParent = Number(right.parentId === expectedParent)
      return rightParent - leftParent || Math.abs(left.siblingIndex - baseNode.siblingIndex) - Math.abs(right.siblingIndex - baseNode.siblingIndex)
    })
    const targetNode = candidates[0]
    baseToTarget.set(baseNode.id, targetNode.id)
    targetToBase.set(targetNode.id, baseNode.id)
  }

  const relocationCache = new Map<string, boolean>()
  function matchedSiblingOrdinal(node: ParsedDeclaration, nodes: Map<string, ParsedDeclaration>, links: Map<string, string>) {
    return [...nodes.values()]
      .filter((candidate) => candidate.parentId === node.parentId && links.has(candidate.id))
      .sort((left, right) => left.siblingIndex - right.siblingIndex)
      .findIndex((candidate) => candidate.id === node.id)
  }

  function isRelocated(node: ParsedDeclaration, side: 'base' | 'target'): boolean {
    const key = `${side}:${node.id}`
    const cached = relocationCache.get(key)
    if (cached !== undefined) return cached
    const links = side === 'base' ? baseToTarget : targetToBase
    const reverseLinks = side === 'base' ? targetToBase : baseToTarget
    const otherNodes = side === 'base' ? targetById : baseById
    const ownNodes = side === 'base' ? baseById : targetById
    const counterpartId = links.get(node.id)
    const counterpart = counterpartId ? otherNodes.get(counterpartId) : null
    if (!counterpart) return false
    const parent = node.parentId ? ownNodes.get(node.parentId) : null
    const expectedParent = parent?.kind === 'file'
      ? `${side === 'base' ? 'target' : 'base'}:root`
      : node.parentId ? links.get(node.parentId) ?? null : null
    const siblingOrderChanged = matchedSiblingOrdinal(node, ownNodes, links) !== matchedSiblingOrdinal(counterpart, otherNodes, reverseLinks)
    const relocated = counterpart.parentId !== expectedParent || siblingOrderChanged || Boolean(parent && isRelocated(parent, side))
    relocationCache.set(key, relocated)
    return relocated
  }

  function build(node: ParsedDeclaration, side: 'base' | 'target'): DeclarationNode {
    const correspondenceId = side === 'base' ? baseToTarget.get(node.id) ?? null : targetToBase.get(node.id) ?? null
    const change: ChangeKind = correspondenceId ? 'unchanged' : side === 'base' ? 'removed' : 'added'
    const counterpart = correspondenceId ? (side === 'base' ? targetById : baseById).get(correspondenceId) : null
    const relocated = Boolean(counterpart && isRelocated(node, side))
    const ownHunks = hunks.filter((hunk) => {
      const start = side === 'base' ? hunk.oldStart : hunk.newStart
      const lines = side === 'base' ? hunk.oldLines : hunk.newLines
      return lines > 0 && start <= node.endLine && start + lines - 1 >= node.startLine
    })
    const hasCorrespondingDescendant = node.children.some((childId) => {
      const child = (side === 'base' ? baseById : targetById).get(childId)
      return child && (side === 'base' ? baseToTarget.has(child.id) : targetToBase.has(child.id))
    })
    const allChildrenUnchanged = node.children.every((childId) => side === 'base' ? baseToTarget.has(childId) : targetToBase.has(childId))
    return {
      id: node.id,
      parentId: node.parentId,
      kind: node.kind,
      label: node.label,
      startLine: node.startLine,
      endLine: node.endLine,
      change,
      correspondenceId,
      relocated,
      emphasis: change !== 'unchanged' && hasCorrespondingDescendant ? 'context' : 'direct',
      collapsed: change === 'unchanged' && node.children.length > 0 && allChildrenUnchanged,
      hunks: ownHunks,
    }
  }

  return {
    base: base.map((node) => build(node, 'base')),
    target: target.map((node) => build(node, 'target')),
  }
}

export function createFileComparator(source: RevisionSource, limits = { bytes: 1024 * 1024, nodes: 25_000 }) {
  return async function compareFile(file: ChangedFile, baseRevision: string, targetRevision: string): Promise<FileComparison> {
    const [baseBuffer, targetBuffer] = await Promise.all([
      file.oldPath ? source.readBlob(baseRevision, file.oldPath) : Promise.resolve(Buffer.alloc(0)),
      file.newPath ? source.readBlob(targetRevision, file.newPath) : Promise.resolve(Buffer.alloc(0)),
    ])
    if (baseBuffer.includes(0) || targetBuffer.includes(0)) return { kind: 'binary', file, message: 'Binary files cannot be parsed as syntax.' }
    const hunks = await source.readHunks(file, baseRevision, targetRevision)
    if (baseBuffer.length > limits.bytes || targetBuffer.length > limits.bytes) return { kind: 'tooLarge', file, message: `File exceeds the ${limits.bytes} byte safety limit.`, hunks }
    const baseContent = baseBuffer.toString('utf8')
    const targetContent = targetBuffer.toString('utf8')
    if (!file.supported) return {
      kind: 'sourceDiff',
      reason: 'unsupported',
      file,
      oldFile: file.oldPath ? { fileName: file.oldPath, content: baseContent } : null,
      newFile: file.newPath ? { fileName: file.newPath, content: targetContent } : null,
      hunks,
    }

    const baseLanguage = languageForPath(file.oldPath)
    const targetLanguage = languageForPath(file.newPath)
    const baseParsed = file.oldPath && baseLanguage ? parseSnapshot(baseContent, baseLanguage, 'base') : { declarations: [], count: 0, hasError: false, errors: [] }
    const targetParsed = file.newPath && targetLanguage ? parseSnapshot(targetContent, targetLanguage, 'target') : { declarations: [], count: 0, hasError: false, errors: [] }
    if (baseParsed.count > limits.nodes || targetParsed.count > limits.nodes) return { kind: 'tooLarge', file, message: `File exceeds the ${limits.nodes} syntax-node safety limit.`, hunks }

    const nodes = classifySnapshots(baseParsed.declarations, targetParsed.declarations, hunks)
    const base: SyntaxSnapshot = { revision: baseRevision, path: file.oldPath, absent: !file.oldPath, warning: baseParsed.hasError ? 'Tree-sitter recovered from syntax errors in this snapshot.' : null, errors: baseParsed.errors, content: baseContent, nodes: nodes.base }
    const target: SyntaxSnapshot = { revision: targetRevision, path: file.newPath, absent: !file.newPath, warning: targetParsed.hasError ? 'Tree-sitter recovered from syntax errors in this snapshot.' : null, errors: targetParsed.errors, content: targetContent, nodes: nodes.target }
    return { kind: 'graph', file, hunks, base, target }
  }
}
