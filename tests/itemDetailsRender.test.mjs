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

test('Item details renders wrapping phone layout and reader controls', async () => {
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
    const { default: ItemDetailsPanel } = await server.ssrLoadModule('/src/components/ItemDetailsPanel.tsx')
    const { CacheProvider } = await import('@emotion/react')
    const { default: createCache } = await import('@emotion/cache')
    const cache = createCache({ key: 'css' })
    const title = 'tarot card meanings '.repeat(8)
    const url = 'https://example.com/' + 'a'.repeat(150)
    const noop = () => {}
    const props = {
      table: { details: {
        fields: [{ label: 'Title', value: title }, { label: 'Url', value: url }],
        tag_groups: [{ namespace: 'source', values: [url] }],
        tags: ['tarot'],
        target: { hash: 'a'.repeat(64), instance: 'rpi', plugin: 'hydrusnetwork' },
      } },
      hasTable: false,
      detailTitle: title,
      detailPlaybackMeta: {},
      detailPlayableTarget: '',
      detailBookTarget: '/books/tarot.pdf',
      bookReaderAvailable: true,
      openBook: noop,
      apiUrl: 'http://127.0.0.1:8765',
      token: '',
      online: true,
      busy: '',
      tagEditable: true,
      urlEditable: true,
      hasUrlField: true,
      currentUrlLinks: [],
      storePlugins: [],
      pipeInstances: [],
      pipeTargetsLoading: false,
      pipeTargetFields: [],
      pipeTargetValues: {},
      tagDraft: '',
      scrapeItem: noop,
    }
    const css = []
    const insert = cache.insert
    cache.insert = (...args) => {
      const serialized = args[1]
      if (serialized?.styles) css.push(typeof serialized.styles === 'string' ? serialized.styles : String(serialized.styles))
      return insert.apply(cache, args)
    }
    const html = renderToStaticMarkup(
      React.createElement(CacheProvider, { value: cache }, React.createElement(ItemDetailsPanel, props)),
    )
    assert.match(html, /aria-label="Open in ebook reader"/)
    assert.match(html, /data-testid="debug-metadata-button"/)
    assert.ok(html.includes('Scrape metadata'))
    assert.ok(html.includes(url))
    const styles = css.join('\n')
    assert.match(styles, /@media \(max-width:599\.95px\)\{[^}]*flex-wrap:wrap/)
    assert.match(styles, /overflow-wrap:anywhere/)
    assert.match(styles, /minmax\(0,\s*1fr\)|minmax\(0,1fr\)/)
    assert.match(styles, /min-height:44px/)
  } finally {
    await server.close()
    fs.rmSync(cacheDir, { recursive: true, force: true })
  }
})
