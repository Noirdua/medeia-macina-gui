export const RESULT_TABLE_MIN_HEIGHT = 300
export const RESULT_TABLE_BOTTOM_MARGIN = 12

/** Maximum height for a scrollable results table, leaving room for the card's bottom edge. */
export function computeResultTableMaxHeight(input: {
  viewportHeight: number
  tableTop: number
  belowTable: number
  bottomMargin?: number
  minHeight?: number
}): number {
  const {
    viewportHeight,
    tableTop,
    belowTable,
    bottomMargin = RESULT_TABLE_BOTTOM_MARGIN,
    minHeight = RESULT_TABLE_MIN_HEIGHT,
  } = input
  const available = viewportHeight - Math.max(0, tableTop) - Math.max(0, belowTable) - bottomMargin
  return Math.max(minHeight, Math.floor(available))
}
