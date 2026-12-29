import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ApiResponseError,
  connectionErrorMessage,
  diagnoseConnectionError,
  normalizeApiUrl,
} from '../src/lib/connection.ts'

test('normalizes API addresses typed or pasted on mobile', () => {
  const cases = [
    ['http://100.115.180.25:8765', 'http://100.115.180.25:8765'],
    ['  HTTP://100.115.180.25:8765/// ', 'http://100.115.180.25:8765'],
    ['HTTPS://Desktop.Tail1234.ts.net/', 'https://desktop.tail1234.ts.net'],
    ['100.115.180.25:8765/', 'http://100.115.180.25:8765'],
    ['192.168.1.50', 'http://192.168.1.50:8765'],
    ['raspberrypi', 'http://raspberrypi:8765'],
    ['http://192.168.1.50 ', 'http://192.168.1.50'],
    ['http://100.115. 180.25:8765', 'http://100.115.180.25:8765'],
    ['“http://192.168.1.50:8765”', 'http://192.168.1.50:8765'],
    ['\u200Bhttp://192.168.1.50:9000', 'http://192.168.1.50:9000'],
    ['//192.168.1.50:8765/', 'http://192.168.1.50:8765'],
    ['[fd7a:115c:a1e0::1]:8765', 'http://[fd7a:115c:a1e0::1]:8765'],
    ['fd7a:115c:a1e0::1', 'http://[fd7a:115c:a1e0::1]:8765'],
    ['https://example.com/medeia///', 'https://example.com/medeia'],
    ['example.com/medeia/', 'http://example.com:8765/medeia'],
    ['example.com:80', 'http://example.com'],
  ]
  for (const [input, expected] of cases) {
    
    assert.equal(normalizeApiUrl(input), expected, input)
  }
})

test('rejects empty, invalid, and unsupported API addresses', () => {
  for (const input of ['', '   ', 'ftp://example.com', 'javascript:alert(1)', 'file:///tmp/a', 'http://', 'http://host:99999', 'http://user:pass@host:8765', 'http://host:8765/?token=x']) {
    assert.throws(() => normalizeApiUrl(input), Error, input)
  }
})

const httpPage = { protocol: 'http:', hostname: '100.115.180.25', origin: 'http://100.115.180.25:5174' }
const base = 'http://100.115.180.25:8765'

test('maps connection failures to actionable messages', () => {
  const safari = new TypeError('Load failed')
  const generic = connectionErrorMessage(safari, base, httpPage)
  assert.match(generic, /unreachable/)
  assert.match(generic, /CORS/)
  assert.doesNotMatch(generic, /Load failed/)

  assert.match(connectionErrorMessage(safari, base, httpPage, true), /CORS\/preflight/)
  assert.match(connectionErrorMessage(new TypeError('Failed to fetch'), base, httpPage, false), /Could not reach.*--host 0\.0\.0\.0/)
  assert.match(connectionErrorMessage(new DOMException('aborted', 'AbortError'), base, httpPage), /Timed out/)

  const httpsPage = { protocol: 'https:', hostname: 'example.com', origin: 'https://example.com' }
  assert.match(connectionErrorMessage(safari, base, httpsPage), /mixed content/)
  assert.doesNotMatch(connectionErrorMessage(safari, 'https://example.com:8765', httpsPage), /mixed content/)

  assert.match(connectionErrorMessage(safari, 'http://localhost:8765', httpPage), /localhost points to the device you are using now.*100\.115\.180\.25:8765/)
  assert.doesNotMatch(
    connectionErrorMessage(safari, 'http://127.0.0.1:8765', { protocol: 'http:', hostname: 'localhost' }),
    /localhost points to the device/,
  )

  assert.match(connectionErrorMessage(new ApiResponseError(401, 'Bad token'), base, httpPage), /rejected the token/)
  assert.match(connectionErrorMessage(new ApiResponseError(403, 'Host not allowed'), base, httpPage), /Host not allowed/)
  assert.match(connectionErrorMessage(new ApiResponseError(404, 'Not found'), base, httpPage), /8765/)
  assert.equal(connectionErrorMessage(new ApiResponseError(500, 'Server problem'), base, httpPage), 'Server problem')
  assert.equal(connectionErrorMessage(new Error('Other error'), base, httpPage), 'Other error')
})

test('diagnostic probe distinguishes CORS from an unreachable server without sending credentials', async () => {
  const original = globalThis.fetch
  try {
    const calls = []
    globalThis.fetch = async (url, init) => {
      calls.push({ url, init })
      return { type: 'opaque' }
    }
    const blocked = await diagnoseConnectionError(new TypeError('Load failed'), base, httpPage)
    assert.match(blocked.message, /CORS/)
    assert.equal(calls[0].url, base + '/')
    assert.equal(calls[0].init.mode, 'no-cors')
    assert.equal(calls[0].init.credentials, 'omit')
    assert.equal(calls[0].init.headers, undefined)

    globalThis.fetch = async () => { throw new TypeError('Load failed') }
    const down = await diagnoseConnectionError(new TypeError('Load failed'), base, httpPage)
    assert.match(down.message, /Could not reach/)

    globalThis.fetch = async () => { throw new Error('should not probe') }
    const denied = await diagnoseConnectionError(new ApiResponseError(401, 'Bad token'), base, httpPage)
    assert.match(denied.message, /rejected the token/)
  } finally {
    globalThis.fetch = original
  }
})
