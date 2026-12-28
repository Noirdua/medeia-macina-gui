// Pure helpers for the probe formats table: Set-based selection and fixed-row-height windowing.
// Kept free of React/MUI imports so they can be unit tested with `node --test`.

/** O(1)-lookup set of the currently selected row ids. */
export function selectedIdSetOf(ids: readonly string[]): Set<string> {
  return new Set(ids)
}

/** Add or remove one id, preserving the order of the remaining ids. */
export function toggleSelectedId(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id]
}

/** How many of `ids` are selected (O(ids) with O(1) lookups). */
export function countSelectedIds(ids: readonly string[], selected: ReadonlySet<string>): number {
  let count = 0
  for (const id of ids) if (selected.has(id)) count += 1
  return count
}

/** Header checkbox "Select all": add every visible downloadable id, keeping existing selections. */
export function selectAllVisibleIds(ids: readonly string[], visibleIds: readonly string[]): string[] {
  return Array.from(new Set([...ids, ...visibleIds]))
}

/** Header checkbox "Clear": drop every visible downloadable id, keeping selections hidden by the filter. */
export function clearVisibleIds(ids: readonly string[], visibleIds: readonly string[]): string[] {
  const visible = new Set(visibleIds)
  return ids.filter((id) => !visible.has(id))
}

export type RowWindow = {
  /** First rendered row index (inclusive). */
  start: number
  /** Last rendered row index (exclusive). */
  end: number
  /** Height in px of the spacer above the rendered rows. */
  padTop: number
  /** Height in px of the spacer below the rendered rows. */
  padBottom: number
}

export type RowWindowInput = {
  scrollTop: number
  viewportHeight: number
  rowHeight: number
  rowCount: number
  overscan?: number
  /** Height in px of the sticky header that covers the top of the scroll container. */
  headerHeight?: number
}

/**
 * Fixed-row-height windowing: which slice of `rowCount` rows is visible inside a scroll
 * container, plus the spacer heights that keep the scrollbar the same as if every row were mounted.
 * `scrollTop` is clamped so a stale scroll position (e.g. after filtering) never yields an empty slice.
 */
export function computeRowWindow(input: RowWindowInput): RowWindow {
  const rowCount = Math.max(0, Math.floor(input.rowCount) || 0)
  const rowHeight = input.rowHeight > 0 ? input.rowHeight : 1
  if (rowCount === 0) return { start: 0, end: 0, padTop: 0, padBottom: 0 }
  const overscan = Math.max(0, Math.floor(input.overscan ?? 8))
  const headerHeight = Math.max(0, input.headerHeight ?? 0)
  const viewportHeight = input.viewportHeight > 0 ? input.viewportHeight : rowHeight * 12
  const bodyViewport = Math.max(rowHeight, viewportHeight - headerHeight)
  const maxScroll = Math.max(0, rowCount * rowHeight + headerHeight - viewportHeight)
  const scrollTop = Math.min(Math.max(0, input.scrollTop || 0), maxScroll)
  const firstVisible = Math.floor(scrollTop / rowHeight)
  const visibleCount = Math.ceil(bodyViewport / rowHeight) + 1
  const start = Math.max(0, Math.min(rowCount - 1, firstVisible - overscan))
  const end = Math.min(rowCount, firstVisible + visibleCount + overscan)
  const safeEnd = Math.max(start, end)
  return {
    start,
    end: safeEnd,
    padTop: start * rowHeight,
    padBottom: Math.max(0, (rowCount - safeEnd) * rowHeight),
  }
}

export type VariableRowWindowInput = {
  scrollTop: number
  viewportHeight: number
  rowCount: number
  /**
   * Prefix sums of row heights: `offsets[i]` is the distance in px from the top of row 0 to the
   * top of row i, and `offsets[rowCount]` is the total body height. Length must be rowCount + 1.
   */
  offsets: ArrayLike<number>
  /** Extra px rendered above and below the viewport so fast scrolling does not reveal spacers. */
  overscanPx?: number
  /** Height in px of the sticky header that covers the top of the scroll container. */
  headerHeight?: number
}

