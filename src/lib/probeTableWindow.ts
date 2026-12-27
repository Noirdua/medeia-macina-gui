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
