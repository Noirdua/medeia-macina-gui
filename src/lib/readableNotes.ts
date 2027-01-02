import { authHeaders } from './api.ts'

export type BookmarkEntry = {
  id: string
  location: string
  label?: string
  page?: number | string
  fraction?: number
  kind?: string
  created?: string
  updated?: string
}

export type AnnotationEntry = BookmarkEntry & {
  type: 'note' | 'highlight' | 'clip' | string
  text?: string
  quote?: string
  color?: string
  clip?: string
  hash?: string
  file_id?: number
}

export type BookmarksState = {
  version?: number
  bookmarks?: BookmarkEntry[]
  deleted?: Record<string, string>
  position?: (BookmarkEntry & { location: string }) | null
  annotations?: AnnotationEntry[]
  position_deleted?: string
}

export function parseJsonObject(content: string): Record<string, unknown> | null {
  const text = String(content || '').trim()
  if (!text.startsWith('{')) return null
  try {
    const parsed = JSON.parse(text)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null
  } catch {
    return null
  }
}

export function isBookmarksNote(name: string, content: string): boolean {
  if (name.trim().toLowerCase() !== 'bookmarks') return false
  const obj = parseJsonObject(content)
  return Boolean(obj && Array.isArray(obj.bookmarks))
}

export function isScreenClipNote(name: string, content: string): boolean {
  if (name.trim().toLowerCase() !== 'screen clip') return false
  return Boolean(parseJsonObject(content))
}

/** "Jan 1, 2027 4:33 PM" in the browser's local time. */
export function formatNoteDate(value: unknown): string {
  const text = String(value || '').trim()
  if (!text) return ''
  const date = new Date(text)
  if (Number.isNaN(date.getTime())) return ''
  const day = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return day + ' ' + time
}

export function placeLabel(entry: { label?: string; page?: number | string; fraction?: number }, fallback = 'Location'): string {
  const label = String(entry.label || '').trim()
  if (label) return label
  if (entry.page !== undefined && entry.page !== null && String(entry.page) !== '') return 'Page ' + entry.page
  if (typeof entry.fraction === 'number') return Math.round(entry.fraction * 100) + '%'
  return fallback
}

export function percentLabel(fraction: unknown): string {
  return typeof fraction === 'number' && Number.isFinite(fraction) ? Math.round(fraction * 100) + '%' : ''
}

export function shortHash(hash: unknown): string {
  const text = String(hash || '').trim().toLowerCase()
  return text.length > 16 ? text.slice(0, 12) + '…' : text
}

export function clipHashOf(entry: { clip?: string; hash?: string }): string {
  const a = String(entry.clip || '').toLowerCase()
  if (/^[0-9a-f]{64}$/.test(a)) return a
  const b = String(entry.hash || '').toLowerCase()
  return /^[0-9a-f]{64}$/.test(b) ? b : ''
}

export function clipImageUrl(apiUrl: string, token: string, instance: string, hash: string, fileId?: number): string {
  const params = new URLSearchParams({ hash: hash || '' })
  if (fileId) params.set('file_id', String(fileId))
  if (instance) params.set('instance', instance)
  params.set('thumbnail', '1')
  if (token) params.set('token', token)
  return apiUrl.replace(/\/+$/, '') + '/reader/clip?' + params.toString()
}

