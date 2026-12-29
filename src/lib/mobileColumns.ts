/**
 * Pick which result-table columns to show on a phone.
 *
 * Columns come from the API's table payload, so names vary by plugin
 * ("Tag"/"Tags", "Ext"/"Extension", "Size"/"File size", "Title"/"Name").
 * On small screens only the essentials are shown: Title, Tags, Size and
 * Extension, in the order the API returned them. Tables that have none of
 * those columns (for example a non-file listing) fall back to their first
 * few columns so the table is never empty.
 */

export type EssentialColumn = 'title' | 'tags' | 'size' | 'extension'

export const MOBILE_FALLBACK_COLUMN_COUNT = 4

const ALIASES: Record<EssentialColumn, readonly string[]> = {
  title: ['title', 'name', 'filename', 'file name', 'file'],
  tags: ['tag', 'tags'],
  size: ['size', 'filesize', 'file size', 'size bytes', 'bytes'],
  extension: ['ext', 'extension', 'file extension', 'file ext', 'filetype', 'file type'],
}

const KINDS: readonly EssentialColumn[] = ['title', 'tags', 'size', 'extension']

/** Lowercase, drop namespace prefixes ("file:size"), and normalise separators. */
export function normalizeColumnName(name: unknown): string {
  let text = String(name ?? '').trim().toLowerCase()
  const colon = text.lastIndexOf(':')
  if (colon >= 0 && colon < text.length - 1) text = text.slice(colon + 1)
  return text.replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Which essential a column name refers to, or null. */
export function essentialColumnKind(name: unknown): EssentialColumn | null {
  const normalized = normalizeColumnName(name)
  if (!normalized) return null
  for (const kind of KINDS) {
    if (ALIASES[kind].includes(normalized)) return kind
  }
  return null
}

/**
 * Indices (into `columns`) of the columns to display on a small screen,
 * ascending so the API's column order is kept. At most one column per
 * essential; when several columns match one essential the best alias wins
 * (for example "Title" beats "Name"), then the leftmost.
 */
export function mobileColumnIndices(
  columns: readonly unknown[] | null | undefined,
  fallbackCount: number = MOBILE_FALLBACK_COLUMN_COUNT,
): number[] {
  const list = Array.isArray(columns) ? columns : []
  const best = new Map<EssentialColumn, { index: number; rank: number }>()
  list.forEach((column, index) => {
    const kind = essentialColumnKind(column)
    if (!kind) return
    const rank = ALIASES[kind].indexOf(normalizeColumnName(column))
    const current = best.get(kind)
    if (!current || rank < current.rank) best.set(kind, { index, rank })
  })
  if (best.size === 0) {
    const count = Math.max(0, Math.min(list.length, Math.floor(fallbackCount)))
    return Array.from({ length: count }, (_, index) => index)
  }
  return [...best.values()].map((entry) => entry.index).sort((a, b) => a - b)
}

/** Column indices to render: every column on desktop, the essentials on mobile. */
export function visibleColumnIndices(columns: readonly unknown[] | null | undefined, mobile: boolean): number[] {
  const list = Array.isArray(columns) ? columns : []
  if (!mobile) return list.map((_, index) => index)
  return mobileColumnIndices(list)
}
