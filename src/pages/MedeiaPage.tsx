import React, { useEffect, useState } from 'react'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  AppBar,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  Container,
  Divider,
  FormControlLabel,
  IconButton,
  Link,
  MenuItem,
  Paper,
  Radio,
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
  Toolbar,
  Tooltip,
  Typography,
} from '@mui/material'
import {
  AddCircleOutline as AddCircleOutlineIcon,
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon,
  Download as DownloadIcon,
  ExpandMore as ExpandMoreIcon,
  PlayArrow as PlayArrowIcon,
  Search as SearchIcon,
  Settings as SettingsIcon,
  Terminal as TerminalIcon,
  Tune as TuneIcon,
  Extension as ExtensionIcon,
  Wifi as WifiIcon,
  WifiOff as WifiOffIcon,
} from '@mui/icons-material'
import JobProgressPanel from '../components/JobProgressPanel'
import PluginsDialog from '../components/PluginsDialog'
import SettingsDialog from '../components/SettingsDialog'
import {
  STORAGE_TOKEN_KEY,
  STORAGE_URL_KEY,
  authHeaders,
  defaultApiUrl,
  fileViewUrl,
  formatBytes,
  formatDuration,
  isLocalPath,
  postApi,
  resultTable,
} from '../lib/api'
import type {
  ActionInfo,
  CommandInfo,
  JobSnapshot,
  PluginInfo,
  Probe,
  ResultTable,
} from '../types'

const FALLBACK_ACTIONS: ActionInfo[] = [
  { id: 'search', flag: '-search', label: 'Search', needs: ['query'] },
  { id: 'download', flag: '-download', label: 'Download', needs: ['url'] },
  { id: 'add', flag: '-add', label: 'Add to store', needs: ['url', 'plugin'] },
]

function actionIcon(id: string) {
  if (id === 'download') return <DownloadIcon fontSize="small" />
  if (id === 'add') return <AddCircleOutlineIcon fontSize="small" />
  return <SearchIcon fontSize="small" />
}

