import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Checkbox,
  Paper,
  Radio,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material'
import { alpha, useTheme } from '@mui/material/styles'
import { formatBytes, hasActiveTextSelection } from '../lib/api'
import { isDownloadableProbeRow, isSpecialProbeRow } from '../lib/probeSelection'
import {
  clearVisibleIds,
  computeRowWindow,
  countSelectedIds,
  selectAllVisibleIds,
} from '../lib/probeTableWindow'

export type ProbeFormatRow = {
  id: string
  label?: string
  format?: string
  ext?: string
  size?: number
  size_estimated?: boolean
  kind?: string
  resolution?: string
  source?: string
  type_label?: string
  vcodec?: string
  acodec?: string
  height?: number
  abr?: number
  [key: string]: any
}

/** Fixed body-row height (px). Rows are kept to one line so windowing math stays exact. */
export const PROBE_ROW_HEIGHT = 37
const OVERSCAN_ROWS = 8
const DEFAULT_VIEWPORT_HEIGHT = 360
/** Below this many rows every row is rendered (no spacers, no scroll bookkeeping). */
const WINDOWING_THRESHOLD = 60

export function formatProbeSize(row: ProbeFormatRow): string {
  const size = Number(row.size) || 0
  if (!size) return '—'
  return `${row.size_estimated ? '~' : ''}${formatBytes(size)}`
}

type RowProps = {
  row: ProbeFormatRow
  selected: boolean
  checkboxRow: boolean
  selectable: boolean
  fileListMode: boolean
  kindLabel: (kind?: string) => string
  onActivate: (row: ProbeFormatRow) => void
  selectedRowBg: string
  selectedRowHoverBg: string
}

const cellSx = {
  height: PROBE_ROW_HEIGHT,
  py: 0,
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  maxWidth: 420,
} as const

const ProbeFormatTableRow = memo(function ProbeFormatTableRow({
  row,
  selected,
  checkboxRow,
  selectable,
  fileListMode,
  kindLabel,
  onActivate,
  selectedRowBg,
  selectedRowHoverBg,
}: RowProps) {
  const label = row.label || row.id
  return (
    <TableRow
      hover
      selected={selected}
      onClick={() => { if (hasActiveTextSelection()) return; onActivate(row) }}
      sx={{
        height: PROBE_ROW_HEIGHT,
        cursor: selectable ? 'pointer' : 'default',
        '&.Mui-selected': { bgcolor: selectedRowBg },
        '&.Mui-selected:hover': { bgcolor: selectedRowHoverBg },
      }}
    >
      <TableCell padding="checkbox" onClick={(event) => event.stopPropagation()} sx={{ height: PROBE_ROW_HEIGHT, py: 0 }}>
        {checkboxRow ? (
          <Checkbox
            size="small"
            checked={selected}
            disabled={!selectable}
            onChange={() => onActivate(row)}
            inputProps={{ 'aria-label': `Select ${label}` }}
          />
        ) : (
          <Radio
            size="small"
            checked={selected}
            onChange={() => onActivate(row)}
          />
        )}
      </TableCell>
      {fileListMode ? (
        <>
          <TableCell sx={{ ...cellSx, wordBreak: 'normal' }} title={label}>{label}</TableCell>
          <TableCell sx={cellSx}>{row.format || row.type_label || kindLabel(row.kind)}</TableCell>
          <TableCell sx={cellSx}>{row.ext || '—'}</TableCell>
          <TableCell sx={cellSx}>{row.id === '__borrow__' ? '—' : formatProbeSize(row)}</TableCell>
          <TableCell sx={cellSx}>{row.source}</TableCell>
        </>
      ) : (
        <>
          <TableCell sx={cellSx} title={label}>{label}</TableCell>
          <TableCell sx={cellSx}>{kindLabel(row.kind)}</TableCell>
          <TableCell sx={cellSx}>{row.ext}</TableCell>
          <TableCell sx={cellSx}>{row.resolution}</TableCell>
          <TableCell sx={cellSx}>{formatProbeSize(row)}</TableCell>
          <TableCell sx={cellSx}>{row.vcodec}</TableCell>
          <TableCell sx={cellSx}>{row.acodec}</TableCell>
        </>
      )}
    </TableRow>
  )
})

function SpacerRow({ height, colSpan }: { height: number; colSpan: number }) {
  if (height <= 0) return null
  return (
    <TableRow aria-hidden sx={{ height }}>
      <TableCell colSpan={colSpan} sx={{ p: 0, border: 0, height }} />
    </TableRow>
  )
}

export type ProbeFormatsTableProps = {
  /** Currently visible (filtered) rows. */
  rows: ProbeFormatRow[]
  multiSelect: boolean
  selectedIdSet: ReadonlySet<string>
  probeFormat: string
  fileListMode: boolean
  kindLabel: (kind?: string) => string
  toggleProbeSelected: (id: string) => void
  setProbeSelectedIds: React.Dispatch<React.SetStateAction<string[]>>
  setProbeFormat: (id: string) => void
  /** Changes whenever the probe or filter changes; resets the scroll position to the top. */
  resetKey: string
}

/**
 * Probe formats/files table. Memoized so typing in Tags or destination inputs (which re-render
 * the surrounding card) does not re-render the rows. Large lists are windowed: only the rows
 * inside the 360px scroll container (plus overscan) are mounted.
 */
