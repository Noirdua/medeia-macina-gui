import React from 'react'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Card,
  CardContent,
  Chip,
  LinearProgress,
  Stack,
  Typography,
} from '@mui/material'
import { ExpandMore as ExpandMoreIcon } from '@mui/icons-material'
import type { JobSnapshot } from '../types'

export default function JobProgressPanel({ job }: { job: JobSnapshot }) {
  const failed = job.status === 'failed'
  const complete = job.status === 'completed'
  const logs = String(job.logs || '').trim()
  return (
    <Card sx={{ mb: 2 }}>
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Typography variant="subtitle2">
            {job.number ? `Job #${job.number} · ` : ''}
            {complete ? 'Pipeline complete' : failed ? 'Pipeline failed' : `Pipeline: ${job.status_text || job.status}`}
          </Typography>
          <Typography variant="caption" color="text.secondary">{job.percent}%</Typography>
        </Stack>
        <LinearProgress
          variant="determinate"
          value={job.percent}
          color={failed ? 'error' : complete ? 'success' : 'primary'}
          sx={{ my: 1.25, height: 6, borderRadius: 3 }}
        />
        {job.command ? (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: job.stages.length ? 1.5 : 0, fontFamily: 'monospace', wordBreak: 'break-all' }}>
            {job.command}
          </Typography>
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
              <Typography variant="caption" color="text.secondary">
                {stage.status || stage.state}
                {stage.state === 'running' && !stage.status ? ` ${stage.percent}%` : ''}
              </Typography>
            </Stack>
            {stage.state === 'running' ? <LinearProgress variant="determinate" value={stage.percent} sx={{ mt: 0.5, height: 4, borderRadius: 2 }} /> : null}
          </Box>
        ))}
        {job.transfers.map((transfer) => (
          <Typography key={transfer.label} variant="caption" color="text.secondary" sx={{ display: 'block' }}>
            {transfer.label}: {transfer.percent}%{transfer.total ? ` (${transfer.completed}/${transfer.total})` : ''}
          </Typography>
        ))}
        {failed && job.error ? <Alert severity="error" sx={{ mt: 1.5 }}>{job.error}</Alert> : null}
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
