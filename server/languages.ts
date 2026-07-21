import TypeScript from 'tree-sitter-typescript'
import Python from 'tree-sitter-python'

export type LanguageConfig = {
  id: 'typescript' | 'tsx' | 'python'
  language: unknown
  declarationKinds: ReadonlySet<string>
}

const typeScriptDeclarations = new Set([
  'class_declaration',
  'enum_declaration',
  'function_declaration',
  'generator_function_declaration',
  'interface_declaration',
  'internal_module',
  'method_definition',
  'type_alias_declaration',
])

const pythonDeclarations = new Set([
  'class_definition',
  'function_definition',
])

export function languageForPath(path: string | null): LanguageConfig | null {
  if (path?.endsWith('.tsx')) return { id: 'tsx', language: TypeScript.tsx, declarationKinds: typeScriptDeclarations }
  if (path?.endsWith('.ts')) return { id: 'typescript', language: TypeScript.typescript, declarationKinds: typeScriptDeclarations }
  if (path?.endsWith('.py')) return { id: 'python', language: Python, declarationKinds: pythonDeclarations }
  return null
}
