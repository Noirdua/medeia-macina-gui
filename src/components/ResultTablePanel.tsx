import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
import { AddCircleOutline as AddCircleOutlineIcon, Check as CheckIcon, ContentCopy as ContentCopyIcon } from '@mui/icons-material'
import { alpha, useTheme } from '@mui/material/styles'
import { hasActiveTextSelection } from '../lib/api'
import { computeRowWindow } from '../lib/probeTableWindow'
import type { ResultTable, RowAction } from '../types'

const WINDOW_THRESHOLD = 60
const DEFAULT_VIEWPORT_HEIGHT = 560
const HEADER_HEIGHT_PX = 38
const ROW_HEIGHT_ESTIMATE_PX = 42
const ROW_OVERSCAN = 10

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
  toggleRow: (index: number) => void
  selectRow: (index: number) => void | Promise<void>
  renderCellValue: (value: string, row?: string[]) => React.ReactNode
  onCopyCell: (key: string, text: string) => void
}

const ResultTableRow = memo(function ResultTableRow({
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
  toggleRow,
  selectRow,
  renderCellValue,
  onCopyCell,
}: ResultRowProps) {
  return (
    <TableRow
      hover
      selected={selected}
      onClick={() => { if (hasActiveTextSelection()) return; if (action?.view === 'browse') void selectRow(rowIndex) }}
      sx={{
        cursor: action?.view === 'browse' ? 'pointer' : 'default',
        '&.Mui-selected': { bgcolor: selectedRowBg },
        '&.Mui-selected:hover': { bgcolor: selectedRowHoverBg },
      }}
    >
      {rowSelectable ? (
        <TableCell padding="checkbox" onClick={(event) => event.stopPropagation()}>
          <Checkbox
            size="small"
            checked={selected}
            onChange={() => toggleRow(rowIndex)}
          />
        </TableCell>
      ) : null}
      {row.map((cell, cellIndex) => {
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
            {renderCellValue(cell, row)}
          </TableCell>
        )
      })}
      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }} onClick={(event) => event.stopPropagation()}>
        <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end', alignItems: 'center' }}>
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
  const selectedRowBg = alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.30 : 0.16)
  const selectedRowHoverBg = alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.42 : 0.24)
  const [copiedCell, setCopiedCell] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [viewportHeight, setViewportHeight] = useState(DEFAULT_VIEWPORT_HEIGHT)

  const shouldWindow = table.rows.length > WINDOW_THRESHOLD

  useEffect(() => {
    setScrollTop(0)
    if (containerRef.current) {
      containerRef.current.scrollTop = 0
      if (containerRef.current.clientHeight > 0) {
        setViewportHeight(containerRef.current.clientHeight)
      }
    }
  }, [table])

  useEffect(() => {
    const el = containerRef.current
    if (!el || !shouldWindow || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      if (el.clientHeight > 0) setViewportHeight(el.clientHeight)
    })
    observer.observe(el)
    if (el.clientHeight > 0) setViewportHeight(el.clientHeight)
    return () => observer.disconnect()
  }, [shouldWindow])

  const handleScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
    if (!shouldWindow) return
    const el = event.currentTarget
    setScrollTop(el.scrollTop)
    if (el.clientHeight > 0 && el.clientHeight !== viewportHeight) {
      setViewportHeight(el.clientHeight)
    }
  }, [shouldWindow, viewportHeight])

  const win = useMemo(() => (
    shouldWindow
      ? computeRowWindow({
        scrollTop,
        viewportHeight,
        rowHeight: ROW_HEIGHT_ESTIMATE_PX,
        rowCount: table.rows.length,
        overscan: ROW_OVERSCAN,
        headerHeight: HEADER_HEIGHT_PX,
      })
      : { start: 0, end: table.rows.length, padTop: 0, padBottom: 0 }
  ), [shouldWindow, scrollTop, viewportHeight, table.rows.length])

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

  const colSpan = table.columns.length + (rowSelectable ? 2 : 1)
  const busyRun = busy === 'run'
  const renderedRows = table.rows.slice(win.start, win.end)

  return (
    <TableContainer
      ref={containerRef}
      component={Paper}
      variant="outlined"
      onScroll={handleScroll}
      sx={shouldWindow ? { maxHeight: '65vh', overflow: 'auto' } : undefined}
    >
      <Table size="small" stickyHeader>
        <TableHead>
          <TableRow>
            {rowSelectable ? (
              <TableCell padding="checkbox">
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
            {table.columns.map((column) => <TableCell key={column}>{column}</TableCell>)}
            <TableCell align="right" />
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
