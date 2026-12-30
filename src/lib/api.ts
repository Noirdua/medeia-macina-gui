import type { ResultPayload, ResultTable } from '../types'

export const STORAGE_URL_KEY = 'medeia_api_url'
export const STORAGE_TOKEN_KEY = 'medeia_api_token'

export function defaultApiUrl() {
  const host = window.location.hostname || '127.0.0.1'
  return `http://${host}:8765`
}

export function formatBytes(size: number) {
  if (!size) return ''
  const units = ['B', 'KB', 'MB', 'GB']
  let value = size
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`
}

export function formatDuration(seconds: number) {
  if (!seconds) return ''
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours) return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

export function isLocalPath(value: string): boolean {
  const text = String(value || '').trim()
  if (!text) return false
  return /^[A-Za-z]:[\\/]/.test(text) || text.startsWith('\\\\') || (text.startsWith('/') && !text.startsWith('//'))
}


export const MPV_MEDIA_EXTENSIONS = [
  'mp4', 'm4v', 'webm', 'mkv', 'mov', 'avi', 'flv', 'wmv', 'mpg', 'mpeg', 'ts', 'm2ts', '3gp', 'ogv', 'm3u8', 'mpd',
  'm3u', 'pls', 'mp3', 'm4a', 'aac', 'flac', 'ogg', 'oga', 'opus', 'wav', 'wma', 'aiff', 'ape', 'mka',
]
const MPV_MEDIA_EXT_SET = new Set(MPV_MEDIA_EXTENSIONS)

export function isMpvPlayablePath(value: string): boolean {
  const text = String(value || '').trim()
  if (!isLocalPath(text)) return false
  const clean = text.split(/[?#]/, 1)[0]
  const match = /\.([A-Za-z0-9]{2,5})$/.exec(clean)
  return Boolean(match && MPV_MEDIA_EXT_SET.has(match[1].toLowerCase()))
}

export function isMpvPlayableUrl(value: string, mime?: string, ext?: string): boolean {
  const text = String(value || '').trim()
  if (!/^https?:\/\//i.test(text)) return false
  const mimeText = String(mime || '').trim().toLowerCase()
  if (mimeText) {
    if (mimeText.startsWith('audio/') || mimeText.startsWith('video/')) return true
    const hintExt = String(ext || '').trim().toLowerCase().replace(/^\./, '')
    if (hintExt && MPV_MEDIA_EXT_SET.has(hintExt)) return true
    return false
  }
  const extHint = String(ext || '').trim().toLowerCase().replace(/^\./, '')
  if (extHint && MPV_MEDIA_EXT_SET.has(extHint)) return true
  try {
    const parsed = new URL(text)
    const path = parsed.pathname || ''
    const match = /\.([A-Za-z0-9]{2,5})$/.exec(path)
    if (match && MPV_MEDIA_EXT_SET.has(match[1].toLowerCase())) return true
    if (/\/get_files\/file$/i.test(path)) return true
  } catch {
    return false
  }
  return false
}

export function isMpvPlayableTarget(value: string, mime?: string, ext?: string): boolean {
  return isMpvPlayablePath(value) || isMpvPlayableUrl(value, mime, ext)
}


export const BOOK_EXTENSIONS = ['epub', 'mobi', 'azw', 'azw3', 'prc', 'fb2', 'fbz', 'cbz', 'pdf', 'djvu', 'djv']
const BOOK_EXT_SET = new Set(BOOK_EXTENSIONS)
const BOOK_MIME_MAP: Record<string, string> = {
  'application/epub+zip': 'epub',
  'application/pdf': 'pdf',
  'application/x-mobipocket-ebook': 'mobi',
  'application/vnd.amazon.ebook': 'azw3',
  'application/x-fictionbook+xml': 'fb2',
  'application/vnd.comicbook+zip': 'cbz',
  'application/x-cbz': 'cbz',
  'application/x-zip-compressed-fb2': 'fbz',
  'image/vnd.djvu': 'djvu',
  'image/x-djvu': 'djvu',
  'image/djvu': 'djvu',
  'application/vnd.djvu': 'djvu',
  'application/x-djvu': 'djvu',
}
const BOOK_MIME_SET = new Set(Object.keys(BOOK_MIME_MAP))

function bookExtensionFromName(name: string): string {
  const lower = String(name || '').trim().toLowerCase().split(/[?#]/, 1)[0]
  if (lower.endsWith('.fb2.zip')) return 'fbz'
  const match = /\.([a-z0-9]{2,5})$/.exec(lower)
  return match && BOOK_EXT_SET.has(match[1]) ? match[1] : ''
}

export function bookExtensionForTarget(value: string, mime?: string, ext?: string): string {
  const text = String(value || '').trim()
  const hintExt = String(ext || '').trim().toLowerCase().replace(/^\./, '')
  if (hintExt && BOOK_EXT_SET.has(hintExt)) return hintExt
  const mimeText = String(mime || '').trim().toLowerCase()
  if (mimeText && BOOK_MIME_MAP[mimeText]) return BOOK_MIME_MAP[mimeText]
  if (isLocalPath(text)) return bookExtensionFromName(text)
  try {
    const parsed = new URL(text)
    return bookExtensionFromName(parsed.pathname)
  } catch {
    return ''
  }
}

export function isBookTarget(value: string, mime?: string, ext?: string): boolean {
  const text = String(value || '').trim()
  if (!text) return false
  const mimeText = String(mime || '').trim().toLowerCase()
  if (mimeText && BOOK_MIME_SET.has(mimeText)) return true
  const extension = bookExtensionForTarget(text, mime, ext)
  if (extension) return true
  if (/^https?:\/\//i.test(text) && /\/get_files\/file(?:\?|$)/i.test(text)) {
    return !mimeText || BOOK_MIME_SET.has(mimeText)
  }
  return false
}

export function bookFilenameForTarget(value: string, title?: string, mime?: string, ext?: string): string {
  const text = String(value || '').trim()
  const extension = bookExtensionForTarget(text, mime, ext) || 'epub'
  if (isLocalPath(text)) {
    const base = text.split(/[\\/]/).pop() || ''
    if (bookExtensionFromName(base)) return base
  }
  const cleanTitle = String(title || '').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'book'
  return `${cleanTitle}.${extension}`
}

export function fileViewUrl(base: string, token: string, path: string): string {
  const params = new URLSearchParams({ path })
  if (token) params.set('token', token)
  return `${base.replace(/\/+$/, '')}/file?${params.toString()}`
}

export function resultTable(data: ResultPayload): ResultTable {
  return {
    title: data.title,
    columns: data.columns || [],
    rows: data.rows || [],
    actions: data.actions || [],
    details: data.details,
    message: data.message,
    total: data.total,
    limit: data.limit,
    offset: data.offset,
    bulk: data.bulk,
    row_sources: data.row_sources,
  }
}

export function authHeaders(token: string, json = false): Record<string, string> {
  const headers: Record<string, string> = {}
  if (json) headers['content-type'] = 'application/json'
  if (token) headers['X-Medeia-Token'] = token
  return headers
}

export async function postApi(base: string, path: string, body: unknown, token: string) {
  const response = await fetch(`${base.replace(/\/+$/, '')}${path}`, {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || data.ok === false) {
    throw new Error(data.error || data.command || `Request failed (${response.status})`)
  }
  return data
}

export function hasActiveTextSelection(): boolean {
  try {
    return Boolean(window.getSelection()?.toString().trim())
  } catch {
    return false
  }
}

/** True when a details/result target is a DjVu book (by extension or MIME). */
export function isDjvuTarget(value: string, mime?: string, ext?: string): boolean {
  const mimeText = String(mime || '').split(';', 1)[0].trim().toLowerCase()
  if (mimeText.includes('djvu')) return true
  const extText = String(ext || '').trim().toLowerCase().replace(/^\./, '')
  if (extText === 'djvu' || extText === 'djv') return true
  if (mimeText) return false
  const name = String(value || '').trim().toLowerCase().split(/[?#]/, 1)[0]
  return /\.djvu?$/.test(name)
}

export type TextNoteResult = {
  ok: boolean
  saved?: boolean
  exists?: boolean
  overwritten?: boolean
  chars?: number
  message?: string
  error?: string
}

/** True when a target is a PDF, EPUB, or DjVu book whose text can be saved to a note. */
export function isTextNoteTarget(value: string, mime?: string, ext?: string): boolean {
  if (isDjvuTarget(value, mime, ext)) return true
  const mimeText = String(mime || '').split(';', 1)[0].trim().toLowerCase()
  if (mimeText === 'application/pdf' || mimeText === 'application/epub+zip') return true
  const extText = String(ext || '').trim().toLowerCase().replace(/^\./, '')
  if (extText === 'pdf' || extText === 'epub') return true
  if (mimeText || extText) return false
  const name = String(value || '').trim().toLowerCase().split(/[?#]/, 1)[0]
  return /\.(pdf|epub)$/.test(name)
}

/**
 * Extract a Hydrus PDF/EPUB/DjVu book's text and save it as the Hydrus note
 * "text". When a "text" note already exists and overwrite is false, the API
 * returns exists=true without saving so the GUI can ask for confirmation.
 */
export async function saveTextNote(
  base: string,
  token: string,
  target: { path?: string; hash: string; instance?: string; overwrite?: boolean },
): Promise<TextNoteResult> {
  const path = String(target.path || '').trim()
  const body: Record<string, unknown> = {
    hash: target.hash,
    instance: target.instance || '',
    overwrite: Boolean(target.overwrite),
  }
  if (path) {
    if (isLocalPath(path)) body.path = path
    else body.url = path
  }
  const response = await fetch(`${base.replace(/\/+$/, '')}/plugin/foliate/text-note`, {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify(body),
  })
  let data: TextNoteResult = { ok: false }
  try {
    data = await response.json()
  } catch {
    data = { ok: false }
  }
  if (!response.ok || data.ok === false) {
    if (response.status === 404 && !data.error) {
      throw new Error('This Medeia API cannot save book text to notes yet. Update the API and the foliate plugin.')
    }
    throw new Error(data.error || `Request failed (${response.status})`)
  }
  return data
}
