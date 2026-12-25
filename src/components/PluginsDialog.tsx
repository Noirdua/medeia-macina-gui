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
  FormControlLabel,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { authHeaders } from '../lib/api'
import AddPluginsDialog from './AddPluginsDialog'
import type { PluginConfigEntry, PluginConfigField } from '../types'

type PluginsDialogProps = {
  open: boolean
  onClose: () => void
  apiUrl: string
  token: string
  online: boolean
  onSaved: () => void
  onTokenChanged?: (token: string) => void
}

const SECRET_KEYS = new Set(['api', 'api_key', 'password', 'token', 'access_token', 'secret_key'])

type ConnectionTestInstance = {
  instance?: string
  ok?: boolean
  detail?: string
  url?: string
}

type ConnectionTestResult = {
  ok: boolean
  status?: string
  detail?: string
  instances?: ConnectionTestInstance[]
}

function isSecretField(field: PluginConfigField) {
  return Boolean(field.secret) || String(field.type || '').toLowerCase() === 'secret' || SECRET_KEYS.has(field.key.toLowerCase())
}

function defaultValue(field: PluginConfigField): unknown {
  if (field.default !== undefined && field.default !== null) return field.default
  const kind = String(field.type || 'text').toLowerCase()
  if (kind === 'boolean') return false
  return ''
}

function defaultsFor(entry: PluginConfigEntry): Record<string, unknown> {
  const values: Record<string, unknown> = {}
  for (const field of entry.schema) values[field.key] = defaultValue(field)
  return values
}

