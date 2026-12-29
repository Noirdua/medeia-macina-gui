export type PageLocation = {
  protocol: string
  hostname: string
  origin?: string
}

export class ApiResponseError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiResponseError'
    this.status = status
  }
}

function isLoopback(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '')
  return host === 'localhost' || host.endsWith('.localhost') || host === '::1' || /^127(?:\.\d{1,3}){3}$/.test(host)
}

export function normalizeApiUrl(value: string): string {
  let text = String(value || '').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').trim()
  if (!text) throw new Error('Enter the API address, for example http://100.115.180.25:8765.')
  // Mobile keyboards can insert spaces or wrap pasted text in quotes.
  text = text.replace(/^["'“”‘’<]+|["'“”‘’>]+$/g, '').replace(/\s+/g, '')
  text = text.replace(/[“”‘’]/g, '')

  const schemeMatch = /^([a-z][a-z0-9+.-]*):\/\//i.exec(text)
  let assumedScheme = false
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase()
    if (scheme !== 'http' && scheme !== 'https') {
      throw new Error('The API address must start with http:// or https://, for example http://100.115.180.25:8765.')
    }
    text = scheme + text.slice(schemeMatch[1].length)
  } else if (text.startsWith('//')) {
    text = 'http:' + text
    assumedScheme = true
  } else {
    // Allow bare host:port and bare IPv6 addresses, but reject other schemes.
    if (/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/:]+:\d+(?:\/|$)/.test(text)) {
      const isBareIpv6 = (text.match(/:/g) || []).length > 1 && /^[0-9a-f:.]+$/i.test(text)
      if (!isBareIpv6) {
        throw new Error('The API address must start with http:// or https://, for example http://100.115.180.25:8765.')
      }
      text = '[' + text + ']'
    }
    text = 'http://' + text
    assumedScheme = true
  }

  let parsed: URL
  try {
    parsed = new URL(text)
  } catch {
    throw new Error('That API address is not a valid URL. Enter an address such as http://100.115.180.25:8765.')
  }
  if (!parsed.hostname || parsed.username || parsed.password) {
    throw new Error('Enter the API server address without a username or password, and put the token in the Token field.')
  }
  if (parsed.search || parsed.hash) {
    throw new Error('Enter only the API server address, without ? or # parameters, for example http://100.115.180.25:8765.')
  }
  const authority = text.slice(text.indexOf('://') + 3).split('/')[0]
  const hasPort = authority.startsWith('[') ? /\]:\d*$/.test(authority) : authority.includes(':')
  if (assumedScheme && !hasPort) {
    parsed.port = '8765'
  }
  const path = parsed.pathname.replace(/\/+$/, '')
  return parsed.origin + path
}

export function connectionErrorMessage(
  err: unknown,
  base: string,
  page?: PageLocation,
  reachable?: boolean,
): string {
  if (err instanceof ApiResponseError) {
    if (err.status === 401 || err.status === 403) {
      if (err.status === 403 && /host not allowed/i.test(err.message)) {
        return 'The API rejected this server address (Host not allowed). Use the API computer’s Tailscale or LAN IP address, or add the hostname to the API’s allowed_hosts setting.'
      }
      if (err.status === 403 && /origin not allowed/i.test(err.message)) {
        return 'The API rejected this page’s origin (CORS). Update the API or add this page’s address to the API’s allowed_origins setting.'
      }
      return 'The API rejected the token. Copy the current API token and enter it again in the Token field.'
    }
    if (err.status === 404) {
      return 'No Medeia API was found at ' + base + '. Check the address and port (the API default is 8765; the GUI usually runs on 5174).'
    }
    return err.message || ('The API returned an error (' + err.status + ').')
  }

  const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : ''
  const message = err instanceof Error ? err.message : String(err || '')
  const timedOut = name === 'AbortError' || name === 'TimeoutError'
  const networkError = timedOut ||
    (err instanceof TypeError) ||
    /load failed|failed to fetch|networkerror|network request failed|the network connection was lost/i.test(message)
  if (!networkError) return message || 'Could not connect to the API.'

  let target: URL | null = null
  try {
    target = new URL(base)
  } catch {
    target = null
  }

  if (target && page && page.protocol === 'https:' && target.protocol === 'http:' && !isLoopback(target.hostname)) {
    return 'The browser blocked this connection because this GUI page uses HTTPS and the API at ' + base +
      ' uses HTTP (mixed content). Open the GUI over HTTP using the API computer’s Tailscale or LAN address, or use an HTTPS address for the API.'
  }

  if (target && page && isLoopback(target.hostname) && page.hostname && !isLoopback(page.hostname)) {
    const host = page.hostname.includes(':') && !page.hostname.startsWith('[') ? '[' + page.hostname + ']' : page.hostname
    return 'Cannot connect to ' + base + ': localhost points to the device you are using now. ' +
      'Use the API computer’s Tailscale or LAN address, for example http://' + host + ':' + (target.port || '8765') + '.'
  }

  if (reachable === true) {
    return 'The server at ' + base + ' is reachable, but the browser blocked the response. ' +
      'The API likely rejected this GUI in its CORS/preflight check' + (page?.origin ? ' (' + page.origin + ')' : '') +
      '. Update and restart the Medeia API, or add this GUI address to the API’s allowed_origins. ' +
      'If your token is missing or wrong, update it too.'
  }

  if (reachable === false || timedOut) {
    return (timedOut ? 'Timed out connecting to ' : 'Could not reach ') + base + '. ' +
      'Check that the API is running and listening for network connections (python run_api.py --stop, then python run_api.py --start --host 0.0.0.0), ' +
      'that this device is connected to Tailscale or the same LAN, and that the firewall allows the API port.'
  }

  return 'Could not connect to ' + base + '. The API may be unreachable at that address, or the browser blocked the request because of CORS/preflight. ' +
    'Check the API address, Tailscale or LAN connection, and that the API is up to date and listening on the network.'
}

export async function diagnoseConnectionError(
  err: unknown,
  base: string,
  page?: PageLocation,
): Promise<Error> {
  let reachable: boolean | undefined
  const message = err instanceof Error ? err.message : String(err || '')
  const isNetwork = !(err instanceof ApiResponseError) &&
    (err instanceof TypeError || /load failed|failed to fetch|networkerror|network request failed/i.test(message))

  if (isNetwork) {
    let skip = false
    try {
      const target = new URL(base)
      if (page?.protocol === 'https:' && target.protocol === 'http:' && !isLoopback(target.hostname)) skip = true
      if (page && isLoopback(target.hostname) && page.hostname && !isLoopback(page.hostname)) skip = true
    } catch {
      skip = true
    }
    if (!skip) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 4000)
      try {
        // An opaque request without credentials tells us only whether anything
        // answers at this address; it never sends the API token.
        await fetch(base + '/', {
          method: 'GET',
          mode: 'no-cors',
          credentials: 'omit',
          cache: 'no-store',
          signal: controller.signal,
        })
        reachable = true
      } catch {
        reachable = false
      } finally {
        clearTimeout(timer)
      }
    }
  }
  return new Error(connectionErrorMessage(err, base, page, reachable))
}
