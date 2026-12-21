import { memo } from 'react'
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
import { AddCircleOutline as AddCircleOutlineIcon } from '@mui/icons-material'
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
                onClick={() => { if (action?.view === 'browse') void selectRow(rowIndex) }}
                sx={{
                  cursor: action?.view === 'browse' ? 'pointer' : 'default',
                  '&.Mui-selected': { bgcolor: 'rgba(79,156,249,0.16)' },
                  '&.Mui-selected:hover': { bgcolor: 'rgba(79,156,249,0.22)' },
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
                {row.map((cell, cellIndex) => (
                  <TableCell key={cellIndex} sx={{ verticalAlign: 'top', maxWidth: 320, wordBreak: 'break-word' }}>{renderCellValue(cell, row)}</TableCell>
                ))}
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
