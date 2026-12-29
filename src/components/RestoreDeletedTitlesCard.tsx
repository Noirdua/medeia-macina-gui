import { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import RestoreIcon from '@mui/icons-material/RestoreFromTrash'
import SearchIcon from '@mui/icons-material/Search'
import {
  hydrusInstanceChoices,
  restoreButtonLabel,
  restoreDeletedTitles,
  type RestoreTitlesResult,
} from '../lib/restoreDeletedTitles'
import type { PluginInfo } from '../types'

type Props = {
  apiUrl: string
  token: string
  online: boolean
  plugins: PluginInfo[]
}

export default function RestoreDeletedTitlesCard({ apiUrl, token, online, plugins }: Props) {
  const choices = useMemo(() => hydrusInstanceChoices(plugins), [plugins])
  const [instance, setInstance] = useState('')
  const [scanning, setScanning] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [scan, setScan] = useState<RestoreTitlesResult | null>(null)
  const [result, setResult] = useState<RestoreTitlesResult | null>(null)
  const [error, setError] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)

  useEffect(() => {
    if (!choices.length) {
      if (instance) setInstance('')
      return
    }
    if (!choices.some((choice) => choice.instance === instance)) setInstance(choices[0].instance)
  }, [choices, instance])

  function changeInstance(value: string) {
    setInstance(value)
    setScan(null)
    setResult(null)
    setError('')
  }

  async function scanTitles() {
    if (!instance) return
    setScanning(true)
    setError('')
    setResult(null)
    try {
      setScan(await restoreDeletedTitles(apiUrl, token, instance, true))
    } catch (err) {
      setScan(null)
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setScanning(false)
    }
  }

  async function restoreTitles() {
    if (!instance) return
    setConfirmOpen(false)
    setRestoring(true)
    setError('')
    try {
      const data = await restoreDeletedTitles(apiUrl, token, instance, false)
      setResult(data)
      setScan(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setRestoring(false)
    }
  }

  const busy = scanning || restoring
  const count = scan?.count ?? 0

  return (
    <Card variant="outlined" sx={{ mb: 2 }}>
      <CardContent sx={{ px: { xs: 1.5, sm: 2 } }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
          <RestoreIcon color="primary" fontSize="small" />
          <Typography variant="h6" sx={{ fontSize: { xs: '1.05rem', sm: '1.25rem' } }}>Restore deleted titles</Typography>
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Finds Hydrus files whose only <code>title:</code> tag is deleted and adds that title back to "my tags" so it is current again.
          Files that already have a current title are left alone. Scan first to preview.
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
          <TextField
            select
            size="small"
            label="Hydrus instance"
            value={instance}
            onChange={(event) => changeInstance(event.target.value)}
            disabled={!choices.length || busy}
            sx={{ minWidth: { sm: 220 }, width: { xs: '100%', sm: 'auto' } }}
            helperText={choices.length ? undefined : 'No Hydrus instances found.'}
          >
            {choices.map((choice) => (
              <MenuItem key={choice.instance} value={choice.instance}>{choice.instance}</MenuItem>
            ))}
          </TextField>
          <Button
            variant="outlined"
            startIcon={scanning ? <CircularProgress size={16} /> : <SearchIcon />}
            onClick={() => void scanTitles()}
            disabled={!online || !instance || busy}
            sx={{ minHeight: 40 }}
          >
            {scanning ? 'Scanning…' : 'Scan'}
          </Button>
        </Stack>

        {error ? <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert> : null}

        {scan ? (
          <Box sx={{ mt: 1.5 }}>
            <Alert severity={count ? 'warning' : 'success'} sx={{ mb: 1 }}>
              {count
                ? `${count} file${count === 1 ? '' : 's'} with a deleted title and no current title (scanned ${scan.files_scanned ?? scan.files_total ?? '?'} files).`
                : `No deleted titles to restore (scanned ${scan.files_scanned ?? scan.files_total ?? '?'} files).`}
            </Alert>
            {scan.multiple_deleted_titles ? (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                {scan.multiple_deleted_titles} file{scan.multiple_deleted_titles === 1 ? ' has' : 's have'} more than one deleted title; the one deleted in "my tags" (otherwise the first) is restored.
              </Typography>
            ) : null}
            {scan.samples.length ? (
              <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, maxHeight: 320, overflow: 'auto' }}>
                {scan.samples.map((sample) => (
                  <Box key={sample.hash} sx={{ px: 1, py: 0.75, borderBottom: '1px solid', borderColor: 'divider', '&:last-of-type': { borderBottom: 'none' } }}>
                    <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>title:{sample.title}</Typography>
                    <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap" sx={{ mt: 0.25, alignItems: 'center' }}>
                      <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>{sample.hash.slice(0, 12)}</Typography>
                      {(sample.deleted_in || []).map((svc) => <Chip key={svc} size="small" variant="outlined" label={svc} sx={{ height: 20 }} />)}
                      {(sample.deleted_titles || []).length > 1 ? (
                        <Typography variant="caption" color="warning.main">also deleted: {(sample.deleted_titles || []).filter((t) => t !== sample.title).join(', ')}</Typography>
                      ) : null}
                    </Stack>
                  </Box>
                ))}
                {count > scan.samples.length ? (
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 1, py: 0.5 }}>
                    Showing {scan.samples.length} of {count}.
                  </Typography>
                ) : null}
              </Box>
            ) : null}
            {count ? (
              <Button
                variant="contained"
                color="warning"
                startIcon={restoring ? <CircularProgress size={16} color="inherit" /> : <RestoreIcon />}
                onClick={() => setConfirmOpen(true)}
                disabled={!online || busy}
                sx={{ mt: 1.5, minHeight: 40, width: { xs: '100%', sm: 'auto' } }}
              >
                {restoring ? 'Restoring…' : restoreButtonLabel(count)}
              </Button>
            ) : null}
          </Box>
        ) : null}

        {result ? (
          <Alert severity={result.failed ? 'warning' : 'success'} sx={{ mt: 1.5 }}>
            Restored {result.restored ?? 0} title{(result.restored ?? 0) === 1 ? '' : 's'}
            {result.failed ? `, ${result.failed} failed` : ''}.
            {(result.failures || []).slice(0, 5).map((failure) => (
              <Typography key={failure.hash} variant="caption" sx={{ display: 'block', overflowWrap: 'anywhere' }}>
                {failure.hash.slice(0, 12)} {failure.title ? `title:${failure.title}` : ''}: {failure.error}
              </Typography>
            ))}
          </Alert>
        ) : null}
      </CardContent>

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>{restoreButtonLabel(count)}?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            This adds the deleted title back to "my tags" on {count} file{count === 1 ? '' : 's'} in {instance}. Other tags are not changed.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)}>Cancel</Button>
          <Button variant="contained" color="warning" onClick={() => void restoreTitles()}>Restore</Button>
        </DialogActions>
      </Dialog>
    </Card>
  )
}
