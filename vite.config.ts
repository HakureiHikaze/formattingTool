import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import type { IncomingMessage, ServerResponse } from 'http'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs'
import { join } from 'path'

const DATA_DIR = join(__dirname, 'data')
const PRESETS_FILE = join(DATA_DIR, 'presets.json')

function ensureDataDir() {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true })
  if (!existsSync(PRESETS_FILE)) writeFileSync(PRESETS_FILE, '[]', 'utf-8')
}

function readPresets(): unknown[] {
  ensureDataDir()
  try {
    const raw = readFileSync(PRESETS_FILE, 'utf-8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writePresets(presets: unknown[]) {
  ensureDataDir()
  writeFileSync(PRESETS_FILE, JSON.stringify(presets, null, 2), 'utf-8')
}

function apiMiddleware() {
  return {
    name: 'api-middleware',
    configureServer(server: ReturnType<typeof import('vite').createServer>) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
        const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
        const path = url.pathname

        // --- Presets API ---
        if (path === '/api/presets') {
          res.setHeader('Content-Type', 'application/json')

          if (req.method === 'GET') {
            res.end(JSON.stringify(readPresets()))
            return
          }

          if (req.method === 'PUT') {
            let body = ''
            req.on('data', (chunk: Buffer) => { body += chunk.toString() })
            req.on('end', () => {
              try {
                const { preset } = JSON.parse(body)
                if (!preset || !preset.id) {
                  res.statusCode = 400
                  res.end(JSON.stringify({ error: 'Invalid preset' }))
                  return
                }
                const presets = readPresets()
                const idx = presets.findIndex((p: any) => p.id === preset.id)
                preset.updatedAt = Date.now()
                if (idx >= 0) {
                  presets[idx] = preset
                } else {
                  presets.push(preset)
                }
                writePresets(presets)
                res.end(JSON.stringify(presets))
              } catch (e) {
                res.statusCode = 400
                res.end(JSON.stringify({ error: `Invalid JSON: ${String(e)}` }))
              }
            })
            return
          }

          if (req.method === 'DELETE') {
            const id = url.searchParams.get('id')
            if (!id) {
              res.statusCode = 400
              res.end(JSON.stringify({ error: 'Missing id parameter' }))
              return
            }
            const presets = readPresets().filter((p: any) => p.id !== id)
            writePresets(presets)
            res.end(JSON.stringify(presets))
            return
          }

          res.statusCode = 405
          res.end(JSON.stringify({ error: 'Method not allowed' }))
          return
        }

        // --- Format API ---
        if (req.method === 'POST' && path === '/api/format') {
          let body = ''
          req.on('data', (chunk: Buffer) => { body += chunk.toString() })
          req.on('end', async () => {
            res.setHeader('Content-Type', 'application/json')

            let parsed: { direction?: string; template?: string; text?: string; variables?: unknown[] }
            try {
              parsed = JSON.parse(body)
            } catch {
              res.statusCode = 400
              res.end(JSON.stringify({ error: 'Invalid JSON body' }))
              return
            }

            const { direction, template, text, variables } = parsed

            if (!direction || !template) {
              res.statusCode = 400
              res.end(JSON.stringify({ error: 'Missing required fields: direction, template' }))
              return
            }

            if (direction !== 'format' && direction !== 'unformat') {
              res.statusCode = 400
              res.end(JSON.stringify({ error: 'direction must be "format" or "unformat"' }))
              return
            }

            try {
              if (direction === 'format') {
                const { format } = await import('./src/composables/useFormatter')
                const r = format(template, (variables || []) as any)
                res.statusCode = r.error ? 400 : 200
                res.end(JSON.stringify({ result: r.result, error: r.error || undefined, warnings: r.warnings || undefined }))
              } else {
                if (!text) {
                  res.statusCode = 400
                  res.end(JSON.stringify({ error: 'Missing required field: text (for unformat direction)' }))
                  return
                }
                const { unformat } = await import('./src/composables/useUnformatter')
                const r = unformat(template, text, (variables || []) as any)
                res.statusCode = r.error ? 400 : 200
                res.end(JSON.stringify({
                  variables: r.variables,
                  matched: r.matched,
                  error: r.error || undefined,
                  warnings: r.warnings || undefined,
                }))
              }
            } catch (e) {
              res.statusCode = 500
              res.end(JSON.stringify({ error: `Internal error: ${String(e)}` }))
            }
          })
          return
        }

        next()
      })
    },
  }
}

export default defineConfig({
  plugins: [vue(), apiMiddleware()],
})
