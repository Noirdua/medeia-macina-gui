import type { ResultPayload, ResultTable } from '../types'

export type DetailsReturnPoint = {
  table: ResultTable
  selectedRows: number[]
  query: string
  querySpecials: Record<string, string>
  lastSearchCommand: string
  scrollTop: number
  windowScrollY: number
  browsed?: boolean
}

export type DetailsBackByMode = Record<string, DetailsReturnPoint[]>

const MAX_DEPTH = 10

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function isDetailsView(table: ResultTable | null | undefined): boolean {
  return Boolean(table?.details?.fields?.length || table?.details?.namespace_tags?.length || table?.details?.freeform_tags?.length)
}

export function shouldRememberOrigin(view: string | undefined, next: ResultTable): boolean {
  if (view === 'item' || view === 'browse') return true
  return isDetailsView(next) && !next.columns.length
}

export function pushReturnPoint(stack: DetailsReturnPoint[] | undefined, point: DetailsReturnPoint): DetailsReturnPoint[] {
  return [...(stack || []), point].slice(-MAX_DEPTH)
}

export function sanitizeDetailsBack(value: unknown): DetailsBackByMode {
  if (!isRecord(value)) return {}
  const out: DetailsBackByMode = {}
  for (const [mode, list] of Object.entries(value)) {
    if (!Array.isArray(list)) continue
    const points: DetailsReturnPoint[] = []
    for (const entry of list) {
      if (!isRecord(entry) || !isRecord(entry.table)) continue
      const table = entry.table
      if (!Array.isArray(table.columns) || !Array.isArray(table.rows)) continue
      const specials: Record<string, string> = {}
      if (isRecord(entry.querySpecials)) {
        for (const [key, item] of Object.entries(entry.querySpecials)) {
          if (typeof item === 'string') specials[key] = item
        }
      }
      const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)
      points.push({
        table: {
          ...(table as unknown as ResultTable),
          columns: table.columns as string[],
          rows: table.rows as string[][],
          actions: Array.isArray(table.actions) ? (table.actions as ResultTable['actions']) : [],
        },
        selectedRows: Array.isArray(entry.selectedRows)
          ? entry.selectedRows.map(Number).filter((n) => Number.isInteger(n) && n > 0)
          : [],
        query: typeof entry.query === 'string' ? entry.query : '',
        querySpecials: specials,
        lastSearchCommand: typeof entry.lastSearchCommand === 'string' ? entry.lastSearchCommand : '',
        scrollTop: num(entry.scrollTop),
        windowScrollY: num(entry.windowScrollY),
      ...(entry.browsed === true ? { browsed: true } : {}),
      })
    }
    if (points.length) out[mode] = points.slice(-MAX_DEPTH)
  }
  return out
}

export function sameResultTable(a: ResultTable, b: ResultTable): boolean {
  if (a.columns.length !== b.columns.length || a.rows.length !== b.rows.length) return false
  if ((a.offset || 0) !== (b.offset || 0)) return false
  // A detail overlay from some API responses can still carry the original rows.
  if (!b.columns.length && isDetailsView(b)) return false
  if (!a.columns.every((column, index) => column === b.columns[index])) return false
  return a.rows.every((row, index) => {
    const other = b.rows[index]
    return Array.isArray(other) && row.length === other.length && row.every((cell, i) => String(cell ?? '') === String(other[i] ?? ''))
  })
}

export function isSearchCommand(command: string): boolean {
  return /^file\s+-search\b/i.test(command.trim()) && !command.includes('|')
}

type Post = (path: string, body: unknown) => Promise<any>

export type RestoredDetailsOrigin = {
  table: ResultTable
  selectedRows: number[]
}

/**
 * Restore the table the details were opened from and synchronize the API's
 * current table, which row actions address by index. If the API restarted or
 * its history no longer matches, re-run the exact saved search page.
 */
export async function restoreDetailsOrigin(
  point: DetailsReturnPoint,
  mode: string,
  options: {
    online: boolean
    post: Post
    normalize: (data: ResultPayload) => ResultTable
  },
): Promise<RestoredDetailsOrigin> {
  const saved = { table: point.table, selectedRows: point.selectedRows }
  if (!options.online) return saved

  try {
    const data = await options.post('/history', { direction: 'previous' })
    if (data?.found && sameResultTable(point.table, options.normalize(data))) return saved
  } catch {
    // Try the saved search below.
  }

  if (mode === 'search' && isSearchCommand(point.lastSearchCommand)) {
    try {
      const data = await options.post('/search', { command: point.lastSearchCommand })
      const refreshed = options.normalize(data)
      if (sameResultTable(point.table, refreshed)) return saved
      if (refreshed.columns.length || refreshed.rows.length) {
        // The underlying items may have changed. Keep selections only for rows
        // that are still identical, so a selection cannot point at another item.
        const selectedRows = point.selectedRows.filter((index) => {
          const before = point.table.rows[index - 1]
          const after = refreshed.rows[index - 1]
          return Boolean(before && after && JSON.stringify(before) === JSON.stringify(after))
        })
        return { table: refreshed, selectedRows }
      }
    } catch {
      // The user can still see the saved results.
    }
  }
  return saved
}
