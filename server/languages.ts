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
  'export_statement',
  'function_declaration',
  'generator_function_declaration',
  'import_statement',
  'interface_declaration',
  'internal_module',
  'lexical_declaration',
  'method_definition',
  'public_field_definition',
  'type_alias_declaration',
  'variable_declarator',
  'variable_declaration',
])

const pythonDeclarations = new Set([
  'assignment',
  'class_definition',
  'decorated_definition',
  'function_definition',
  'import_from_statement',
  'import_statement',
])

export function languageForPath(path: string | null): LanguageConfig | null {
  if (path?.endsWith('.tsx')) return { id: 'tsx', language: TypeScript.tsx, declarationKinds: typeScriptDeclarations }
  if (path?.endsWith('.ts')) return { id: 'typescript', language: TypeScript.typescript, declarationKinds: typeScriptDeclarations }
  if (path?.endsWith('.py')) return { id: 'python', language: Python, declarationKinds: pythonDeclarations }
  return null
}
