import React, { memo, useCallback, useMemo, useState } from 'react'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import { ExpandMore as ExpandMoreIcon } from '@mui/icons-material'
import { computeRowWindow } from '../lib/probeTableWindow'
import type { JobSnapshot } from '../types'

const TRANSFER_WINDOW_THRESHOLD = 60
const TRANSFER_VIEWPORT_HEIGHT = 320
const TRANSFER_HEADER_HEIGHT = 36
const TRANSFER_ROW_HEIGHT = 34
const TRANSFER_OVERSCAN = 8

function formatBytes(value: number): string {
  if (!value) return '—'
  const units = ['B', 'KB', 'MB', 'GB']
  let size = value
  let unit = 0
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024
    unit += 1
  }
  return `${size.toFixed(unit ? 1 : 0)} ${units[unit]}`
}

type JobProgressPanelProps = {
  job: JobSnapshot
  onLoadResults?: (job: JobSnapshot) => void
  onLoadFiles?: (job: JobSnapshot) => void
  /** Show the raw command string. Hidden on the main Medeia page, shown in the Jobs dialog. */
  showCommand?: boolean
}

function JobProgressPanel({ job, onLoadResults, onLoadFiles, showCommand = true }: JobProgressPanelProps) {
  const failed = job.status === 'failed'
  const complete = job.status === 'completed'
  const resultRows = job.result?.rows?.length || 0
  const logs = String(job.logs || '').trim()
  const heading = `${job.number ? `Job #${job.number} · ` : ''}${complete ? 'Pipeline complete' : failed ? 'Pipeline failed' : `Pipeline: ${job.status_text || job.status}`}`
  const [transferScrollTop, setTransferScrollTop] = useState(0)
  const shouldWindowTransfers = job.transfers.length > TRANSFER_WINDOW_THRESHOLD

  const handleTransferScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
    if (!shouldWindowTransfers) return
    setTransferScrollTop(event.currentTarget.scrollTop)
  }, [shouldWindowTransfers])

  const transferWindow = useMemo(() => (
    shouldWindowTransfers
      ? computeRowWindow({
        scrollTop: transferScrollTop,
        viewportHeight: TRANSFER_VIEWPORT_HEIGHT,
        rowHeight: TRANSFER_ROW_HEIGHT,
        rowCount: job.transfers.length,
        overscan: TRANSFER_OVERSCAN,
        headerHeight: TRANSFER_HEADER_HEIGHT,
      })
      : { start: 0, end: job.transfers.length, padTop: 0, padBottom: 0 }
  ), [shouldWindowTransfers, transferScrollTop, job.transfers.length])

  const renderedTransfers = job.transfers.slice(transferWindow.start, transferWindow.end)

  return (
    <Card sx={{ mb: 2 }}>
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Typography
            variant="subtitle2"
            title={heading}
            sx={{
              minWidth: 0,
              overflow: 'hidden',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflowWrap: 'anywhere',
            }}
          >
            {heading}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>{job.percent}%</Typography>
        </Stack>
        <LinearProgress
          variant="determinate"
          value={job.percent}
          color={failed ? 'error' : complete ? 'success' : 'primary'}
          sx={{ my: 1.25, height: 6, borderRadius: 3 }}
        />
        {showCommand && job.command ? (
          <Box
            sx={{
              mb: job.stages.length ? 1.5 : 0,
              maxHeight: 180,
              overflow: 'auto',
              p: 1,
              borderRadius: 1,
              bgcolor: 'rgba(0,0,0,0.2)',
            }}
          >
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontFamily: 'monospace', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              {job.command}
            </Typography>
          </Box>
        ) : null}
        {job.stages.map((stage) => (
          <Box key={stage.index} sx={{ mb: 1 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Chip
                size="small"
                label={stage.label}
                color={stage.state === 'done' ? 'success' : stage.state === 'failed' ? 'error' : stage.state === 'running' ? 'primary' : 'default'}
                variant={stage.state === 'running' ? 'filled' : 'outlined'}
              />
              <Typography variant="caption" color="text.secondary" title={stage.status || undefined} sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                {stage.status || stage.state}
                {stage.state === 'running' && !stage.status ? ` ${stage.percent}%` : ''}
              </Typography>
            </Stack>
            {stage.state === 'running' ? <LinearProgress variant="determinate" value={stage.percent} sx={{ mt: 0.5, height: 4, borderRadius: 2 }} /> : null}
          </Box>
        ))}
        {job.transfers.length ? (
          <Box
            onScroll={handleTransferScroll}
            sx={{ mt: 1.5, overflow: 'auto', maxHeight: shouldWindowTransfers ? TRANSFER_VIEWPORT_HEIGHT : undefined }}
          >
            <Table size="small" stickyHeader={shouldWindowTransfers}>
              <TableHead>
                <TableRow>
                  <TableCell>File</TableCell>
                  <TableCell>Size</TableCell>
                  <TableCell>Progress</TableCell>
                  <TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {transferWindow.padTop > 0 ? (
                  <TableRow aria-hidden="true" sx={{ height: transferWindow.padTop }}>
                    <TableCell colSpan={4} sx={{ p: 0, border: 0 }} />
                  </TableRow>
                ) : null}
                {renderedTransfers.map((transfer, offset) => {
                  const rowIndex = transferWindow.start + offset
                  return (
                    <TableRow key={`${transfer.label}-${rowIndex}`}>
                      <TableCell sx={{ wordBreak: 'break-all' }}>{transfer.label}</TableCell>
                      <TableCell>{formatBytes(transfer.total || transfer.completed)}</TableCell>
                      <TableCell>{transfer.percent}%</TableCell>
                      <TableCell>{transfer.state || (transfer.percent >= 100 ? 'done' : 'running')}</TableCell>
                    </TableRow>
                  )
                })}
                {transferWindow.padBottom > 0 ? (
                  <TableRow aria-hidden="true" sx={{ height: transferWindow.padBottom }}>
                    <TableCell colSpan={4} sx={{ p: 0, border: 0 }} />
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </Box>
        ) : null}
        {failed && job.error ? <Alert severity="error" sx={{ mt: 1.5 }}>{job.error}</Alert> : null}
        {job.transfers.length && onLoadFiles && (failed || !complete) ? (
          <Button size="small" variant="outlined" sx={{ mt: 1.5, mr: 1 }} onClick={() => onLoadFiles(job)}>
            Load downloaded files
          </Button>
        ) : null}
        {resultRows && onLoadResults ? (
          <Button size="small" variant="outlined" sx={{ mt: 1.5 }} onClick={() => onLoadResults(job)}>
            Load {resultRows} result{resultRows === 1 ? '' : 's'}
          </Button>
        ) : null}
        {logs ? (
          <Accordion disableGutters defaultExpanded={failed} sx={{ mt: 1.5, '&:before': { display: 'none' } }}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ minHeight: 36, '& .MuiAccordionSummary-content': { my: 0.5 } }}>
              <Typography variant="caption" sx={{ fontWeight: 700 }}>API log</Typography>
            </AccordionSummary>
            <AccordionDetails sx={{ pt: 0 }}>
              <Box
                component="pre"
                sx={{
                  m: 0,
                  p: 1.5,
                  maxHeight: 260,
                  overflow: 'auto',
                  borderRadius: 1,
                  bgcolor: 'rgba(0,0,0,0.35)',
                  fontSize: 11,
                  lineHeight: 1.45,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}
              >
                {logs}
              </Box>
            </AccordionDetails>
          </Accordion>
        ) : null}
      </CardContent>
    </Card>
  )
}

export default memo(JobProgressPanel)
