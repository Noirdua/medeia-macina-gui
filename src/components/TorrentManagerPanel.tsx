import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Chip,
  LinearProgress,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { authHeaders, formatBytes, postApi } from '../lib/api'
import type { PluginTool } from '../types'

type TorrentJob = Record<string, any>

type Counts = {
  total: number
  active: number
  paused: number
  completed: number
  error: number
}

type Props = {
  apiUrl: string
  token: string
  online: boolean
  tool: PluginTool
  active: boolean
}

function statusLabel(job: TorrentJob): string {
  if (job.completed || job.status === 'done') return 'Completed'
  switch (String(job.status || '').toLowerCase()) {
    case 'metadata': return 'Fetching metadata'
    case 'downloading': return 'Downloading'
    case 'queued':
    case 'waiting': return 'Queued'
    case 'paused': return 'Paused'
    case 'error': return 'Error'
    case 'removed': return 'Removed'
    default: return String(job.status || 'Unknown')
  }
}

function statusColor(job: TorrentJob): 'success' | 'warning' | 'error' | 'info' | 'primary' | 'default' {
  if (job.completed || job.status === 'done') return 'success'
  switch (String(job.status || '').toLowerCase()) {
    case 'metadata': return 'info'
    case 'downloading': return 'primary'
    case 'queued':
    case 'waiting': return 'info'
    case 'paused': return 'warning'
    case 'error': return 'error'
    default: return 'default'
  }
}

