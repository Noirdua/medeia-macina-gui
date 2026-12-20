import {
  Alert,
  Box,
  IconButton,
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
  navigateHistory: (direction: 'previous' | 'next') => void | Promise<void>
}

export default function ResultsCardHeader({ table, job, online, busy, navigateHistory }: Props) {
  return (
    <>
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center', mb: table || job ? 1.5 : 0 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                {table?.title || 'Results'}
                {table && typeof table.total === 'number' ? (
                  <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 1, fontWeight: 500 }}>
                    · {table.total} result{table.total === 1 ? '' : 's'}
                  </Typography>
                ) : null}
              </Typography>
              <Stack direction="row" spacing={0.5}>
                <Tooltip title="Previous result">
                  <span><IconButton size="small" onClick={() => void navigateHistory('previous')} disabled={!online || busy === 'history'}><ChevronLeftIcon /></IconButton></span>
                </Tooltip>
                <Tooltip title="Next result">
                  <span><IconButton size="small" onClick={() => void navigateHistory('next')} disabled={!online || busy === 'history'}><ChevronRightIcon /></IconButton></span>
                </Tooltip>
              </Stack>
            </Stack>

            {!table && !job ? (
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
