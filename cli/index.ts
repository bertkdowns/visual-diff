#!/usr/bin/env node
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Command } from 'commander'
import { startBrowserSession } from '../server/browser-session.ts'
import { createComparisonSession } from '../server/comparison-session.ts'
import { createFileComparator } from '../server/file-comparison.ts'
import { createGitRevisionSource } from '../server/git-revision-source.ts'
import { discoverRevisionComparison } from '../server/revision-discovery.ts'

const program = new Command()
  .name('syntax-diff')
  .description('Visualize syntax differences between two committed Git revisions')
  .argument('<base>', 'base branch, tag, or commit')
  .argument('<target>', 'target branch, tag, or commit')
  .option('-f, --file <path>', 'initial changed file to focus')
  .option('-p, --port <number>', 'localhost port', '41720')
  .option('--max-bytes <number>', 'per-snapshot byte safety limit', String(1024 * 1024))
  .option('--max-nodes <number>', 'per-snapshot syntax-node safety limit', '25000')
  .option('--no-open', 'do not open the browser')
  .option('--debug', 'print stack traces for failures')
  .parse()

const [baseRef, targetRef] = program.args
const options = program.opts<{ file?: string; port: string; maxBytes: string; maxNodes: string; open: boolean; debug: boolean }>()
const repository = process.cwd()

try {
  const revisions = await discoverRevisionComparison(repository, baseRef, targetRef)
  if (options.file) {
    const index = revisions.files.findIndex((file) => file.oldPath === options.file || file.newPath === options.file)
    if (index < 0) throw new Error(`File is not changed between the selected revisions: ${options.file}`)
    revisions.initialFileId = revisions.files[index].id
  }

  const port = Number(options.port)
  const bytes = Number(options.maxBytes)
  const nodes = Number(options.maxNodes)
  if (![port, bytes, nodes].every(Number.isInteger) || port < 1 || port > 65535 || bytes < 1 || nodes < 1) {
    throw new Error('Port and safety limits must be positive integers; port must be at most 65535.')
  }
  const compareFile = createFileComparator(createGitRevisionSource(repository), { bytes, nodes })
  const session = createComparisonSession(revisions, compareFile)
  const toolRoot = dirname(dirname(fileURLToPath(import.meta.url)))
  await startBrowserSession(session, toolRoot, { port, open: options.open })
} catch (error) {
  const conflict = error instanceof Error && 'code' in error && error.code === 'EADDRINUSE'
  const message = conflict ? `Port ${options.port} is already in use. Retry with --port <number>.` : error instanceof Error ? error.message : String(error)
  console.error(`syntax-diff: ${options.debug && error instanceof Error ? error.stack : message}`)
  process.exitCode = 1
}
