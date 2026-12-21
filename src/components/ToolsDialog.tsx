import { useEffect, useState } from 'react'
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
  Link,
  ListItemText,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { authHeaders, formatBytes } from '../lib/api'
import TorrentManagerPanel from './TorrentManagerPanel'
import type { PluginTool, PluginToolData } from '../types'

type Props = {
  open: boolean
  onClose: () => void
  apiUrl: string
  token: string
  online: boolean
}

type ToolResult = {
  ok?: boolean
  message?: string
  data?: PluginToolData
}

function defaultInputs(tool: PluginTool): Record<string, string> {
  const values: Record<string, string> = {}
  for (const field of tool.fields) {
    values[field.key] = field.default === undefined || field.default === null ? '' : String(field.default)
  }
  return values
}

function formatResultValue(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (Array.isArray(value)) return `${value.length} item${value.length === 1 ? '' : 's'}`
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

export default function ToolsDialog({ open, onClose, apiUrl, token, online }: Props) {
  const [tools, setTools] = useState<PluginTool[]>([])
  const [selectedKey, setSelectedKey] = useState('')
  const [inputs, setInputs] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<ToolResult | null>(null)

  const selected = tools.find((item) => `${item.plugin}:${item.id}` === selectedKey) || null

  function selectTool(tool: PluginTool) {
    setSelectedKey(`${tool.plugin}:${tool.id}`)
    setInputs(defaultInputs(tool))
    setError('')
    setResult(null)
  }

  async function loadTools(selectKey?: string) {
    if (!online) return
    setLoading(true)
    setError('')
    try {
      const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/tools`, { headers: authHeaders(token) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || data.ok === false) throw new Error(data.error || 'Could not load plugin tools.')
      const list: PluginTool[] = Array.isArray(data.tools) ? data.tools : []
      setTools(list)
      const target = list.find((item) => `${item.plugin}:${item.id}` === (selectKey || selectedKey)) || list[0]
      if (target) selectTool(target)
      else {
        setSelectedKey('')
        setInputs({})
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) void loadTools()
  }, [open, online])

  async function refreshTools() {
    try {
      const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/tools`, { headers: authHeaders(token) })
      if (!response.ok) return
      const data = await response.json().catch(() => ({}))
      if (Array.isArray(data.tools)) setTools(data.tools as PluginTool[])
    } catch {
      // history refresh is best-effort
    }
  }

  async function runTool() {
    if (!selected) return
    setRunning(true)
    setError('')
    setResult(null)
    try {
      const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/tools/run`, {
        method: 'POST',
        headers: authHeaders(token, true),
        body: JSON.stringify({ plugin: selected.plugin, tool: selected.id, inputs }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || data.ok === false) throw new Error(data.error || `Tool failed (${response.status})`)
      setResult(data as ToolResult)
      setInputs(defaultInputs(selected))
      void refreshTools()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setRunning(false)
    }
  }

  const resultFiles = Array.isArray(result?.data?.files) ? result.data.files as Array<Record<string, unknown>> : []
  const resultEntries = Object.entries(result?.data || {}).filter(([key, value]) => key !== 'files' && value !== '' && value !== null && value !== undefined)

  return (
    <Dialog open={open} onClose={onClose} maxWidth={selected?.ui === 'torrent-manager' ? 'lg' : 'md'} fullWidth>
      <DialogTitle>Plugin tools</DialogTitle>
      <DialogContent dividers sx={{ p: 0 }}>
        {!online ? <Alert severity="warning" sx={{ m: 2 }}>Connect to the Medeia API first.</Alert> : null}
        {loading ? <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>Loading tools…</Typography> : null}
        {!loading && !error && !tools.length ? (
          <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>No plugin tools are available.</Typography>
        ) : null}
        <Box sx={{ display: 'flex', minHeight: 380 }}>
          <Box sx={{ width: 230, borderRight: '1px solid rgba(255,255,255,0.08)', flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
            <List sx={{ flex: 1, overflow: 'auto', py: 1 }}>
              {tools.map((tool) => (
                <ListItemButton
                  key={`${tool.plugin}:${tool.id}`}
                  selected={`${tool.plugin}:${tool.id}` === selectedKey}
                  onClick={() => selectTool(tool)}
                  sx={{ py: 0.75 }}
                >
                  <ListItemText
                    primary={tool.label}
                    secondary={tool.plugin_label || tool.plugin}
                    primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
                    secondaryTypographyProps={{ variant: 'caption' }}
                  />
                </ListItemButton>
              ))}
            </List>
          </Box>
          <Box sx={{ flex: 1, p: 2, minWidth: 0 }}>
            {selected ? (
              <Stack spacing={1.5}>
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{selected.label}</Typography>
                  <Typography variant="body2" color="text.secondary">{selected.description}</Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                    {selected.plugin_label || selected.plugin}
                  </Typography>
                </Box>
                {selected.ui === 'torrent-manager' ? (
                  <TorrentManagerPanel
                    apiUrl={apiUrl}
                    token={token}
                    online={online}
                    tool={selected}
                    active={open}
                  />
                ) : (
                  <>
                {error ? <Alert severity="error">{error}</Alert> : null}
                {result ? (
                  <Alert severity="success">
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{result.message || 'Tool completed.'}</Typography>
                    {resultEntries.length ? (
                      <Stack spacing={0.5} sx={{ mt: 1 }}>
                        {resultEntries.map(([key, value]) => {
                          const text = formatResultValue(value)
                          const isUrl = typeof value === 'string' && /^https?:\/\//i.test(value)
                          return (
                            <Typography key={key} variant="caption" sx={{ wordBreak: 'break-word' }}>
                              {key.replace(/_/g, ' ')}:{' '}
                              {isUrl ? (
                                <Link href={text} target="_blank" rel="noreferrer" sx={{ wordBreak: 'break-all' }}>
                                  {text}
                                </Link>
                              ) : text}
                            </Typography>
                          )
                        })}
                      </Stack>
                    ) : null}
                    {resultFiles.length ? (
                      <Stack spacing={0.25} sx={{ mt: 1 }}>
                        {resultFiles.slice(0, 20).map((file, index) => (
                          <Typography key={`${String(file.name || '')}-${index}`} variant="caption" sx={{ wordBreak: 'break-word' }}>
                            {String(file.name || 'file')} ({formatBytes(Number(file.size) || 0)})
                          </Typography>
                        ))}
                        {resultFiles.length > 20 ? (
                          <Typography variant="caption" color="text.secondary">…and {resultFiles.length - 20} more</Typography>
                        ) : null}
                      </Stack>
                    ) : null}
                  </Alert>
                ) : null}
                <Stack spacing={1.5}>
                  {selected.fields.map((field) => {
                    const label = `${field.label || field.key}${field.required ? ' *' : ''}`
                    const value = inputs[field.key] || ''
                    const kind = String(field.type || 'text').toLowerCase()
                    if (field.choices?.length) {
                      return (
                        <TextField
                          key={field.key}
                          select
                          size="small"
                          label={label}
                          value={value}
                          onChange={(event) => setInputs((prev) => ({ ...prev, [field.key]: event.target.value }))}
                          helperText={field.help || undefined}
                          fullWidth
                        >
                          {field.choices.map((choice) => <MenuItem key={choice} value={choice}>{choice}</MenuItem>)}
                        </TextField>
                      )
                    }
                    return (
                      <TextField
                        key={field.key}
                        size="small"
                        label={label}
                        type={kind === 'number' || kind === 'integer' || kind === 'float' ? 'number' : undefined}
                        value={value}
                        placeholder={field.placeholder || ''}
                        onChange={(event) => setInputs((prev) => ({ ...prev, [field.key]: event.target.value }))}
                        helperText={field.help || undefined}
                        multiline={kind === 'textarea' || kind === 'multiline'}
                        minRows={kind === 'textarea' || kind === 'multiline' ? 3 : undefined}
                        fullWidth
                      />
                    )
                  })}
                </Stack>
                {selected.hosters?.length ? (
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      Supported hosters ({selected.hosters.length})
                    </Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5, maxHeight: 150, overflow: 'auto' }}>
                      {selected.hosters.map((hoster) => (
                        <Chip key={hoster} label={hoster} size="small" variant="outlined" />
                      ))}
                    </Box>
                  </Box>
                ) : null}
                {selected.history && selected.history_entries?.length ? (
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      Recent history
                    </Typography>
                    <Stack spacing={0.5} sx={{ mt: 0.5, maxHeight: 130, overflow: 'auto' }}>
                      {selected.history_entries.map((entry, index) => {
                        const when = typeof entry.timestamp === 'number'
                          ? new Date(entry.timestamp * 1000).toLocaleString()
                          : ''
                        const url = typeof entry.url === 'string' ? entry.url : ''
                        const summary = String(entry.summary || (url || 'History entry'))
                        return (
                          <Typography key={`${when}-${index}`} variant="caption" sx={{ wordBreak: 'break-all' }}>
                            {summary}
                            {url ? (
                              <>
                                {' '}<Link href={url} target="_blank" rel="noreferrer">open</Link>
                              </>
                            ) : null}
                            {when ? ` · ${when}` : ''}
                          </Typography>
                        )
                      })}
                    </Stack>
                  </Box>
                ) : null}
                  </>
                )}
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">Choose a tool.</Typography>
            )}
          </Box>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={() => void loadTools()} disabled={!online || loading}>Reload</Button>
        <Box sx={{ flex: 1 }} />
        <Button onClick={onClose}>Close</Button>
        {selected?.ui !== 'torrent-manager' ? (
          <Button
            variant="contained"
            onClick={() => void runTool()}
            disabled={
              !selected
              || !online
              || running
              || selected.fields.some((field) => field.required && !(inputs[field.key] || '').trim())
            }
          >
            {running ? 'Running…' : (selected?.submit_label || 'Run')}
          </Button>
        ) : null}
      </DialogActions>
    </Dialog>
  )
}
