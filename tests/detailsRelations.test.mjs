import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { relationKing } from '../src/lib/detailsExtras.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const A = 'a'.repeat(64)
const B = 'b'.repeat(64)
const self = { hash: A, title: 'Book', is_self: true, is_king: true }
const other = { hash: B, title: 'Clip', is_self: false, is_king: false }

test('king is recognized only for a duplicate group with other files', () => {
  const alternates = { kind: 'alternates', label: 'Alternates', count: 1, items: [self, other] }
  const duplicates = { kind: 'duplicates', label: 'Duplicates', count: 1, items: [self, other] }
  assert.equal(relationKing({ supported: true, king: A, is_king: true, groups: [alternates] }), '')
  assert.equal(relationKing({ supported: true, king: A, is_king: true, groups: [duplicates, alternates] }), A)
  for (const king of [undefined, '', 'unknown', 'f'.repeat(64)]) {
    assert.equal(relationKing({ supported: true, king, is_king: true, groups: [duplicates] }), '')
  }
  assert.equal(relationKing({ supported: true, king: A, groups: [{ ...duplicates, count: 0, items: [self] }] }), '')
})

test('relation rows show king only when enabled and show clip and source labels', async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'medeia-relations-'))
  const server = await createServer({
    root, configFile: path.join(root, 'vite.config.ts'), cacheDir, logLevel: 'error',
    appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  try {
    const { RelationRow } = await server.ssrLoadModule('/src/components/DetailsNotesRelations.tsx')
    const render = (item, showKing = false) => renderToStaticMarkup(
      React.createElement(RelationRow, { item, showKing, apiUrl: 'http://127.0.0.1:8765', token: '', instance: 'rpi' }),
    )
    const alternate = render(self)
    assert.doesNotMatch(alternate, />King</)
    assert.match(alternate, />This file</)
    assert.match(render(self, true), />King</)
    assert.match(render({ ...other, clip_role: 'clip', clip_label: 'Clip · p.76' }), />Clip · p\.76</)
    assert.match(render({ ...other, clip_role: 'source', clip_label: 'Source' }), />Source</)

    const source = fs.readFileSync(path.join(root, 'src/components/DetailsNotesRelations.tsx'), 'utf8')
    assert.match(source, /showKing=\{group\.kind === 'duplicates'/)
    assert.match(source, /\{thisIsKing \?/)
  } finally {
    await server.close()
    fs.rmSync(cacheDir, { recursive: true, force: true })
  }
})
