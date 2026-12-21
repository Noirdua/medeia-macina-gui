import { memo, useState } from 'react'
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
import type { ResultTable } from '../types'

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

  const copyCellText = async (key: string, text: string) => {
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
  }

  return (
    <TableContainer component={Paper} variant="outlined">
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
          {table.rows.map((row, index) => {
            const rowIndex = index + 1
            const action = table.actions[index]
            const selected = selectedRows.has(rowIndex)
            return (
              <TableRow
                key={index}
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
                  const isTagsColumn = String(table.columns[cellIndex] || '').toLowerCase().includes('tag')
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
                        <Tooltip title={copiedCell === cellKey ? 'Copied' : isTagsColumn ? 'Copy tags' : 'Copy cell'}>
                          <IconButton
                            size="small"
                            className="result-cell-copy"
                            aria-label={isTagsColumn ? 'Copy tags' : 'Copy cell'}
                            onClick={(event) => {
                              event.stopPropagation()
                              void copyCellText(cellKey, copyText)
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
                            {copiedCell === cellKey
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
                      disabled={busy === 'run'}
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
                            disabled={busy === 'run'}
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
          })}
        </TableBody>
      </Table>
    </TableContainer>
  )
}

export default memo(ResultTablePanel)
