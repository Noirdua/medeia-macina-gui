import React, { memo } from 'react'
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItemButton,
  Stack,
  Typography,
} from '@mui/material'
import JobProgressPanel from './JobProgressPanel'
import type { JobSnapshot } from '../types'

type JobsDialogProps = {
  open: boolean
  onClose: () => void
  jobs: JobSnapshot[]
  selectedJobId: string
  onSelectJob: (jobId: string) => void
  jobDetail: JobSnapshot | null
  onClearHistory: () => void | Promise<void>
  onLoadResults?: (job: JobSnapshot) => void
  onLoadFiles?: (job: JobSnapshot) => void
  clearingHistory?: boolean
}

function statusColor(status: string): 'default' | 'primary' | 'success' | 'error' | 'warning' {
  if (status === 'running') return 'primary'
  if (status === 'completed') return 'success'
  if (status === 'failed') return 'error'
  if (status === 'queued') return 'warning'
  return 'default'
}

function JobsDialog({
  open,
  onClose,
  jobs,
  selectedJobId,
  onSelectJob,
  jobDetail,
  onClearHistory,
  clearingHistory = false,
  onLoadResults,
  onLoadFiles,
}: JobsDialogProps) {
  const hasClearableJobs = jobs.some((job) => job.status === 'completed' || job.status === 'failed')
  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>Jobs</DialogTitle>
      <DialogContent dividers sx={{ p: 0 }}>
        <Box sx={{ display: 'flex', minHeight: 420, maxHeight: '70vh' }}>
          <Box sx={{ width: 320, borderRight: '1px solid rgba(255,255,255,0.08)', overflow: 'auto', flexShrink: 0 }}>
            {jobs.length === 0 ? (
              <Alert severity="info" sx={{ m: 2 }}>No jobs have been submitted yet.</Alert>
            ) : (
              <List disablePadding>
                {jobs.map((job) => (
                  <ListItemButton
                    key={job.job_id}
                    selected={job.job_id === selectedJobId}
                    onClick={() => onSelectJob(job.job_id)}
                    sx={{ alignItems: 'flex-start', borderBottom: '1px solid rgba(255,255,255,0.06)' }}
                  >
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                          {job.number ? (
                            <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary' }}>
                              #{job.number}
                            </Typography>
                          ) : null}
                          <Chip
                            size="small"
                            label={job.status || 'unknown'}
                            color={statusColor(job.status)}
                            variant={job.status === 'completed' ? 'filled' : 'outlined'}
                          />
                        </Stack>
                        <Typography variant="caption" color="text.secondary">{job.percent || 0}%</Typography>
                      </Stack>
                      <Typography
                        variant="body2"
                        title={job.command || job.job_id}
                        sx={{
                          mt: 0.75,
                          overflowWrap: 'anywhere',
                          overflow: 'hidden',
                          display: '-webkit-box',
                          WebkitLineClamp: 3,
                          WebkitBoxOrient: 'vertical',
                        }}
                      >
                        {job.command || job.job_id}
                      </Typography>
                      {job.status_text && job.status !== 'completed' ? (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          title={job.status_text}
                          sx={{
                            display: '-webkit-box',
                            overflow: 'hidden',
                            overflowWrap: 'anywhere',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                          }}
                        >
                          {job.status_text}
                        </Typography>
                      ) : null}
                    </Box>
                  </ListItemButton>
                ))}
              </List>
            )}
          </Box>
          <Box sx={{ flex: 1, p: 2, minWidth: 0, overflow: 'auto' }}>
            {jobDetail ? (
              <JobProgressPanel job={jobDetail} onLoadResults={onLoadResults} onLoadFiles={onLoadFiles} />
            ) : (
              <Typography variant="body2" color="text.secondary">Select a job to view its progress and log.</Typography>
            )}
          </Box>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2, justifyContent: 'space-between' }}>
        <Button
          color="error"
          variant="outlined"
          onClick={() => void onClearHistory()}
          disabled={clearingHistory || !hasClearableJobs}
        >
          {clearingHistory ? 'Clearing…' : 'Clear history'}
        </Button>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}

export default memo(JobsDialog)