export default function TorrentManagerPanel({ apiUrl, token, online, tool, active }: Props) {
  const [jobs, setJobs] = useState<TorrentJob[]>([])
  const [counts, setCounts] = useState<Counts>({ total: 0, active: 0, paused: 0, completed: 0, error: 0 })
  const [backend, setBackend] = useState<Record<string, any>>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [source, setSource] = useState('')
  const [title, setTitle] = useState('')
  const [downloadDir, setDownloadDir] = useState(() => {
    try { return window.localStorage.getItem('medeia_torrent_download_dir') || '' } catch { return '' }
  })
  const [pickingDir, setPickingDir] = useState(false)
  const [filter, setFilter] = useState('all')
  const pollingRef = useRef(false)
  const endpoint = `${apiUrl.replace(/\/+$/, '')}/tools/run`

  const applyPayload = useCallback((data: Record<string, any>, showNotice = false) => {
    if (Array.isArray(data.jobs)) setJobs(data.jobs as TorrentJob[])
    if (data.counts && typeof data.counts === 'object') {
      const next = data.counts as Record<string, any>
      setCounts({
        total: Number(next.total) || 0,
        active: Number(next.active) || 0,
        paused: Number(next.paused) || 0,
        completed: Number(next.completed) || 0,
        error: Number(next.error) || 0,
      })
    }
    if (data.backend && typeof data.backend === 'object') {
      setBackend(data.backend as Record<string, any>)
    }
    if (showNotice && data.message) setNotice(String(data.message))
  }, [])

  const callTool = useCallback(async (action: string, extra: Record<string, unknown> = {}, showNotice = true) => {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: authHeaders(token, true),
      body: JSON.stringify({
        plugin: tool.plugin,
        tool: tool.id,
        inputs: { action, ...extra },
      }),
    })
    const body = await response.json().catch(() => ({}))
    if (!response.ok || body.ok === false) throw new Error(body.error || `Torrent action failed (${response.status})`)
    applyPayload(body.data || {}, showNotice)
    return body.data || {}
  }, [applyPayload, endpoint, token, tool.id, tool.plugin])

  const poll = useCallback(async (initial = false) => {
    if (!online || pollingRef.current) return
    pollingRef.current = true
    try {
      await callTool('list', {}, false)
      if (initial) setError('')
    } catch (err) {
      if (initial || !error) setError(err instanceof Error ? err.message : String(err))
    } finally {
      pollingRef.current = false
      if (initial) setLoading(false)
    }
  }, [callTool, error, online])

  useEffect(() => {
    if (!active || !online) return
    setLoading(true)
    void poll(true)
    const timer = window.setInterval(() => { void poll(false) }, 1500)
    return () => window.clearInterval(timer)
  }, [active, online, poll])

  async function runAction(action: string, extra: Record<string, unknown> = {}, noticeText = '') {
    if (busy) return
    setBusy(action + (extra.job_id ? `:${String(extra.job_id)}` : ''))
    setError('')
    setNotice(noticeText)
    try {
      const data = await callTool(action, extra, true)
      if (action === 'add') {
        setSource('')
        setTitle('')
        setFilter('all')
        if (data.added_job_id) {
          setNotice(`Added torrent. Job #${data.added_job_id}${downloadDir.trim() ? ` → ${downloadDir.trim()}` : ''}.`)
        }
      } else {
        setNotice('')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
      void poll(false)
    }
  }

  const filteredJobs = useMemo(() => {
    const list = [...jobs]
    list.sort((a, b) => {
      const aDone = Boolean(a.completed)
      const bDone = Boolean(b.completed)
      if (aDone !== bDone) return aDone ? 1 : -1
      return Number(a.id || 0) < Number(b.id || 0) ? 1 : -1
    })
    if (filter === 'all') return list
    if (filter === 'active') {
      return list.filter((job) => !job.completed && ['downloading', 'metadata', 'queued', 'waiting'].includes(String(job.status || '').toLowerCase()))
    }
    if (filter === 'completed') return list.filter((job) => Boolean(job.completed) || job.status === 'done')
    if (filter === 'paused') return list.filter((job) => String(job.status || '').toLowerCase() === 'paused')
    if (filter === 'error') return list.filter((job) => String(job.status || '').toLowerCase() === 'error')
    return list
  }, [filter, jobs])

  const totalDown = jobs.reduce((sum, job) => sum + (Number(job.down_bps) || 0), 0)
  const totalUp = jobs.reduce((sum, job) => sum + (Number(job.up_bps) || 0), 0)

  const updateDownloadDir = (value: string) => {
    setDownloadDir(value)
    try { window.localStorage.setItem('medeia_torrent_download_dir', value) } catch {}
  }

  const pickDownloadDir = async () => {
    if (pickingDir) return
    setPickingDir(true)
    setError('')
    try {
      const data = await postApi(apiUrl, '/dialog/pick', {
        mode: 'folder',
        title: 'Select torrent download folder',
        initial: downloadDir.trim() || String(backend?.complete_dir || ''),
      }, token) as { cancelled?: boolean; path?: string }
      if (!data.cancelled && data.path) updateDownloadDir(String(data.path))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setPickingDir(false)
    }
  }

  const addTorrent = () => {
    if (!source.trim()) return
    void runAction('add', { source: source.trim(), title: title.trim(), download_dir: downloadDir.trim() })
  }

  return (
    <Stack spacing={1.5}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
        <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap">
          <Chip
            size="small"
            label={`Total ${counts.total}`}
            color={filter === 'all' ? 'primary' : 'default'}
            variant={filter === 'all' ? 'filled' : 'outlined'}
            onClick={() => setFilter('all')}
          />
          <Chip
            size="small"
            label={`Active ${counts.active}`}
            color={filter === 'active' ? 'primary' : 'default'}
            variant={filter === 'active' ? 'filled' : 'outlined'}
            onClick={() => setFilter('active')}
          />
          <Chip
            size="small"
            label={`Paused ${counts.paused}`}
            color={filter === 'paused' ? 'warning' : 'default'}
            variant={filter === 'paused' ? 'filled' : 'outlined'}
            onClick={() => setFilter('paused')}
          />
          <Chip
            size="small"
            label={`Completed ${counts.completed}`}
            color={filter === 'completed' ? 'success' : 'default'}
            variant={filter === 'completed' ? 'filled' : 'outlined'}
            onClick={() => setFilter('completed')}
          />
          {counts.error ? (
            <Chip
              size="small"
              label={`Errors ${counts.error}`}
              color={filter === 'error' ? 'error' : 'default'}
              variant={filter === 'error' ? 'filled' : 'outlined'}
              onClick={() => setFilter('error')}
            />
          ) : null}
        </Stack>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          {totalDown > 0 || totalUp > 0 ? (
            <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
              {totalDown > 0 ? `↓ ${formatBytes(totalDown)}/s` : ''}
              {totalDown > 0 && totalUp > 0 ? ' · ' : ''}
              {totalUp > 0 ? `↑ ${formatBytes(totalUp)}/s` : ''}
            </Typography>
          ) : null}
          <Button size="small" onClick={() => void poll(true)} disabled={!online || loading}>Refresh</Button>
          <Button
            size="small"
            color="error"
            variant="outlined"
            disabled={!online || !counts.completed || Boolean(busy)}
            onClick={() => void runAction('clear_completed')}
          >
            Clear completed
          </Button>
        </Stack>
      </Stack>
      {backend?.engine ? (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', wordBreak: 'break-word' }}>
          Engine: {String(backend.engine)}{backend.version ? ` ${String(backend.version)}` : ''}
          {backend.running === false ? ' (not running)' : ''}
          {backend.complete_dir ? ` · Completed folder: ${String(backend.complete_dir)}` : ''}
        </Typography>
      ) : null}
      {error ? <Alert severity="error">{error}</Alert> : null}
      {notice ? <Alert severity="success">{notice}</Alert> : null}
      <Paper variant="outlined" sx={{ p: 1.5 }}>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>Add torrent</Typography>
        <Stack spacing={1}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
            <TextField
              size="small"
              label="Magnet link, info hash, or .torrent URL"
              placeholder="magnet:?xt=urn:btih:…"
              value={source}
              onChange={(event) => setSource(event.target.value)}
              fullWidth
              onKeyDown={(event) => { if (event.key === 'Enter') addTorrent() }}
            />
            <TextField
              size="small"
              label="Title (optional)"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              sx={{ minWidth: 180 }}
            />
            <Button
              variant="contained"
              disabled={!online || !source.trim() || Boolean(busy)}
              onClick={addTorrent}
            >
              {busy.startsWith('add') ? 'Adding…' : 'Add torrent'}
            </Button>
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'flex-start' } }}>
            <TextField
              size="small"
              label="Download folder (optional)"
              placeholder={backend.complete_dir ? `Default: ${String(backend.complete_dir)}` : 'Default: plugin complete folder'}
              value={downloadDir}
              onChange={(event) => updateDownloadDir(event.target.value)}
              helperText="Each torrent gets a subfolder here. Leave empty to use the plugin's configured incomplete/complete folders."
              fullWidth
            />
            <Button
              variant="outlined"
              onClick={() => void pickDownloadDir()}
              disabled={!online || pickingDir}
              sx={{ whiteSpace: 'nowrap', mt: { sm: 0.25 } }}
            >
              {pickingDir ? 'Browsing…' : 'Browse…'}
            </Button>
            <Button
              variant="text"
              onClick={() => updateDownloadDir('')}
              disabled={!downloadDir}
              sx={{ whiteSpace: 'nowrap', mt: { sm: 0.25 } }}
            >
              Clear
            </Button>
          </Stack>
        </Stack>
      </Paper>
      <ToggleButtonGroup
        exclusive
        size="small"
        value={filter}
        onChange={(_, value) => { if (value) setFilter(value) }}
      >
        <ToggleButton value="all">All</ToggleButton>
        <ToggleButton value="active">Active</ToggleButton>
        <ToggleButton value="paused">Paused</ToggleButton>
        <ToggleButton value="completed">Completed</ToggleButton>
      </ToggleButtonGroup>
      <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 380, overflow: 'auto' }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell>Title</TableCell>
              <TableCell>Status</TableCell>
              <TableCell sx={{ minWidth: 150 }}>Progress</TableCell>
              <TableCell>Down</TableCell>
              <TableCell>Up</TableCell>
              <TableCell>Peers</TableCell>
              <TableCell>Size</TableCell>
              <TableCell>ETA</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filteredJobs.map((job) => {
              const id = String(job.id || job.job_id || '')
              const completed = Boolean(job.completed) || job.status === 'done'
              const paused = String(job.status || '').toLowerCase() === 'paused'
              const status = String(job.status || '')
              const percent = Math.max(0, Math.min(100, Number(job.percent) || 0))
              const isBusy = busy.endsWith(`:${id}`)
              return (
                <TableRow key={id} hover>
                  <TableCell sx={{ maxWidth: 230 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: 'break-word' }}>
                      {String(job.title || id)}
                    </Typography>
                    {job.path ? (
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', wordBreak: 'break-all' }}>
                        {String(job.path)}
                      </Typography>
                    ) : null}
                    {job.error ? (
                      <Typography variant="caption" color="error" sx={{ display: 'block', wordBreak: 'break-word' }}>
                        {String(job.error)}
                      </Typography>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Chip size="small" label={statusLabel(job)} color={statusColor(job)} variant="outlined" />
                  </TableCell>
                  <TableCell>
                    <LinearProgress
                      variant={status === 'metadata' && !completed ? 'indeterminate' : 'determinate'}
                      value={percent}
                      sx={{ height: 6, borderRadius: 3, mb: 0.5 }}
                    />
                    <Typography variant="caption" color="text.secondary">
                      {completed ? '100%' : `${percent.toFixed(1)}%`}
                    </Typography>
                  </TableCell>
                  <TableCell>{String(job.down || '—')}</TableCell>
                  <TableCell>{String(job.up || '—')}</TableCell>
                  <TableCell>
                    {job.seeds_count !== undefined || job.leechers_count !== undefined
                      ? `${Number(job.seeds_count) || 0} / ${Number(job.leechers_count) || 0}`
                      : `${String(job.seeds || '0')} / ${String(job.leechers || '0')}`}
                  </TableCell>
                  <TableCell>{String(job.size || '—')}</TableCell>
                  <TableCell>{String(job.eta || '—')}</TableCell>
                  <TableCell align="right">
                    <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end' }}>
                      {!completed && !paused && status !== 'error' ? (
                        <Button size="small" disabled={!online || isBusy} onClick={() => void runAction('pause', { job_id: id })}>
                          Pause
                        </Button>
                      ) : null}
                      {paused ? (
                        <Button size="small" disabled={!online || isBusy} onClick={() => void runAction('resume', { job_id: id })}>
                          Resume
                        </Button>
                      ) : null}
                      <Button
                        size="small"
                        color="error"
                        disabled={!online || isBusy}
                        onClick={() => void runAction('stop', { job_id: id })}
                      >
                        {completed ? 'Remove' : 'Stop'}
                      </Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              )
            })}
            {!filteredJobs.length ? (
              <TableRow>
                <TableCell colSpan={9}>
                  <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
                    {loading ? 'Loading torrents…' : filter === 'completed' ? 'No completed torrents.' : 'No torrent jobs.'}
                  </Typography>
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  )
}
