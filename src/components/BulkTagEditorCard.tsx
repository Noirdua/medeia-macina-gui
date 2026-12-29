import { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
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
import EditNoteIcon from '@mui/icons-material/EditNote'
import PreviewIcon from '@mui/icons-material/Preview'
import {
  bulkApplyLabel,
  bulkEditTags,
  parseTagInput,
  type BulkTagOp,
  type BulkTagsRequest,
  type BulkTagsResult,
} from '../lib/bulkTags'
import { hydrusInstanceChoices } from '../lib/restoreDeletedTitles'
import type { PluginInfo } from '../types'

type Props = {
  apiUrl: string
  token: string
  online: boolean
  plugins: PluginInfo[]
}

const inputSx = { '& .MuiInputBase-input': { fontSize: 16 } }

function tagList(tags: string[] | undefined, color: string, prefix: string) {
  if (!tags || !tags.length) return null
  return (
    <Typography variant="caption" sx={{ display: 'block', overflowWrap: 'anywhere', color }}>
      {prefix} {tags.join(', ')}
    </Typography>
  )
}

export default function BulkTagEditorCard({ apiUrl, token, online, plugins }: Props) {
  const choices = useMemo(() => hydrusInstanceChoices(plugins), [plugins])
  const [instance, setInstance] = useState('')
  const [query, setQuery] = useState('')
  const [op, setOp] = useState<BulkTagOp>('add')
  const [tagsText, setTagsText] = useState('')
  const [newTag, setNewTag] = useState('')
  const [service, setService] = useState('my tags')
  const [services, setServices] = useState<string[]>(['my tags'])
  const [previewing, setPreviewing] = useState(false)
  const [applying, setApplying] = useState(false)
  const [preview, setPreview] = useState<BulkTagsResult | null>(null)
  const [previewRequest, setPreviewRequest] = useState<BulkTagsRequest | null>(null)
  const [result, setResult] = useState<BulkTagsResult | null>(null)
  const [error, setError] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)

  useEffect(() => {
    if (!choices.length) {
      if (instance) setInstance('')
      return
    }
    if (!choices.some((choice) => choice.instance === instance)) setInstance(choices[0].instance)
  }, [choices, instance])

  function invalidate() {
    setPreview(null)
    setPreviewRequest(null)
    setResult(null)
    setError('')
  }

  const tags = op === 'rename' ? parseTagInput(tagsText).slice(0, 1) : parseTagInput(tagsText)
  const canPreview = Boolean(online && instance && query.trim() && tags.length && (op !== 'rename' || newTag.trim()))
  const busy = previewing || applying

  function buildRequest(): BulkTagsRequest {
    return { query: query.trim(), op, tags, newTag: op === 'rename' ? newTag.trim() : undefined, service }
  }

  async function runPreview() {
    if (!canPreview) return
    setPreviewing(true)
    setError('')
    setResult(null)
    const request = buildRequest()
    try {
      const data = await bulkEditTags(apiUrl, token, instance, request, true)
      setPreview(data)
      setPreviewRequest(request)
      if (data.tag_services?.length) {
        const list = data.tag_services.includes('my tags') ? data.tag_services : ['my tags', ...data.tag_services]
        setServices(list)
      }
    } catch (err) {
      setPreview(null)
      setPreviewRequest(null)
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setPreviewing(false)
    }
  }

  async function apply() {
    if (!previewRequest) return
    setConfirmOpen(false)
    setApplying(true)
    setError('')
    try {
      const data = await bulkEditTags(apiUrl, token, instance, previewRequest, false)
      setResult(data)
      setPreview(null)
      setPreviewRequest(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setApplying(false)
    }
  }

  const count = preview?.count ?? 0
  const showTarget = op !== 'remove'

  return (
    <Card variant="outlined" sx={{ mb: 2 }}>
      <CardContent sx={{ px: { xs: 1.5, sm: 2 } }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
          <EditNoteIcon color="primary" fontSize="small" />
          <Typography variant="h6" sx={{ fontSize: { xs: '1.05rem', sm: '1.25rem' } }}>Bulk tag editor</Typography>
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Add, remove or rename tags on every Hydrus file matched by a search. Uses the same search syntax as Search
          (for example <code>title:*tarot*</code>, <code>author:paul foster case</code>, or <code>*</code> for all files).
          Rename also supports a whole namespace, for example <code>creator:*</code> to <code>author:</code>. Preview first.
        </Typography>
        <Stack spacing={1}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <TextField
              select
              size="small"
              label="Hydrus instance"
              value={instance}
              onChange={(event) => { setInstance(event.target.value); invalidate() }}
              disabled={!choices.length || busy}
              sx={{ minWidth: { sm: 200 }, ...inputSx }}
              helperText={choices.length ? undefined : 'No Hydrus instances found.'}
            >
              {choices.map((choice) => (
                <MenuItem key={choice.instance} value={choice.instance}>{choice.instance}</MenuItem>
              ))}
            </TextField>
            <TextField
              size="small"
              label="Search query"
              placeholder="title:*tarot*  (or * for all files)"
              value={query}
              onChange={(event) => { setQuery(event.target.value); invalidate() }}
              disabled={busy}
              fullWidth
              sx={inputSx}
            />
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <TextField
              select
              size="small"
              label="Operation"
              value={op}
              onChange={(event) => { setOp(event.target.value as BulkTagOp); invalidate() }}
              disabled={busy}
              sx={{ minWidth: { sm: 200 }, ...inputSx }}
            >
              <MenuItem value="add">Add tag(s)</MenuItem>
              <MenuItem value="remove">Remove tag(s)</MenuItem>
              <MenuItem value="rename">Rename / replace tag</MenuItem>
            </TextField>
            <TextField
              size="small"
              label={op === 'rename' ? 'Old tag (or namespace:*)' : 'Tags (comma or newline separated)'}
              value={tagsText}
              onChange={(event) => { setTagsText(event.target.value); invalidate() }}
              disabled={busy}
              fullWidth
              sx={inputSx}
            />
            {op === 'rename' ? (
              <TextField
                size="small"
                label="New tag (or namespace:)"
                value={newTag}
                onChange={(event) => { setNewTag(event.target.value); invalidate() }}
                disabled={busy}
                fullWidth
                sx={inputSx}
              />
            ) : null}
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
            {showTarget ? (
              <TextField
                select
                size="small"
                label="Add to tag service"
                value={service}
                onChange={(event) => { setService(event.target.value); invalidate() }}
                disabled={busy}
                sx={{ minWidth: { sm: 200 }, ...inputSx }}
                helperText={services.length > 1 ? undefined : 'Other services are listed after a preview.'}
              >
                {services.map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
              </TextField>
            ) : (
              <Typography variant="caption" color="text.secondary">
                Removed from every local tag service where the tag is current.
              </Typography>
            )}
            <Button
              variant="outlined"
              startIcon={previewing ? <CircularProgress size={16} /> : <PreviewIcon />}
              onClick={() => void runPreview()}
              disabled={!canPreview || busy}
              sx={{ minHeight: 40 }}
            >
              {previewing ? 'Previewing…' : 'Preview'}
            </Button>
          </Stack>
        </Stack>

        {error ? <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert> : null}

        {preview ? (
          <Box sx={{ mt: 1.5 }}>
            <Alert severity={count ? 'warning' : 'info'} sx={{ mb: 1 }}>
              {preview.matched} file{preview.matched === 1 ? '' : 's'} matched; {count} would change.
            </Alert>
            {preview.samples.length ? (
              <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, maxHeight: 360, overflow: 'auto' }}>
                {preview.samples.map((sample) => (
                  <Box key={sample.hash} sx={{ px: 1, py: 0.75, borderBottom: '1px solid', borderColor: 'divider', '&:last-of-type': { borderBottom: 'none' } }}>
                    <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{sample.title || '(no title)'}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>{sample.hash.slice(0, 12)}</Typography>
                    {tagList(sample.add, 'success.main', '+')}
                    {tagList(sample.remove, 'error.main', '−')}
                  </Box>
                ))}
                {count > preview.samples.length ? (
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 1, py: 0.5 }}>
                    Showing {preview.samples.length} of {count}.
                  </Typography>
                ) : null}
              </Box>
            ) : null}
            {count ? (
              <Button
                variant="contained"
                color="warning"
                onClick={() => setConfirmOpen(true)}
                disabled={!online || busy}
                startIcon={applying ? <CircularProgress size={16} color="inherit" /> : undefined}
                sx={{ mt: 1.5, minHeight: 40, width: { xs: '100%', sm: 'auto' } }}
              >
                {applying ? 'Applying…' : bulkApplyLabel(count)}
              </Button>
            ) : null}
          </Box>
        ) : null}

        {result ? (
          <Alert severity={result.failed ? 'warning' : 'success'} sx={{ mt: 1.5 }}>
            Changed {result.changed ?? 0} file{(result.changed ?? 0) === 1 ? '' : 's'}
            {result.failed ? `, ${result.failed} failed` : ''}
            {typeof result.verified === 'number' ? ` (verified ${result.verified} sampled file${result.verified === 1 ? '' : 's'})` : ''}.
            {(result.failures || []).slice(0, 5).map((failure) => (
              <Typography key={failure.hash} variant="caption" sx={{ display: 'block', overflowWrap: 'anywhere' }}>
                {failure.hash.slice(0, 12)} {failure.title || ''}: {failure.error}
              </Typography>
            ))}
          </Alert>
        ) : null}
      </CardContent>

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>{bulkApplyLabel(count)}?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            This runs "{previewRequest?.op}" on {count} file{count === 1 ? '' : 's'} in {instance} matching "{previewRequest?.query}".
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)}>Cancel</Button>
          <Button variant="contained" color="warning" onClick={() => void apply()}>Apply</Button>
        </DialogActions>
      </Dialog>
    </Card>
  )
}