export default function PluginsDialog({ open, onClose, apiUrl, token, online, onSaved, onTokenChanged }: PluginsDialogProps) {
  const [entries, setEntries] = useState<PluginConfigEntry[]>([])
  const [cookieFiles, setCookieFiles] = useState<Array<{ id: string; name: string; sites: string[]; bytes: number; signed_in?: boolean }>>([])
  const [cookieName, setCookieName] = useState('')
  const [cookieSites, setCookieSites] = useState('')
  const [cookieError, setCookieError] = useState('')
  const [selectedName, setSelectedName] = useState('')
  const [selectedInstance, setSelectedInstance] = useState('')
  const [isNewInstance, setIsNewInstance] = useState(false)
  const [newInstanceName, setNewInstanceName] = useState('')
  const [values, setValues] = useState<Record<string, unknown>>({})
  const [secretSet, setSecretSet] = useState<Record<string, boolean>>({})
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [authBusy, setAuthBusy] = useState('')
  const [authError, setAuthError] = useState('')
  const [authNotice, setAuthNotice] = useState('')
  const [loginPhone, setLoginPhone] = useState('')
  const [loginCode, setLoginCode] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [loginStep, setLoginStep] = useState<'idle' | 'code_sent'>('idle')
  const [loginDelivery, setLoginDelivery] = useState('')

  const selected = entries.find((item) => item.name === selectedName) || null
  const instances = selected?.instances || []

  function loadInstance(entry: PluginConfigEntry, instanceName: string) {
    const instance = entry.instances?.find((item) => item.name === instanceName) || entry.instances?.[0]
    setTestResult(null)
    setAuthError('')
    setAuthNotice('')
    setLoginStep('idle')
    setLoginCode('')
    setLoginPassword('')
    setLoginDelivery('')
    if (instance) {
      setSelectedInstance(instance.name)
      setIsNewInstance(false)
      setValues({ ...instance.values })
      setSecretSet({ ...instance.secret_set })
    } else {
      setSelectedInstance('')
      setIsNewInstance(false)
      setValues(defaultsFor(entry))
      setSecretSet({})
    }
  }

  function selectEntry(entry: PluginConfigEntry) {
    setSelectedName(entry.name)
    setError('')
    setNotice('')
    setTestResult(null)
    setAuthError('')
    setAuthNotice('')
    setLoginPhone('')
    setLoginCode('')
    setLoginPassword('')
    setLoginStep('idle')
    setLoginDelivery('')
    setNewInstanceName('')
    if (entry.multi_instance) {
      loadInstance(entry, entry.instances?.[0]?.name || '')
    } else {
      setSelectedInstance('')
      setIsNewInstance(false)
      setValues({ ...(entry.values || {}) })
      setSecretSet({ ...(entry.secret_set || {}) })
    }
    if (entry.name === 'ytdlp') void loadCookies()
  }

  async function loadCookies() {
    if (!online) return
    try {
      const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/plugins/cookies`, { headers: authHeaders(token) })
      const data = await response.json().catch(() => ({}))
      if (response.ok && data.ok !== false) setCookieFiles(Array.isArray(data.files) ? data.files : [])
    } catch {
      setCookieFiles([])
    }
  }

  async function uploadCookie(file: File) {
    setCookieError('')
    const content = await file.text()
    const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/plugins/cookies`, {
      method: 'POST',
      headers: authHeaders(token, true),
      body: JSON.stringify({
        name: cookieName.trim() || file.name.replace(/\.txt$/i, ''),
        sites: cookieSites,
        content,
      }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok || data.ok === false) {
      setCookieError(data.error || 'Could not save cookie file.')
      return
    }
    setCookieFiles(Array.isArray(data.files) ? data.files : [])
    setCookieName('')
    setCookieSites('')
  }

  async function deleteCookie(id: string) {
    const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/plugins/cookies`, {
      method: 'POST',
      headers: authHeaders(token, true),
      body: JSON.stringify({ action: 'delete', id }),
    })
    const data = await response.json().catch(() => ({}))
    if (response.ok && data.ok !== false) setCookieFiles(Array.isArray(data.files) ? data.files : [])
  }

  async function fetchConfigs(selectName?: string) {
    if (!online) return
    setLoading(true)
    setError('')
    try {
      const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/plugins/config`, {
        headers: authHeaders(token),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || data.ok === false) throw new Error(data.error || 'Could not load plugin settings.')
      const plugins: PluginConfigEntry[] = Array.isArray(data.plugins) ? data.plugins : []
      setEntries(plugins)
      const target = plugins.find((item) => item.name === (selectName || selectedName)) || plugins[0]
      if (target) selectEntry(target)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) void fetchConfigs()
  }, [open, online])

  function startNewInstance() {
    if (!selected) return
    const name = newInstanceName.trim()
    if (!name) return
    setSelectedInstance(name)
    setIsNewInstance(true)
    setValues(defaultsFor(selected))
    setSecretSet({})
    setError('')
    setNotice('')
    setTestResult(null)
  }

  async function testConnection() {
    if (!selected) return
    setTesting(true)
    setError('')
    setNotice('')
    setTestResult(null)
    try {
      const body: Record<string, unknown> = { plugin: selected.name, values }
      if (selected.multi_instance && selectedInstance.trim()) body.instance = selectedInstance.trim()
      const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/plugins/test`, {
        method: 'POST',
        headers: authHeaders(token, true),
        body: JSON.stringify(body),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || `Connection test failed (${response.status})`)
      setTestResult({
        ok: Boolean(data.ok),
        status: typeof data.status === 'string' ? data.status : undefined,
        detail: typeof data.detail === 'string' ? data.detail : undefined,
        instances: Array.isArray(data.instances) ? data.instances : undefined,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setTesting(false)
    }
  }

  async function save() {
    if (!selected) return
    setSaving(true)
    setError('')
    setNotice('')
    setTestResult(null)
    const submittedApiToken = selected.name === 'api' ? String(values.token ?? '').trim() : ''
    try {
      const body: Record<string, unknown> = { action: 'save', plugin: selected.name, values }
      if (selected.multi_instance) body.instance = selectedInstance.trim()
      const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/plugins/config`, {
        method: 'POST',
        headers: authHeaders(token, true),
        body: JSON.stringify(body),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || data.ok === false) throw new Error(data.error || `Save failed (${response.status})`)
      const updated: PluginConfigEntry | undefined = data.plugin
      if (updated) {
        setEntries((prev) => {
          const exists = prev.some((item) => item.name === updated.name)
          return exists ? prev.map((item) => (item.name === updated.name ? updated : item)) : [...prev, updated]
        })
        setSelectedName(updated.name)
        if (updated.multi_instance) {
          const instance = updated.instances?.find((item) => item.name === selectedInstance) || updated.instances?.[0]
          if (instance) {
            setSelectedInstance(instance.name)
            setIsNewInstance(false)
            setValues({ ...instance.values })
            setSecretSet({ ...instance.secret_set })
          }
        } else {
          setValues({ ...(updated.values || {}) })
          setSecretSet({ ...(updated.secret_set || {}) })
        }
      }
      setNewInstanceName('')
      setNotice('Settings saved.')
      if (submittedApiToken && onTokenChanged) onTokenChanged(submittedApiToken)
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  async function callAuth(action: string, extra: Record<string, unknown> = {}) {
    if (!selected) return null
    setAuthBusy(action)
    setAuthError('')
    setAuthNotice('')
    try {
      const body: Record<string, unknown> = {
        plugin: selected.name,
        action,
        values,
        ...extra,
      }
      if (selected.multi_instance && selectedInstance.trim()) body.instance = selectedInstance.trim()
      const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/plugins/auth`, {
        method: 'POST',
        headers: authHeaders(token, true),
        body: JSON.stringify(body),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || data.ok === false) throw new Error(data.error || `Session action failed (${response.status})`)
      if (data.auth && typeof data.auth === 'object') {
        const nextStatus = data.auth as Record<string, unknown>
        setEntries((prev) => prev.map((item) => (
          item.name === selected.name
            ? { ...item, auth: { ...(item.auth || {}), status: nextStatus } }
            : item
        )))
      }
      if (action === 'start_phone') {
        setLoginStep('code_sent')
        setLoginDelivery(String(data.delivery || ''))
        setLoginCode('')
        setLoginPassword('')
        setAuthNotice(String(data.detail || 'Login code requested.'))
      } else if (action === 'verify_phone' || action === 'login_bot') {
        setLoginStep('idle')
        setLoginCode('')
        setLoginPassword('')
        setAuthNotice(String(data.detail || 'Telegram session verified.'))
        onSaved()
      } else if (action === 'logout') {
        setLoginStep('idle')
        setLoginPhone('')
        setLoginCode('')
        setLoginPassword('')
        setAuthNotice(String(data.detail || 'Session removed.'))
        onSaved()
      } else if (typeof data.detail === 'string') {
        setAuthNotice(data.detail)
      }
      return data
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : String(err))
      return null
    } finally {
      setAuthBusy('')
    }
  }

  async function deleteInstance() {
    if (!selected || !selected.multi_instance || !selectedInstance || isNewInstance) return
    if (!window.confirm(`Delete instance '${selectedInstance}' from ${selected.label || selected.name}?`)) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/plugins/config`, {
        method: 'POST',
        headers: authHeaders(token, true),
        body: JSON.stringify({ action: 'delete_instance', plugin: selected.name, instance: selectedInstance }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || data.ok === false) throw new Error(data.error || `Delete failed (${response.status})`)
      const updated: PluginConfigEntry | undefined = data.plugin
      if (updated) {
        setEntries((prev) => prev.map((item) => (item.name === updated.name ? updated : item)))
        setSelectedName(updated.name)
        loadInstance(updated, updated.instances?.[0]?.name || '')
      }
      setNotice('Instance removed.')
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Plugin settings</DialogTitle>
      <DialogContent dividers sx={{ p: 0 }}>
        {!online ? <Alert severity="warning" sx={{ m: 2 }}>Connect to the Medeia API first.</Alert> : null}
        {loading ? <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>Loading plugins…</Typography> : null}
        <Box sx={{ display: 'flex', minHeight: 420 }}>
          <Box sx={{ width: 220, borderRight: '1px solid rgba(255,255,255,0.08)', flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ p: 1, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
              <Button fullWidth variant="outlined" size="small" onClick={() => setAddOpen(true)} disabled={!online}>
                Add more…
              </Button>
            </Box>
          <List sx={{ flex: 1, overflow: 'auto', py: 1 }}>
            {entries.map((entry) => (
              <ListItemButton
                key={entry.name}
                selected={entry.name === selectedName}
                onClick={() => selectEntry(entry)}
                sx={{ py: 0.75 }}
              >
                <ListItemText
                  primary={entry.label || entry.name}
                  secondary={entry.version ? `${entry.name} · v${entry.version}` : entry.name}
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
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{selected.label || selected.name}</Typography>
                  <Typography variant="body2" color="text.secondary">{selected.description || selected.name}</Typography>
                  {selected.version ? (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                      Installed version: v{selected.version}
                    </Typography>
                  ) : null}
                  {selected.helper ? <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>{selected.helper}</Typography> : null}
                </Box>
                {error ? <Alert severity="error">{error}</Alert> : null}
                {notice ? <Alert severity="success">{notice}</Alert> : null}
                {testResult ? (
                  <Alert severity={testResult.ok ? (testResult.status === 'unverified' ? 'warning' : 'success') : 'error'}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {testResult.ok
                        ? (testResult.status === 'unverified' ? 'Configuration looks valid — no live test available' : 'Connection test passed')
                        : 'Connection test failed'}
                    </Typography>
                    {testResult.detail ? (
                      <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{testResult.detail}</Typography>
                    ) : null}
                    {testResult.instances && testResult.instances.length > 1 ? (
                      <Stack spacing={0.5} sx={{ mt: 1 }}>
                        {testResult.instances.map((item, index) => (
                          <Typography
                            key={`${item.instance || 'instance'}-${index}`}
                            variant="caption"
                            sx={{ color: item.ok ? 'inherit' : 'error.main' }}
                          >
                            {item.instance || 'instance'}: {item.ok ? 'OK' : 'Failed'}
                            {item.detail ? ` — ${item.detail}` : ''}
                          </Typography>
                        ))}
                      </Stack>
                    ) : null}
                  </Alert>
                ) : null}
                {selected.auth ? (() => {
                  const authStatus = (selected.auth.status || {}) as Record<string, unknown>
                  const authKind = String(selected.auth.kind || 'generic')
                  const authorized = Boolean(authStatus.authorized)
                  const pendingPhone = String(authStatus.pending_phone || '')
                  const sessionFile = String(authStatus.session_file || '')
                  return (
                    <Paper variant="outlined" sx={{ p: 1.5 }}>
                      <Stack spacing={1.25}>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                            Session verification{authKind && authKind !== 'generic' ? ` · ${authKind}` : ''}
                          </Typography>
                          <Chip
                            size="small"
                            label={authorized ? 'Authorized' : 'Not authorized'}
                            color={authorized ? 'success' : 'default'}
                            variant="outlined"
                          />
                        </Stack>
                        {authError ? <Alert severity="error">{authError}</Alert> : null}
                        {authNotice ? <Alert severity="success">{authNotice}</Alert> : null}
                        {authorized ? (
                          <>
                            <Typography variant="body2" color="text.secondary">
                              A verified session is stored in the plugin folder.
                              {sessionFile ? ` (${sessionFile})` : ''}
                            </Typography>
                            <Box>
                              <Button
                                size="small"
                                color="error"
                                variant="outlined"
                                onClick={() => void callAuth('logout')}
                                disabled={Boolean(authBusy)}
                              >
                                {authBusy === 'logout' ? 'Logging out…' : 'Log out'}
                              </Button>
                            </Box>
                          </>
                        ) : authKind === 'telegram' ? (
                          <>
                            <Typography variant="body2" color="text.secondary">
                              Verify a Telegram login here. Save the API ID and API hash first if you have not already; request a code, then enter it below.
                            </Typography>
                            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                              <TextField
                                size="small"
                                label="Phone number (international format)"
                                placeholder="+15551234567"
                                value={loginPhone || pendingPhone}
                                onChange={(event) => setLoginPhone(event.target.value)}
                                sx={{ flex: 1 }}
                              />
                              <Button
                                variant="outlined"
                                onClick={() => void callAuth('start_phone', { phone: loginPhone || pendingPhone })}
                                disabled={Boolean(authBusy) || !(loginPhone || pendingPhone).trim()}
                              >
                                {authBusy === 'start_phone' ? 'Requesting…' : 'Request code'}
                              </Button>
                            </Stack>
                            {loginStep === 'code_sent' ? (
                              <>
                                <Typography variant="caption" color="text.secondary">
                                  Login code requested for {loginPhone || pendingPhone}{loginDelivery ? ` via ${loginDelivery}` : ''}.
                                </Typography>
                                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                                  <TextField
                                    size="small"
                                    label="Login code"
                                    value={loginCode}
                                    onChange={(event) => setLoginCode(event.target.value)}
                                    sx={{ flex: 1 }}
                                  />
                                  <TextField
                                    size="small"
                                    label="Two-factor password (if enabled)"
                                    type="password"
                                    value={loginPassword}
                                    onChange={(event) => setLoginPassword(event.target.value)}
                                    sx={{ flex: 1 }}
                                  />
                                  <Button
                                    variant="contained"
                                    onClick={() => void callAuth('verify_phone', { code: loginCode, password: loginPassword })}
                                    disabled={Boolean(authBusy) || !loginCode.trim()}
                                  >
                                    {authBusy === 'verify_phone' ? 'Verifying…' : 'Verify code'}
                                  </Button>
                                </Stack>
                              </>
                            ) : null}
                            <Box>
                              <Button
                                size="small"
                                onClick={() => void callAuth('login_bot')}
                                disabled={Boolean(authBusy) || (!String(values.bot_token || '').trim() && !secretSet.bot_token)}
                              >
                                {authBusy === 'login_bot' ? 'Connecting bot…' : 'Connect using bot token'}
                              </Button>
                            </Box>
                          </>
                        ) : (
                          <Typography variant="body2" color="text.secondary">
                            This plugin reports session state but has no verification controls here.
                          </Typography>
                        )}
                      </Stack>
                    </Paper>
                  )
                })() : null}
                {selected.multi_instance ? (
                  <Paper variant="outlined" sx={{ p: 1.5 }}>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
                      <TextField
                        select
                        size="small"
                        label="Instance"
                        value={isNewInstance ? '' : selectedInstance}
                        onChange={(event) => {
                          const value = event.target.value
                          setSelectedInstance(value)
                          setIsNewInstance(false)
                          loadInstance(selected, value)
                        }}
                        sx={{ minWidth: 180 }}
                      >
                        {instances.map((instance) => (
                          <MenuItem key={instance.name} value={instance.name}>{instance.name}</MenuItem>
                        ))}
                      </TextField>
                      <TextField
                        size="small"
                        label="New instance"
                        placeholder="name"
                        value={newInstanceName}
                        onChange={(event) => setNewInstanceName(event.target.value)}
                        sx={{ flex: 1 }}
                      />
                      <Button variant="outlined" onClick={startNewInstance} disabled={!newInstanceName.trim()}>
                        Add instance
                      </Button>
                      {!isNewInstance && selectedInstance ? (
                        <Button color="error" onClick={() => void deleteInstance()} disabled={saving}>Delete</Button>
                      ) : null}
                    </Stack>
                    {isNewInstance ? (
                      <Typography variant="caption" color="primary.main" sx={{ display: 'block', mt: 1 }}>
                        Creating new instance: {selectedInstance}
                      </Typography>
                    ) : null}
                  </Paper>
                ) : null}
                {selected.name === 'ytdlp' ? (
                  <Paper variant="outlined" sx={{ p: 1.5 }}>
                    <Stack spacing={1.25}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Cookie files</Typography>
                      <Typography variant="body2" color="text.secondary">
                        Upload a Netscape cookies.txt for each site. The matching file is used for that site's downloads.
                      </Typography>
                      {cookieError ? <Alert severity="error">{cookieError}</Alert> : null}
                      {cookieFiles.map((file) => (
                        <Stack key={file.id} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography variant="body2">{file.name}</Typography>
                            <Typography variant="caption" color={file.signed_in ? 'text.secondary' : 'warning.main'}>
                              {(file.sites || []).join(', ') || 'No sites detected'}
                              {file.signed_in ? '' : ' — no login cookies'}
                            </Typography>
                          </Box>
                          <Button size="small" color="error" onClick={() => void deleteCookie(file.id)}>Remove</Button>
                        </Stack>
                      ))}
                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                        <TextField size="small" label="Name" placeholder="youtube" value={cookieName} onChange={(event) => setCookieName(event.target.value)} />
                        <TextField size="small" label="Sites" placeholder="youtube.com, youtu.be" value={cookieSites} onChange={(event) => setCookieSites(event.target.value)} sx={{ flex: 1 }} />
                        <Button variant="outlined" component="label">
                          Upload cookies.txt
                          <input hidden type="file" accept=".txt,text/plain" onChange={(event) => {
                            const file = event.target.files?.[0]
                            event.target.value = ''
                            if (file) void uploadCookie(file)
                          }} />
                        </Button>
                      </Stack>
                    </Stack>
                  </Paper>
                ) : null}
                <Stack spacing={1.5}>
                  {selected.schema.map((field) => {
                    const key = field.key
                    const label = `${field.label || key}${field.required ? ' *' : ''}`
                    const value = values[key]
                    const kind = String(field.type || 'text').toLowerCase()
                    const helper = field.help || undefined
                    if (kind === 'boolean') {
                      return (
                        <FormControlLabel
                          key={key}
                          control={
                            <Checkbox
                              size="small"
                              checked={Boolean(value)}
                              onChange={(event) => setValues((prev) => ({ ...prev, [key]: event.target.checked }))}
                            />
                          }
                          label={label}
                        />
                      )
                    }
                    if (field.choices?.length) {
                      return (
                        <TextField
                          key={key}
                          select
                          size="small"
                          label={label}
                          value={value === undefined || value === null ? '' : String(value)}
                          onChange={(event) => setValues((prev) => ({ ...prev, [key]: event.target.value }))}
                          helperText={helper}
                          fullWidth
                        >
                          {!field.required ? <MenuItem value="">(none)</MenuItem> : null}
                          {field.choices.map((choice) => <MenuItem key={choice} value={choice}>{choice}</MenuItem>)}
                        </TextField>
                      )
                    }
                    if (isSecretField(field)) {
                      return (
                        <TextField
                          key={key}
                          size="small"
                          type="password"
                          label={label}
                          value={value === undefined || value === null ? '' : String(value)}
                          placeholder={secretSet[key] ? 'Configured — leave blank to keep' : (field.placeholder || '')}
                          onChange={(event) => setValues((prev) => ({ ...prev, [key]: event.target.value }))}
                          helperText={secretSet[key] ? 'A value is stored. Leave blank to keep it.' : helper}
                          fullWidth
                        />
                      )
                    }
                    return (
                      <TextField
                        key={key}
                        size="small"
                        label={label}
                        type={kind === 'integer' || kind === 'int' || kind === 'float' ? 'number' : undefined}
                        value={value === undefined || value === null ? '' : String(value)}
                        placeholder={field.placeholder || ''}
                        onChange={(event) => setValues((prev) => ({ ...prev, [key]: event.target.value }))}
                        helperText={helper}
                        multiline={kind === 'multiline'}
                        minRows={kind === 'multiline' ? 3 : undefined}
                        fullWidth
                      />
                    )
                  })}
                </Stack>
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">Choose a plugin.</Typography>
            )}
          </Box>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={() => void fetchConfigs()} disabled={!online || loading}>Reload</Button>
        <Box sx={{ flex: 1 }} />
        <Button
          variant="outlined"
          onClick={() => void testConnection()}
          disabled={!selected || !online || saving || testing || (selected.multi_instance && !selectedInstance.trim())}
        >
          {testing ? 'Testing…' : 'Test connection'}
        </Button>
        <Button onClick={onClose}>Close</Button>
        <Button
          variant="contained"
          onClick={() => void save()}
          disabled={!selected || !online || saving || testing || (selected.multi_instance && !selectedInstance.trim())}
        >
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
    <AddPluginsDialog
      open={addOpen}
      onClose={() => setAddOpen(false)}
      apiUrl={apiUrl}
      token={token}
      onInstalled={() => {
        void fetchConfigs()
        onSaved()
      }}
    />
    </>
  )
}
