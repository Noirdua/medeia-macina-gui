import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Button,
  Checkbox,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
} from '@mui/material'
import { AddCircleOutline as AddCircleOutlineIcon, Check as CheckIcon, ChevronRight as ChevronRightIcon, ContentCopy as ContentCopyIcon } from '@mui/icons-material'
import { alpha, useTheme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import { hasActiveTextSelection } from '../lib/api'
import {
  averageMeasuredHeight,
  buildRowOffsets,
  computeVariableRowWindow,
  shouldWindowResultRows,
} from '../lib/probeTableWindow'
import { essentialColumnKind, visibleColumnIndices } from '../lib/mobileColumns'
import type { ResultTable, RowAction } from '../types'
import useResultTableHeight from '../hooks/useResultTableHeight'

const DEFAULT_VIEWPORT_HEIGHT = 560
const HEADER_HEIGHT_PX = 38
const ROW_HEIGHT_ESTIMATE_PX = 76
/**
 * Phone layout (table-layout: fixed): Size and Ext stay narrow on one line; Title and Tag share
 * the remaining width and wrap long tokens instead of widening the table.
 */
function compactCellSx(column: unknown) {
  const kind = essentialColumnKind(column)
  if (kind === 'size') return { whiteSpace: 'nowrap' as const, px: 0.5 }
  if (kind === 'extension') return { whiteSpace: 'nowrap' as const, px: 0.5 }
  // Prefer breaking at spaces/commas; only split a token when it cannot fit on its own line.
  return { wordBreak: 'normal' as const, overflowWrap: 'break-word' as const }
}

/** Phone layout: column widths for the fixed-layout table (Title/Tag share what is left). */
const COMPACT_CHECKBOX_WIDTH = 34
const COMPACT_ACTION_WIDTH = 32
/** Tag column: fits a typical "author:manly" token at 13px without splitting it (375px phones). */
const COMPACT_TAGS_WIDTH = 92

/** Phone layout: clamp long tag lists to two lines (the full value is still in Details). */
const compactTagClampSx = {
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
} as const

/** Phone layout: narrow checkbox column. */
const compactCheckboxCellSx = {
  width: COMPACT_CHECKBOX_WIDTH,
  // '&&' beats MUI's .MuiTableCell-paddingCheckbox padding (0 12px 0 16px).
  '&&': { px: 0 },
  textAlign: 'center',
  '& .MuiCheckbox-root': { p: '5px' },
} as const

/** Render generous extra px (~1.5 viewports, min 800px) above and below when virtualizing >1000 rows. */
const MIN_OVERSCAN_PX = 800
const OVERSCAN_VIEWPORTS = 1.5

type Props = {
  table: ResultTable
  rowSelectable: boolean
  selectedRows: Set<number>
  allRowsSelected: boolean
  someRowsSelected: boolean
  busy: string
  clearSelection: () => void
  setSelectedRows: React.Dispatch<React.SetStateAction<Set<number>>>
  toggleRow: (index: number) => void
  selectRow: (index: number) => void | Promise<void>
  renderCellValue: (value: string, row?: string[]) => React.ReactNode
}

type ResultRowProps = {
  dataIndex: number
  row: string[]
  rowIndex: number
  columns: string[]
  action?: RowAction
  rowSelectable: boolean
  selected: boolean
  busyRun: boolean
  selectedRowBg: string
  selectedRowHoverBg: string
  copiedCellKey: string | null
  /** Indices (into columns/row) of the cells to render; a subset on phones. */
  visibleColumns: number[]
  compact: boolean
  toggleRow: (index: number) => void
  selectRow: (index: number) => void | Promise<void>
  renderCellValue: (value: string, row?: string[]) => React.ReactNode
  onCopyCell: (key: string, text: string) => void
}

const ResultTableRow = memo(function ResultTableRow({
  dataIndex,
  row,
  rowIndex,
  columns,
  action,
  rowSelectable,
  selected,
  busyRun,
  selectedRowBg,
  selectedRowHoverBg,
  copiedCellKey,
  visibleColumns,
  compact,
  toggleRow,
  selectRow,
  renderCellValue,
  onCopyCell,
}: ResultRowProps) {
  return (
    <TableRow
      hover
      selected={selected}
      data-row-index={dataIndex}
      onClick={() => { if (hasActiveTextSelection()) return; if (action?.view === 'browse') void selectRow(rowIndex) }}
      sx={{
        cursor: action?.view === 'browse' ? 'pointer' : 'default',
        '&.Mui-selected': { bgcolor: selectedRowBg },
        '&.Mui-selected:hover': { bgcolor: selectedRowHoverBg },
      }}
    >
      {rowSelectable ? (
        <TableCell padding="checkbox" sx={compact ? compactCheckboxCellSx : undefined} onClick={(event) => event.stopPropagation()}>
          <Checkbox
            size="small"
            checked={selected}
            onChange={() => toggleRow(rowIndex)}
          />
        </TableCell>
      ) : null}
      {visibleColumns.map((cellIndex) => {
        const cell = row[cellIndex]
        const cellKey = `${rowIndex}:${cellIndex}`
        const copyText = String(cell ?? '')
        const isTagsColumn = String(columns[cellIndex] || '').toLowerCase().includes('tag')
        const isCopied = copiedCellKey === cellKey
        return (
          <TableCell
            key={cellIndex}
            sx={{
              verticalAlign: 'top',
              maxWidth: 320,
              wordBreak: 'break-word',
              position: 'relative',
              pr: copyText ? 3.5 : undefined,
              ...(compact ? { px: 0.5, fontSize: '0.8125rem' } : {}),
              ...(compact ? compactCellSx(columns[cellIndex]) : {}),
              userSelect: 'text',
              WebkitUserSelect: 'text',
              '&:hover .result-cell-copy': { opacity: 1 },
              '&:focus-within .result-cell-copy': { opacity: 1 },
            }}
          >
            {copyText ? (
              <Tooltip title={isCopied ? 'Copied' : isTagsColumn ? 'Copy tags' : 'Copy cell'}>
                <IconButton
                  size="small"
                  className="result-cell-copy"
                  aria-label={isTagsColumn ? 'Copy tags' : 'Copy cell'}
                  onClick={(event) => {
                    event.stopPropagation()
                    onCopyCell(cellKey, copyText)
                  }}
                  sx={{
                    position: 'absolute',
                    top: 2,
                    right: 2,
                    p: 0.35,
                    opacity: 0,
                    transition: 'opacity 120ms ease',
                  }}
                >
                  {isCopied
                    ? <CheckIcon sx={{ fontSize: 14 }} />
                    : <ContentCopyIcon sx={{ fontSize: 14 }} />}
                </IconButton>
              </Tooltip>
            ) : null}
            {compact && essentialColumnKind(columns[cellIndex]) === 'tags' ? (
              <div style={compactTagClampSx}>{renderCellValue(cell, row)}</div>
            ) : renderCellValue(cell, row)}
          </TableCell>
        )
      })}
      <TableCell align="right" sx={{ whiteSpace: 'nowrap', ...(compact ? { px: 0 } : {}) }} onClick={(event) => event.stopPropagation()}>
        <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end', alignItems: 'center' }}>
          {compact ? (
            <Tooltip title={action?.label || 'Open'}>
              <span>
                <IconButton
                  size="small"
                  aria-label={action?.label || 'Open'}
                  disabled={busyRun}
                  color={action?.pipe || action?.needs_destination ? (selected ? 'primary' : 'default') : 'default'}
                  onClick={(event) => {
                    event.stopPropagation()
                    if (action?.view === 'item' || action?.view === 'browse') {
                      void selectRow(rowIndex)
                    } else if (action?.pipe || action?.needs_destination) {
                      toggleRow(rowIndex)
                    } else {
                      void selectRow(rowIndex)
                    }
                  }}
                  sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1 }}
                >
                  {action?.pipe || action?.needs_destination
                    ? <AddCircleOutlineIcon fontSize="small" />
                    : <ChevronRightIcon fontSize="small" />}
                </IconButton>
              </span>
            </Tooltip>
          ) : (
          <>
          <Button
            size="small"
            variant={action?.pipe || action?.needs_destination ? (selected ? 'contained' : 'outlined') : 'outlined'}
            disabled={busyRun}
            onClick={(event) => {
              event.stopPropagation()
              if (action?.view === 'item' || action?.view === 'browse') {
                void selectRow(rowIndex)
              } else if (action?.pipe || action?.needs_destination) {
                toggleRow(rowIndex)
              } else {
                void selectRow(rowIndex)
              }
            }}
          >
            {action?.label || 'Open'}
          </Button>
          {action?.view !== 'item' && action?.view !== 'browse' && !action?.pipe && !action?.needs_destination ? (
            <Tooltip title="Select rows…">
              <span>
                <IconButton
                  size="small"
                  disabled={busyRun}
                  onClick={(event) => {
                    event.stopPropagation()
                    toggleRow(rowIndex)
                  }}
                >
                  <AddCircleOutlineIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          ) : null}
          </>
          )}
        </Stack>
      </TableCell>
    </TableRow>
  )
})

