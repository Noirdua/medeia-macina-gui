import React, { useEffect, useRef, useState } from 'react'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  AppBar,
  Badge,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  CircularProgress,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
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
  ExpandMore as ExpandMoreIcon,
  ListAlt as ListAltIcon,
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
import JobsDialog from '../components/JobsDialog'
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
  TagTemplatePreviewItem,
  UploadStageResult,
} from '../types'

const FALLBACK_ACTIONS: ActionInfo[] = [
  { id: 'search', flag: '-search', label: 'Search', needs: ['query'] },
  { id: 'probe', flag: '-probe', label: 'Probe', needs: ['url'] },
  { id: 'add', flag: '-add', label: 'Upload', needs: ['path', 'plugin'] },
]

const ADVANCED_TAG_EXAMPLES = [
  "slug:replace($(title), ' ', _)",
  "code:padding(2, $(episode))",
  'short:left($(title), 20)',
  "channel:regex($(channel), '^kabbalah ', '')",
  'track:$(#)',
  'name:trim($(title))',
]

function actionIcon(id: string) {
  if (id === 'probe') return <TuneIcon fontSize="small" />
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
  const [probeFilter, setProbeFilter] = useState<string>('all')
  const [probePlugin, setProbePlugin] = useState('hydrusnetwork')
  const [probeInstance, setProbeInstance] = useState('rpi')
  const [probeTags, setProbeTags] = useState('')
  const [probeOptions, setProbeOptions] = useState<Record<string, string>>({})
  const [uploadPath, setUploadPath] = useState('')
  const [pickingPath, setPickingPath] = useState(false)
  const [uploadStage, setUploadStage] = useState<UploadStageResult | null>(null)
  const [stagedSelected, setStagedSelected] = useState<Set<number>>(new Set())
  const [stagingUpload, setStagingUpload] = useState(false)
  const [uploadingSelected, setUploadingSelected] = useState(false)
  const [uploadTags, setUploadTags] = useState('')
  const [submissionNotice, setSubmissionNotice] = useState('')
  const [command, setCommand] = useState('')
  const [table, setTable] = useState<ResultTable | null>(null)
  const [tagDraft, setTagDraft] = useState('')
  const [editingTag, setEditingTag] = useState('')
  const [titleEditing, setTitleEditing] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')
  const [bulkTagDraft, setBulkTagDraft] = useState('')
  const [bulkTagMode, setBulkTagMode] = useState<'add' | 'delete'>('add')
  const [bulkActionMode, setBulkActionMode] = useState<'tags' | 'urls' | 'advanced'>('tags')
  const [bulkUrlAction, setBulkUrlAction] = useState<'add' | 'delete'>('add')
  const [bulkUrlDraft, setBulkUrlDraft] = useState('')
  const [advancedAction, setAdvancedAction] = useState<'add' | 'delete'>('add')
  const [advancedTemplates, setAdvancedTemplates] = useState('')
  const [advancedPreview, setAdvancedPreview] = useState<{ action?: string; items?: TagTemplatePreviewItem[] } | null>(null)
  const [advancedLoading, setAdvancedLoading] = useState(false)
  const [advancedApplying, setAdvancedApplying] = useState(false)
  const [urlEditing, setUrlEditing] = useState(false)
  const [urlDraft, setUrlDraft] = useState('')
  const [editingUrl, setEditingUrl] = useState('')
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deleteTargetPath, setDeleteTargetPath] = useState('')
  const [deleteKind, setDeleteKind] = useState<'file' | 'hydrus' | 'hydrus-bulk'>('file')
  const [deleteHydrusHash, setDeleteHydrusHash] = useState('')
  const [deleteHydrusInstance, setDeleteHydrusInstance] = useState('')
  const [deleteHydrusPlugin, setDeleteHydrusPlugin] = useState('hydrusnetwork')
  const [deleteBulkIndices, setDeleteBulkIndices] = useState<number[]>([])
  const [deletingFile, setDeletingFile] = useState(false)
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set())
  const [pipePlugin, setPipePlugin] = useState('hydrusnetwork')
  const [pipeInstance, setPipeInstance] = useState('rpi')
  const [pipeTags, setPipeTags] = useState('')
  const [job, setJob] = useState<JobSnapshot | null>(null)
  const [jobs, setJobs] = useState<JobSnapshot[]>([])
  const [jobsOpen, setJobsOpen] = useState(false)
  const [selectedJobId, setSelectedJobId] = useState('')
  const [jobDetail, setJobDetail] = useState<JobSnapshot | null>(null)
  const latestJobIdRef = useRef('')
  const lastHandledJobRef = useRef('')
  const selectedJobIdRef = useRef('')
  const jobsOpenRef = useRef(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [page, setPage] = useState<'workbench' | 'console'>('workbench')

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
    setTitleEditing(false)
    setTitleDraft('')
    setUrlEditing(false)
    setUrlDraft('')
    setEditingUrl('')
  }, [table?.details?.target?.hash, table?.details?.target?.instance])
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
    setJobs([])
    setJobDetail(null)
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
    const selectedFormat = probe.formats?.find((row) => row.id === probeFormat)
    const targetInstances = instancesFor(probePlugin)
    const tagsAllowed = Boolean(plugins.find((item) => item.name === probePlugin)?.supports_tags)
    let nextCommand: string
    if (probeFormat === '__screenshot__') {
      const shotUrl = probe.url || url
      nextCommand = `file -screenshot ${quoted(shotUrl)} -query ${quoted('format:webp mode:full')} | file -add -plugin ${quoted(probePlugin)}`
    } else if (probeFormat === '__borrow__') {
      const borrowSourceUrl = probe.read_url || probe.url || url
      const quality = probeOptions.quality
      const queryArg = quality ? ` -query ${quoted(`quality:${quality}`)}` : ''
      nextCommand = `file -download -url ${quoted(borrowSourceUrl)}${queryArg} -plugin ${quoted(probe.plugin || 'archiveorg')} | file -add -plugin ${quoted(probePlugin)}`
    } else if (selectedFormat?.url) {
      const sourceUrl = selectedFormat.url || probe.url || url
      const downloadPlugin = probe.download_plugin !== undefined ? probe.download_plugin : (probe.plugin || 'ytdlp')
      const pluginArg = downloadPlugin && downloadPlugin !== 'direct' ? ` -plugin ${quoted(downloadPlugin)}` : ''
      nextCommand = `file -download -url ${quoted(sourceUrl)}${pluginArg} | file -add -plugin ${quoted(probePlugin)}`
    } else {
      const sourceUrl = probe.url || url
      nextCommand = `file -download -url ${quoted(sourceUrl)} -query ${quoted(`format:${probeFormat}`)} -plugin ytdlp | file -add -plugin ${quoted(probePlugin)}`
    }
    if (targetInstances.length > 0) nextCommand += ` -instance ${quoted(probeInstance)}`
    const tags = tagsAllowed
      ? probeTags.split(/[\n,]/).map((value) => value.trim()).filter(Boolean)
      : []
    if (tags.length && targetInstances.length > 0) {
      nextCommand += ` | metadata -add -instance ${quoted(probeInstance)} -tag ${quoted(tags.join(','))}`
    }
    const formatLabel = selectedFormat?.label || selectedFormat?.id || probeFormat
    const destinationLabel = `${probePlugin}${targetInstances.length > 0 && probeInstance ? ` / ${probeInstance}` : ''}`
    setProbe(null)
    setProbeFormat('')
    setProbeFilter('all')
    setProbeTags('')
    setProbeOptions({})
    setUrl('')
    setSubmissionNotice(`Download submitted: ${formatLabel} → ${destinationLabel}. Track progress at the bottom of the page.`)
    setCommand(nextCommand)
    setBusy('run')
    setError('')
    try {
      const start = await postApi(apiUrl, '/run', { command: nextCommand }, token)
      registerJob(start as JobSnapshot)
    } catch (err) {
      setSubmissionNotice('')
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  const instanceChoices = instancesFor(plugin)
  const actionChoices = (actions.length ? actions : FALLBACK_ACTIONS)
    .map((item) => (
      item.id === 'download'
        ? { ...item, id: 'probe', flag: '-probe', label: 'Probe' }
        : item.id === 'add'
          ? { ...item, label: 'Upload' }
          : item
    ))
    .filter((item) => item.id !== 'download')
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
    if (action === 'probe') {
      return url.trim() ? `probe ${quoted(url)}` : ''
    }
    if (action === 'add') {
      return uploadPath.trim()
        ? `file -add ${quoted(uploadPath)} -plugin ${plugin || 'hydrusnetwork'}${instance ? ` -instance ${quoted(instance)}` : ''}`
        : ''
    }
    return `file -download -url ${quoted(url)} | file -add -plugin ${plugin || 'hydrusnetwork'}${instance ? ` -instance ${quoted(instance)}` : ''}`
  }

  function detectUrlKind(value: string) {
    const text = value.trim()
    if (!/^https?:\/\//i.test(text)) return ''
    if (/get_files\/file|file_id=/i.test(text)) return 'Hydrus file URL — probe for download options'
    if (/\.(mp4|webm|mkv|mp3|flac|wav|pdf|epub|mobi|zip|rar|7z|jpg|jpeg|png|gif)(\?|#|$)/i.test(text)) {
      return 'Direct file URL — probe for download options'
    }
    return 'Web/stream URL — probe for formats and download options'
  }

  async function runProbe(targetUrl?: string) {
    if (busy === 'probe') return
    const probeUrl = (targetUrl ?? url).trim()
    if (!probeUrl) return
    setUrl(probeUrl)
    setProbe(null)
    setProbeFormat('')
    setProbeFilter('all')
    setProbeTags('')
    setProbeOptions({})
    setSubmissionNotice('')
    setBusy('probe')
    setError('')
    try {
      const data = await postApi(apiUrl, '/probe', { url: probeUrl }, token)
      setProbe(data)
      const nativeFormats = Array.isArray(data.formats) ? data.formats : []
      setProbeFormat(nativeFormats.length === 1 ? nativeFormats[0].id : '')
      setProbeFilter('all')
      setProbeTags('')
      const optionDefaults: Record<string, string> = {}
      for (const option of (data.options || [])) {
        const key = String(option.key || '').trim()
        if (!key) continue
        const fallback = Array.isArray(option.choices) && option.choices.length ? String(option.choices[0]) : ''
        optionDefaults[key] = String(option.default || fallback || '')
      }
      setProbeOptions(optionDefaults)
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
    const hash = table?.details?.fields?.find((field) => field.label === 'Hash')?.value || ''
    const instanceName = table?.details?.fields?.find((field) => field.label === 'Instance')?.value || instance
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

  async function pickUploadPath(mode: 'file' | 'folder') {
    setPickingPath(true)
    setError('')
    try {
      const data = await postApi(apiUrl, '/dialog/pick', {
        mode,
        title: mode === 'folder' ? 'Select folder to upload' : 'Select file to upload',
        initial: uploadPath.trim(),
      }, token)
      if (!data.cancelled && data.path) {
        setUploadPath(String(data.path))
        setUploadStage(null)
        setStagedSelected(new Set())
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setPickingPath(false)
    }
  }

  async function stageUpload() {
    const path = uploadPath.trim()
    if (!path) return
    setStagingUpload(true)
    setError('')
    try {
      const data = await postApi(apiUrl, '/upload/stage', { path, plugin, instance }, token)
      const stage = data as UploadStageResult
      setUploadStage(stage)
      const selected = new Set<number>()
      for (const item of stage.files || []) {
        if (item.supported !== false && !item.duplicate) selected.add(Number(item.index))
      }
      setStagedSelected(selected)
    } catch (err) {
      setUploadStage(null)
      setStagedSelected(new Set())
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setStagingUpload(false)
    }
  }

  function toggleStaged(index: number) {
    setStagedSelected((prev) => {
      const next = new Set(prev)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }

  async function uploadSelected() {
    if (!uploadStage) return
    const paths = (uploadStage.files || [])
      .filter((item) => stagedSelected.has(Number(item.index)) && item.supported !== false)
      .map((item) => item.path)
    if (!paths.length) return
    setUploadingSelected(true)
    setError('')
    try {
      const tags = uploadTagsAllowed
        ? uploadTags.split(/[\n,]/).map((value) => value.trim()).filter(Boolean)
        : []
      const data = await postApi(apiUrl, '/upload/commit', {
        paths,
        plugin: uploadStage.plugin || plugin || 'hydrusnetwork',
        instance: uploadStage.instance ?? instance,
        tags,
      }, token)
      registerJob(data as JobSnapshot)
      const destination = `${uploadStage.plugin || plugin || 'hydrusnetwork'}${uploadStage.instance ? ` / ${uploadStage.instance}` : ''}`
      setSubmissionNotice(`Upload submitted: ${paths.length} file(s) → ${destination}. Track progress at the bottom of the page.`)
      setUploadStage(null)
      setStagedSelected(new Set())
      setUploadPath('')
      setUploadTags('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setUploadingSelected(false)
    }
  }

  async function editBulkTags(tagAction: 'add' | 'delete', tags: string[]) {
    if (!selectedIndices.length) return
    setBusy('bulk-tags')
    setError('')
    try {
      const data = await postApi(apiUrl, '/tags', {
        indices: selectedIndices,
        action: tagAction,
        tags,
      }, token)
      setTable((prev) => (prev ? { ...prev, message: String(data.message || '') } : prev))
      setBulkTagDraft('')
      setSelectedRows(new Set())
      if (data.ok === false && data.error) setError(String(data.error))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  async function confirmDelete() {
    if (deleteKind === 'file' && !deleteTargetPath) return
    if (deleteKind === 'hydrus' && (!deleteHydrusHash || !deleteHydrusInstance)) return
    if (deleteKind === 'hydrus-bulk' && !deleteBulkIndices.length) return
    setDeletingFile(true)
    setError('')
    try {
      if (deleteKind === 'hydrus-bulk') {
        const data = await postApi(apiUrl, '/items/delete', { indices: deleteBulkIndices }, token)
        setDeleteDialogOpen(false)
        setDeleteBulkIndices([])
        setSelectedRows(new Set())
        setTable((prev) => (prev ? { ...prev, details: undefined, message: String(data.message || 'Deleted selected items.') } : prev))
        if (data.ok === false && data.error) setError(String(data.error))
      } else if (deleteKind === 'hydrus') {
        const data = await postApi(apiUrl, '/item/delete', {
          plugin: deleteHydrusPlugin || 'hydrusnetwork',
          hash: deleteHydrusHash,
          instance: deleteHydrusInstance,
        }, token)
        setDeleteDialogOpen(false)
        setDeleteHydrusHash('')
        setDeleteHydrusInstance('')
        setTable((prev) => (prev ? { ...prev, details: undefined, message: String(data.message || `Deleted item ${deleteHydrusHash.slice(0, 12)}…`) } : prev))
      } else {
        const data = await postApi(apiUrl, '/file/delete', { path: deleteTargetPath }, token)
        const deletedPath = String(data.deleted || deleteTargetPath)
        setDeleteDialogOpen(false)
        setDeleteTargetPath('')
        setTable((prev) => (prev ? { ...prev, details: undefined, message: `Deleted file: ${deletedPath}` } : prev))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setDeleteDialogOpen(false)
    } finally {
      setDeletingFile(false)
    }
  }

  async function editBulkUrls(urlAction: 'add' | 'delete', urls: string[]) {
    if (!selectedIndices.length) return
    setBusy('bulk-urls')
    setError('')
    try {
      const data = await postApi(apiUrl, '/urls', {
        indices: selectedIndices,
        action: urlAction,
        urls,
      }, token)
      setTable((prev) => (prev ? { ...prev, message: String(data.message || '') } : prev))
      setBulkUrlDraft('')
      setSelectedRows(new Set())
      if (data.ok === false && data.error) setError(String(data.error))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  async function applyAdvancedTags() {
    const templates = advancedTemplates
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    if (!templates.length || !selectedIndices.length) return
    setAdvancedApplying(true)
    setError('')
    try {
      const data = await postApi(apiUrl, '/tags/advanced', {
        indices: selectedIndices,
        action: advancedAction,
        templates,
      }, token)
      setTable((prev) => (prev ? { ...prev, message: String(data.message || '') } : prev))
      setAdvancedPreview(null)
      setSelectedRows(new Set())
      if (data.ok === false && data.error) setError(String(data.error))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setAdvancedApplying(false)
    }
  }

  async function editTitle(title: string) {
    const target = detailTarget()
    const nextTitle = title.trim()
    if (!target.hash || !target.instance || !nextTitle) return
    setBusy('title')
    setError('')
    try {
      const data = await postApi(apiUrl, '/title', {
        hash: target.hash,
        instance: target.instance,
        title: nextTitle,
      }, token)
      setTable(resultTable(data))
      setTitleEditing(false)
      setTitleDraft('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  async function editUrls(urlAction: 'add' | 'delete' | 'replace', urls: string[], oldUrl = '') {
    const target = detailTarget()
    setBusy('urls')
    setError('')
    try {
      const data = await postApi(apiUrl, '/urls', {
        action: urlAction,
        hash: target.hash,
        instance: target.instance,
        urls,
        old: oldUrl,
        new: urls[0] || '',
      }, token)
      setTable(resultTable(data))
      setUrlDraft('')
      setEditingUrl('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  function registerJob(start: JobSnapshot) {
    const jobId = start.job_id
    if (!jobId) return
    latestJobIdRef.current = jobId
    selectedJobIdRef.current = jobId
    setSelectedJobId(jobId)
    setJob(start)
    setJobDetail(start)
    setJobs((prev) => [start, ...prev.filter((item) => item.job_id !== jobId)])
  }

  async function loadJobDetail(jobId: string) {
    setSelectedJobId(jobId)
    selectedJobIdRef.current = jobId
    try {
      const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/job/${jobId}`, {
        headers: authHeaders(token),
      })
      if (response.ok) {
        setJobDetail(await response.json() as JobSnapshot)
      }
    } catch {
      // keep previous detail; polling will retry
    }
  }

  function openJobs() {
    setJobsOpen(true)
    jobsOpenRef.current = true
    const target = selectedJobIdRef.current || latestJobIdRef.current || jobs[0]?.job_id || ''
    if (target) void loadJobDetail(target)
  }

  function closeJobs() {
    setJobsOpen(false)
    jobsOpenRef.current = false
  }

  useEffect(() => {
    if (!online) return
    let cancelled = false
    const base = apiUrl.replace(/\/+$/, '')
    async function pollJobs() {
      try {
        const response = await fetch(`${base}/jobs`, { headers: authHeaders(token) })
        if (!response.ok) return
        const data = await response.json().catch(() => ({}))
        if (cancelled || !Array.isArray(data.jobs)) return
        const list: JobSnapshot[] = data.jobs
        setJobs((prev) => {
          const previous = new Map(prev.map((item) => [item.job_id, item]))
          return list.map((item) => ({ ...(previous.get(item.job_id) || {}), ...item }))
        })
        const latestId = latestJobIdRef.current
        const latest = list.find((item) => item.job_id === latestId)
        if (latest && latest.status !== 'completed' && latest.status !== 'failed') {
          setJob((prev) => (prev && prev.job_id === latestId ? { ...prev, ...latest } : latest))
        }
        if (latest && (latest.status === 'completed' || latest.status === 'failed')) {
          const key = `${latestId}:${latest.status}:${latest.updated || ''}`
          if (lastHandledJobRef.current !== key) {
            lastHandledJobRef.current = key
            const detailResponse = await fetch(`${base}/job/${latestId}`, { headers: authHeaders(token) })
            if (detailResponse.ok && !cancelled) {
              const detail = await detailResponse.json().catch(() => ({})) as JobSnapshot
              setJob(detail)
              if (selectedJobIdRef.current === latestId || !selectedJobIdRef.current) setJobDetail(detail)
              if (detail.status === 'completed' && detail.result) {
                setTable(resultTable(detail.result))
              }
              if (detail.status === 'failed') {
                const prefix = detail.number ? `Job #${detail.number}: ` : ''
                setError(`${prefix}${detail.error || detail.result?.title || 'Pipeline failed'}`)
              }
            }
          }
        }
        const selectedId = selectedJobIdRef.current
        if (jobsOpenRef.current && selectedId) {
          const detailResponse = await fetch(`${base}/job/${selectedId}`, { headers: authHeaders(token) })
          if (detailResponse.ok && !cancelled) {
            setJobDetail(await detailResponse.json().catch(() => ({})) as JobSnapshot)
          }
        }
      } catch {
        // polling is best-effort; next interval retries
      }
    }
    void pollJobs()
    const timer = window.setInterval(() => void pollJobs(), 900)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [online, apiUrl, token])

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
      registerJob(start as JobSnapshot)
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
        registerJob(data as JobSnapshot)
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
      registerJob(start as JobSnapshot)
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
      registerJob(start as JobSnapshot)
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
  const nativeProbeFormats = probe?.formats || []
  const borrowProbeFormat = probe?.borrowable
    ? {
        id: '__borrow__',
        label: 'Borrow & download via Archive.org',
        format: 'Borrow',
        ext: '',
        size: 0,
        vcodec: '',
        acodec: '',
        kind: 'borrow',
        resolution: '',
        source: 'Archive.org',
        type_label: 'Borrow',
        height: 0,
        abr: 0,
      }
    : null
  const probeFormats = borrowProbeFormat ? [borrowProbeFormat, ...nativeProbeFormats] : nativeProbeFormats
  const selectedProbeFormat = probeFormats.find((row) => row.id === probeFormat) || null
  const filteredProbeFormats = probeFilter === 'all'
    ? probeFormats
    : probeFormats.filter((row) => (row.kind || 'file') === probeFilter)
  const fileListMode = Boolean(probe?.plugin && probe.plugin !== 'ytdlp')
    || nativeProbeFormats.some((row) => Boolean(row.url || row.label))
  const probeKindOrder = ['borrow', 'video', 'muxed', 'audio', 'text', 'image', 'file', 'screenshot']
  const probeKindOptions = Array.from(new Set(probeFormats.map((row) => row.kind || 'file'))).sort(
    (a, b) => probeKindOrder.indexOf(a) - probeKindOrder.indexOf(b),
  )
  const extraProbeFields = (probe?.fields || []).filter(
    (field) => !probeRows.some(([label]) => label.toLowerCase() === field.label.toLowerCase()),
  )
  const videoFormats = probeFormats.filter((row) => row.kind === 'video' || row.kind === 'muxed')
  const audioFormats = probeFormats.filter((row) => row.kind === 'audio')
  const bestVideoFormat = [...videoFormats].sort((a, b) => ((b.height || 0) - (a.height || 0)) || ((b.size || 0) - (a.size || 0)))[0] || null
  const bestAudioFormat = [...audioFormats].sort((a, b) => ((b.size || 0) - (a.size || 0)) || ((b.abr || 0) - (a.abr || 0)))[0] || null
  const kindLabel = (kind?: string) => (
    kind === 'audio' ? 'Audio only'
      : kind === 'muxed' ? 'Video + audio'
      : kind === 'video' ? 'Video'
      : kind === 'text' ? 'Text / Book'
      : kind === 'image' ? 'Image'
      : kind === 'file' ? 'File'
      : kind === 'borrow' ? 'Borrow'
      : kind === 'screenshot' ? 'Screenshot'
      : 'Format'
  )
  const urlIntent = detectUrlKind(action === 'search' ? query : url)

  const tagEditable = Boolean(table?.details?.capabilities?.tags)
  const urlEditable = Boolean(table?.details?.capabilities?.urls)
  const deleteFileEditable = Boolean(table?.details?.capabilities?.delete_file)
  const deleteItemEditable = Boolean(table?.details?.capabilities?.delete_item)
  const currentUrlLinks = table?.details?.fields?.find((field) => field.label === 'Url')?.links || []
  const hasUrlField = Boolean(table?.details?.fields?.some((field) => field.label === 'Url'))
  const detailTitle = table?.details?.fields?.find((field) => field.label === 'Title')?.value || table?.details?.title || 'Item Details'
  const hasDetails = Boolean(table?.details?.fields?.length || table?.details?.namespace_tags?.length || table?.details?.freeform_tags?.length)
  const hasTable = Boolean(table?.columns?.length && !table?.details?.fields?.length)
  const pipeInstances = instancesFor(pipePlugin)
  const storePlugins = plugins.filter((item) => (
    item.name === 'hydrusnetwork'
    || item.name === 'local'
    || (item.cmdlets || []).includes('add-file')
  ))
  const selectableTable = Boolean(table?.actions?.some((action) => action.pipe || action.needs_destination))
  const bulkTagEditable = Boolean(table?.bulk?.tags)
  const bulkUrlEditable = Boolean(table?.bulk?.urls)
  const bulkDeleteEditable = Boolean(table?.bulk?.delete)
  const bulkActionsEditable = bulkTagEditable || bulkUrlEditable || bulkDeleteEditable
  const activeBulkMode: 'tags' | 'urls' | 'advanced' = (
    bulkActionMode === 'urls' && bulkUrlEditable
      ? 'urls'
      : bulkActionMode === 'advanced' && bulkTagEditable
        ? 'advanced'
        : bulkTagEditable
          ? 'tags'
          : (bulkUrlEditable ? 'urls' : 'tags')
  )
  const rowSelectable = selectableTable || bulkActionsEditable
  const showDestinationPanel = selectableTable && selectedIndices.length > 0
  const showBulkActionPanel = bulkActionsEditable && selectedIndices.length > 0
  const bulkModeCount = Number(bulkTagEditable) + Number(bulkUrlEditable) + Number(bulkTagEditable)
  const allRowsSelected = Boolean(table?.rows?.length && table.rows.every((_, index) => selectedRows.has(index + 1)))
  const someRowsSelected = selectedIndices.length > 0
  const activeJobCount = jobs.filter((item) => item.status === 'queued' || item.status === 'running').length
  const selectedIndicesKey = selectedIndices.join(',')
  const stagedFiles = uploadStage?.files || []
  const uploadDestinationPlugin = uploadStage?.plugin || plugin || 'hydrusnetwork'
  const uploadTagsAllowed = Boolean(plugins.find((item) => item.name === uploadDestinationPlugin)?.supports_tags)
  const stagedSelectable = stagedFiles.filter((item) => item.supported !== false)
  const stagedSelectedCount = stagedSelectable.filter((item) => stagedSelected.has(Number(item.index))).length
  const allStagedSelected = stagedSelectable.length > 0 && stagedSelectedCount === stagedSelectable.length
  const someStagedSelected = stagedSelectedCount > 0 && !allStagedSelected

  useEffect(() => {
    if (activeBulkMode !== 'advanced' || !showBulkActionPanel) {
      setAdvancedPreview(null)
      setAdvancedLoading(false)
      return
    }
    const templates = advancedTemplates
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    if (!templates.length) {
      setAdvancedPreview(null)
      setAdvancedLoading(false)
      return
    }
    let cancelled = false
    setAdvancedLoading(true)
    const timer = window.setTimeout(async () => {
      try {
        const data = await postApi(apiUrl, '/tags/preview', {
          indices: selectedIndices,
          action: advancedAction,
          templates,
        }, token)
        if (!cancelled) setAdvancedPreview(data)
      } catch (err) {
        if (!cancelled) {
          setAdvancedPreview(null)
          setError(err instanceof Error ? err.message : String(err))
        }
      } finally {
        if (!cancelled) setAdvancedLoading(false)
      }
    }, 350)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [activeBulkMode, showBulkActionPanel, advancedTemplates, advancedAction, selectedIndicesKey, apiUrl, token])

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
            <ToggleButtonGroup
              exclusive
              size="small"
              value={page}
              onChange={(_, value) => { if (value) setPage(value) }}
              sx={{ ml: 2 }}
            >
              <ToggleButton value="workbench" sx={{ gap: 0.75, px: 1.5 }}>
                <SearchIcon fontSize="small" />
                Workbench
              </ToggleButton>
              <ToggleButton value="console" sx={{ gap: 0.75, px: 1.5 }}>
                <TerminalIcon fontSize="small" />
                Console
              </ToggleButton>
            </ToggleButtonGroup>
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
          <Tooltip title={activeJobCount ? `${activeJobCount} active job${activeJobCount === 1 ? '' : 's'}` : 'Jobs'}>
            <IconButton onClick={openJobs} color="inherit">
              <Badge badgeContent={activeJobCount} color="primary">
                {activeJobCount ? <CircularProgress size={18} color="inherit" /> : <ListAltIcon />}
              </Badge>
            </IconButton>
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
        {submissionNotice ? <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSubmissionNotice('')}>{submissionNotice}</Alert> : null}
        {busy === 'probe' ? <Alert severity="info" sx={{ mb: 2 }}>Probing URL…</Alert> : null}

        {page === 'workbench' ? (
          <>
        <Card sx={{ mb: 2 }}>
          <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 2 }}>
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Workbench</Typography>
                <Typography variant="body2" color="text.secondary">
                  Search plugins, probe URLs, or upload local files.
                </Typography>
              </Box>
              <ToggleButtonGroup
                exclusive
                size="small"
                value={action}
                onChange={(_, value) => {
                  if (!value) return
                  setAction(value)
                  if (value !== 'add') {
                    setUploadStage(null)
                    setStagedSelected(new Set())
                  }
                }}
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
              ) : action === 'add' ? (
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ flex: 1 }}>
                  <TextField
                    size="small"
                    label="Selected file or folder"
                    placeholder="Choose a file or folder…"
                    value={uploadPath}
                    onClick={() => { if (!pickingPath) void pickUploadPath('file') }}
                    InputProps={{ readOnly: true, sx: { cursor: 'pointer' } }}
                    fullWidth
                  />
                  <Button
                    variant="outlined"
                    onClick={() => void pickUploadPath('file')}
                    disabled={!online || pickingPath}
                    sx={{ whiteSpace: 'nowrap' }}
                  >
                    {pickingPath ? 'Selecting…' : 'File…'}
                  </Button>
                  <Button
                    variant="outlined"
                    onClick={() => void pickUploadPath('folder')}
                    disabled={!online || pickingPath}
                    sx={{ whiteSpace: 'nowrap' }}
                  >
                    Folder…
                  </Button>
                </Stack>
              ) : (
                <TextField
                  size="small"
                  label="URL"
                  placeholder="https://…"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' || !url.trim()) return
                    if (action === 'probe') void runProbe()
                    else void runCommand()
                  }}
                  fullWidth
                />
              )}
              {action !== 'probe' ? (
                <>
                  <TextField
                    select
                    size="small"
                    label="Plugin"
                    value={plugin}
                    onChange={(event) => {
                      handlePluginChange(event.target.value)
                      if (action === 'add') {
                        setUploadStage(null)
                        setStagedSelected(new Set())
                      }
                    }}
                    sx={{ minWidth: { md: 190 } }}
                  >
                    <MenuItem value="">Any</MenuItem>
                    {plugins.map((item) => <MenuItem key={item.name} value={item.name}>{item.name}</MenuItem>)}
                  </TextField>
                  {instanceChoices.length ? (
                    <TextField
                      select
                      size="small"
                      label="Instance"
                      value={instance}
                      onChange={(event) => {
                        setInstance(event.target.value)
                        if (action === 'add') {
                          setUploadStage(null)
                          setStagedSelected(new Set())
                        }
                      }}
                      sx={{ minWidth: { md: 160 } }}
                    >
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
                  <Button size="small" onClick={() => { const value = query.trim(); setAction('probe'); setQuery(''); setUrl(value); void runProbe(value) }}>
                    Probe
                  </Button>
                )}
              >
                URL detected — probe it for formats, then choose a download option in the probe result.
              </Alert>
            ) : action === 'probe' && urlIntent ? (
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
                onClick={() => {
                  if (action === 'probe') void runProbe()
                  else if (action === 'add') void stageUpload()
                  else void runCommand()
                }}
                disabled={
                  !online
                  || busy === 'run'
                  || busy === 'probe'
                  || stagingUpload
                  || (action === 'search'
                    ? !composedSearchQuery()
                    : action === 'probe'
                      ? !url.trim()
                      : action === 'add'
                        ? !uploadPath.trim()
                        : !url.trim() && !command.trim())
                }
              >
                {action === 'probe'
                  ? (busy === 'probe' ? 'Probing…' : 'Probe')
                  : action === 'add'
                    ? (stagingUpload ? 'Staging…' : 'Stage')
                    : (busy === 'run' ? 'Running…' : action === 'search' ? 'Search' : 'Download')}
              </Button>
              <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace', wordBreak: 'break-all' }}>
                {command || builtCommand()}
              </Typography>
            </Stack>
          </CardContent>
        </Card>

        {action === 'add' && uploadStage ? (
          <Card sx={{ mb: 2 }}>
            <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1 }}>
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Upload staging</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {uploadStage.count || stagedFiles.length} file(s) from {uploadStage.path || uploadPath}
                    {' '}→ {uploadStage.plugin || plugin || 'hydrusnetwork'}{uploadStage.instance ? ` / ${uploadStage.instance}` : ''}
                  </Typography>
                  {uploadStage.skipped_unsupported ? (
                    <Typography variant="caption" color="text.secondary">
                      {uploadStage.skipped_unsupported} unsupported file(s) skipped.
                    </Typography>
                  ) : null}
                  {uploadStage.truncated ? (
                    <Typography variant="caption" color="warning.main" sx={{ display: 'block' }}>
                      Folder had more than 1000 files; only the first 1000 are listed.
                    </Typography>
                  ) : null}
                </Box>
                <Button size="small" onClick={() => { setUploadStage(null); setStagedSelected(new Set()) }}>Clear</Button>
              </Stack>
              <Typography variant="caption" color={uploadStage.duplicate_count ? 'warning.main' : 'text.secondary'} sx={{ display: 'block', mb: 1.25 }}>
                {uploadStage.duplicate_checked
                  ? (uploadStage.duplicate_count
                    ? `${uploadStage.duplicate_count} duplicate file(s) detected and unchecked by default.`
                    : 'No duplicate hashes found in the destination or selection.')
                  : 'Duplicate check is unavailable for this destination.'}
              </Typography>
              <Paper variant="outlined" sx={{ maxHeight: 380, overflow: 'auto' }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell padding="checkbox">
                        <Checkbox
                          size="small"
                          checked={allStagedSelected}
                          indeterminate={someStagedSelected}
                          disabled={!stagedSelectable.length}
                          onChange={() => {
                            if (allStagedSelected) setStagedSelected(new Set())
                            else setStagedSelected(new Set(stagedSelectable.map((item) => Number(item.index))))
                          }}
                        />
                      </TableCell>
                      <TableCell>File</TableCell>
                      <TableCell>Hash</TableCell>
                      <TableCell>Size</TableCell>
                      <TableCell>Ext</TableCell>
                      <TableCell>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {stagedFiles.map((item) => {
                      const index = Number(item.index)
                      const selectable = item.supported !== false
                      return (
                        <TableRow key={`${index}-${item.path}`} hover selected={stagedSelected.has(index)}>
                          <TableCell padding="checkbox">
                            <Checkbox
                              size="small"
                              checked={stagedSelected.has(index)}
                              disabled={!selectable}
                              onChange={() => toggleStaged(index)}
                            />
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>{item.relative_path || item.name}</Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ wordBreak: 'break-all' }}>{item.path}</Typography>
                          </TableCell>
                          <TableCell sx={{ fontFamily: 'monospace', fontSize: 11, wordBreak: 'break-all' }}>{item.hash || '—'}</TableCell>
                          <TableCell>{formatBytes(Number(item.size) || 0)}</TableCell>
                          <TableCell>{item.ext ? `.${item.ext}` : '—'}</TableCell>
                          <TableCell>
                            <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
                              {item.supported === false ? <Chip size="small" color="warning" label="Unsupported" /> : null}
                              {item.duplicate_in_store ? <Chip size="small" color="warning" label="In destination" /> : null}
                              {item.duplicate_in_selection ? <Chip size="small" color="info" label="Duplicate hash" /> : null}
                              {!item.duplicate && item.duplicate_checked && selectable ? (
                                <Chip size="small" color="success" variant="outlined" label="New" />
                              ) : null}
                            </Stack>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </Paper>
              {uploadTagsAllowed ? (
                <TextField
                  size="small"
                  label="Tags (optional)"
                  placeholder="type:video, tag…"
                  value={uploadTags}
                  onChange={(event) => setUploadTags(event.target.value)}
                  helperText="Comma-separated tags applied to each uploaded file after upload; quote values containing commas."
                  fullWidth
                  sx={{ mt: 1.5 }}
                />
              ) : null}
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1.5, alignItems: { sm: 'center' } }}>
                <Typography variant="body2" color="text.secondary">
                  {stagedSelectedCount} of {stagedSelectable.length} selected
                </Typography>
                <Box sx={{ flex: 1 }} />
                <Button
                  variant="contained"
                  onClick={() => void uploadSelected()}
                  disabled={!online || uploadingSelected || stagedSelectedCount === 0}
                >
                  {uploadingSelected ? 'Starting…' : `Upload selected (${stagedSelectedCount})`}
                </Button>
              </Stack>
            </CardContent>
          </Card>
        ) : null}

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
                {extraProbeFields.map((field) => (
                  <React.Fragment key={`probe-extra-${field.label}`}>
                    <Typography variant="body2" color="text.secondary">{field.label}</Typography>
                    <Typography variant="body2" sx={{ wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}>{field.value || '—'}</Typography>
                  </React.Fragment>
                ))}
              </Box>
              {probe.editions && probe.editions.length ? (
                <Box sx={{ mb: 2 }}>
                  <Stack direction="row" spacing={1} sx={{ mb: 1, alignItems: 'baseline', flexWrap: 'wrap' }}>
                    <Typography variant="subtitle2">Editions ({probe.editions.length})</Typography>
                    <Typography variant="caption" color="text.secondary">
                      Select an edition to probe its Archive.org copy.
                    </Typography>
                  </Stack>
                  <Paper variant="outlined" sx={{ maxHeight: 260, overflow: 'auto' }}>
                    <Table size="small" stickyHeader>
                      <TableHead>
                        <TableRow>
                          <TableCell padding="checkbox" />
                          <TableCell>Edition</TableCell>
                          <TableCell>Date</TableCell>
                          <TableCell>Language</TableCell>
                          <TableCell>Status</TableCell>
                          <TableCell>Archive ID</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {probe.editions.map((edition) => (
                          <TableRow
                            key={edition.edition_id}
                            hover
                            selected={Boolean(edition.current)}
                            onClick={() => { if (edition.url) void runProbe(edition.url) }}
                            sx={{ cursor: edition.url ? 'pointer' : 'default' }}
                          >
                            <TableCell padding="checkbox" onClick={(event) => event.stopPropagation()}>
                              <Radio
                                size="small"
                                checked={Boolean(edition.current)}
                                onChange={() => { if (edition.url) void runProbe(edition.url) }}
                              />
                            </TableCell>
                            <TableCell>
                              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                {edition.title || edition.edition_id}
                              </Typography>
                              <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ alignItems: 'center', mt: 0.25 }}>
                                <Typography variant="caption" color="text.secondary">{edition.edition_id}</Typography>
                                {edition.current ? <Chip size="small" color="primary" label="Current" /> : null}
                                {edition.borrowable ? <Chip size="small" color="success" variant="outlined" label="Borrowable" /> : null}
                              </Stack>
                            </TableCell>
                            <TableCell>{edition.publish_date || '—'}</TableCell>
                            <TableCell>{edition.languages || '—'}</TableCell>
                            <TableCell>{edition.status || '—'}</TableCell>
                            <TableCell sx={{ wordBreak: 'break-all' }}>{edition.archive_id || '—'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </Paper>
                </Box>
              ) : null}
              {probe.warning ? <Alert severity="warning" sx={{ mb: 2 }}>{probe.warning}</Alert> : null}
              {probe.options && probe.options.length ? (
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 1.5 }}>
                  {probe.options.map((option) => {
                    const key = String(option.key || '').trim()
                    if (!key) return null
                    const choices = Array.isArray(option.choices) ? option.choices : []
                    const current = probeOptions[key] || String(option.default || choices[0] || '')
                    return (
                      <Stack key={key} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <Typography variant="body2" color="text.secondary">{option.label || key}</Typography>
                        <ToggleButtonGroup
                          exclusive
                          size="small"
                          value={current}
                          onChange={(_, value) => {
                            if (value) setProbeOptions((prev) => ({ ...prev, [key]: String(value) }))
                          }}
                        >
                          {choices.map((choice) => (
                            <ToggleButton key={choice} value={choice}>{choice}</ToggleButton>
                          ))}
                        </ToggleButtonGroup>
                      </Stack>
                    )
                  })}
                </Stack>
              ) : null}
              {probe.borrowable ? (
                <Alert severity="info" sx={{ mb: 2 }}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
                    <Typography variant="body2" sx={{ flex: 1 }}>
                      Borrowable item — select the Borrow row below to borrow via Archive.org, or read it online.
                    </Typography>
                    {probe.read_url ? (
                      <Button
                        size="small"
                        variant="outlined"
                        component="a"
                        href={probe.read_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Read online
                      </Button>
                    ) : null}
                    {probe.borrow_url && probe.borrow_url !== probe.read_url ? (
                      <Button
                        size="small"
                        variant="outlined"
                        component="a"
                        href={probe.borrow_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Archive borrow page
                      </Button>
                    ) : null}
                  </Stack>
                </Alert>
              ) : null}
              {probe.duplicate_check?.duplicate ? (
                <Alert severity="warning" sx={{ mb: 2 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {probe.duplicate_check.summary || `Already in storage (${probe.duplicate_check.count || 0}).`}
                  </Typography>
                  {(probe.duplicate_check.matches || []).slice(0, 8).map((match, index) => (
                    <Typography
                      key={`${match.store || 'store'}-${match.hash || index}`}
                      variant="caption"
                      sx={{ display: 'block', wordBreak: 'break-all' }}
                    >
                      {match.title || '(untitled)'} — {match.plugin || match.store || match.instance || 'storage'}
                      {match.ext ? ` .${match.ext}` : ''}
                      {match.hash ? ` (${match.hash})` : ''}
                    </Typography>
                  ))}
                </Alert>
              ) : null}
              {probeFormats.length ? (
                <>
                  <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ mb: 1.5, alignItems: { md: 'center' }, justifyContent: 'space-between' }}>
                    <ToggleButtonGroup
                      exclusive
                      size="small"
                      value={probeFilter}
                      onChange={(_, value) => { if (value) setProbeFilter(value) }}
                    >
                      <ToggleButton value="all">All</ToggleButton>
                      {probeKindOptions.map((kind) => (
                        <ToggleButton key={kind} value={kind}>
                          {kind === 'muxed' ? 'Video + audio' : kind === 'audio' ? 'Audio only' : kind === 'file' ? 'Files' : kindLabel(kind).replace(' / ', ' / ')}
                        </ToggleButton>
                      ))}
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
                          {fileListMode ? (
                            <>
                              <TableCell>File</TableCell>
                              <TableCell>Format</TableCell>
                              <TableCell>Ext</TableCell>
                              <TableCell>Size</TableCell>
                              <TableCell>Source</TableCell>
                            </>
                          ) : (
                            <>
                              <TableCell>Format</TableCell>
                              <TableCell>Type</TableCell>
                              <TableCell>Ext</TableCell>
                              <TableCell>Resolution</TableCell>
                              <TableCell>Size</TableCell>
                              <TableCell>Video</TableCell>
                              <TableCell>Audio</TableCell>
                            </>
                          )}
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
                              {fileListMode ? (
                                <>
                                  <TableCell sx={{ wordBreak: 'break-all' }}>{row.label || row.id}</TableCell>
                                  <TableCell>{row.format || row.type_label || kindLabel(row.kind)}</TableCell>
                                  <TableCell>{row.ext || '—'}</TableCell>
                                  <TableCell>{row.id === '__borrow__' || !Number(row.size) ? '—' : formatBytes(Number(row.size) || 0)}</TableCell>
                                  <TableCell>{row.source}</TableCell>
                                </>
                              ) : (
                                <>
                                  <TableCell>{row.id}</TableCell>
                                  <TableCell>{kindLabel(row.kind)}</TableCell>
                                  <TableCell>{row.ext}</TableCell>
                                  <TableCell>{row.resolution}</TableCell>
                                  <TableCell>{formatBytes(Number(row.size) || 0)}</TableCell>
                                  <TableCell>{row.vcodec}</TableCell>
                                  <TableCell>{row.acodec}</TableCell>
                                </>
                              )}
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
                        ? selectedProbeFormat.id === '__borrow__'
                          ? 'Selected: Borrow & download via Archive.org — requires configured Archive.org credentials.'
                          : `Selected format ${selectedProbeFormat.label || selectedProbeFormat.id} — ${selectedProbeFormat.format || kindLabel(selectedProbeFormat.kind)} (${selectedProbeFormat.ext || 'file'}${selectedProbeFormat.resolution && selectedProbeFormat.resolution !== selectedProbeFormat.format ? `, ${selectedProbeFormat.resolution}` : ''})`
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
                        {busy === 'run'
                          ? 'Running…'
                          : probeFormat === '__borrow__'
                            ? 'Borrow & download'
                            : probeFormat === '__screenshot__'
                              ? 'Capture screenshot'
                              : 'Download'}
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
                <Typography variant="h6" sx={{ mb: 1.5, fontWeight: 700, lineHeight: 1.3 }}>
                  {detailTitle}
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '150px 1fr' }, rowGap: 1, columnGap: 2 }}>
                  {table.details.fields.map((field) => (
                    <React.Fragment key={field.label}>
                      <Typography variant="body2" color="text.secondary">{field.label}</Typography>
                      <Box sx={{ minWidth: 0 }}>
                        {field.label === 'Title' && tagEditable && titleEditing ? (
                          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                            <TextField
                              size="small"
                              label="Title"
                              value={titleDraft}
                              onChange={(event) => setTitleDraft(event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter' && titleDraft.trim()) void editTitle(titleDraft)
                              }}
                              sx={{ flex: 1 }}
                            />
                            <Button
                              size="small"
                              variant="contained"
                              disabled={!titleDraft.trim() || busy === 'title'}
                              onClick={() => void editTitle(titleDraft)}
                            >
                              Save
                            </Button>
                            <Button size="small" onClick={() => { setTitleEditing(false); setTitleDraft('') }}>Cancel</Button>
                          </Stack>
                        ) : (
                          <>
                            {field.links?.length ? field.links.map((link) => (
                              <Link key={link.href} href={link.href} target="_blank" rel="noreferrer" sx={{ display: 'block', wordBreak: 'break-all' }}>{link.label}</Link>
                            )) : field.href ? (
                              <Link href={field.href} target="_blank" rel="noreferrer" sx={{ wordBreak: 'break-all' }}>{field.value}</Link>
                            ) : isLocalPath(field.value) ? (
                              <Link href={fileViewUrl(apiUrl, token, field.value)} target="_blank" rel="noreferrer" sx={{ wordBreak: 'break-all' }}>{field.value}</Link>
                            ) : /^https?:\/\//i.test(field.value) ? (
                              <Link href={field.value} target="_blank" rel="noreferrer" sx={{ wordBreak: 'break-all' }}>{field.value}</Link>
                            ) : (
                              <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>{field.value}</Typography>
                            )}
                            {field.label === 'Title' && tagEditable ? (
                              <Button
                                size="small"
                                variant="outlined"
                                sx={{ mt: 0.75 }}
                                onClick={() => { setTitleEditing(true); setTitleDraft(field.value) }}
                              >
                                Edit title
                              </Button>
                            ) : null}
                            {field.label === 'Url' && urlEditable ? (
                              <Button
                                size="small"
                                variant="outlined"
                                sx={{ ml: 1, mt: 0.5 }}
                                onClick={() => { setUrlEditing(true); setUrlDraft(''); setEditingUrl('') }}
                              >
                                Edit URL
                              </Button>
                            ) : null}
                            {field.label === 'Path' && deleteFileEditable ? (
                              <Button
                                size="small"
                                variant="outlined"
                                color="error"
                                sx={{ ml: 1, mt: 0.5 }}
                                onClick={() => {
                                  setDeleteKind('file')
                                  setDeleteTargetPath(String(table.details?.capabilities?.file_path || field.value || ''))
                                  setDeleteDialogOpen(true)
                                }}
                              >
                                Delete file
                              </Button>
                            ) : null}
                            {field.label === 'Path' && deleteItemEditable ? (
                              <Button
                                size="small"
                                variant="outlined"
                                color="error"
                                sx={{ ml: 1, mt: 0.5 }}
                                onClick={() => {
                                  setDeleteKind('hydrus')
                                  setDeleteTargetPath(String(field.value || ''))
                                  setDeleteHydrusHash(String(table.details?.target?.hash || ''))
                                  setDeleteHydrusInstance(String(table.details?.target?.instance || ''))
                                  setDeleteHydrusPlugin(String(table.details?.capabilities?.delete_plugin || table.details?.target?.plugin || 'hydrusnetwork'))
                                  setDeleteDialogOpen(true)
                                }}
                              >
                                Delete permanently
                              </Button>
                            ) : null}
                          </>
                        )}
                      </Box>
                    </React.Fragment>
                  ))}
                  {urlEditable && !hasUrlField ? (
                    <React.Fragment>
                      <Typography variant="body2" color="text.secondary">Url</Typography>
                      <Box sx={{ minWidth: 0 }}>
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={() => { setUrlEditing(true); setUrlDraft(''); setEditingUrl('') }}
                        >
                          Add URL
                        </Button>
                      </Box>
                    </React.Fragment>
                  ) : null}
                </Box>

                {urlEditable && urlEditing ? (
                  <Paper variant="outlined" sx={{ p: 1.5, mt: 1.5 }}>
                    <Stack spacing={1}>
                      <Typography variant="subtitle2">URLs</Typography>
                      {currentUrlLinks.length ? currentUrlLinks.map((link) => (
                        <Stack key={link.href} direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
                          <Link href={link.href} target="_blank" rel="noreferrer" sx={{ flex: 1, minWidth: 0, wordBreak: 'break-all' }}>{link.label}</Link>
                          <Button
                            size="small"
                            onClick={() => { setEditingUrl(link.label); setUrlDraft(link.label) }}
                          >
                            Edit
                          </Button>
                          <Button
                            size="small"
                            color="error"
                            disabled={busy === 'urls'}
                            onClick={() => void editUrls('delete', [link.label])}
                          >
                            Remove
                          </Button>
                        </Stack>
                      )) : (
                        <Typography variant="body2" color="text.secondary">No URLs associated.</Typography>
                      )}
                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                        <TextField
                          size="small"
                          label={editingUrl ? 'Replace URL' : 'Add URL'}
                          placeholder="https://example.com/..."
                          value={urlDraft}
                          onChange={(event) => setUrlDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key !== 'Enter' || !urlDraft.trim()) return
                            if (editingUrl) void editUrls('replace', [urlDraft.trim()], editingUrl)
                            else void editUrls('add', [urlDraft.trim()])
                          }}
                          sx={{ flex: 1 }}
                        />
                        {editingUrl ? (
                          <Button
                            size="small"
                            variant="contained"
                            disabled={!urlDraft.trim() || busy === 'urls'}
                            onClick={() => void editUrls('replace', [urlDraft.trim()], editingUrl)}
                          >
                            Replace
                          </Button>
                        ) : (
                          <Button
                            size="small"
                            variant="contained"
                            disabled={!urlDraft.trim() || busy === 'urls'}
                            onClick={() => void editUrls('add', [urlDraft.trim()])}
                          >
                            Add URL
                          </Button>
                        )}
                        {editingUrl ? (
                          <Button size="small" onClick={() => { setEditingUrl(''); setUrlDraft('') }}>Cancel</Button>
                        ) : null}
                        <Button size="small" onClick={() => { setUrlEditing(false); setEditingUrl(''); setUrlDraft('') }}>Close</Button>
                      </Stack>
                    </Stack>
                  </Paper>
                ) : null}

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
                        helperText="Comma-separated tags applied to each selected item after adding. Quote values containing commas."
                    fullWidth
                    sx={{ mt: 1.5 }}
                  />
                ) : null}
              </Paper>
            ) : null}

            {showBulkActionPanel ? (
              <Paper variant="outlined" sx={{ mb: 1.5, p: 2, borderColor: 'primary.main' }}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 1 }}>
                  <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ alignItems: 'center' }}>
                    <Typography variant="subtitle2">
                      Bulk actions for {selectedIndices.length} selected row{selectedIndices.length === 1 ? '' : 's'}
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
                <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} sx={{ alignItems: { md: 'center' } }}>
                  {bulkModeCount > 1 ? (
                    <ToggleButtonGroup
                      exclusive
                      size="small"
                      value={activeBulkMode}
                      onChange={(_, value) => { if (value) setBulkActionMode(value) }}
                    >
                      {bulkTagEditable ? <ToggleButton value="tags">Tags</ToggleButton> : null}
                      {bulkUrlEditable ? <ToggleButton value="urls">URLs</ToggleButton> : null}
                      {bulkTagEditable ? <ToggleButton value="advanced">Advanced</ToggleButton> : null}
                    </ToggleButtonGroup>
                  ) : null}
                  {activeBulkMode === 'tags' && bulkTagEditable ? (
                    <>
                      <ToggleButtonGroup
                        exclusive
                        size="small"
                        value={bulkTagMode}
                        onChange={(_, value) => { if (value) setBulkTagMode(value) }}
                      >
                        <ToggleButton value="add">Add</ToggleButton>
                        <ToggleButton value="delete">Remove</ToggleButton>
                      </ToggleButtonGroup>
                      <TextField
                        size="small"
                        label={bulkTagMode === 'add' ? 'Add tag to selected rows' : 'Remove tag from selected rows'}
                        placeholder="namespace:value"
                        value={bulkTagDraft}
                        onChange={(event) => setBulkTagDraft(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && bulkTagDraft.trim()) {
                            void editBulkTags(bulkTagMode, [bulkTagDraft.trim()])
                          }
                        }}
                        sx={{ flex: 1 }}
                      />
                      <Button
                        variant="contained"
                        disabled={!bulkTagDraft.trim() || busy === 'bulk-tags'}
                        onClick={() => void editBulkTags(bulkTagMode, [bulkTagDraft.trim()])}
                      >
                        {busy === 'bulk-tags' ? 'Working…' : bulkTagMode === 'add' ? 'Add tag' : 'Remove tag'}
                      </Button>
                    </>
                  ) : activeBulkMode === 'urls' && bulkUrlEditable ? (
                    <>
                      <ToggleButtonGroup
                        exclusive
                        size="small"
                        value={bulkUrlAction}
                        onChange={(_, value) => { if (value) setBulkUrlAction(value) }}
                      >
                        <ToggleButton value="add">Add</ToggleButton>
                        <ToggleButton value="delete">Remove</ToggleButton>
                      </ToggleButtonGroup>
                      <TextField
                        size="small"
                        label={bulkUrlAction === 'add' ? 'Add URL to selected rows' : 'Remove URL from selected rows'}
                        placeholder="https://example.com/..."
                        value={bulkUrlDraft}
                        onChange={(event) => setBulkUrlDraft(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && bulkUrlDraft.trim()) {
                            void editBulkUrls(bulkUrlAction, [bulkUrlDraft.trim()])
                          }
                        }}
                        sx={{ flex: 1 }}
                      />
                      <Button
                        variant="contained"
                        disabled={!bulkUrlDraft.trim() || busy === 'bulk-urls'}
                        onClick={() => void editBulkUrls(bulkUrlAction, [bulkUrlDraft.trim()])}
                      >
                        {busy === 'bulk-urls' ? 'Working…' : bulkUrlAction === 'add' ? 'Add URL' : 'Remove URL'}
                      </Button>
                    </>
                  ) : activeBulkMode === 'advanced' && bulkTagEditable ? (
                    <>
                      <ToggleButtonGroup
                        exclusive
                        size="small"
                        value={advancedAction}
                        onChange={(_, value) => { if (value) setAdvancedAction(value) }}
                      >
                        <ToggleButton value="add">Add tags</ToggleButton>
                        <ToggleButton value="delete">Remove tags</ToggleButton>
                      </ToggleButtonGroup>
                      <Button
                        variant="contained"
                        disabled={
                          advancedApplying
                          || advancedLoading
                          || !advancedTemplates.trim()
                          || !advancedPreview?.items?.some((item) => (item.resolved?.length || 0) > 0)
                        }
                        onClick={() => void applyAdvancedTags()}
                      >
                        {advancedApplying ? 'Applying…' : 'Apply advanced tags'}
                      </Button>
                    </>
                  ) : null}
                  {bulkDeleteEditable ? (
                    <Button
                      variant="outlined"
                      color="error"
                      disabled={busy !== '' || !selectedIndices.length}
                      onClick={() => {
                        setDeleteKind('hydrus-bulk')
                        setDeleteBulkIndices([...selectedIndices])
                        setDeleteDialogOpen(true)
                      }}
                    >
                      Delete selected
                    </Button>
                  ) : null}
                </Stack>
                {activeBulkMode === 'advanced' && bulkTagEditable ? (
                  <Box sx={{ mt: 1.5 }}>
                    <TextField
                      multiline
                      minRows={2}
                      maxRows={8}
                      size="small"
                      label="Advanced tag template commands (one per line)"
                      placeholder={"slug:replace($(title), ' ', _)\ncode:padding(2, $(episode))\nshort:left($(title), 20)"}
                      value={advancedTemplates}
                      onChange={(event) => setAdvancedTemplates(event.target.value)}
                      fullWidth
                      helperText={'One template per line or comma-separated outside parentheses; quote values containing commas like title:"this and that, dfe". Supports $(namespace), $(#), column(), replace(), regex()/sub(), left(), right(), cutleft(), cutright(), trim(), padding(), default(), increment(), index(), date(), if(), if2(), slug(), lower(), upper(), caps()'}
                    />
                    <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 0.75, alignItems: 'center' }}>
                      <Typography variant="caption" color="text.secondary">Examples:</Typography>
                      {ADVANCED_TAG_EXAMPLES.map((example) => (
                        <Chip
                          key={example}
                          size="small"
                          label={example}
                          onClick={() => setAdvancedTemplates((prev) => (prev.trim() ? `${prev.trim()}\n${example}` : example))}
                          sx={{ cursor: 'pointer', fontFamily: 'monospace' }}
                        />
                      ))}
                    </Stack>
                    {advancedLoading ? (
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.25 }}>
                        Calculating before/after preview…
                      </Typography>
                    ) : advancedPreview?.items?.length ? (
                      <Paper variant="outlined" sx={{ mt: 1.25, maxHeight: 340, overflow: 'auto' }}>
                        {advancedPreview.items.map((item) => {
                          const before = item.before || []
                          const after = item.after || []
                          const addedLower = new Set((item.added || []).map((tag) => tag.toLowerCase()))
                          const removedLower = new Set((item.removed || []).map((tag) => tag.toLowerCase()))
                          return (
                            <Box
                              key={`${item.instance || 'store'}-${item.hash || item.index}`}
                              sx={{ p: 1.5, borderBottom: '1px solid rgba(255,255,255,0.06)', '&:last-of-type': { borderBottom: 'none' } }}
                            >
                              <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ alignItems: 'center' }}>
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                  @{item.index} {item.title || item.hash?.slice(0, 12) || ''}
                                </Typography>
                                {item.added?.length ? <Chip size="small" color="success" label={`+${item.added.length}`} /> : null}
                                {item.removed?.length ? <Chip size="small" color="error" label={`-${item.removed.length}`} /> : null}
                                {item.resolved?.length ? (
                                  <Typography variant="caption" color="text.secondary">
                                    Resolved: {item.resolved.join(', ')}
                                  </Typography>
                                ) : null}
                              </Stack>
                              {item.unresolved?.length ? (
                                <Typography variant="caption" color="warning.main" sx={{ display: 'block', mt: 0.5 }}>
                                  Unresolved: {item.unresolved.join(', ')}
                                </Typography>
                              ) : null}
                              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5, mt: 1 }}>
                                <Box>
                                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>Before</Typography>
                                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                    {before.length ? before.map((tag) => (
                                      <Chip
                                        key={`before-${tag}`}
                                        size="small"
                                        label={tag}
                                        color={removedLower.has(tag.toLowerCase()) ? 'error' : 'default'}
                                        variant={removedLower.has(tag.toLowerCase()) ? 'filled' : 'outlined'}
                                      />
                                    )) : <Typography variant="caption" color="text.secondary">(no tags)</Typography>}
                                  </Box>
                                </Box>
                                <Box>
                                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>After</Typography>
                                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                    {after.length ? after.map((tag) => (
                                      <Chip
                                        key={`after-${tag}`}
                                        size="small"
                                        label={tag}
                                        color={addedLower.has(tag.toLowerCase()) ? 'success' : 'default'}
                                        variant={addedLower.has(tag.toLowerCase()) ? 'filled' : 'outlined'}
                                      />
                                    )) : <Typography variant="caption" color="text.secondary">(no tags)</Typography>}
                                  </Box>
                                </Box>
                              </Box>
                            </Box>
                          )
                        })}
                      </Paper>
                    ) : null}
                  </Box>
                ) : null}
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                  Bulk actions apply to all selected rows. Title tags can be added or renamed in bulk/advanced templates but cannot be deleted or left blank; delete runs Hydrus super delete (including trash).
                </Typography>
              </Paper>
            ) : null}

            {hasTable && table ? (
              <TableContainer component={Paper} variant="outlined">
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      {rowSelectable ? (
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
                          onClick={() => {
                            if (action?.view === 'browse') void selectRow(rowIndex)
                            else if (rowSelectable) toggleRow(rowIndex)
                          }}
                          sx={{
                            cursor: action?.view === 'browse' || rowSelectable ? 'pointer' : 'default',
                            '&.Mui-selected': { bgcolor: 'rgba(79,156,249,0.16)' },
                            '&.Mui-selected:hover': { bgcolor: 'rgba(79,156,249,0.22)' },
                          }}
                        >
                          {rowSelectable ? (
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
                                  if (action?.view === 'item' || action?.view === 'browse') {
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
                              {action?.view !== 'item' && action?.view !== 'browse' && !action?.pipe && !action?.needs_destination ? (
                                <Tooltip title="Select rows…">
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
          </>
        ) : (
          <>
        <Accordion defaultExpanded disableGutters sx={{ mb: 1.5, '&:before': { display: 'none' } }}>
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

        <Accordion defaultExpanded disableGutters sx={{ '&:before': { display: 'none' } }}>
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
          </>
        )}

        {job ? <JobProgressPanel key={job.job_id} job={job} /> : null}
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
      <Dialog open={deleteDialogOpen} onClose={() => { if (!deletingFile) setDeleteDialogOpen(false) }} maxWidth="sm" fullWidth>
        <DialogTitle>{deleteKind === 'file' ? 'Delete file?' : deleteKind === 'hydrus-bulk' ? 'Delete selected items permanently?' : 'Delete item permanently?'}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {deleteKind === 'file'
              ? 'This will permanently delete the file from disk. This action is not reversible and cannot be undone.'
              : 'This will permanently delete the item(s) from Hydrus, remove them from Trash as well, and clear their deletion records. This action is not reversible and cannot be undone.'}
          </DialogContentText>
          <Typography variant="body2" sx={{ mt: 1.5, wordBreak: 'break-all', fontFamily: 'monospace' }}>
            {deleteKind === 'hydrus-bulk'
              ? `${deleteBulkIndices.length} selected row${deleteBulkIndices.length === 1 ? '' : 's'}: ${deleteBulkIndices.map((idx) => `@${idx}`).join(', ')}`
              : deleteKind === 'hydrus'
                ? `${deleteHydrusPlugin} / ${deleteHydrusInstance} — ${deleteHydrusHash || deleteTargetPath}`
                : deleteTargetPath}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setDeleteDialogOpen(false)} disabled={deletingFile}>Cancel</Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => void confirmDelete()}
            disabled={
              deletingFile
              || (deleteKind === 'hydrus-bulk'
                ? !deleteBulkIndices.length
                : deleteKind === 'hydrus'
                  ? (!deleteHydrusHash || !deleteHydrusInstance)
                  : !deleteTargetPath)
            }
          >
            {deletingFile ? 'Deleting…' : 'Delete permanently'}
          </Button>
        </DialogActions>
      </Dialog>
      <JobsDialog
        open={jobsOpen}
        onClose={closeJobs}
        jobs={jobs}
        selectedJobId={selectedJobId}
        onSelectJob={(jobId) => void loadJobDetail(jobId)}
        jobDetail={jobDetail}
      />
    </Box>
  )
}
