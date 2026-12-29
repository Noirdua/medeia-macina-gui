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
import useMediaQuery from '@mui/material/useMediaQuery'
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
  compact: boolean
  kindLabel: (kind?: string) => string
  onActivate: (row: ProbeFormatRow) => void
  selectedRowBg: string
  selectedRowHoverBg: string
}

/** Phone layout: narrow checkbox column ('&&' beats MUI's paddingCheckbox padding). */
const compactProbeCheckboxSx = {
  width: 36,
  '&&': { px: 0 },
  textAlign: 'center',
  '& .MuiCheckbox-root, & .MuiRadio-root': { p: '5px' },
} as const

const cellSx = {
  height: PROBE_ROW_HEIGHT,
  py: 0,
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  maxWidth: 420,
} as const

/** Phone layout: small horizontal padding so Ext/Size are not eaten by MUI's 16px cell padding. */
const compactProbeCellSx = { ...cellSx, px: 0.5 } as const

const ProbeFormatTableRow = memo(function ProbeFormatTableRow({
  row,
  selected,
  checkboxRow,
  selectable,
  fileListMode,
  compact,
  kindLabel,
  onActivate,
  selectedRowBg,
  selectedRowHoverBg,
}: RowProps) {
  const label = row.label || row.id
  const baseCellSx = compact ? compactProbeCellSx : cellSx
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
      <TableCell padding="checkbox" onClick={(event) => event.stopPropagation()} sx={{ height: PROBE_ROW_HEIGHT, py: 0, ...(compact ? compactProbeCheckboxSx : {}) }}>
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
          <TableCell sx={{ ...baseCellSx, wordBreak: 'normal' }} title={label}>{label}</TableCell>
          <TableCell sx={baseCellSx}>{row.format || row.type_label || kindLabel(row.kind)}</TableCell>
          <TableCell sx={baseCellSx}>{row.ext || '—'}</TableCell>
          <TableCell sx={baseCellSx}>{row.id === '__borrow__' ? '—' : formatProbeSize(row)}</TableCell>
          {compact ? null : <TableCell sx={baseCellSx}>{row.source}</TableCell>}
        </>
      ) : (
        <>
          <TableCell sx={baseCellSx} title={label}>{label}</TableCell>
          <TableCell sx={baseCellSx}>{kindLabel(row.kind)}</TableCell>
          <TableCell sx={baseCellSx}>{row.ext}</TableCell>
          <TableCell sx={baseCellSx}>{row.resolution}</TableCell>
          <TableCell sx={baseCellSx}>{formatProbeSize(row)}</TableCell>
          {compact ? null : <TableCell sx={baseCellSx}>{row.vcodec}</TableCell>}
          {compact ? null : <TableCell sx={baseCellSx}>{row.acodec}</TableCell>}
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
  // Phones: drop the Source column (file lists) or Video/Audio (format lists) so the table fits without sideways scrolling.
  const compact = useMediaQuery(theme.breakpoints.down('sm'))
  const selectedRowBg = alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.30 : 0.16)
  const selectedRowHoverBg = alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.42 : 0.24)
  const colSpan = fileListMode ? (compact ? 5 : 6) : (compact ? 6 : 8)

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
      <Table size="small" stickyHeader sx={compact ? { tableLayout: 'fixed', width: '100%' } : undefined}>
        {compact ? (
          <colgroup>
            <col style={{ width: 36 }} />
            <col />
            {fileListMode ? <col style={{ width: 70 }} /> : <col style={{ width: 62 }} />}
            <col style={{ width: 48 }} />
            {fileListMode ? null : <col style={{ width: 76 }} />}
            <col style={{ width: 70 }} />
          </colgroup>
        ) : null}
        <TableHead>
          <TableRow>
            <TableCell padding="checkbox" sx={compact ? compactProbeCheckboxSx : undefined}>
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
                <TableCell sx={compact ? { px: 0.5 } : undefined}>File</TableCell>
                <TableCell sx={compact ? { px: 0.5 } : undefined}>Format</TableCell>
                <TableCell sx={compact ? { px: 0.5 } : undefined}>Ext</TableCell>
                <TableCell sx={compact ? { px: 0.5 } : undefined}>Size</TableCell>
                {compact ? null : <TableCell sx={compact ? { px: 0.5 } : undefined}>Source</TableCell>}
              </>
            ) : (
              <>
                <TableCell sx={compact ? { px: 0.5 } : undefined}>Format</TableCell>
                <TableCell sx={compact ? { px: 0.5 } : undefined}>Type</TableCell>
                <TableCell sx={compact ? { px: 0.5 } : undefined}>Ext</TableCell>
                <TableCell sx={compact ? { px: 0.5 } : undefined}>Resolution</TableCell>
                <TableCell sx={compact ? { px: 0.5 } : undefined}>Size</TableCell>
                {compact ? null : <TableCell sx={compact ? { px: 0.5 } : undefined}>Video</TableCell>}
                {compact ? null : <TableCell sx={compact ? { px: 0.5 } : undefined}>Audio</TableCell>}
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
                compact={compact}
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
