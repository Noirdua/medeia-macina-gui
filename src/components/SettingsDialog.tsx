import React, { useEffect, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { defaultApiUrl, STORAGE_TOKEN_KEY, STORAGE_URL_KEY } from '../lib/api'

type SettingsDialogProps = {
  open: boolean
  onClose: () => void
  apiUrl: string
  token: string
  online: boolean
  authRequired: boolean
  pluginCount: number
  versions: Record<string, string>
  onConnect: (apiUrl: string, token: string) => Promise<void>
  onUpdateToken: (token: string) => Promise<void>
  onStop: () => Promise<void>
}

export default function SettingsDialog({
  open,
  onClose,
  apiUrl,
  token,
  online,
  authRequired,
  pluginCount,
  versions,
  onConnect,
  onUpdateToken,
  onStop,
}: SettingsDialogProps) {
  const [draftUrl, setDraftUrl] = useState(apiUrl)
  const [draftToken, setDraftToken] = useState(token)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [copiedInstall, setCopiedInstall] = useState(false)
  const isWindows = typeof navigator !== 'undefined' && /Windows/i.test(navigator.userAgent || '')
  const pythonCommand = isWindows ? 'python' : 'python3'
  const installCommand = `${pythonCommand} -c "import urllib.request; exec(compile(urllib.request.urlopen('https://raw.githubusercontent.com/Noirdua/medeia-macina-api/main/scripts/bootstrap.py', timeout=30).read().decode(), 'bootstrap.py', 'exec'))" --frontend api --yes`

  async function copyInstallCommand() {
    try {
      await navigator.clipboard?.writeText(installCommand)
      setCopiedInstall(true)
      window.setTimeout(() => setCopiedInstall(false), 1500)
    } catch {}
  }

  useEffect(() => {
    if (!open) return
    setDraftUrl(localStorage.getItem(STORAGE_URL_KEY) || apiUrl || defaultApiUrl())
    setDraftToken(localStorage.getItem(STORAGE_TOKEN_KEY) || token)
    setError('')
    setNotice('')
  }, [open, apiUrl, token])

  async function updateServerToken() {
    setBusy('token')
    setError('')
    setNotice('')
    try {
      await onUpdateToken(draftToken)
      setNotice('API token updated on the server and applied to this browser.')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  async function connect() {
    setBusy('connect')
    setError('')
    try {
      await onConnect(draftUrl.trim(), draftToken)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  async function stop() {
    if (!window.confirm('Stop the Medeia API server?')) return
    setBusy('stop')
    setError('')
    try {
      await onStop()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      sx={{ '& .MuiDialog-paper': { m: { xs: 1.5, sm: 4 }, width: { xs: 'calc(100% - 24px)', sm: undefined } } }}
    >
      <DialogTitle>Connection settings</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Alert severity={online ? 'success' : 'warning'} icon={false}>
            {online
              ? `Connected to the Medeia API. ${pluginCount} plugins loaded.${authRequired ? ' Token required.' : ''}`
              : 'Not connected. Start the Medeia API (python run_api.py --start).'}
          </Alert>
          {!online ? (
            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
                No API checkout yet? Paste this into a terminal to install it with Python (no clone needed):
              </Typography>
              <Box
                sx={{
                  p: 1.25,
                  borderRadius: 1,
                  bgcolor: 'rgba(0,0,0,0.25)',
                  fontFamily: 'monospace',
                  fontSize: 11.5,
                  wordBreak: 'break-all',
                  userSelect: 'all',
                }}
              >
                {installCommand}
              </Box>
              <Button size="small" sx={{ mt: 0.75 }} onClick={() => void copyInstallCommand()}>
                {copiedInstall ? 'Copied' : 'Copy install command'}
              </Button>
            </Box>
          ) : null}
          <TextField
            label="API URL"
            placeholder="http://host:8765"
            value={draftUrl}
            onChange={(event) => setDraftUrl(event.target.value)}
            helperText="Medeia API address, default port 8765. On a phone, use the API computer's Tailscale or LAN IP, not localhost."
            inputProps={{
              inputMode: 'url',
              autoCapitalize: 'none',
              autoCorrect: 'off',
              spellCheck: false,
              autoComplete: 'url',
            }}
            fullWidth
          />
          <TextField
            label="Token"
            type="password"
            value={draftToken}
            onChange={(event) => setDraftToken(event.target.value)}
            helperText="This browser's X-Medeia-Token. Use Update server token to change what the API requires; it applies immediately."
            inputProps={{ autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false }}
            fullWidth
          />
          {error ? <Alert severity="error">{error}</Alert> : null}
          {notice ? <Alert severity="success">{notice}</Alert> : null}
          <Typography variant="caption" color="text.secondary">
            CLI alternative: mm api --start / --stop / --status
          </Typography>
          {Object.keys(versions).length ? (
            <>
              <Divider />
              <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="subtitle2">Installed versions</Typography>
                <Button
                  size="small"
                  onClick={() => void navigator.clipboard?.writeText(
                    Object.entries(versions).map(([name, value]) => `${name} ${value}`).join('\n'),
                  )}
                >
                  Copy
                </Button>
              </Stack>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                  columnGap: 2,
                  rowGap: 0.5,
                  maxHeight: 220,
                  overflow: 'auto',
                  p: 1.5,
                  borderRadius: 1,
                  bgcolor: 'rgba(0,0,0,0.25)',
                  fontFamily: 'monospace',
                  fontSize: 12,
                }}
              >
                {Object.entries(versions).map(([name, value]) => (
                  <Box key={name} sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, minWidth: 0 }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</Typography>
                    <Typography variant="caption" sx={{ color: 'text.primary', whiteSpace: 'nowrap' }}>{value}</Typography>
                  </Box>
                ))}
              </Box>
            </>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: { xs: 2, sm: 3 }, pb: 2, flexWrap: 'wrap', gap: 1, '& > :not(style) ~ :not(style)': { ml: { xs: 0, sm: 1 } } }}>
        <Button color="error" onClick={stop} disabled={!online || busy !== ''}>
          Stop API
        </Button>
        <Button variant="outlined" onClick={() => void updateServerToken()} disabled={!online || busy !== ''}>
          {busy === 'token' ? 'Updating…' : 'Update server token'}
        </Button>
        <Box sx={{ flex: 1 }} />
        <Button onClick={onClose}>Close</Button>
        <Button variant="contained" onClick={connect} disabled={!draftUrl.trim() || busy !== ''}>
          {busy === 'connect' ? 'Connecting…' : 'Connect'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
