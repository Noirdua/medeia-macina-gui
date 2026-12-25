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
  LinearProgress,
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

type InstallStatus = {
  running?: boolean
  total?: number
  completed?: number
  current?: string
  phase?: string
  results?: PluginInstallResult[]
  available?: AvailablePlugin[]
  error?: string
  install_ok?: boolean
}

export default function AddPluginsDialog({ open, onClose, apiUrl, token, onInstalled }: AddPluginsDialogProps) {
  const base = apiUrl.replace(/\/+$/, '')
  const [source, setSource] = useState('')
  const [branch, setBranch] = useState('main')
  const [available, setAvailable] = useState<AvailablePlugin[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [results, setResults] = useState<PluginInstallResult[]>([])
  const [installStatus, setInstallStatus] = useState<InstallStatus | null>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [uninstalling, setUninstalling] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [updatingAll, setUpdatingAll] = useState(false)

  useEffect(() => {
    if (!open) return
    void init()
  }, [open, apiUrl, token])

  async function init() {
    setError('')
    setNotice('')
    setResults([])
    setSelected([])
    setInstallStatus(null)
    setLoading(true)
    try {
      const response = await fetch(`${base}/plugins/source`, { headers: authHeaders(token) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || data.ok === false) throw new Error(data.error || 'Could not load plugin source settings.')
      const sourceValue = String(data.source || '')
      const branchValue = String(data.branch || 'main')
      setSource(sourceValue)
      setBranch(branchValue)
      // Reuse a recent server-side sync on open; "Load plugins" forces a refresh.
      await loadAvailable(sourceValue, branchValue, false)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  async function loadAvailable(sourceValue = source, branchValue = branch, refresh = true) {
    setLoading(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch(`${base}/plugins/available`, {
        method: 'POST',
        headers: authHeaders(token, true),
        body: JSON.stringify({ source: sourceValue, branch: branchValue, refresh }),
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
    setBusy(true)
    setError('')
    setNotice('')
    setResults([])
    setInstallStatus({ running: true, total: wanted.length, completed: 0, current: wanted[0], phase: `Starting ${wanted[0]}...`, results: [] })
    try {
      const response = await fetch(`${base}/plugins/install`, {
        method: 'POST',
        headers: authHeaders(token, true),
        body: JSON.stringify({ names: wanted, source, branch, force }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || data.ok === false) {
        throw new Error(data.error || `Plugin install failed (${response.status})`)
      }
      setInstallStatus(data)
      while (true) {
        await new Promise((resolve) => setTimeout(resolve, 700))
        const statusResponse = await fetch(`${base}/plugins/install/status`, {
          headers: authHeaders(token),
        })
        const statusData = await statusResponse.json().catch(() => ({}))
        if (!statusResponse.ok || statusData.ok === false) {
          throw new Error(statusData.error || `Could not read install progress (${statusResponse.status})`)
        }
        setInstallStatus(statusData)
        if (Array.isArray(statusData.results)) setResults(statusData.results)
        if (!statusData.running) {
          if (Array.isArray(statusData.available)) setAvailable(statusData.available)
          else await loadAvailable()
          const installResults: PluginInstallResult[] = Array.isArray(statusData.results) ? statusData.results : []
          if (statusData.error) setError(String(statusData.error))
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
          break
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  async function uninstall(name: string) {
    if (!window.confirm(`Uninstall plugin '${name}' and remove its local files and configuration?`)) return
    setUninstalling(name)
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch(`${base}/plugins/uninstall`, {
        method: 'POST',
        headers: authHeaders(token, true),
        body: JSON.stringify({ names: [name] }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || data.ok === false) {
        throw new Error(data.error || `Plugin uninstall failed (${response.status})`)
      }
      const results: PluginInstallResult[] = Array.isArray(data.results) ? data.results : []
      setResults(results)
      setSelected((prev) => prev.filter((item) => item !== name))
      await loadAvailable()
      setNotice(`Plugin removed: ${name}`)
      onInstalled()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setUninstalling('')
      setBusy(false)
    }
  }

  const selectedNames = selected.filter((name) => available.some((item) => item.name === name))
  const outdatedPlugins = available.filter((plugin) => plugin.installed && plugin.update_available)

  async function updateAll() {
    const names = outdatedPlugins.map((plugin) => plugin.name)
    if (!names.length) return
    setUpdatingAll(true)
    try {
      // One batch install job updates every outdated plugin.
      await install(names, true)
    } finally {
      setUpdatingAll(false)
    }
  }
  const total = Number(installStatus?.total || 0)
  const completed = Number(installStatus?.completed || 0)
  const current = String(installStatus?.current || '')
  const busyPhase = String(installStatus?.phase || (current ? `Installing ${current}...` : 'Installing plugins...'))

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
                <Button variant="outlined" onClick={() => void loadAvailable()} disabled={loading || busy || !source.trim()}>
                  {loading ? 'Loading…' : 'Load plugins'}
                </Button>
              </Stack>
              <Typography variant="caption" color="text.secondary">
                Enter a git URL or local folder containing plugin folders (each with __init__.py).
              </Typography>
            </Stack>
          </Paper>

          {busy || installStatus?.running ? (
            <Paper variant="outlined" sx={{ p: 1.5 }}>
              <Stack spacing={1}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Typography variant="body2" sx={{ fontWeight: 600, flex: 1, minWidth: 0 }}>
                    {busyPhase}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {completed}/{total || '?'}
                  </Typography>
                </Stack>
                <LinearProgress
                  variant={total > 0 ? 'determinate' : 'indeterminate'}
                  value={total > 0 ? Math.min(100, (completed / total) * 100) : undefined}
                />
                <Typography variant="caption" color="text.secondary">
                  Keep this window open while dependencies and browser downloads finish.
                </Typography>
              </Stack>
            </Paper>
          ) : null}

          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="subtitle2">Available plugins ({available.length})</Typography>
            <Box sx={{ flex: 1 }} />
            <Button
              size="small"
              onClick={() => setSelected(available.map((item) => item.name))}
              disabled={loading || busy || !available.length}
            >
              Select all
            </Button>
            <Button size="small" onClick={() => setSelected([])} disabled={busy || !selectedNames.length}>
              Clear
            </Button>
            {outdatedPlugins.length > 0 || updatingAll ? (
              <Button
                size="small"
                variant="contained"
                color="warning"
                onClick={() => void updateAll()}
                disabled={loading || busy || outdatedPlugins.length === 0}
                title={`Update ${outdatedPlugins.length} plugin${outdatedPlugins.length === 1 ? '' : 's'} with a newer version or changed files`}
              >
                {updatingAll ? `Updating all (${completed}/${total || outdatedPlugins.length})…` : `Update all (${outdatedPlugins.length})`}
              </Button>
            ) : null}
            <Button
              size="small"
              variant="contained"
              onClick={() => void install(selectedNames)}
              disabled={loading || busy || !selectedNames.length}
            >
              {busy ? 'Installing…' : `Install selected (${selectedNames.length})`}
            </Button>
          </Stack>

          {loading ? (
            <Typography variant="body2" color="text.secondary">Loading plugin catalog…</Typography>
          ) : available.length === 0 ? (
            <Alert severity="info">No plugins found in this repository.</Alert>
          ) : (
            <Paper variant="outlined" sx={{ maxHeight: 380, overflow: 'auto' }}>
              <List disablePadding>
                {available.map((plugin) => {
                  const rowResult = results.find((row) => row.name === plugin.name)
                  const isCurrent = busy && current === plugin.name
                  const updateAvailable = Boolean(plugin.installed && plugin.update_available)
                  const availableVersion = String(plugin.available_version || plugin.version || '')
                  const installedVersion = String(plugin.installed_version || '')
                  let versionLabel = ''
                  let versionTitle = ''
                  const versionChanged = Boolean(
                    installedVersion && availableVersion && installedVersion !== availableVersion,
                  )
                  const filesOnlyUpdate = updateAvailable && !versionChanged
                  if (updateAvailable) {
                    if (versionChanged) {
                      versionLabel = `v${installedVersion} → v${availableVersion}`
                      versionTitle = `Installed v${installedVersion}; the plugin repository has v${availableVersion}`
                    } else {
                      const shown = installedVersion || availableVersion
                      versionLabel = shown ? `v${shown} · code updated` : 'code updated'
                      versionTitle = 'Files changed in the plugin repository without a version bump'
                    }
                  } else if (plugin.installed) {
                    const shown = installedVersion || String(plugin.version || '')
                    versionLabel = shown ? `v${shown}` : ''
                  } else {
                    versionLabel = availableVersion ? `v${availableVersion}` : ''
                  }
                  return (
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
                        bgcolor: isCurrent ? 'rgba(79,156,249,0.08)' : undefined,
                      }}
                    >
                      <Checkbox
                        size="small"
                        checked={selected.includes(plugin.name)}
                        onChange={() => toggle(plugin.name)}
                        disabled={busy}
                        sx={{ p: 0.5 }}
                      />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>{plugin.name}</Typography>
                          {versionLabel ? (
                            <Chip
                              size="small"
                              color={updateAvailable ? 'warning' : 'default'}
                              variant={updateAvailable ? 'outlined' : 'filled'}
                              label={versionLabel}
                              title={versionTitle || undefined}
                            />
                          ) : null}
                          {updateAvailable ? (
                            <Chip
                              size="small"
                              color="warning"
                              label={filesOnlyUpdate ? 'Files updated' : 'Update available'}
                              title={
                                filesOnlyUpdate
                                  ? 'Files changed in the plugin repository without a version bump'
                                  : undefined
                              }
                            />
                          ) : plugin.installed ? (
                            <Chip size="small" color="success" label="Installed" />
                          ) : null}
                          {isCurrent ? <Chip size="small" color="info" label="Installing…" /> : null}
                          {!isCurrent && rowResult ? (
                            <Chip
                              size="small"
                              color={rowResult.ok ? 'success' : 'error'}
                              label={rowResult.status || (rowResult.ok ? 'ok' : 'failed')}
                            />
                          ) : null}
                        </Stack>
                        {plugin.description ? (
                          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                            {plugin.description}
                          </Typography>
                        ) : null}
                        <Typography variant="caption" color="text.secondary">
                          {[plugin.author, plugin.kind].filter(Boolean).join(' · ')}
                        </Typography>
                        {!isCurrent && rowResult && !rowResult.ok && rowResult.detail ? (
                          <Typography variant="caption" color="error.main" sx={{ display: 'block', mt: 0.5 }}>
                            {rowResult.detail}
                          </Typography>
                        ) : null}
                      </Box>
                      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                        {plugin.installed ? (
                          <Button
                            size="small"
                            color="error"
                            variant="outlined"
                            onClick={() => void uninstall(plugin.name)}
                            disabled={busy || loading}
                          >
                            {uninstalling === plugin.name ? 'Uninstalling…' : 'Uninstall'}
                          </Button>
                        ) : null}
                        <Button
                          size="small"
                          variant={plugin.installed && !updateAvailable ? 'outlined' : 'contained'}
                          color={updateAvailable ? 'warning' : 'primary'}
                          onClick={() => void install([plugin.name], plugin.installed)}
                          disabled={busy || loading}
                        >
                          {isCurrent
                            ? updateAvailable ? 'Updating…' : 'Installing…'
                            : updateAvailable ? 'Update' : plugin.installed ? 'Reinstall' : 'Install'}
                        </Button>
                      </Stack>
                    </Box>
                  )
                })}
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
                    <Typography variant="caption" color="text.secondary" sx={{ flex: 1, minWidth: 0, whiteSpace: 'pre-wrap' }}>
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
        <Button onClick={onClose} disabled={busy}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}
