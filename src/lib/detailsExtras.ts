import { authHeaders } from './api.ts'

export type NoteEntry = { name: string; content: string }

export type RelationItem = {
  hash: string
  title?: string
  ext?: string
  mime?: string
  is_king?: boolean
  is_self?: boolean
  clip_role?: 'clip' | 'source'
  clip_label?: string
}

export type RelationGroup = {
  kind: string
  label: string
  count: number
  items: RelationItem[]
}

export type DetailsExtras = {
  ok: boolean
  supported?: boolean
  notes?: NoteEntry[]
  relations?: { supported?: boolean; is_king?: boolean; king?: string; groups?: RelationGroup[] }
}

// King only applies to a duplicate group with other files.
export function relationKing(relations?: DetailsExtras['relations']): string {
  const king = typeof relations?.king === 'string' ? relations.king.toLowerCase() : ''
  if (!/^[0-9a-f]{64}$/.test(king)) return ''
  const group = relations?.groups?.find((g) => g.kind === 'duplicates')
  if (!group || !group.items?.length) return ''
  const others = group.items.some((item) => !item.is_self) && group.count > 0
  if (!others || group.items.length < 2) return ''
  return group.items.some((item) => item.hash.toLowerCase() === king) ? king : ''
}

export async function fetchDetailsExtras(apiUrl: string, token: string, instance: string, hash: string): Promise<DetailsExtras> {
  const params = new URLSearchParams({ instance, hash })
  const response = await fetch(apiUrl.replace(/\/+$/, '') + '/details/extras?' + params.toString(), {
    headers: authHeaders(token),
  })
  if (response.status === 404) return { ok: true, supported: false, notes: [], relations: { groups: [] } }
  const data = (await response.json().catch(() => ({}))) as DetailsExtras & { error?: string }
  if (!response.ok || data.ok === false) throw new Error(data.error || 'Request failed (' + response.status + ')')
  return data
}

export async function fetchDetailsItem(apiUrl: string, token: string, instance: string, hash: string) {
  const params = new URLSearchParams({ instance, hash })
  const response = await fetch(apiUrl.replace(/\/+$/, '') + '/details/item?' + params.toString(), {
    headers: authHeaders(token),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || data.ok === false) throw new Error(data.error || 'Request failed (' + response.status + ')')
  return data
}

export function thumbnailUrl(apiUrl: string, token: string, instance: string, hash: string): string {
  const params = new URLSearchParams({ instance, hash })
  if (token) params.set('token', token)
  return apiUrl.replace(/\/+$/, '') + '/details/thumbnail?' + params.toString()
}

export type NoteJson = { isJson: boolean; pretty: string; summary: string }

/** Detect JSON note content and describe it briefly, e.g. "12 bookmarks". */
export function describeNoteJson(content: string): NoteJson {
  const text = String(content || '').trim()
  if (!text || !/^[[{]/.test(text)) return { isJson: false, pretty: content, summary: '' }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { isJson: false, pretty: content, summary: '' }
  }
  if (!parsed || typeof parsed !== 'object') return { isJson: false, pretty: content, summary: '' }
  let summary = ''
  if (Array.isArray(parsed)) {
    summary = parsed.length + (parsed.length === 1 ? ' item' : ' items')
  } else {
    const obj = parsed as Record<string, unknown>
    if (Array.isArray(obj.bookmarks)) {
      const n = obj.bookmarks.length
      summary = n + (n === 1 ? ' bookmark' : ' bookmarks')
      if (Array.isArray(obj.annotations)) {
        const entries = obj.annotations.filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
        const highlights = entries.filter(a => a.type === 'highlight').length
        const clips = entries.filter(a => a.type === 'clip').length
        const notes = entries.length - highlights - clips
        if (notes) summary += ', ' + notes + (notes === 1 ? ' note' : ' notes')
        if (highlights) summary += ', ' + highlights + (highlights === 1 ? ' highlight' : ' highlights')
        if (clips) summary += ', ' + clips + (clips === 1 ? ' clip' : ' clips')
      }
    } else {
      const keys = Object.keys(obj)
      summary = keys.length + (keys.length === 1 ? ' field' : ' fields')
    }
  }
  return { isJson: true, pretty: JSON.stringify(parsed, null, 2), summary }
}

export type TextPart = { text: string; href?: string }

/** Split note text into plain parts and http(s) links. */
export function splitNoteLinks(content: string): TextPart[] {
  const text = String(content || '')
  const parts: TextPart[] = []
  const re = /https?:\/\/[^\s<>"']+/gi
  let last = 0
  for (const match of text.matchAll(re)) {
    const start = match.index ?? 0
    const url = match[0].replace(/[).,;:!?]+$/, '')
    if (start > last) parts.push({ text: text.slice(last, start) })
    parts.push({ text: url, href: url })
    last = start + url.length
  }
  if (last < text.length) parts.push({ text: text.slice(last) })
  return parts
}

export function relationItemLabel(item: RelationItem): string {
  const title = String(item.title || '').trim()
  if (title) return title
  return String(item.hash || '').slice(0, 12) + '…'
}
