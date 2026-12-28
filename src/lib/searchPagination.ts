export const PAGE_SIZE_OPTIONS = [50, 100, 250, 500] as const

const LIMIT_TOKEN_RE = /(?:^|[\s,])limit\s*[=:]\s*\d+(?=[\s,]|$)/gi
const OFFSET_TOKEN_RE = /(?:^|[\s,])offset\s*[=:]\s*\d+(?=[\s,]|$)/gi

export function stripPaginationTokens(query: string): string {
  return String(query || '')
    .replace(LIMIT_TOKEN_RE, ' ')
    .replace(OFFSET_TOKEN_RE, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/^,+|,+$/g, '')
    .trim()
}

export function buildPaginatedSearchCommand(
  baseCommand: string,
  options: { limit: number; offset: number },
): string {
  const cmd = String(baseCommand || '').trim()
  if (!cmd) return ''
  const safeLimit = Math.max(1, Math.floor(Number(options.limit) || 50))
  const safeOffset = Math.max(0, Math.floor(Number(options.offset) || 0))
  const suffixTokens = [`limit:${safeLimit}`]
  if (safeOffset > 0) suffixTokens.push(`offset:${safeOffset}`)
  const suffix = suffixTokens.join(' ')

  // Match file -search "<query>" ...
  const quotedMatch = cmd.match(/^(\s*file\s+-search\s+)"([^"]*)"([\s\S]*)$/i)
  if (quotedMatch) {
    const [, prefix, rawQuery, rest] = quotedMatch
    const cleaned = stripPaginationTokens(rawQuery)
    const nextQuery = cleaned ? `${cleaned} ${suffix}` : suffix
    return `${prefix}"${nextQuery}"${rest}`
  }

  // Match unquoted file -search <query> [-plugin ...]
  const unquotedMatch = cmd.match(/^(\s*file\s+-search\s+)([^\s-][^]*?)(\s+-\w[\s\S]*|$)$/i)
  if (unquotedMatch) {
    const [, prefix, rawQuery, rest] = unquotedMatch
    const cleaned = stripPaginationTokens(rawQuery)
    const nextQuery = cleaned ? `${cleaned} ${suffix}` : suffix
    return `${prefix}"${nextQuery}"${rest}`
  }

  return cmd
}

export type PaginationState = {
  total: number
  rowCount: number
  pageSize: number
  offset: number
  page: number
  totalPages: number
  startIndex: number
  endIndex: number
  hasPrevious: boolean
  hasNext: boolean
  showBar: boolean
}

export function computePaginationState(input: {
  rowCount: number
  total?: number | null
  limit?: number | null
  offset?: number | null
}): PaginationState {
  const rowCount = Math.max(0, Math.floor(Number(input.rowCount) || 0))
  const rawTotal = typeof input.total === 'number' && Number.isFinite(input.total)
    ? Math.max(0, Math.floor(input.total))
    : rowCount
  const total = Math.max(rowCount, rawTotal)
  const offset = typeof input.offset === 'number' && Number.isFinite(input.offset)
    ? Math.max(0, Math.floor(input.offset))
    : 0
  const pageSize = typeof input.limit === 'number' && Number.isFinite(input.limit) && input.limit > 0
    ? Math.floor(input.limit)
    : Math.max(rowCount, 50)
  const totalPages = total > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1
  const page = total > 0 ? Math.min(totalPages, Math.floor(offset / pageSize) + 1) : 1
  const startIndex = rowCount > 0 ? offset + 1 : 0
  const endIndex = rowCount > 0 ? offset + rowCount : 0
  const hasPrevious = offset > 0
  const hasNext = rowCount > 0 && offset + rowCount < total
  const showBar = total > rowCount || offset > 0
  return {
    total,
    rowCount,
    pageSize,
    offset,
    page,
    totalPages,
    startIndex,
    endIndex,
    hasPrevious,
    hasNext,
    showBar,
  }
}

export function formatResultRangeLabel(input: {
  rowCount: number
  total?: number | null
  offset?: number | null
}): string | null {
  if (typeof input.total !== 'number' || !Number.isFinite(input.total)) return null
  const total = Math.max(0, Math.floor(input.total))
  const rowCount = Math.max(0, Math.floor(Number(input.rowCount) || 0))
  const offset = typeof input.offset === 'number' && Number.isFinite(input.offset)
    ? Math.max(0, Math.floor(input.offset))
    : 0
  const noun = total === 1 ? 'result' : 'results'
  if (rowCount > 0 && (total > rowCount || offset > 0)) {
    const start = offset + 1
    const end = offset + rowCount
    return `· Showing ${start}–${end} of ${total} ${noun}`
  }
  return `· ${total} ${noun}`
}
