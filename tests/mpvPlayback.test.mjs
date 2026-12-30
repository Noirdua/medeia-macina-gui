import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  MPV_PLAYBACK_STORAGE_KEY,
  clientLinkRequest,
  detectClientPlatform,
  loadMpvPlaybackSetting,
  resolveMpvPlaybackTarget,
  saveMpvPlaybackSetting,
  validateClientLink,
} from '../src/lib/mpvPlayback.ts'

const iphone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', platform: 'iPhone' }
const ipad = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', platform: 'MacIntel', maxTouchPoints: 5 }
const android = { userAgent: 'Mozilla/5.0 (Linux; Android 15)', platform: 'Linux armv8' }
const desktop = { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', platform: 'Win32' }

test('detects client platforms and resolves automatic and explicit playback targets', () => {
  assert.equal(detectClientPlatform(iphone), 'ios')
  assert.equal(detectClientPlatform(ipad), 'ios')
  assert.equal(detectClientPlatform(android), 'android')
  assert.equal(detectClientPlatform({ ...ipad, maxTouchPoints: 0 }), 'desktop')
  assert.equal(detectClientPlatform(desktop), 'desktop')

  for (const api of ['http://localhost:8765', 'http://127.0.0.1:8765', 'http://[::1]:8765']) {
    assert.equal(resolveMpvPlaybackTarget('auto', api, desktop), 'server')
    assert.equal(resolveMpvPlaybackTarget('auto', api, iphone), 'device')
    assert.equal(resolveMpvPlaybackTarget('device', api, desktop), 'device')
  }
  const remote = 'http://100.115.180.25:8765'
  for (const device of [iphone, ipad, android, desktop]) {
    assert.equal(resolveMpvPlaybackTarget('auto', remote, device), 'device')
    assert.equal(resolveMpvPlaybackTarget('server', remote, device), 'server')
  }
})

test('stores the playback setting in the browser and defaults to auto', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const values = new Map()
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
    })
    assert.equal(loadMpvPlaybackSetting(), 'auto')
    saveMpvPlaybackSetting('server')
    assert.equal(values.get(MPV_PLAYBACK_STORAGE_KEY), 'server')
    assert.equal(loadMpvPlaybackSetting(), 'server')
    values.set(MPV_PLAYBACK_STORAGE_KEY, 'invalid')
    assert.equal(loadMpvPlaybackSetting(), 'auto')
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() { throw new Error('storage unavailable') },
    })
    assert.equal(loadMpvPlaybackSetting(), 'auto')
    assert.doesNotThrow(() => saveMpvPlaybackSetting('device'))
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  }
})

test('builds client-link requests and validates returned player links', () => {
  const base = 'http://100.115.180.25:8765'
  assert.deepEqual(
    clientLinkRequest('http://127.0.0.1:45869/get_files/file?hash=abc', {
      title: 'Tarot', instance: 'rpi', hash: 'abc', ext: '.mp4', mime: 'video/mp4',
    }, 'ios', base),
    {
      path: 'http://127.0.0.1:45869/get_files/file?hash=abc',
      title: 'Tarot', instance: 'rpi', hash: 'abc', ext: '.mp4', mime: 'video/mp4',
      platform: 'ios', base_url: base,
    },
  )
  const stream = base + '/media/stream/a.mp4?token=t'
  const data = { ok: true, href: 'vlc-x-callback://x-callback-url/stream?url=' + encodeURIComponent(stream), stream_url: stream }
  assert.equal(validateClientLink(data, 'ios').href, data.href)
  assert.throws(() => validateClientLink({ ...data, href: 'javascript:alert(1)' }, 'ios'))
  assert.throws(() => validateClientLink(data, 'android'))
  assert.throws(() => validateClientLink({}, 'desktop'))
})

test('settings and client playback fallback render with named MUI icons', async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'medeia-mpv-render-'))
  const server = await createServer({
    root, configFile: path.join(root, 'vite.config.ts'), cacheDir, logLevel: 'error',
    appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  try {
    // MUI Dialogs render through portals, so inspect the compiled component modules
    // alongside the existing static settings and item-details render tests.
    const dialog = await server.ssrLoadModule('/src/components/MpvClientPlaybackDialog.tsx')
    const settings = await server.ssrLoadModule('/src/components/SettingsDialog.tsx')
    assert.equal(typeof dialog.default, 'function')
    assert.equal(typeof settings.default, 'function')
    const icons = await import('@mui/icons-material')
    for (const name of ['Check', 'ContentCopy', 'OpenInNew']) {
      assert.ok(renderToStaticMarkup(React.createElement(icons[name])).includes('<svg'))
    }
    const source = fs.readFileSync(path.join(root, 'src/components/MpvClientPlaybackDialog.tsx'), 'utf8')
    assert.doesNotMatch(source, /from ['"]@mui\/icons-material\//)
    const page = fs.readFileSync(path.join(root, 'src/pages/MedeiaPage.tsx'), 'utf8')
    const start = page.indexOf('const playInMpv =')
    const play = page.slice(start, page.indexOf('const openBook =', start))
    assert.ok(play.indexOf("'/mpv/client-link'") >= 0)
    assert.ok(play.indexOf("'/mpv/client-link'") < play.indexOf("'/mpv/play'"))
    assert.match(page, /<MpvClientPlaybackDialog/)
  } finally {
    await server.close()
    fs.rmSync(cacheDir, { recursive: true, force: true })
  }
})
