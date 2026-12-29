import { Fragment, memo } from 'react'
import {
  Box,
  FormControl,
  IconButton,
  MenuItem,
  Select,
  Tooltip,
  Typography,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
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
  /** The card header already reports the result range, so phones omit it here. */
  hideRangeOnMobile?: boolean
}

function TablePaginationBar({ pagination, disabled, onPageChange, hideRangeOnMobile = false }: Props) {
  const theme = useTheme()
  const compact = useMediaQuery(theme.breakpoints.down('sm'))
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
  const showRange = !(compact && hideRangeOnMobile)

  const navigation = [
    { label: 'First page', icon: <FirstPageIcon fontSize="small" />, inactive: !hasPrevious, target: 0 },
    { label: 'Previous page', icon: <ChevronLeftIcon fontSize="small" />, inactive: !hasPrevious, target: Math.max(0, offset - pageSize) },
    { label: 'Next page', icon: <ChevronRightIcon fontSize="small" />, inactive: !hasNext, target: offset + pageSize },
    { label: 'Last page', icon: <LastPageIcon fontSize="small" />, inactive: !hasNext, target: lastPageOffset },
  ]

  const pageLabel = (
    <Typography
      variant="body2"
      color="text.secondary"
      data-testid="pagination-page-label"
      aria-label={'Page ' + page + ' of ' + totalPages}
      title={'Page ' + page + ' of ' + totalPages}
      sx={{
        flex: '0 0 auto',
        px: compact ? 0.5 : 1,
        textAlign: 'center',
        whiteSpace: 'nowrap',
        fontVariantNumeric: 'tabular-nums',
        fontSize: compact ? '0.8125rem' : undefined,
      }}
    >
      {compact ? page + '/' + totalPages : 'Page ' + page + ' of ' + totalPages}
    </Typography>
  )

  return (
    <Box
      role="navigation"
      aria-label="Results pagination"
      data-testid="table-pagination-bar"
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'nowrap',
        gap: 1,
        mb: 1,
        minWidth: 0,
        whiteSpace: 'nowrap',
      }}
    >
      {showRange ? (
        <Typography
          variant="body2"
          color="text.secondary"
          data-testid="pagination-range-label"
          title={startIndex > 0 ? 'Showing ' + startIndex + '–' + endIndex + ' of ' + total : undefined}
          sx={{
            flex: '0 1 auto',
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            fontVariantNumeric: 'tabular-nums',
            fontSize: compact ? '0.75rem' : undefined,
          }}
        >
          {startIndex > 0
            ? startIndex + '–' + endIndex + ' of ' + total
            : '0 of ' + total}
        </Typography>
      ) : null}

      <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'nowrap', gap: 1.5, flex: '0 0 auto', width: compact && !showRange ? '100%' : 'auto', justifyContent: 'space-between' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'nowrap', gap: 0.25 }}>
          {navigation.map((item, index) => (
            <Fragment key={item.label}>
              {index === 2 ? pageLabel : null}
              <Tooltip title={item.label}>
                <span style={{ display: 'inline-flex' }}>
                  <IconButton
                    size="small"
                    aria-label={item.label}
                    disabled={disabled || item.inactive}
                    onClick={() => onPageChange(item.target, pageSize)}
                    sx={showRange && compact
                      ? { width: 28, height: 32, p: 0 }
                      : { width: compact ? 36 : 32, height: compact ? 36 : 32, p: 0 }}
                  >
                    {item.icon}
                  </IconButton>
                </span>
              </Tooltip>
            </Fragment>
          ))}
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'nowrap', gap: 0.75, order: compact ? 1 : -1 }}>
          {!compact ? (
            <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
              Per page
            </Typography>
          ) : null}
          <FormControl size="small" sx={{ minWidth: compact ? 66 : 104, flex: '0 0 auto' }} title="Results per page">
            <Select
              value={selectValue}
              disabled={disabled}
              aria-label="Results per page"
              inputProps={{ 'aria-label': 'Results per page' }}
              data-testid="pagination-page-size"
              renderValue={(value) => (compact && value === 'all' ? 'All' : value === 'all' ? 'All (' + total + ')' : String(value))}
              onChange={(event) => {
                const raw = String(event.target.value)
                const nextLimit = raw === 'all' ? Math.max(total, pageSize) : Number(raw)
                if (!Number.isFinite(nextLimit) || nextLimit <= 0) return
                onPageChange(0, nextLimit)
              }}
              sx={{
                height: compact ? 32 : undefined,
                '& .MuiSelect-select.MuiSelect-select': compact
                  ? { py: 0.25, pl: 1, pr: '24px !important', minHeight: '0 !important', display: 'flex', alignItems: 'center' }
                  : { py: 0.5, fontSize: '0.8125rem' },
                '& .MuiSelect-icon': compact ? { right: 3, fontSize: 20 } : undefined,
              }}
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
        </Box>
      </Box>
    </Box>
  )
}

export default memo(TablePaginationBar)
