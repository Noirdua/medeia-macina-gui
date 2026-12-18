import React, { useEffect, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { authHeaders } from '../lib/api'
import type { AvailablePlugin, PluginInstallResult } from '../types'

type AddPluginsDialogProps = {
  open: boolean
  onClose: () => void
  apiUrl: string
  token: string
  onInstalled: () => void
}

export default function AddPluginsDialog({ open, onClose, apiUrl, token, onInstalled }: AddPluginsDialogProps) {
  const base = apiUrl.replace(/\/+$/, '')
  const [source, setSource] = useState('')
  const [branch, setBranch] = useState('main')
  const [available, setAvailable] = useState<AvailablePlugin[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [results, setResults] = useState<PluginInstallResult[]>([])
  const [loading, setLoading] = useState(false)
  const [installing, setInstalling] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!open) return
    void init()
  }, [open, apiUrl, token])

  async function init() {
    setError('')
    setNotice('')
    setResults([])
    setSelected([])
    setLoading(true)
    try {
      const response = await fetch(`${base}/plugins/source`, { headers: authHeaders(token) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || data.ok === false) throw new Error(data.error || 'Could not load plugin source settings.')
      const sourceValue = String(data.source || '')
      const branchValue = String(data.branch || 'main')
      setSource(sourceValue)
      setBranch(branchValue)
      await loadAvailable(sourceValue, branchValue)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  async function loadAvailable(sourceValue = source, branchValue = branch) {
    setLoading(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch(`${base}/plugins/available`, {
        method: 'POST',
        headers: authHeaders(token, true),
        body: JSON.stringify({ source: sourceValue, branch: branchValue }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || data.ok === false) throw new Error(data.error || `Could not load plugin catalog (${response.status})`)
      const plugins: AvailablePlugin[] = Array.isArray(data.plugins) ? data.plugins : []
      setAvailable(plugins)
      setSource(String(data.source || sourceValue))
      setBranch(String(data.branch || branchValue || 'main'))
      setSelected((prev) => prev.filter((name) => plugins.some((item) => item.name === name)))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  async function install(names: string[], force = false) {
    const wanted = names.map((name) => String(name || '').trim()).filter(Boolean)
    if (!wanted.length) return
    setInstalling(wanted.join(','))
    setError('')
    setNotice('')
    try {
      const response = await fetch(`${base}/plugins/install`, {
        method: 'POST',
        headers: authHeaders(token, true),
        body: JSON.stringify({ names: wanted, source, branch, force }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || (data.ok === false && !Array.isArray(data.results))) {
        throw new Error(data.error || `Plugin install failed (${response.status})`)
      }
      const installResults: PluginInstallResult[] = Array.isArray(data.results) ? data.results : []
      setResults(installResults)
      if (Array.isArray(data.available)) {
        const plugins: AvailablePlugin[] = data.available
        setAvailable(plugins)
      } else {
        await loadAvailable()
      }
      const succeeded = installResults.filter((row) => row.ok)
      const failed = installResults.filter((row) => !row.ok)
      if (succeeded.length) {
        const summary = succeeded
          .map((row) => `${row.name}: ${row.status || 'installed'}`)
          .join(', ')
        setNotice(`Plugin changes applied — ${summary}`)
        setSelected((prev) => prev.filter((name) => !wanted.includes(name)))
        onInstalled()
      }
      if (failed.length) {
        setError(failed.map((row) => `${row.name}: ${row.detail || row.status || 'failed'}`).join('; '))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setInstalling('')
    }
  }

  const selectedNames = selected.filter((name) => available.some((item) => item.name === name))

  function toggle(name: string) {
    setSelected((prev) => (prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]))
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>Add plugins</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          {notice ? <Alert severity="success">{notice}</Alert> : null}
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Stack spacing={1.25}>
              <Typography variant="subtitle2">Plugin repository</Typography>
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
                <TextField
                  size="small"
                  label="Repository URL or local folder"
                  placeholder="https://github.com/Noirdua/Medeia-Macina-Plugin.git"
                  value={source}
                  onChange={(event) => setSource(event.target.value)}
                  sx={{ flex: 1 }}
                />
                <TextField
                  size="small"
                  label="Branch"
                  value={branch}
                  onChange={(event) => setBranch(event.target.value)}
                  sx={{ width: { xs: '100%', md: 160 } }}
                />
                <Button variant="outlined" onClick={() => void loadAvailable()} disabled={loading || installing !== '' || !source.trim()}>
                  {loading ? 'Loading…' : 'Load plugins'}
                </Button>
              </Stack>
              <Typography variant="caption" color="text.secondary">
                Enter a git URL or local folder containing plugin folders (each with __init__.py).
              </Typography>
            </Stack>
          </Paper>

          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="subtitle2">Available plugins ({available.length})</Typography>
            <Box sx={{ flex: 1 }} />
            <Button
              size="small"
              onClick={() => setSelected(available.map((item) => item.name))}
              disabled={loading || !available.length}
            >
              Select all
            </Button>
            <Button size="small" onClick={() => setSelected([])} disabled={!selectedNames.length}>
              Clear
            </Button>
            <Button
              size="small"
              variant="contained"
              onClick={() => void install(selectedNames)}
              disabled={loading || installing !== '' || !selectedNames.length}
            >
              {installing && selectedNames.length > 1 ? 'Installing…' : `Install selected (${selectedNames.length})`}
            </Button>
          </Stack>

          {loading ? (
            <Typography variant="body2" color="text.secondary">Loading plugin catalog…</Typography>
          ) : available.length === 0 ? (
            <Alert severity="info">No plugins found in this repository.</Alert>
          ) : (
            <Paper variant="outlined" sx={{ maxHeight: 380, overflow: 'auto' }}>
              <List disablePadding>
                {available.map((plugin) => (
                  <Box
                    key={plugin.name}
                    sx={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 1,
                      px: 1.5,
                      py: 1.25,
                      borderBottom: '1px solid rgba(255,255,255,0.06)',
                      '&:last-of-type': { borderBottom: 'none' },
                    }}
                  >
                    <Checkbox
                      size="small"
                      checked={selected.includes(plugin.name)}
                      onChange={() => toggle(plugin.name)}
                      sx={{ p: 0.5 }}
                    />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{plugin.name}</Typography>
                        {plugin.version ? <Chip size="small" label={`v${plugin.version}`} /> : null}
                        {plugin.installed ? <Chip size="small" color="success" label="Installed" /> : null}
                      </Stack>
                      {plugin.description ? (
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                          {plugin.description}
                        </Typography>
                      ) : null}
                      <Typography variant="caption" color="text.secondary">
                        {[plugin.author, plugin.kind].filter(Boolean).join(' · ')}
                      </Typography>
                    </Box>
                    <Button
                      size="small"
                      variant={plugin.installed ? 'outlined' : 'contained'}
                      onClick={() => void install([plugin.name], plugin.installed)}
                      disabled={installing !== ''}
                    >
                      {installing === plugin.name ? 'Installing…' : plugin.installed ? 'Reinstall' : 'Install'}
                    </Button>
                  </Box>
                ))}
              </List>
            </Paper>
          )}

          {results.length ? (
            <Paper variant="outlined" sx={{ p: 1.5 }}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>Install results</Typography>
              <Stack spacing={0.75}>
                {results.map((row) => (
                  <Stack key={row.name} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, minWidth: 140 }}>{row.name}</Typography>
                    <Chip
                      size="small"
                      color={row.ok ? 'success' : 'error'}
                      label={row.status || (row.ok ? 'ok' : 'fail')}
                    />
                    <Typography variant="caption" color="text.secondary" sx={{ flex: 1, minWidth: 0 }}>
                      {row.detail || ''}
                    </Typography>
                  </Stack>
                ))}
              </Stack>
            </Paper>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}
