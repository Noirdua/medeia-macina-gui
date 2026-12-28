import { memo } from 'react'
import {
  FormControl,
  IconButton,
  MenuItem,
  Select,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material'
import {
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon,
  FirstPage as FirstPageIcon,
  LastPage as LastPageIcon,
} from '@mui/icons-material'
import { PAGE_SIZE_OPTIONS, type PaginationState } from '../lib/searchPagination'

type Props = {
  pagination: PaginationState
  disabled: boolean
  onPageChange: (nextOffset: number, nextLimit: number) => void
}

function TablePaginationBar({ pagination, disabled, onPageChange }: Props) {
  const {
    total,
    pageSize,
    offset,
    page,
    totalPages,
    startIndex,
    endIndex,
    hasPrevious,
    hasNext,
  } = pagination

  const isAllSelected = total > 0 && pageSize >= total && offset === 0 && !PAGE_SIZE_OPTIONS.includes(pageSize as 50 | 100 | 250 | 500)
  const selectValue = isAllSelected ? 'all' : String(pageSize)
  const customSize = !isAllSelected && !PAGE_SIZE_OPTIONS.includes(pageSize as 50 | 100 | 250 | 500) ? pageSize : null

  const lastPageOffset = Math.max(0, (totalPages - 1) * pageSize)

  return (
    <Stack
      direction="row"
      spacing={1}
      data-testid="table-pagination-bar"
      sx={{
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 1,
        px: 1.25,
        py: 0.75,
        mb: 1,
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 1,
        bgcolor: 'action.hover',
      }}
    >
      <Typography variant="body2" color="text.secondary" data-testid="pagination-range-label">
        {startIndex > 0
          ? `Showing ${startIndex}–${endIndex} of ${total}`
          : `0 of ${total}`}
      </Typography>

      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
          <Typography variant="caption" color="text.secondary">
            Per page
          </Typography>
          <FormControl size="small" sx={{ minWidth: 88 }}>
            <Select
              value={selectValue}
              disabled={disabled}
              aria-label="Results per page"
              data-testid="pagination-page-size"
              onChange={(event) => {
                const raw = String(event.target.value)
                const nextLimit = raw === 'all' ? Math.max(total, pageSize) : Number(raw)
                if (!Number.isFinite(nextLimit) || nextLimit <= 0) return
                onPageChange(0, nextLimit)
              }}
              sx={{ '& .MuiSelect-select': { py: 0.5, fontSize: '0.8125rem' } }}
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <MenuItem key={size} value={String(size)}>
                  {size}
                </MenuItem>
              ))}
              {customSize ? (
                <MenuItem value={String(customSize)}>{customSize}</MenuItem>
              ) : null}
              {total > 0 ? (
                <MenuItem value="all">All ({total})</MenuItem>
              ) : null}
            </Select>
          </FormControl>
        </Stack>

        <Typography variant="body2" color="text.secondary" data-testid="pagination-page-label" sx={{ minWidth: 84, textAlign: 'center' }}>
          Page {page} of {totalPages}
        </Typography>

        <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center' }}>
          <Tooltip title="First page">
            <span>
              <IconButton
                size="small"
                aria-label="First page"
                disabled={disabled || !hasPrevious}
                onClick={() => onPageChange(0, pageSize)}
              >
                <FirstPageIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Previous page">
            <span>
              <IconButton
                size="small"
                aria-label="Previous page"
                disabled={disabled || !hasPrevious}
                onClick={() => onPageChange(Math.max(0, offset - pageSize), pageSize)}
              >
                <ChevronLeftIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Next page">
            <span>
              <IconButton
                size="small"
                aria-label="Next page"
                disabled={disabled || !hasNext}
                onClick={() => onPageChange(offset + pageSize, pageSize)}
              >
                <ChevronRightIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Last page">
            <span>
              <IconButton
                size="small"
                aria-label="Last page"
                disabled={disabled || !hasNext}
                onClick={() => onPageChange(lastPageOffset, pageSize)}
              >
                <LastPageIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </Stack>
      </Stack>
    </Stack>
  )
}

export default memo(TablePaginationBar)