async function postJson(apiUrl: string, token: string, path: string, body: unknown): Promise<Record<string, unknown>> {
  const response = await fetch(apiUrl.replace(/\/+$/, '') + path, {
    method: 'POST',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown> & { error?: string }
  if (!response.ok || data.ok === false) throw new Error(data.error || 'Request failed (' + response.status + ')')
  return data
}

export async function loadBookmarks(apiUrl: string, token: string, instance: string, hash: string): Promise<{ available: boolean; data: BookmarksState }> {
  const params = new URLSearchParams({ hash, instance })
  const response = await fetch(apiUrl.replace(/\/+$/, '') + '/reader/bookmarks?' + params.toString(), { headers: authHeaders(token), cache: 'no-store' })
  const data = (await response.json().catch(() => ({}))) as { ok?: boolean; available?: boolean; data?: BookmarksState; error?: string }
  if (!response.ok || data.ok === false) throw new Error(data.error || 'Request failed (' + response.status + ')')
  return { available: data.available !== false, data: data.data || { bookmarks: [] } }
}

export async function saveBookmarks(apiUrl: string, token: string, instance: string, hash: string, data: BookmarksState): Promise<BookmarksState> {
  const result = await postJson(apiUrl, token, '/reader/bookmarks', { hash, instance, data })
  if (result.available === false) throw new Error(String(result.message || 'Bookmarks could not be saved to Hydrus.'))
  return (result.data as BookmarksState) || data
}

export async function setNote(apiUrl: string, token: string, instance: string, hash: string, name: string, text: string): Promise<void> {
  await postJson(apiUrl, token, '/details/notes', { hash, instance, name, text })
}

export async function deleteNote(apiUrl: string, token: string, instance: string, hash: string, name: string): Promise<void> {
  await postJson(apiUrl, token, '/details/notes/delete', { hash, instance, name })
}

export async function deletePreview(apiUrl: string, token: string, instance: string, hashes: string[]): Promise<number> {
  const params = new URLSearchParams({ instance, hashes: hashes.join(',') })
  const response = await fetch(apiUrl.replace(/\/+$/, '') + '/details/delete-preview?' + params.toString(), { headers: authHeaders(token) })
  if (!response.ok) return 0
  const data = (await response.json().catch(() => ({}))) as { clips?: number }
  return Number(data.clips) || 0
}

export type MdBlock =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'quote'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'paragraph'; text: string }

/** Small Markdown subset for the "reading notes" export: headings, quotes, lists, paragraphs. */
export function parseMarkdown(source: string): MdBlock[] {
  const blocks: MdBlock[] = []
  let paragraph: string[] = []
  let list: string[] = []
  const flush = () => {
    if (paragraph.length) blocks.push({ kind: 'paragraph', text: paragraph.join('\n') })
    if (list.length) blocks.push({ kind: 'list', items: list })
    paragraph = []
    list = []
  }
  for (const raw of String(source || '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd()
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) {
      flush()
      blocks.push({ kind: 'heading', level: heading[1].length, text: heading[2] })
    } else if (/^>\s?/.test(line)) {
      flush()
      const text = line.replace(/^>\s?/, '')
      const last = blocks[blocks.length - 1]
      if (last && last.kind === 'quote' && text) last.text += '\n' + text
      else if (text) blocks.push({ kind: 'quote', text })
    } else if (/^\s*[-*]\s+/.test(line)) {
      if (paragraph.length) flush()
      list.push(line.replace(/^\s*[-*]\s+/, ''))
    } else if (!line.trim()) {
      flush()
    } else {
      if (list.length) flush()
      paragraph.push(line)
    }
  }
  flush()
  return blocks
}

export type ReaderTarget = {
  location: string
  page?: string
  fraction?: number
  kind?: string
  label?: string
}

type Locatable = {
  location?: string
  page?: number | string
  fraction?: number
  kind?: string
  label?: string
}

/** Build the reader target for a bookmark, note, highlight, clip or last position.
 * Returns null when there is nothing the reader can reliably locate. */
export function readerTarget(entry: Locatable | null | undefined): ReaderTarget | null {
  if (!entry) return null
  const raw = String(entry.location || '').trim()
  const cfi = /^epubcfi(.+)$/.test(raw)
  const href = Boolean(raw) && raw !== 'start' && !raw.startsWith('epubcfi(')
    && !/^[a-z][a-z0-9+.-]*:/i.test(raw)
    && (/[.#/]/.test(raw) || /^d+$/.test(raw))
  const fraction = typeof entry.fraction === 'number' && Number.isFinite(entry.fraction)
    && entry.fraction >= 0 && entry.fraction <= 1 ? entry.fraction : undefined
  let page = entry.page !== undefined && entry.page !== null ? String(entry.page).trim() : ''
  const kind = String(entry.kind || '').trim().toLowerCase()
  const fixed = kind === 'pdf' || kind === 'djvu'
  if (!page && fixed) {
    const m = /^Pages+(d+)$/i.exec(String(entry.label || '').trim())
    if (m) page = m[1]
  }
  const location = cfi || href ? raw : ''
  const usablePage = Boolean(page) && (fixed || !kind)
  if (!location && fraction === undefined && !usablePage) return null
  const target: ReaderTarget = { location }
  if (page) target.page = page
  if (fraction !== undefined) target.fraction = fraction
  if (kind) target.kind = kind
  if (entry.label) target.label = String(entry.label)
  return target
}

export function setReaderTarget(params: URLSearchParams, target?: string | ReaderTarget): void {
  if (!target) return
  if (typeof target === 'string') {
    params.set('goto', target)
    return
  }
  if (target.location) params.set('goto', target.location)
  if (target.page) params.set('goto_page', target.page)
  if (typeof target.fraction === 'number') params.set('goto_fraction', String(target.fraction))
  if (target.kind) params.set('goto_kind', target.kind)
  if (target.label) params.set('goto_label', target.label)
}
