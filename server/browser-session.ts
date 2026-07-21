import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import open from 'open'
import type { FileComparison, RevisionComparison } from '../src/model.ts'

type Session = {
  summary: RevisionComparison
  getFile(id: string): Promise<FileComparison>
}

const contentTypes: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
}

function json(response: import('node:http').ServerResponse, status: number, value: unknown) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json')
  response.end(JSON.stringify(value))
}

export async function startBrowserSession(session: Session, root: string, options: { port: number; open: boolean }) {
  const dist = join(root, 'dist')
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? '/', 'http://localhost')
      if (url.pathname === '/api/session') return json(response, 200, session.summary)
      if (url.pathname === '/api/file') {
        const id = url.searchParams.get('id')
        if (!id) return json(response, 400, { message: 'Missing file id.' })
        try {
          return json(response, 200, await session.getFile(id))
        } catch (error) {
          return json(response, 404, { message: error instanceof Error ? error.message : String(error) })
        }
      }

      const requested = url.pathname === '/' ? 'index.html' : normalize(url.pathname).replace(/^[/\\]+/, '')
      const path = join(dist, requested)
      if (!path.startsWith(dist)) return json(response, 403, { message: 'Invalid asset path.' })
      const body = await readFile(path)
      response.statusCode = 200
      response.setHeader('Content-Type', contentTypes[extname(path)] ?? 'application/octet-stream')
      response.end(body)
    } catch {
      try {
        const body = await readFile(join(dist, 'index.html'))
        response.statusCode = 200
        response.setHeader('Content-Type', contentTypes['.html'])
        response.end(body)
      } catch (error) {
        json(response, 500, { message: error instanceof Error ? error.message : String(error) })
      }
    }
  })

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(options.port, '127.0.0.1', resolve)
  })
  const url = `http://127.0.0.1:${options.port}`
  console.log(`Syntax Diff: ${url}`)
  if (options.open) {
    try {
      await open(url)
    } catch (error) {
      server.close()
      throw error
    }
  }
  return server
}
