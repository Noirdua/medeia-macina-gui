import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cards = [
  ['RestoreDeletedTitlesCard', 'Restore deleted titles'],
  ['BulkTagEditorCard', 'Bulk tag editor'],
]
const plugins = [{ name: 'hydrusnetwork', instances: ['main'] }]

test('Advanced Hydrus cards render', async (t) => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'medeia-render-test-'))
  const server = await createServer({
    root,
    configFile: path.join(root, 'vite.config.ts'),
    cacheDir,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  try {
    for (const [name, title] of cards) {
      if (!fs.existsSync(path.join(root, 'src', 'components', name + '.tsx'))) continue
      await t.test(name, async () => {
        const mod = await server.ssrLoadModule('/src/components/' + name + '.tsx')
        const html = renderToStaticMarkup(React.createElement(mod.default, {
          apiUrl: 'http://127.0.0.1:8765', token: '', online: true, plugins,
        }))
        assert.ok(html.includes(title))
        assert.ok(html.includes('<svg'))
      })
    }
  } finally {
    await server.close()
    fs.rmSync(cacheDir, { recursive: true, force: true })
  }
})