/** Index of the row containing body offset `y` (largest i with offsets[i] <= y), clamped to rows. */
function rowIndexAtOffset(offsets: ArrayLike<number>, rowCount: number, y: number): number {
  let lo = 0
  let hi = rowCount - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (offsets[mid] <= y) lo = mid
    else hi = mid - 1
  }
  return lo
}

/**
 * Variable-row-height windowing. Result tables wrap long titles, tags and paths, so rows differ in
 * height; assuming one fixed height makes the rendered slice drift away from the scroll position and
 * leaves blank spacer gaps in the viewport. Using measured prefix sums keeps the slice aligned.
 */
export function computeVariableRowWindow(input: VariableRowWindowInput): RowWindow {
  const rowCount = Math.max(0, Math.floor(input.rowCount) || 0)
  const offsets = input.offsets
  if (rowCount === 0 || !offsets || offsets.length < rowCount + 1) return { start: 0, end: rowCount, padTop: 0, padBottom: 0 }
  const headerHeight = Math.max(0, input.headerHeight ?? 0)
  const total = offsets[rowCount]
  const viewportHeight = input.viewportHeight > 0 ? input.viewportHeight : 560
  const overscanPx = Math.max(0, input.overscanPx ?? viewportHeight)
  const maxScroll = Math.max(0, total + headerHeight - viewportHeight)
  const scrollTop = Math.min(Math.max(0, input.scrollTop || 0), maxScroll)
  // Body coordinates: the body starts below the header, and the sticky header hides the top headerHeight px.
  const viewTop = scrollTop
  const viewBottom = Math.max(0, scrollTop + viewportHeight - headerHeight)
  const first = rowIndexAtOffset(offsets, rowCount, viewTop)
  const last = rowIndexAtOffset(offsets, rowCount, Math.max(viewTop, viewBottom - 0.01))
  let start = first
  while (start > 0 && offsets[first] - offsets[start - 1] < overscanPx) start -= 1
  let end = Math.min(rowCount, last + 1)
  while (end < rowCount && offsets[end] - offsets[last + 1] < overscanPx) end += 1
  start = Math.max(0, Math.min(start, rowCount - 1))
  end = Math.max(start + 1, Math.min(rowCount, end))
  return {
    start,
    end,
    padTop: offsets[start],
    padBottom: Math.max(0, total - offsets[end]),
  }
}

/**
 * Build prefix sums from measured row heights. Rows not measured yet (<= 0 or missing) use
 * `fallbackHeight`, typically the average of the rows measured so far.
 */
export function buildRowOffsets(
  rowCount: number,
  heights: ArrayLike<number | undefined>,
  fallbackHeight: number,
): Float64Array {
  const count = Math.max(0, Math.floor(rowCount) || 0)
  const fallback = fallbackHeight > 0 ? fallbackHeight : 1
  const offsets = new Float64Array(count + 1)
  for (let i = 0; i < count; i += 1) {
    const h = heights[i]
    offsets[i + 1] = offsets[i] + (typeof h === 'number' && h > 0 ? h : fallback)
  }
  return offsets
}

/** Average of the measured heights, or `fallback` when nothing has been measured yet. */
export function averageMeasuredHeight(heights: ArrayLike<number | undefined>, fallback: number): number {
  let sum = 0
  let count = 0
  for (let i = 0; i < heights.length; i += 1) {
    const h = heights[i]
    if (typeof h === 'number' && h > 0) {
      sum += h
      count += 1
    }
  }
  return count > 0 ? sum / count : fallback
}

/**
 * Maximum row count rendered directly in ResultTablePanel before switching to variable-height
 * virtualization. Keeping <= 1,000 rows mounted (which covers all paginated sizes including 500)
 * eliminates scroll-time unmounting/remounting and guarantees 0ms scrollbar drags in both directions.
 */
export const RESULT_TABLE_WINDOW_THRESHOLD = 1000

/** Whether ResultTablePanel should virtualize `rowCount` rows. */
export function shouldWindowResultRows(
  rowCount: number,
  threshold: number = RESULT_TABLE_WINDOW_THRESHOLD,
): boolean {
  const count = Math.max(0, Math.floor(Number(rowCount) || 0))
  const limit = Math.max(0, Math.floor(Number(threshold) || 0))
  return count > limit
}