function ResultTablePanel({
  table,
  rowSelectable,
  selectedRows,
  allRowsSelected,
  someRowsSelected,
  busy,
  clearSelection,
  setSelectedRows,
  toggleRow,
  selectRow,
  renderCellValue,
}: Props) {
  const theme = useTheme()
  // Phones (MUI sm and below): show only Title, Tags, Size and Extension.
  const compact = useMediaQuery(theme.breakpoints.down('sm'))
  const visibleColumns = useMemo(
    () => visibleColumnIndices(table.columns, compact),
    [table.columns, compact],
  )
  const selectedRowBg = alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.30 : 0.16)
  const selectedRowHoverBg = alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.42 : 0.24)
  const [copiedCell, setCopiedCell] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [viewportHeight, setViewportHeight] = useState(DEFAULT_VIEWPORT_HEIGHT)
  // Measured height of each row (0 = not measured yet) for >1000-row virtualized tables.
  const heightsRef = useRef<number[]>([])
  const lastWidthRef = useRef<number>(0)
  const [measureVersion, setMeasureVersion] = useState(0)

  const shouldWindow = shouldWindowResultRows(table.rows.length)
  const maxHeight = useResultTableHeight(containerRef)

  useEffect(() => {
    heightsRef.current = []
    setMeasureVersion((version) => version + 1)
    setScrollTop(0)
    if (containerRef.current) {
      containerRef.current.scrollTop = 0
      if (containerRef.current.clientHeight > 0) {
        setViewportHeight(containerRef.current.clientHeight)
      }
      lastWidthRef.current = containerRef.current.clientWidth
    }
  }, [table])

  useEffect(() => {
    const el = containerRef.current
    if (!el || !shouldWindow || typeof ResizeObserver === 'undefined') return
    lastWidthRef.current = el.clientWidth
    const observer = new ResizeObserver(() => {
      if (el.clientHeight > 0) setViewportHeight(el.clientHeight)
      const nextWidth = el.clientWidth
      if (nextWidth > 0 && lastWidthRef.current > 0 && Math.abs(nextWidth - lastWidthRef.current) > 2) {
        lastWidthRef.current = nextWidth
        heightsRef.current = []
        setMeasureVersion((version) => version + 1)
      } else if (nextWidth > 0) {
        lastWidthRef.current = nextWidth
      }
    })
    observer.observe(el)
    if (el.clientHeight > 0) setViewportHeight(el.clientHeight)
    return () => observer.disconnect()
  }, [shouldWindow])

  // Update scrollTop directly in the scroll event so scrollbar drags and jumps commit immediately
  // without an extra requestAnimationFrame frame of blank spacer.
  const handleScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
    if (!shouldWindow) return
    const el = event.currentTarget
    const nextTop = el.scrollTop
    if (el.clientHeight > 0 && el.clientHeight !== viewportHeight) {
      setViewportHeight(el.clientHeight)
    }
    setScrollTop((prev) => (Math.abs(nextTop - prev) >= 1 ? nextTop : prev))
  }, [shouldWindow, viewportHeight])

  const offsets = useMemo(() => {
    if (!shouldWindow) return null
    const heights = heightsRef.current
    const fallback = averageMeasuredHeight(heights, ROW_HEIGHT_ESTIMATE_PX)
    return buildRowOffsets(table.rows.length, heights, fallback)
    // measureVersion changes whenever a measured row height changes or width resets.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldWindow, table, measureVersion])

  const win = useMemo(() => (
    shouldWindow && offsets
      ? computeVariableRowWindow({
        scrollTop,
        viewportHeight,
        rowCount: table.rows.length,
        offsets,
        overscanPx: Math.max(MIN_OVERSCAN_PX, viewportHeight * OVERSCAN_VIEWPORTS),
        headerHeight: HEADER_HEIGHT_PX,
      })
      : { start: 0, end: table.rows.length, padTop: 0, padBottom: 0 }
  ), [shouldWindow, offsets, scrollTop, viewportHeight, table.rows.length])

  useLayoutEffect(() => {
    const el = containerRef.current
    if (el && shouldWindow && el.clientHeight > 0) setViewportHeight(el.clientHeight)
  }, [maxHeight, shouldWindow])

  // Measure the mounted rows before paint and remember their real heights.
  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el || !shouldWindow) return
    if (heightsRef.current.length !== table.rows.length) {
      heightsRef.current = new Array<number>(table.rows.length).fill(0)
    }
    const store = heightsRef.current
    let changed = false
    const rows = el.querySelectorAll<HTMLTableRowElement>('tbody tr[data-row-index]')
    rows.forEach((row) => {
      const index = Number(row.dataset.rowIndex)
      const height = row.getBoundingClientRect().height
      if (!Number.isInteger(index) || index < 0 || index >= store.length || !(height > 0)) return
      if (Math.abs(store[index] - height) > 0.5) {
        store[index] = height
        changed = true
      }
    })
    if (changed) setMeasureVersion((version) => version + 1)
  }, [shouldWindow, table, win.start, win.end, measureVersion])

  const copyCellText = useCallback((key: string, text: string) => {
    void (async () => {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text)
        } else {
          const area = document.createElement('textarea')
          area.value = text
          area.style.position = 'fixed'
          area.style.opacity = '0'
          document.body.appendChild(area)
          area.select()
          document.execCommand('copy')
          document.body.removeChild(area)
        }
        setCopiedCell(key)
        window.setTimeout(() => {
          setCopiedCell((current) => (current === key ? null : current))
        }, 1400)
      } catch {
        // Ignore clipboard errors (permissions etc.)
      }
    })()
  }, [])

  const colSpan = visibleColumns.length + (rowSelectable ? 2 : 1)
  const busyRun = busy === 'run'
  const renderedRows = shouldWindow ? table.rows.slice(win.start, win.end) : table.rows

  return (
    <TableContainer
      ref={containerRef}
      component={Paper}
      data-result-table=""
      variant="outlined"
      onScroll={shouldWindow ? handleScroll : undefined}
      style={{ maxHeight: maxHeight ?? '65vh' }}
      sx={{ overflow: 'auto' }}
    >
      <Table size="small" stickyHeader sx={compact ? { tableLayout: 'fixed', width: '100%' } : undefined}>
        {compact ? (
          <colgroup>
            {rowSelectable ? <col style={{ width: COMPACT_CHECKBOX_WIDTH }} /> : null}
            {visibleColumns.map((columnIndex) => {
              const kind = essentialColumnKind(table.columns[columnIndex])
              const width = kind === 'size' ? 56 : kind === 'extension' ? 40 : kind === 'tags' ? COMPACT_TAGS_WIDTH : undefined
              return <col key={columnIndex} style={width ? { width } : undefined} />
            })}
            <col style={{ width: COMPACT_ACTION_WIDTH }} />
          </colgroup>
        ) : null}
        <TableHead>
          <TableRow>
            {rowSelectable ? (
              <TableCell padding="checkbox" sx={compact ? compactCheckboxCellSx : undefined}>
                <Checkbox
                  size="small"
                  checked={allRowsSelected}
                  indeterminate={someRowsSelected && !allRowsSelected}
                  onChange={() => {
                    if (allRowsSelected) clearSelection()
                    else setSelectedRows(new Set(table.rows.map((_, rowIndex) => rowIndex + 1)))
                  }}
                />
              </TableCell>
            ) : null}
            {visibleColumns.map((columnIndex) => (
              <TableCell key={columnIndex} sx={compact ? { px: 0.5, ...compactCellSx(table.columns[columnIndex]) } : undefined}>{table.columns[columnIndex]}</TableCell>
            ))}
            <TableCell align="right" sx={compact ? { width: COMPACT_ACTION_WIDTH, px: 0 } : undefined} />
          </TableRow>
        </TableHead>
        <TableBody>
          {win.padTop > 0 ? (
            <TableRow aria-hidden="true" sx={{ height: win.padTop }}>
              <TableCell colSpan={colSpan} sx={{ p: 0, border: 0 }} />
            </TableRow>
          ) : null}
          {renderedRows.map((row, offset) => {
            const index = win.start + offset
            const rowIndex = index + 1
            const rowCopiedKey = copiedCell && copiedCell.startsWith(`${rowIndex}:`) ? copiedCell : null
            return (
              <ResultTableRow
                key={index}
                dataIndex={index}
                row={row}
                rowIndex={rowIndex}
                columns={table.columns}
                action={table.actions[index]}
                rowSelectable={rowSelectable}
                selected={selectedRows.has(rowIndex)}
                busyRun={busyRun}
                selectedRowBg={selectedRowBg}
                selectedRowHoverBg={selectedRowHoverBg}
                copiedCellKey={rowCopiedKey}
                visibleColumns={visibleColumns}
                compact={compact}
                toggleRow={toggleRow}
                selectRow={selectRow}
                renderCellValue={renderCellValue}
                onCopyCell={copyCellText}
              />
            )
          })}
          {win.padBottom > 0 ? (
            <TableRow aria-hidden="true" sx={{ height: win.padBottom }}>
              <TableCell colSpan={colSpan} sx={{ p: 0, border: 0 }} />
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
    </TableContainer>
  )
}

export default memo(ResultTablePanel)
