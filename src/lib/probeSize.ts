// Helpers for totalling probe-table file sizes (multi-select summary line).
// Kept free of React/MUI imports so they can be unit tested with `node --test`.

export type ProbeSizeRow = {
  size?: unknown
  size_bytes?: unknown
  filesize?: unknown
  filesize_approx?: unknown
  size_estimated?: unknown
}

export type ProbeRowSize = {
  /** Size in bytes, or null when the row has no usable size. */
  bytes: number | null
  /** True when the size is an approximation (size_estimated, filesize_approx, or a leading "~"). */
  estimated: boolean
}

export type ProbeSizeTotal = {
  /** Sum of the known sizes, in bytes. */
  bytes: number
  /** Rows that contributed a known size. */
  known: number
  /** Rows with no usable size. */
  unknown: number
  /** True when at least one contributing size is an estimate. */
  estimated: boolean
}

const UNIT_FACTORS: Record<string, number> = {
  '': 1,
  b: 1,
  byte: 1,
  bytes: 1,
  // The GUI formats sizes with 1024-based steps labelled KB/MB/GB, so decimal and
  // binary unit names are both read as powers of 1024 to stay consistent.
  k: 1024,
  kb: 1024,
  kib: 1024,
  m: 1024 ** 2,
  mb: 1024 ** 2,
  mib: 1024 ** 2,
  g: 1024 ** 3,
  gb: 1024 ** 3,
  gib: 1024 ** 3,
  t: 1024 ** 4,
  tb: 1024 ** 4,
  tib: 1024 ** 4,
  p: 1024 ** 5,
  pb: 1024 ** 5,
  pib: 1024 ** 5,
}

const SIZE_TEXT = /^(~|≈|about\s+)?\s*([0-9][0-9,]*(?:\.[0-9]+)?|\.[0-9]+)\s*([a-z]*)$/i

/** Parse a human-readable size such as "12.4 MB", "3 GiB", "~512 KB" or "1,024". */
export function parseSizeText(value: unknown): ProbeRowSize {
  const text = String(value ?? '').trim()
  if (!text) return { bytes: null, estimated: false }
  const match = SIZE_TEXT.exec(text)
  if (!match) return { bytes: null, estimated: false }
  const factor = UNIT_FACTORS[match[3].toLowerCase()]
  if (factor === undefined) return { bytes: null, estimated: false }
  const amount = Number(match[2].replace(/,/g, ''))
  if (!Number.isFinite(amount) || amount <= 0) return { bytes: null, estimated: false }
  return { bytes: amount * factor, estimated: Boolean(match[1]) }
}

function readNumericBytes(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null
  if (typeof value === 'string' && /^\s*[0-9]+(?:\.[0-9]+)?\s*$/.test(value)) {
    const amount = Number(value)
    return Number.isFinite(amount) && amount > 0 ? amount : null
  }
  return null
}

/**
 * Size of one probe row in bytes.
 * Order: numeric `size` (what the API sends for probe rows), `size_bytes`, `filesize`,
 * `filesize_approx`; then formatted text in `size`/`size_bytes` (e.g. "12.4 MB").
 * A size of 0 or a missing/unparseable value counts as unknown, matching the table's "—" cell.
 */
export function probeRowSizeBytes(row: ProbeSizeRow): ProbeRowSize {
  const estimatedFlag = Boolean(row.size_estimated)
  const numericFields: Array<[unknown, boolean]> = [
    [row.size, estimatedFlag],
    [row.size_bytes, estimatedFlag],
    [row.filesize, estimatedFlag],
    [row.filesize_approx, true],
  ]
  for (const [value, estimated] of numericFields) {
    const bytes = readNumericBytes(value)
    if (bytes !== null) return { bytes, estimated }
  }
  for (const value of [row.size, row.size_bytes]) {
    if (typeof value !== 'string') continue
    const parsed = parseSizeText(value)
    if (parsed.bytes !== null) return { bytes: parsed.bytes, estimated: parsed.estimated || estimatedFlag }
  }
  return { bytes: null, estimated: false }
}

/** Sum the sizes of the given rows, counting rows without a usable size as unknown. */
export function sumProbeRowSizes(rows: readonly ProbeSizeRow[]): ProbeSizeTotal {
  const total: ProbeSizeTotal = { bytes: 0, known: 0, unknown: 0, estimated: false }
  for (const row of rows) {
    const size = probeRowSizeBytes(row)
    if (size.bytes === null) {
      total.unknown += 1
      continue
    }
    total.bytes += size.bytes
    total.known += 1
    if (size.estimated) total.estimated = true
  }
  return total
}

/** Same style as the table's formatBytes (1024 steps, 1 decimal under 10), extended to TB/PB. */
export function formatProbeTotalBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  // Rounding can push 1023.96 MB to "1024 MB"; step up a unit instead.
  if (unit > 0 && unit < units.length - 1 && Number(value.toFixed(value >= 10 ? 0 : 1)) >= 1024) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`
}

/**
 * Text placed in parentheses after a row count, e.g. "18.4 GB", "~18 GB, 3 unknown",
 * or "size unknown". Empty when there are no rows.
 */
export function formatProbeSizeTotal(total: ProbeSizeTotal): string {
  if (total.known + total.unknown === 0) return ''
  if (total.known === 0) return 'size unknown'
  const size = `${total.estimated ? '~' : ''}${formatProbeTotalBytes(total.bytes)}`
  return total.unknown ? `${size}, ${total.unknown} unknown` : size
}
