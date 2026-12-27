import { memo } from 'react'
import {
  Alert,
  Box,
  CircularProgress,
  IconButton,
  LinearProgress,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material'
import {
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon,
} from '@mui/icons-material'
import type { JobSnapshot, ResultTable } from '../types'

type Props = {
  table: ResultTable | null
  job: JobSnapshot | null
  online: boolean
  busy: string
  searching: boolean
  loadingLabel?: string
  canGoPrevious: boolean
  canGoNext: boolean
  navigateHistory: (direction: 'previous' | 'next') => void | Promise<void>
}

function ResultsCardHeader({ table, job, online, busy, searching, loadingLabel = 'Searching…', canGoPrevious, canGoNext, navigateHistory }: Props) {
  const rowCount = table?.rows?.length ?? 0
  const totalCount = typeof table?.total === 'number' ? table.total : null
  const resultCountLabel = totalCount !== null
    ? (totalCount > rowCount && rowCount > 0
      ? `· Showing ${rowCount} of ${totalCount} result${totalCount === 1 ? '' : 's'}`
      : `· ${totalCount} result${totalCount === 1 ? '' : 's'}`)
    : null
  return (
    <>
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center', mb: table || job ? 1.5 : 0 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                {table?.title || 'Results'}
                {resultCountLabel ? (
                  <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 1, fontWeight: 500 }}>
                    {resultCountLabel}
                  </Typography>
                ) : null}
              </Typography>
              {searching ? (
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mr: 'auto', ml: 2 }}>
                  <CircularProgress size={16} />
                  <Typography variant="body2" color="text.secondary">{loadingLabel}</Typography>
                </Stack>
              ) : null}
              {canGoPrevious || canGoNext ? (
                <Stack direction="row" spacing={0.5}>
                  {canGoPrevious ? (
                    <Tooltip title="Previous result">
                      <span><IconButton size="small" onClick={() => void navigateHistory('previous')} disabled={!online || busy === 'history'}><ChevronLeftIcon /></IconButton></span>
                    </Tooltip>
                  ) : null}
                  {canGoNext ? (
                    <Tooltip title="Next result">
                      <span><IconButton size="small" onClick={() => void navigateHistory('next')} disabled={!online || busy === 'history'}><ChevronRightIcon /></IconButton></span>
                    </Tooltip>
                  ) : null}
                </Stack>
              ) : null}
            </Stack>
            {searching ? <LinearProgress sx={{ mb: 1.5, borderRadius: 1 }} /> : null}

            {!table && !job && searching ? (
              <Box sx={{ py: 5, textAlign: 'center' }}>
                <CircularProgress size={28} sx={{ mb: 1 }} />
                <Typography variant="body1" sx={{ mb: 0.5 }}>{loadingLabel}</Typography>
                <Typography variant="body2" color="text.secondary">
                  Waiting for the plugin to return results.
                </Typography>
              </Box>
            ) : null}

            {!table && !job && !searching ? (
              <Box sx={{ py: 5, textAlign: 'center' }}>
                <Typography variant="body1" sx={{ mb: 0.5 }}>Ready when you are</Typography>
                <Typography variant="body2" color="text.secondary">
                  {online ? 'Search a plugin or paste a URL to probe and download.' : 'Open settings to connect to the Medeia API.'}
                </Typography>
              </Box>
            ) : null}

            {table?.message ? <Alert severity="info" sx={{ mb: 2 }}>{table.message}</Alert> : null}
    </>
  )
}

export default memo(ResultsCardHeader)