function ProbeFormatsTable({
  rows,
  multiSelect,
  selectedIdSet,
  probeFormat,
  fileListMode,
  kindLabel,
  toggleProbeSelected,
  setProbeSelectedIds,
  setProbeFormat,
  resetKey,
}: ProbeFormatsTableProps) {
  const theme = useTheme()
  const selectedRowBg = alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.30 : 0.16)
  const selectedRowHoverBg = alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.42 : 0.24)
  const colSpan = fileListMode ? 6 : 8

  const containerRef = useRef<HTMLDivElement | null>(null)
  const frameRef = useRef<number | null>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [viewportHeight, setViewportHeight] = useState(DEFAULT_VIEWPORT_HEIGHT)
  const [headerHeight, setHeaderHeight] = useState(0)
  const windowed = rows.length > WINDOWING_THRESHOLD

  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el) return
    el.scrollTop = 0
    setScrollTop(0)
  }, [resetKey])

  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el) return
    const measure = () => {
      setViewportHeight(el.clientHeight || DEFAULT_VIEWPORT_HEIGHT)
      const head = el.querySelector('thead')
      setHeaderHeight(head ? head.getBoundingClientRect().height : 0)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [fileListMode, rows.length > 0])

  useEffect(() => () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
  }, [])

  const handleScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
    if (!windowed) return
    const top = event.currentTarget.scrollTop
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null
      setScrollTop(top)
    })
  }, [windowed])

  const win = useMemo(() => {
    if (!windowed) return { start: 0, end: rows.length, padTop: 0, padBottom: 0 }
    return computeRowWindow({
      scrollTop,
      viewportHeight,
      rowHeight: PROBE_ROW_HEIGHT,
      rowCount: rows.length,
      overscan: OVERSCAN_ROWS,
      headerHeight,
    })
  }, [windowed, rows.length, scrollTop, viewportHeight, headerHeight])

  const visibleDownloadableIds = useMemo(
    () => rows.filter(isDownloadableProbeRow).map((row) => row.id),
    [rows],
  )
  const visibleSelectedCount = countSelectedIds(visibleDownloadableIds, selectedIdSet)
  const allVisibleSelected = visibleDownloadableIds.length > 0 && visibleSelectedCount === visibleDownloadableIds.length
  const specialRowSelected = multiSelect && (probeFormat === '__borrow__' || probeFormat === '__screenshot__')

  const activateRef = useRef<(row: ProbeFormatRow) => void>(() => {})
  activateRef.current = (row: ProbeFormatRow) => {
    const special = isSpecialProbeRow(row)
    const checkboxRow = multiSelect && !special
    if (checkboxRow) {
      if (!isDownloadableProbeRow(row)) return
      toggleProbeSelected(row.id)
      if (specialRowSelected) setProbeFormat('')
      return
    }
    setProbeFormat(row.id)
  }
  const onActivate = useCallback((row: ProbeFormatRow) => activateRef.current(row), [])

  const rendered = rows.slice(win.start, win.end)

  return (
    <TableContainer
      ref={containerRef}
      component={Paper}
      variant="outlined"
      onScroll={handleScroll}
      sx={{ maxHeight: 360 }}
    >
      <Table size="small" stickyHeader>
        <TableHead>
          <TableRow>
            <TableCell padding="checkbox">
              {multiSelect ? (
                <Checkbox
                  size="small"
                  checked={allVisibleSelected}
                  indeterminate={visibleSelectedCount > 0 && !allVisibleSelected}
                  disabled={!visibleDownloadableIds.length}
                  onChange={() => {
                    if (allVisibleSelected) {
                      setProbeSelectedIds((prev) => clearVisibleIds(prev, visibleDownloadableIds))
                    } else {
                      setProbeSelectedIds((prev) => selectAllVisibleIds(prev, visibleDownloadableIds))
                    }
                    if (specialRowSelected) setProbeFormat('')
                  }}
                  inputProps={{ 'aria-label': allVisibleSelected ? 'Clear selection' : 'Select all visible rows' }}
                  title={allVisibleSelected ? 'Clear' : 'Select all'}
                />
              ) : null}
            </TableCell>
            {fileListMode ? (
              <>
                <TableCell>File</TableCell>
                <TableCell>Format</TableCell>
                <TableCell>Ext</TableCell>
                <TableCell>Size</TableCell>
                <TableCell>Source</TableCell>
              </>
            ) : (
              <>
                <TableCell>Format</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Ext</TableCell>
                <TableCell>Resolution</TableCell>
                <TableCell>Size</TableCell>
                <TableCell>Video</TableCell>
                <TableCell>Audio</TableCell>
              </>
            )}
          </TableRow>
        </TableHead>
        <TableBody>
          <SpacerRow height={win.padTop} colSpan={colSpan} />
          {rendered.map((row) => {
            const special = isSpecialProbeRow(row)
            const checkboxRow = multiSelect && !special
            const selectable = !checkboxRow || isDownloadableProbeRow(row)
            const selected = checkboxRow ? selectedIdSet.has(row.id) : probeFormat === row.id
            return (
              <ProbeFormatTableRow
                key={row.id}
                row={row}
                selected={selected}
                checkboxRow={checkboxRow}
                selectable={selectable}
                fileListMode={fileListMode}
                kindLabel={kindLabel}
                onActivate={onActivate}
                selectedRowBg={selectedRowBg}
                selectedRowHoverBg={selectedRowHoverBg}
              />
            )
          })}
          <SpacerRow height={win.padBottom} colSpan={colSpan} />
        </TableBody>
      </Table>
    </TableContainer>
  )
}

export default memo(ProbeFormatsTable)