export default function MedeiaPage() {
  const [apiUrl, setApiUrl] = useState(() => localStorage.getItem(STORAGE_URL_KEY) || defaultApiUrl())
  const [token, setToken] = useState(() => localStorage.getItem(STORAGE_TOKEN_KEY) || '')
  const [online, setOnline] = useState(false)
  const [authRequired, setAuthRequired] = useState(false)
  const [versions, setVersions] = useState<Record<string, string>>({})
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [pluginsOpen, setPluginsOpen] = useState(false)
  const [instance, setInstance] = useState('rpi')
  const [plugins, setPlugins] = useState<PluginInfo[]>([])
  const [actions, setActions] = useState<ActionInfo[]>([])
  const [commands, setCommands] = useState<CommandInfo[]>([])
  const [builderName, setBuilderName] = useState('')
  const [builderValues, setBuilderValues] = useState<Record<string, string>>({})
  const [builderFlags, setBuilderFlags] = useState<Record<string, boolean>>({})
  const [builderExtra, setBuilderExtra] = useState('')
  const [builderSelection, setBuilderSelection] = useState('')
  const [action, setAction] = useState('search')
  const [plugin, setPlugin] = useState('hydrusnetwork')
  const [query, setQuery] = useState('')
  const [querySpecials, setQuerySpecials] = useState<Record<string, string>>({})
  const [url, setUrl] = useState('')
  const [probe, setProbe] = useState<Probe | null>(null)
  const [probeFormat, setProbeFormat] = useState('')
  const [probeFilter, setProbeFilter] = useState<'all' | 'video' | 'muxed' | 'audio'>('all')
  const [probePlugin, setProbePlugin] = useState('hydrusnetwork')
  const [probeInstance, setProbeInstance] = useState('rpi')
  const [probeTags, setProbeTags] = useState('')
  const [command, setCommand] = useState('')
  const [table, setTable] = useState<ResultTable | null>(null)
  const [tagDraft, setTagDraft] = useState('')
  const [editingTag, setEditingTag] = useState('')
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set())
  const [pipePlugin, setPipePlugin] = useState('hydrusnetwork')
  const [pipeInstance, setPipeInstance] = useState('rpi')
  const [pipeTags, setPipeTags] = useState('')
  const [job, setJob] = useState<JobSnapshot | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  async function refresh(base = apiUrl, tokenOverride = token) {
    const response = await fetch(`${base.replace(/\/+$/, '')}/status`, {
      headers: authHeaders(tokenOverride),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok || data.ok === false) throw new Error(data.error || 'API is not reachable')
    setOnline(true)
    setAuthRequired(Boolean(data.auth))
    setVersions(data.versions && typeof data.versions === 'object' ? data.versions : {})
    const catalogResponse = await fetch(`${base.replace(/\/+$/, '')}/catalog`, {
      headers: authHeaders(tokenOverride),
    })
    const catalog = await catalogResponse.json().catch(() => ({}))
    if (!catalogResponse.ok) throw new Error(catalog.error || 'Could not load catalog')
    const pluginList: PluginInfo[] = Array.isArray(catalog.plugins) ? catalog.plugins : []
    setPlugins(pluginList)
    setActions(Array.isArray(catalog.actions) ? catalog.actions : [])
    setCommands(Array.isArray(catalog.commands) ? catalog.commands : [])
    const findInstances = (name: string) => pluginList.find((item) => item.name === name)?.instances || []
    setInstance((current) => {
      const list = findInstances(plugin)
      if (current && list.includes(current)) return current
      return list[0] || data.instance || current || 'rpi'
    })
    setPipePlugin((current) => {
      if (pluginList.some((item) => item.name === current)) return current
      if (pluginList.some((item) => item.name === 'hydrusnetwork')) return 'hydrusnetwork'
      return pluginList[0]?.name || current
    })
    setPipeInstance((current) => {
      const list = findInstances(pipePlugin)
      if (current && list.includes(current)) return current
      return list[0] || current || data.instance || 'rpi'
    })
    setProbePlugin((current) => {
      if (pluginList.some((item) => item.name === current)) return current
      if (pluginList.some((item) => item.name === 'hydrusnetwork')) return 'hydrusnetwork'
      return pluginList[0]?.name || current
    })
    setProbeInstance((current) => {
      const list = findInstances(probePlugin)
      if (current && list.includes(current)) return current
      return list[0] || current || data.instance || 'rpi'
    })
  }

  useEffect(() => {
    void refresh().catch(() => setOnline(false))
  }, [])
  useEffect(() => { setCommand('') }, [action, plugin, instance, query, querySpecials, url])
  useEffect(() => {
    setSelectedRows(new Set())
    setPipeTags('')
  }, [table])

  function toggleRow(index: number) {
    setSelectedRows((prev) => {
      const next = new Set(prev)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }

  function clearSelection() {
    setSelectedRows(new Set())
  }

  async function connectToApi(nextUrl: string, nextToken: string) {
    const base = nextUrl.replace(/\/+$/, '')
    try {
      await refresh(base, nextToken)
    } catch (err) {
      setOnline(false)
      throw err
    }
    localStorage.setItem(STORAGE_URL_KEY, base)
    localStorage.setItem(STORAGE_TOKEN_KEY, nextToken)
    setApiUrl(base)
    setToken(nextToken)
  }

  async function updateServerToken(nextToken: string) {
    await postApi(apiUrl, '/token', { token: nextToken }, token)
    localStorage.setItem(STORAGE_TOKEN_KEY, nextToken)
    setToken(nextToken)
    await refresh(apiUrl, nextToken)
  }

  function applyTokenFromPluginSettings(nextToken: string) {
    localStorage.setItem(STORAGE_TOKEN_KEY, nextToken)
    setToken(nextToken)
    void refresh(apiUrl, nextToken).catch(() => setOnline(false))
  }

  async function stopApi() {
    await postApi(apiUrl, '/shutdown', {}, token)
    setOnline(false)
    setJob(null)
  }

  function instancesFor(name: string) {
    return plugins.find((item) => item.name === name)?.instances || []
  }

  function handlePluginChange(name: string) {
    setPlugin(name)
    setQuerySpecials({})
    const list = instancesFor(name)
    setInstance(list[0] || '')
  }

  function handlePipePluginChange(name: string) {
    setPipePlugin(name)
    const list = instancesFor(name)
    setPipeInstance(list[0] || '')
  }

  function handleProbePluginChange(name: string) {
    setProbePlugin(name)
    const list = instancesFor(name)
    setProbeInstance(list[0] || '')
  }

  async function runProbeDownload() {
    if (!probe || !probeFormat) return
    const quoted = (value: string) => `"${value.replace(/"/g, '')}"`
    const sourceUrl = probe.url || url
    const targetInstances = instancesFor(probePlugin)
    const tagsAllowed = Boolean(plugins.find((item) => item.name === probePlugin)?.supports_tags)
    let nextCommand = `file -download -url ${quoted(sourceUrl)} -query ${quoted(`format:${probeFormat}`)} -plugin ytdlp | file -add -plugin ${probePlugin}`
    if (targetInstances.length > 0) nextCommand += ` -instance ${quoted(probeInstance)}`
    const tags = tagsAllowed
      ? probeTags.split(/[\n,]/).map((value) => value.trim()).filter(Boolean)
      : []
    if (tags.length && targetInstances.length > 0) {
      nextCommand += ` | metadata -add -instance ${quoted(probeInstance)} -tag ${quoted(tags.join(','))}`
    }
    setCommand(nextCommand)
    setBusy('run')
    setError('')
    try {
      const start = await postApi(apiUrl, '/run', { command: nextCommand }, token)
      await awaitJob(start as JobSnapshot)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  const instanceChoices = instancesFor(plugin)
  const actionChoices = actions.length ? actions : FALLBACK_ACTIONS
  const selectedPlugin = plugins.find((item) => item.name === plugin) || null
  const specialFields = selectedPlugin?.query_fields || []
  const activeSpecials = specialFields
    .map((field) => ({ ...field, value: String(querySpecials[field.key] || '').trim() }))
    .filter((field) => field.value)

  function composedSearchQuery() {
    const parts = activeSpecials.map((field) => `${field.key}:${field.value}`)
    const free = query.trim()
    if (parts.length && free) return `${parts.join(', ')}, ${free}`
    if (parts.length) return parts.join(', ')
    return free
  }

  function builtCommand() {
    const quoted = (value: string) => `"${value.replace(/"/g, '')}"`
    if (action === 'search') {
      return `file -search ${quoted(composedSearchQuery())}${plugin ? ` -plugin ${plugin}` : ''}${instance ? ` -instance ${quoted(instance)}` : ''}`
    }
    if (action === 'download') {
      return `file -download -url ${quoted(url)}`
    }
    return `file -download -url ${quoted(url)} | file -add -plugin ${plugin || 'hydrusnetwork'}${instance ? ` -instance ${quoted(instance)}` : ''}`
  }

  function detectUrlKind(value: string) {
    const text = value.trim()
    if (!/^https?:\/\//i.test(text)) return ''
    if (/get_files\/file|file_id=/i.test(text)) return 'Hydrus file URL — direct download'
    if (/\.(mp4|webm|mkv|mp3|flac|wav|pdf|epub|mobi|zip|rar|7z|jpg|jpeg|png|gif)(\?|#|$)/i.test(text)) {
      return 'Direct file URL — download or probe'
    }
    return 'Web/stream URL — probe for formats or download directly'
  }

  async function runProbe(targetUrl?: string) {
    const probeUrl = (targetUrl ?? url).trim()
    if (!probeUrl) return
    setUrl(probeUrl)
    setBusy('probe')
    setError('')
    try {
      const data = await postApi(apiUrl, '/probe', { url: probeUrl }, token)
      setProbe(data)
      setProbeFormat('')
      setProbeFilter('all')
      setProbeTags('')
      if (data.url) setUrl(data.url)
    } catch (err) {
      setProbe(null)
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  function detailTarget() {
    const target = table?.details?.target
    if (target?.hash && target.instance) return target
    const hash = table?.details?.fields.find((field) => field.label === 'Hash')?.value || ''
    const instanceName = table?.details?.fields.find((field) => field.label === 'Instance')?.value || instance
    return { hash, instance: instanceName }
  }

  async function editTags(tagAction: 'add' | 'delete' | 'replace', tags: string[], oldTag = '') {
    const target = detailTarget()
    setBusy('tags')
    setError('')
    try {
      const data = await postApi(apiUrl, '/tags', {
        action: tagAction,
        hash: target.hash,
        instance: target.instance,
        tags,
        old: oldTag,
        new: tags[0] || '',
      }, token)
      setTable(resultTable(data))
      setTagDraft('')
      setEditingTag('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  async function awaitJob(start: JobSnapshot) {
    setJob(start)
    let snapshot = start
    while (snapshot.status === 'queued' || snapshot.status === 'running') {
      await new Promise((resolve) => window.setTimeout(resolve, 400))
      let response: Response
      try {
        response = await fetch(`${apiUrl.replace(/\/+$/, '')}/job/${snapshot.job_id}`, {
          headers: authHeaders(token),
        })
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        setJob({ ...snapshot, status: 'failed', error: message, status_text: message })
        throw new Error(message)
      }
      const next = await response.json().catch(() => ({}))
      if (!response.ok) {
        const message = next.error || `Job request failed (${response.status})`
        setJob({ ...snapshot, status: 'failed', error: message, status_text: message })
        throw new Error(message)
      }
      snapshot = next as JobSnapshot
      setJob(snapshot)
    }
    if (snapshot.status === 'failed') {
      throw new Error(snapshot.error || snapshot.result?.title || 'Pipeline failed')
    }
    if (snapshot.result) {
      setTable(resultTable(snapshot.result))
    }
    return snapshot
  }

  const selectedIndices = Array.from(selectedRows).sort((a, b) => a - b)
  const selectedActions = selectedIndices.map((rowIndex) => table?.actions[rowIndex - 1])
  const anyNeedsDestination = selectedActions.some((item) => Boolean(item?.needs_destination))
  const pipeTagsAllowed = Boolean(plugins.find((item) => item.name === pipePlugin)?.supports_tags)

  async function runPipe() {
    if (!selectedIndices.length) return
    setBusy('run')
    setError('')
    try {
      const tags = pipeTagsAllowed
        ? pipeTags.split(/[\n,]/).map((value) => value.trim()).filter(Boolean)
        : []
      const start = await postApi(apiUrl, '/pipe', {
        indices: selectedIndices,
        action: 'add',
        plugin: pipePlugin,
        instance: pipeInstance,
        tags,
      }, token)
      await awaitJob(start as JobSnapshot)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  function renderCellValue(value: string) {
    const text = String(value ?? '')
    if (isLocalPath(text)) {
      return (
        <Link href={fileViewUrl(apiUrl, token, text)} target="_blank" rel="noreferrer" sx={{ wordBreak: 'break-all' }}>
          {text}
        </Link>
      )
    }
    if (/^https?:\/\//i.test(text)) {
      return (
        <Link href={text} target="_blank" rel="noreferrer" sx={{ wordBreak: 'break-all' }}>
          {text}
        </Link>
      )
    }
    return text
  }

  async function navigateHistory(direction: 'previous' | 'next') {
    setBusy('history')
    setError('')
    try {
      const data = await postApi(apiUrl, '/history', { direction }, token)
      if (!data.found) {
        setError(direction === 'previous' ? 'No previous result table.' : 'No forward history available.')
        return
      }
      setTable(resultTable(data))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  async function selectRow(index: number) {
    setBusy('run')
    setError('')
    try {
      const data = await postApi(apiUrl, '/select', { index }, token)
      if (data.job_id) {
        await awaitJob(data as JobSnapshot)
        return
      }
      setTable(resultTable(data))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  const builderInfo = commands.find((item) => item.name === builderName) || null
  const builderArgs = (builderInfo?.args || []).filter((arg) => !arg.query_only)

  function selectBuilderCommand(name: string) {
    setBuilderName(name)
    setBuilderValues({})
    setBuilderFlags({})
    setBuilderExtra('')
  }

  function builtFromBuilder() {
    if (!builderInfo) return ''
    const quoted = (value: string) => `"${value.replace(/"/g, '')}"`
    const parts: string[] = [builderInfo.name]
    for (const arg of builderArgs) {
      const tokenName = `-${String(arg.name).replace(/^-+/, '')}`
      if (String(arg.type).toLowerCase() === 'flag') {
        if (builderFlags[arg.name]) parts.push(tokenName)
        continue
      }
      const value = String(builderValues[arg.name] || '').trim()
      if (value) parts.push(tokenName, quoted(value))
    }
    if (builderExtra.trim()) parts.push(builderExtra.trim())
    const body = parts.join(' ')
    const selection = builderSelection.trim()
    if (!selection) return body
    return selection.endsWith('|') ? `${selection} ${body}` : `${selection} | ${body}`
  }

  async function runBuilt() {
    const built = builtFromBuilder()
    if (!built) return
    setCommand(built)
    setBusy('run')
    setError('')
    try {
      const start = await postApi(apiUrl, '/run', { command: built }, token)
      await awaitJob(start as JobSnapshot)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  async function runCommand() {
    setBusy('run')
    setError('')
    try {
      const start = await postApi(apiUrl, '/run', { command: command || builtCommand() }, token)
      await awaitJob(start as JobSnapshot)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  const probeRows = probe ? [
    ['Title', probe.title],
    ['Extractor', probe.extractor],
    ['Uploader', probe.uploader],
    ['Duration', formatDuration(Number(probe.duration) || 0)],
    ['Playlist', probe.playlist ? `${probe.entries} entries` : 'no'],
    ['URL', probe.url],
  ] : []
  const probeInstances = instancesFor(probePlugin)
  const probeTagsAllowed = Boolean(plugins.find((item) => item.name === probePlugin)?.supports_tags)
  const selectedProbeFormat = probe?.formats?.find((row) => row.id === probeFormat) || null
  const probeFormats = probe?.formats || []
  const filteredProbeFormats = probeFilter === 'all'
    ? probeFormats
    : probeFormats.filter((row) => row.kind === probeFilter)
  const videoFormats = probeFormats.filter((row) => row.kind === 'video' || row.kind === 'muxed')
  const audioFormats = probeFormats.filter((row) => row.kind === 'audio')
  const bestVideoFormat = [...videoFormats].sort((a, b) => ((b.height || 0) - (a.height || 0)) || ((b.size || 0) - (a.size || 0)))[0] || null
  const bestAudioFormat = [...audioFormats].sort((a, b) => ((b.size || 0) - (a.size || 0)) || ((b.abr || 0) - (a.abr || 0)))[0] || null
  const kindLabel = (kind?: string) => (
    kind === 'audio' ? 'Audio only'
      : kind === 'muxed' ? 'Video + audio'
      : kind === 'video' ? 'Video + best audio'
      : 'Format'
  )
  const urlIntent = detectUrlKind(action === 'search' ? query : url)

  const tagEditable = Boolean(table?.details?.capabilities?.tags)
  const hasDetails = Boolean(table?.details?.fields?.length || table?.details?.namespace_tags?.length || table?.details?.freeform_tags?.length)
  const hasTable = Boolean(table?.columns?.length && !table?.details?.fields?.length)
  const pipeInstances = instancesFor(pipePlugin)
  const storePlugins = plugins.filter((item) => (
    item.name === 'hydrusnetwork'
    || item.name === 'local'
    || (item.cmdlets || []).includes('add-file')
  ))
  const selectableTable = Boolean(table?.actions?.some((action) => action.view !== 'item'))
  const showDestinationPanel = selectableTable && selectedIndices.length > 0
  const allRowsSelected = Boolean(table?.rows?.length && table.rows.every((_, index) => selectedRows.has(index + 1)))
  const someRowsSelected = selectedIndices.length > 0

  return (
    <Box sx={{ minHeight: '100dvh', pb: 6 }}>
      <AppBar
        position="sticky"
        elevation={0}
        sx={{
          bgcolor: 'rgba(15,17,19,0.82)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
        }}
      >
        <Toolbar sx={{ maxWidth: 1200, width: '100%', mx: 'auto', px: { xs: 2, md: 3 } }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flex: 1 }}>
            <Box sx={{
              width: 34,
              height: 34,
              borderRadius: 1.5,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: 16,
              color: '#06131f',
              background: 'linear-gradient(135deg,#74c0fc,#4f9cf9)',
            }}>M</Box>
            <Box>
              <Typography variant="h6" sx={{ lineHeight: 1.1, fontWeight: 700 }}>Medeia</Typography>
              <Typography variant="caption" color="text.secondary">API console</Typography>
            </Box>
          </Box>
          <Tooltip title={online ? 'Connected — open settings' : 'Not connected — open settings'}>
            <Chip
              icon={online ? <WifiIcon /> : <WifiOffIcon />}
              label={online ? `Connected${authRequired ? ' · auth' : ''}` : 'Offline'}
              color={online ? 'success' : 'default'}
              variant="outlined"
              size="small"
              onClick={() => setSettingsOpen(true)}
              sx={{ mr: 1 }}
            />
          </Tooltip>
          <Tooltip title="Plugin settings">
            <span>
              <IconButton onClick={() => setPluginsOpen(true)} color="inherit" disabled={!online}>
                <ExtensionIcon />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Connection settings">
            <IconButton onClick={() => setSettingsOpen(true)} color="inherit">
              <SettingsIcon />
            </IconButton>
          </Tooltip>
        </Toolbar>
      </AppBar>

      <Container maxWidth="lg" sx={{ pt: { xs: 2, md: 3 } }}>
        {error ? <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert> : null}

        <Card sx={{ mb: 2 }}>
          <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 2 }}>
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Workbench</Typography>
                <Typography variant="body2" color="text.secondary">
                  Search plugins or send a URL through Medeia.
                </Typography>
              </Box>
              <ToggleButtonGroup
                exclusive
                size="small"
                value={action}
                onChange={(_, value) => { if (value) setAction(value) }}
                sx={{ flexWrap: 'wrap' }}
              >
                {actionChoices.map((item) => (
                  <ToggleButton key={item.id} value={item.id} sx={{ gap: 0.75, px: 1.5 }}>
                    {actionIcon(item.id)}
                    {item.label}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Stack>

            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ alignItems: { md: 'flex-start' } }}>
              {action === 'search' ? (
                <TextField
                  size="small"
                  label="Query"
                  placeholder="Search terms…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => { if (event.key === 'Enter' && composedSearchQuery()) void runCommand() }}
                  fullWidth
                  autoFocus
                />
              ) : (
                <TextField
                  size="small"
                  label="URL"
                  placeholder="https://…"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  onKeyDown={(event) => { if (event.key === 'Enter' && url.trim()) void runCommand() }}
                  fullWidth
                />
              )}
              {action !== 'download' ? (
                <>
                  <TextField select size="small" label="Plugin" value={plugin} onChange={(event) => handlePluginChange(event.target.value)} sx={{ minWidth: { md: 190 } }}>
                    <MenuItem value="">Any</MenuItem>
                    {plugins.map((item) => <MenuItem key={item.name} value={item.name}>{item.name}</MenuItem>)}
                  </TextField>
                  {instanceChoices.length ? (
                    <TextField select size="small" label="Instance" value={instance} onChange={(event) => setInstance(event.target.value)} sx={{ minWidth: { md: 160 } }}>
                      {instanceChoices.map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
                    </TextField>
                  ) : null}
                </>
              ) : null}
            </Stack>

            {action === 'search' && /^https?:\/\//i.test(query.trim()) ? (
              <Alert
                severity="info"
                sx={{ mt: 1.5, py: 0.5 }}
                action={(
                  <Stack direction="row" spacing={1}>
                    <Button size="small" onClick={() => { const value = query.trim(); setAction('download'); setQuery(''); setUrl(value); void runProbe(value) }}>
                      Probe
                    </Button>
                    <Button size="small" onClick={() => { const value = query.trim(); setAction('download'); setQuery(''); setUrl(value) }}>
                      Download
                    </Button>
                  </Stack>
                )}
              >
                URL detected — probe it for formats, or switch to Download.
              </Alert>
            ) : urlIntent ? (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                {urlIntent}
              </Typography>
            ) : null}

            {action === 'search' && specialFields.length ? (
              <Paper variant="outlined" sx={{ mt: 1.5, p: 1.5 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                  Special fields for {selectedPlugin?.name}
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: '1fr 1fr 1fr' }, gap: 1.5 }}>
                  {specialFields.map((field) => {
                    const value = querySpecials[field.key] || ''
                    const label = field.key.charAt(0).toUpperCase() + field.key.slice(1)
                    if (field.choices?.length) {
                      return (
                        <TextField
                          key={field.key}
                          select
                          size="small"
                          label={label}
                          value={value}
                          onChange={(event) => setQuerySpecials((prev) => ({ ...prev, [field.key]: event.target.value }))}
                        >
                          <MenuItem value="">(any)</MenuItem>
                          {field.choices.map((choice) => <MenuItem key={choice} value={choice}>{choice}</MenuItem>)}
                        </TextField>
                      )
                    }
                    return (
                      <TextField
                        key={field.key}
                        size="small"
                        label={label}
                        placeholder={`${field.key}:…`}
                        value={value}
                        onChange={(event) => setQuerySpecials((prev) => ({ ...prev, [field.key]: event.target.value }))}
                      />
                    )
                  })}
                </Box>
              </Paper>
            ) : null}

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 2, alignItems: 'center' }}>
              <Button
                variant="contained"
                startIcon={<PlayArrowIcon />}
                onClick={() => void runCommand()}
                disabled={!online || busy === 'run' || (action === 'search' ? !composedSearchQuery() : !url.trim() && !command.trim())}
              >
                {busy === 'run' ? 'Running…' : action === 'search' ? 'Search' : action === 'download' ? 'Download' : 'Add to store'}
              </Button>
              {action !== 'search' ? (
                <Button
                  variant="outlined"
                  onClick={() => void runProbe()}
                  disabled={!online || !url.trim() || busy === 'probe'}
                >
                  {busy === 'probe' ? 'Probing…' : 'Probe'}
                </Button>
              ) : null}
              <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace', wordBreak: 'break-all' }}>
                {command || builtCommand()}
              </Typography>
            </Stack>
          </CardContent>
        </Card>

        {job ? <JobProgressPanel key={job.job_id} job={job} /> : null}

        {probe ? (
          <Card sx={{ mb: 2 }}>
            <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Probe result</Typography>
                <Button size="small" onClick={() => setProbe(null)}>Clear</Button>
              </Stack>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '140px 1fr' }, rowGap: 1, columnGap: 2, mb: probe.warning || probe.formats?.length ? 2 : 0 }}>
                {probeRows.map(([label, value]) => (
                  <React.Fragment key={label}>
                    <Typography variant="body2" color="text.secondary">{label}</Typography>
                    <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>{value || '—'}</Typography>
                  </React.Fragment>
                ))}
              </Box>
              {probe.warning ? <Alert severity="warning" sx={{ mb: 2 }}>{probe.warning}</Alert> : null}
              {probe.formats?.length ? (
                <>
                  <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ mb: 1.5, alignItems: { md: 'center' }, justifyContent: 'space-between' }}>
                    <ToggleButtonGroup
                      exclusive
                      size="small"
                      value={probeFilter}
                      onChange={(_, value) => { if (value) setProbeFilter(value) }}
                    >
                      <ToggleButton value="all">All</ToggleButton>
                      <ToggleButton value="video">Video</ToggleButton>
                      <ToggleButton value="muxed">Video + audio</ToggleButton>
                      <ToggleButton value="audio">Audio only</ToggleButton>
                    </ToggleButtonGroup>
                    <Stack direction="row" spacing={1}>
                      <Button
                        size="small"
                        variant="outlined"
                        disabled={!bestVideoFormat}
                        onClick={() => { if (bestVideoFormat) setProbeFormat(bestVideoFormat.id) }}
                      >
                        Best video
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        disabled={!bestAudioFormat}
                        onClick={() => { if (bestAudioFormat) setProbeFormat(bestAudioFormat.id) }}
                      >
                        Best audio
                      </Button>
                    </Stack>
                  </Stack>
                  <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 360 }}>
                    <Table size="small" stickyHeader>
                      <TableHead>
                        <TableRow>
                          <TableCell padding="checkbox" />
                          <TableCell>Format</TableCell>
                          <TableCell>Type</TableCell>
                          <TableCell>Ext</TableCell>
                          <TableCell>Resolution</TableCell>
                          <TableCell>Size</TableCell>
                          <TableCell>Video</TableCell>
                          <TableCell>Audio</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {filteredProbeFormats.map((row) => {
                          const selected = probeFormat === row.id
                          return (
                            <TableRow
                              key={row.id}
                              hover
                              selected={selected}
                              onClick={() => setProbeFormat(row.id)}
                              sx={{
                                cursor: 'pointer',
                                '&.Mui-selected': { bgcolor: 'rgba(79,156,249,0.16)' },
                                '&.Mui-selected:hover': { bgcolor: 'rgba(79,156,249,0.22)' },
                              }}
                            >
                              <TableCell padding="checkbox" onClick={(event) => event.stopPropagation()}>
                                <Radio
                                  size="small"
                                  checked={selected}
                                  onChange={() => setProbeFormat(row.id)}
                                />
                              </TableCell>
                              <TableCell>{row.id}</TableCell>
                              <TableCell>{kindLabel(row.kind)}</TableCell>
                              <TableCell>{row.ext}</TableCell>
                              <TableCell>{row.resolution}</TableCell>
                              <TableCell>{formatBytes(Number(row.size) || 0)}</TableCell>
                              <TableCell>{row.vcodec}</TableCell>
                              <TableCell>{row.acodec}</TableCell>
                            </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>
                  </TableContainer>
                  {!filteredProbeFormats.length ? (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                      No formats match this filter.
                    </Typography>
                  ) : null}
                  <Paper variant="outlined" sx={{ mt: 2, p: 2 }}>
                    <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Download selected format</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                      {selectedProbeFormat
                        ? `Selected format ${selectedProbeFormat.id} — ${kindLabel(selectedProbeFormat.kind)} (${selectedProbeFormat.ext || 'file'}${selectedProbeFormat.resolution ? `, ${selectedProbeFormat.resolution}` : ''})`
                        : 'Select a format row above, then choose where to store it.'}
                    </Typography>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                      <TextField select size="small" label="Plugin" value={probePlugin} onChange={(event) => handleProbePluginChange(event.target.value)} sx={{ minWidth: 200 }}>
                        <MenuItem value="">Choose plugin…</MenuItem>
                        {storePlugins.map((item) => <MenuItem key={item.name} value={item.name}>{item.name}</MenuItem>)}
                      </TextField>
                      {probeInstances.length ? (
                        <TextField select size="small" label="Instance" value={probeInstance} onChange={(event) => setProbeInstance(event.target.value)} sx={{ minWidth: 180 }}>
                          <MenuItem value="">Choose instance…</MenuItem>
                          {probeInstances.map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
                        </TextField>
                      ) : null}
                      <Button
                        variant="contained"
                        disabled={!online || busy === 'run' || !probeFormat || !probePlugin || (probeInstances.length > 0 && !probeInstance.trim())}
                        onClick={() => void runProbeDownload()}
                      >
                        {busy === 'run' ? 'Running…' : 'Download'}
                      </Button>
                    </Stack>
                    {probeTagsAllowed ? (
                      <TextField
                        size="small"
                        label="Tags (optional)"
                        placeholder="type:video, tag…"
                        value={probeTags}
                        onChange={(event) => setProbeTags(event.target.value)}
                        helperText="Comma-separated tags applied after adding."
                        fullWidth
                        sx={{ mt: 1.5 }}
                      />
                    ) : null}
                  </Paper>
                </>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        <Card sx={{ mb: 2 }}>
          <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center', mb: table || job ? 1.5 : 0 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                {table?.title || 'Results'}
              </Typography>
              <Stack direction="row" spacing={0.5}>
                <Tooltip title="Previous result">
                  <span><IconButton size="small" onClick={() => void navigateHistory('previous')} disabled={!online || busy === 'history'}><ChevronLeftIcon /></IconButton></span>
                </Tooltip>
                <Tooltip title="Next result">
                  <span><IconButton size="small" onClick={() => void navigateHistory('next')} disabled={!online || busy === 'history'}><ChevronRightIcon /></IconButton></span>
                </Tooltip>
              </Stack>
            </Stack>

            {!table && !job ? (
              <Box sx={{ py: 5, textAlign: 'center' }}>
                <Typography variant="body1" sx={{ mb: 0.5 }}>Ready when you are</Typography>
                <Typography variant="body2" color="text.secondary">
                  {online ? 'Search a plugin or paste a URL to probe and download.' : 'Open settings to connect to the Medeia API.'}
                </Typography>
              </Box>
            ) : null}

            {table?.message ? <Alert severity="info" sx={{ mb: 2 }}>{table.message}</Alert> : null}

            {hasDetails && table?.details ? (
              <Paper variant="outlined" sx={{ p: 2, mb: hasTable ? 2 : 0 }}>
                <Typography variant="subtitle2" sx={{ mb: 1.5, fontWeight: 700 }}>
                  {table.details.title || 'Item Details'}
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '150px 1fr' }, rowGap: 1, columnGap: 2 }}>
                  {table.details.fields.map((field) => (
                    <React.Fragment key={field.label}>
                      <Typography variant="body2" color="text.secondary">{field.label}</Typography>
                      <Box sx={{ minWidth: 0 }}>
                        {field.links?.length ? field.links.map((link) => (
                          <Link key={link.href} href={link.href} target="_blank" rel="noreferrer" sx={{ display: 'block', wordBreak: 'break-all' }}>{link.label}</Link>
                        )                        ) : field.href ? (
                          <Link href={field.href} target="_blank" rel="noreferrer" sx={{ wordBreak: 'break-all' }}>{field.value}</Link>
                        ) : isLocalPath(field.value) ? (
                          <Link href={fileViewUrl(apiUrl, token, field.value)} target="_blank" rel="noreferrer" sx={{ wordBreak: 'break-all' }}>{field.value}</Link>
                        ) : /^https?:\/\//i.test(field.value) ? (
                          <Link href={field.value} target="_blank" rel="noreferrer" sx={{ wordBreak: 'break-all' }}>{field.value}</Link>
                        ) : (
                          <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>{field.value}</Typography>
                        )}
                      </Box>
                    </React.Fragment>
                  ))}
                </Box>

                {table.details.tag_groups?.length || table.details.tags?.length ? <Divider sx={{ my: 2 }} /> : null}
                {table.details.tag_groups?.map((group) => (
                  <Stack key={group.namespace} direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mb: 1.25, alignItems: 'center' }}>
                    <Typography variant="caption" sx={{ minWidth: 92, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.4 }}>
                      {group.namespace}
                    </Typography>
                    {group.values.map((value) => {
                      const full = `${group.namespace}:${value}`
                      return (
                        <Chip
                          key={full}
                          size="small"
                          label={value}
                          onClick={tagEditable ? () => { setEditingTag(full); setTagDraft(full) } : undefined}
                          onDelete={tagEditable ? () => void editTags('delete', [full]) : undefined}
                        />
                      )
                    })}
                  </Stack>
                ))}
                {table.details.tags?.length ? (
                  <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mb: 1 }}>
                    {table.details.tags.map((tag) => (
                      <Chip
                        key={tag}
                        size="small"
                        variant="outlined"
                        label={tag}
                        onClick={tagEditable ? () => { setEditingTag(tag); setTagDraft(tag) } : undefined}
                        onDelete={tagEditable ? () => void editTags('delete', [tag]) : undefined}
                      />
                    ))}
                  </Stack>
                ) : null}

                {tagEditable ? (
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 2 }}>
                    <TextField
                      size="small"
                      label={editingTag ? `Replace ${editingTag}` : 'Add tag'}
                      placeholder="namespace:value"
                      value={tagDraft}
                      onChange={(event) => setTagDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && tagDraft.trim()) {
                          void editTags(editingTag ? 'replace' : 'add', [tagDraft], editingTag)
                        }
                      }}
                      fullWidth
                    />
                    <Button
                      variant="contained"
                      disabled={!tagDraft.trim() || busy === 'tags'}
                      onClick={() => void editTags(editingTag ? 'replace' : 'add', [tagDraft], editingTag)}
                    >
                      {editingTag ? 'Replace' : 'Add'}
                    </Button>
                    {editingTag ? <Button onClick={() => { setEditingTag(''); setTagDraft('') }}>Cancel</Button> : null}
                  </Stack>
                ) : null}
              </Paper>
            ) : null}

            {showDestinationPanel ? (
              <Paper variant="outlined" sx={{ mb: 1.5, p: 2, borderColor: 'primary.main' }}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1 }}>
                  <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ alignItems: 'center' }}>
                    <Typography variant="subtitle2">
                      {anyNeedsDestination
                        ? `Download ${selectedIndices.length} selected row${selectedIndices.length === 1 ? '' : 's'} to`
                        : `Add ${selectedIndices.length} selected row${selectedIndices.length === 1 ? '' : 's'} to store`}
                    </Typography>
                    {selectedIndices.map((rowIndex) => (
                      <Chip
                        key={rowIndex}
                        size="small"
                        color="primary"
                        label={`@${rowIndex}`}
                        onDelete={() => toggleRow(rowIndex)}
                      />
                    ))}
                  </Stack>
                  <Button size="small" onClick={clearSelection}>Clear selection</Button>
                </Stack>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                  {anyNeedsDestination
                    ? 'Choose where the downloaded files should go. The provider download is added to that destination.'
                    : 'Choose a store plugin and instance.'}
                </Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                  <TextField select size="small" label="Plugin" value={pipePlugin} onChange={(event) => handlePipePluginChange(event.target.value)} sx={{ minWidth: 200 }}>
                    <MenuItem value="">Choose plugin…</MenuItem>
                    {storePlugins.map((item) => <MenuItem key={item.name} value={item.name}>{item.name}</MenuItem>)}
                  </TextField>
                  {pipeInstances.length ? (
                    <TextField select size="small" label="Instance" value={pipeInstance} onChange={(event) => setPipeInstance(event.target.value)} sx={{ minWidth: 180 }}>
                      <MenuItem value="">Choose instance…</MenuItem>
                      {pipeInstances.map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
                    </TextField>
                  ) : null}
                  <Button
                    variant="contained"
                    disabled={busy === 'run' || !pipePlugin || (pipeInstances.length > 0 && !pipeInstance.trim())}
                    onClick={() => void runPipe()}
                  >
                    {busy === 'run' ? 'Running…' : anyNeedsDestination ? 'Download' : 'Add'}
                  </Button>
                </Stack>
                {pipeTagsAllowed ? (
                  <TextField
                    size="small"
                    label="Tags (optional)"
                    placeholder="type:book, author:…"
                    value={pipeTags}
                    onChange={(event) => setPipeTags(event.target.value)}
                    helperText="Comma-separated tags applied to each selected item after adding."
                    fullWidth
                    sx={{ mt: 1.5 }}
                  />
                ) : null}
              </Paper>
            ) : null}

            {hasTable && table ? (
              <TableContainer component={Paper} variant="outlined">
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      {selectableTable ? (
                        <TableCell padding="checkbox">
                          <Checkbox
                            size="small"
                            checked={allRowsSelected}
                            indeterminate={someRowsSelected && !allRowsSelected}
                            onChange={() => {
                              if (allRowsSelected) clearSelection()
                              else setSelectedRows(new Set(table.rows.map((_, rowIndex) => rowIndex + 1)))
                            }}
                          />
                        </TableCell>
                      ) : null}
                      {table.columns.map((column) => <TableCell key={column}>{column}</TableCell>)}
                      <TableCell align="right" />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {table.rows.map((row, index) => {
                      const rowIndex = index + 1
                      const action = table.actions[index]
                      const selected = selectedRows.has(rowIndex)
                      return (
                        <TableRow
                          key={index}
                          hover
                          selected={selected}
                          onClick={selectableTable ? () => toggleRow(rowIndex) : undefined}
                          sx={{
                            cursor: selectableTable ? 'pointer' : 'default',
                            '&.Mui-selected': { bgcolor: 'rgba(79,156,249,0.16)' },
                            '&.Mui-selected:hover': { bgcolor: 'rgba(79,156,249,0.22)' },
                          }}
                        >
                          {selectableTable ? (
                            <TableCell padding="checkbox" onClick={(event) => event.stopPropagation()}>
                              <Checkbox
                                size="small"
                                checked={selected}
                                onChange={() => toggleRow(rowIndex)}
                              />
                            </TableCell>
                          ) : null}
                          {row.map((cell, cellIndex) => (
                            <TableCell key={cellIndex} sx={{ verticalAlign: 'top', maxWidth: 320, wordBreak: 'break-word' }}>{renderCellValue(cell)}</TableCell>
                          ))}
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }} onClick={(event) => event.stopPropagation()}>
                            <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end', alignItems: 'center' }}>
                              <Button
                                size="small"
                                variant={action?.pipe || action?.needs_destination ? (selected ? 'contained' : 'outlined') : 'outlined'}
                                disabled={busy === 'run'}
                                onClick={(event) => {
                                  event.stopPropagation()
                                  if (action?.view === 'item') {
                                    void selectRow(rowIndex)
                                  } else if (action?.pipe || action?.needs_destination) {
                                    toggleRow(rowIndex)
                                  } else {
                                    void selectRow(rowIndex)
                                  }
                                }}
                              >
                                {action?.label || 'Open'}
                              </Button>
                              {action?.view !== 'item' && !action?.pipe && !action?.needs_destination ? (
                                <Tooltip title="Add to store…">
                                  <span>
                                    <IconButton
                                      size="small"
                                      disabled={busy === 'run'}
                                      onClick={(event) => {
                                        event.stopPropagation()
                                        toggleRow(rowIndex)
                                      }}
                                    >
                                      <AddCircleOutlineIcon fontSize="small" />
                                    </IconButton>
                                  </span>
                                </Tooltip>
                              ) : null}
                            </Stack>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : null}

            {hasTable && table && !table.rows.length ? (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>No rows returned.</Typography>
            ) : null}
          </CardContent>
        </Card>

        <Accordion disableGutters sx={{ mb: 1.5, '&:before': { display: 'none' } }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <TuneIcon fontSize="small" />
              <Typography variant="subtitle2">Command builder</Typography>
              <Typography variant="caption" color="text.secondary">Every CLI cmdlet and option</Typography>
            </Stack>
          </AccordionSummary>
          <AccordionDetails>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
              <TextField select size="small" label="Command" value={builderName} onChange={(event) => selectBuilderCommand(event.target.value)} sx={{ minWidth: 280 }}>
                <MenuItem value="">Choose a command…</MenuItem>
                {commands.map((item) => (
                  <MenuItem key={item.name} value={item.name}>
                    {item.name}{item.summary ? ` — ${item.summary}` : ''}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                size="small"
                label="Pipe selection (optional)"
                placeholder="@1 |"
                value={builderSelection}
                onChange={(event) => setBuilderSelection(event.target.value)}
                sx={{ minWidth: 180 }}
              />
            </Stack>
            {builderInfo ? (
              <>
                <Typography variant="body2" sx={{ mt: 1.5 }}>{builderInfo.summary}</Typography>
                {builderInfo.usage ? (
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontFamily: 'monospace', wordBreak: 'break-all' }}>
                    {builderInfo.usage}
                  </Typography>
                ) : null}
                {builderArgs.length ? (
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5, mt: 1.5 }}>
                    {builderArgs.map((arg) => {
                      const key = arg.name
                      const label = `${String(key).replace(/^-+/, '')}${arg.required ? ' *' : ''}${arg.variadic ? ' (list)' : ''}`
                      if (String(arg.type).toLowerCase() === 'flag') {
                        return (
                          <FormControlLabel
                            key={key}
                            control={
                              <Checkbox
                                size="small"
                                checked={Boolean(builderFlags[key])}
                                onChange={(event) => setBuilderFlags((prev) => ({ ...prev, [key]: event.target.checked }))}
                              />
                            }
                            label={label}
                          />
                        )
                      }
                      if (arg.choices?.length) {
                        return (
                          <TextField
                            key={key}
                            select
                            size="small"
                            label={label}
                            value={builderValues[key] || ''}
                            onChange={(event) => setBuilderValues((prev) => ({ ...prev, [key]: event.target.value }))}
                            helperText={arg.description}
                          >
                            <MenuItem value="">(none)</MenuItem>
                            {arg.choices.map((choice) => <MenuItem key={choice} value={choice}>{choice}</MenuItem>)}
                          </TextField>
                        )
                      }
                      return (
                        <TextField
                          key={key}
                          size="small"
                          label={label}
                          value={builderValues[key] || ''}
                          onChange={(event) => setBuilderValues((prev) => ({ ...prev, [key]: event.target.value }))}
                          helperText={arg.description}
                          multiline={key === 'query'}
                          minRows={key === 'query' ? 2 : undefined}
                        />
                      )
                    })}
                  </Box>
                ) : null}
                <TextField
                  size="small"
                  label="Extra arguments"
                  placeholder="quoted positional values or flags"
                  value={builderExtra}
                  onChange={(event) => setBuilderExtra(event.target.value)}
                  sx={{ mt: 1.5 }}
                  fullWidth
                  helperText="Appended verbatim, e.g. a tag list or leaf command value."
                />
                {builderInfo.examples?.length ? (
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, wordBreak: 'break-all' }}>
                    Examples: {builderInfo.examples.slice(0, 3).join('   •   ')}
                  </Typography>
                ) : null}
                <Box component="pre" sx={{ mt: 1.5, mb: 0, p: 1.5, borderRadius: 1, bgcolor: 'action.hover', fontSize: 12, overflow: 'auto', whiteSpace: 'pre-wrap' }}>
                  {builtFromBuilder()}
                </Box>
                <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
                  <Button variant="outlined" onClick={() => setCommand(builtFromBuilder())} disabled={!builtFromBuilder()}>Use command</Button>
                  <Button variant="contained" onClick={() => void runBuilt()} disabled={!online || !builtFromBuilder() || busy === 'run'}>Run</Button>
                </Stack>
              </>
            ) : null}
          </AccordionDetails>
        </Accordion>

        <Accordion disableGutters sx={{ '&:before': { display: 'none' } }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <TerminalIcon fontSize="small" />
              <Typography variant="subtitle2">Pipeline console</Typography>
              <Typography variant="caption" color="text.secondary">Edit or paste a full CLI pipeline</Typography>
            </Stack>
          </AccordionSummary>
          <AccordionDetails>
            <TextField
              label="CLI pipeline"
              value={command || builtCommand()}
              onChange={(event) => setCommand(event.target.value)}
              fullWidth
              multiline
              minRows={2}
              sx={{ mb: 1.5, '& .MuiInputBase-input': { fontFamily: 'monospace', fontSize: 13 } }}
            />
            <Button variant="contained" onClick={() => void runCommand()} disabled={!online || !(command || builtCommand()) || busy === 'run'}>
              {busy === 'run' ? 'Running…' : 'Run pipeline'}
            </Button>
          </AccordionDetails>
        </Accordion>
      </Container>

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        apiUrl={apiUrl}
        token={token}
        online={online}
        authRequired={authRequired}
        pluginCount={plugins.length}
        versions={versions}
        onConnect={connectToApi}
        onUpdateToken={updateServerToken}
        onStop={stopApi}
      />
      <PluginsDialog
        open={pluginsOpen}
        onClose={() => setPluginsOpen(false)}
        apiUrl={apiUrl}
        token={token}
        online={online}
        onSaved={() => { void refresh().catch(() => {}) }}
        onTokenChanged={applyTokenFromPluginSettings}
      />
    </Box>
  )
}
