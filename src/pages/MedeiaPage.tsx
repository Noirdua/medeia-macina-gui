import { fetchDetailsItem } from '../lib/detailsExtras'
import { deletePreview, setReaderTarget, type ReaderTarget } from '../lib/readableNotes'
import { currentGuiUrl, parseDetailsLink } from '../lib/readerGui'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { isConfiguredPlugin, isSearchPlugin, isUploadPlugin, resolveUploadScope, restoreSearchScope, type SearchScope } from '../lib/workbenchNavigation.ts'
import { EMPTY_UPLOAD_FIELDS, UploadFieldsCache, resolveUploadTargetValues, uploadFieldsKey } from '../lib/uploadFieldsCache.ts'
import {
  Alert,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  Card,
  CardContent,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Link,
  Tooltip,
  Typography,
} from '@mui/material'
import JobProgressPanel from '../components/JobProgressPanel'
import MultiUrlCard from '../components/MultiUrlCard'
import BulkActionPanel from '../components/BulkActionPanel'
import RestoreDeletedTitlesCard from '../components/RestoreDeletedTitlesCard'
import BulkTagEditorCard from '../components/BulkTagEditorCard'
import CommandBuilderAccordion from '../components/CommandBuilderAccordion'
import DestinationPanel from '../components/DestinationPanel'
import ItemDetailsPanel from '../components/ItemDetailsPanel'
import PipelineConsoleAccordion from '../components/PipelineConsoleAccordion'
import ProbeResultCard from '../components/ProbeResultCard'
import {
  isDownloadableProbeRow,
  probeAllowsMultiSelect,
  probeDownloadUrlArgs,
  probeRowDownloadUrls,
} from '../lib/probeSelection'
import { selectedIdSetOf, toggleSelectedId } from '../lib/probeTableWindow'
import ResultTablePanel from '../components/ResultTablePanel'
import ResultsCardHeader from '../components/ResultsCardHeader'
import TablePaginationBar from '../components/TablePaginationBar'
import { buildPaginatedSearchCommand, computePaginationState } from '../lib/searchPagination'
import {
  buildSearchSession,
  loadSearchSession,
  saveSearchSession,
  shouldRerunRestoredSearch,
} from '../lib/searchSession'
import {
  isDetailsView,
  isSearchCommand,
  pushReturnPoint,
  restoreDetailsOrigin,
  shouldRememberOrigin,
  type DetailsBackByMode,
  type DetailsReturnPoint,
} from '../lib/detailsBack'
import { ArrowBack as ArrowBackIcon } from '@mui/icons-material'
import MpvMediaLink, { type PlaybackMeta } from '../components/MpvMediaLink'
import TopNav from '../components/TopNav'
import useJobs from '../hooks/useJobs'
import useMultiUrl from '../hooks/useMultiUrl'
import UploadStagingCard from '../components/UploadStagingCard'
import WorkbenchCard from '../components/WorkbenchCard'
import JobsDialog from '../components/JobsDialog'
import PluginsDialog from '../components/PluginsDialog'
import SettingsDialog from '../components/SettingsDialog'
import MpvClientPlaybackDialog from '../components/MpvClientPlaybackDialog'
import {
  browserApiBase,
  clientLinkRequest,
  currentDeviceInfo,
  detectClientPlatform,
  loadMpvPlaybackSetting,
  openClientPlayer,
  resolveMpvPlaybackTarget,
  validateClientLink,
  type MpvClientLink,
} from '../lib/mpvPlayback'
import ToolsDialog from '../components/ToolsDialog'
import {
  STORAGE_TOKEN_KEY,
  STORAGE_URL_KEY,
  authHeaders,
  bookFilenameForTarget,
  defaultApiUrl,
  formatDuration,
  isLocalPath,
  isBookTarget,
  isTextNoteTarget,
  saveTextNote,
  isMpvPlayableTarget,
  postApi,
  resultTable,
} from '../lib/api'
import { hasActiveTextSelection } from '../lib/api'
import { ApiResponseError, diagnoseConnectionError, normalizeApiUrl } from '../lib/connection'
import type {
  ActionInfo,
  CommandInfo,
  JobSnapshot,
  PluginInfo,
  UploadTargetField,
  Probe,
  ResultTable,
  TagTemplatePreviewItem,
  UploadStageResult,
  UrlStageResult,
} from '../types'

const CLIENT_PREFS_KEY = 'medeia_client_prefs'

type ClientPrefs = {
  plugin?: string
  instance?: string
  pipePlugin?: string
  pipeInstance?: string
  probePlugin?: string
  probeInstance?: string
}

function clientPrefsKey(url: string) {
  return url.replace(/\/+$/, '')
}

function readClientPrefs(url: string): ClientPrefs {
  try {
    const all = JSON.parse(localStorage.getItem(CLIENT_PREFS_KEY) || '{}')
    const saved = all[clientPrefsKey(url)]
    return saved && typeof saved === 'object' ? saved : {}
  } catch {
    return {}
  }
}

function writeClientPrefs(url: string, patch: ClientPrefs) {
  try {
    const all = JSON.parse(localStorage.getItem(CLIENT_PREFS_KEY) || '{}')
    const key = clientPrefsKey(url)
    all[key] = { ...(all[key] || {}), ...patch }
    localStorage.setItem(CLIENT_PREFS_KEY, JSON.stringify(all))
  } catch {
    // This browser can keep working without saved preferences.
  }
}

const EMPTY_SELECTION = new Set<number>()

const probeKindLabel = (kind?: string) => (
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

const FALLBACK_ACTIONS: ActionInfo[] = [
  { id: 'search', flag: '-search', label: 'Search', needs: ['query'] },
  { id: 'probe', flag: '-probe', label: 'Probe', needs: ['url'] },
  { id: 'add', flag: '-add', label: 'Upload', needs: ['path', 'plugin'] },
]

export default function MedeiaPage() {
  // Restored once per mount: survives in-app remounts (memory) and reloads or
  // Edge sleeping-tab discards of this browser tab (sessionStorage).
  const [restoredSession] = useState(() => loadSearchSession())
  const [apiUrl, setApiUrl] = useState(() => localStorage.getItem(STORAGE_URL_KEY) || defaultApiUrl())
  const [mpvClientLink, setMpvClientLink] = useState<MpvClientLink | null>(null)
  const [token, setToken] = useState(() => localStorage.getItem(STORAGE_TOKEN_KEY) || '')
  const [online, setOnline] = useState(false)
  const clientPrefsReady = useRef(false)
  const [authRequired, setAuthRequired] = useState(false)
  const [versions, setVersions] = useState<Record<string, string>>({})
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [pluginsOpen, setPluginsOpen] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [instance, setInstance] = useState(() => restoredSession?.instance || '*')
  const [plugins, setPlugins] = useState<PluginInfo[]>([])
  const [actions, setActions] = useState<ActionInfo[]>([])
  const [commands, setCommands] = useState<CommandInfo[]>([])
  const [builderName, setBuilderName] = useState('')
  const [builderValues, setBuilderValues] = useState<Record<string, string>>({})
  const [builderFlags, setBuilderFlags] = useState<Record<string, boolean>>({})
  const [builderExtra, setBuilderExtra] = useState('')
  const [builderSelection, setBuilderSelection] = useState('')
  const [defaultStore, setDefaultStore] = useState('hydrusnetwork')
  const [action, setAction] = useState(() => restoredSession?.action || 'search')
  const [plugin, setPlugin] = useState(() => restoredSession?.plugin || 'hydrusnetwork')
  const [query, setQuery] = useState(() => restoredSession?.query || '')
  const [querySpecials, setQuerySpecials] = useState<Record<string, string>>(() => restoredSession?.querySpecials || {})
  const [url, setUrl] = useState(() => restoredSession?.url || '')
  const [probe, setProbe] = useState<Probe | null>(null)
  const [probeFormat, setProbeFormat] = useState('')
  const [probeSelectedIds, setProbeSelectedIds] = useState<string[]>([])
  const [probeFilter, setProbeFilter] = useState<string>('all')
  const [probePlugin, setProbePlugin] = useState('hydrusnetwork')
  const [probeInstance, setProbeInstance] = useState('')
  const [probeTags, setProbeTags] = useState('')
  const [probeOptions, setProbeOptions] = useState<Record<string, string>>({})
  const [uploadPath, setUploadPath] = useState('')
  const [pickingPath, setPickingPath] = useState(false)
  const [uploadStage, setUploadStage] = useState<UploadStageResult | null>(null)
  const [stagedSelected, setStagedSelected] = useState<Set<number>>(new Set())
  const [stagingUpload, setStagingUpload] = useState(false)
  const [uploadingSelected, setUploadingSelected] = useState(false)
  const [uploadTags, setUploadTags] = useState('')
  const [uploadFieldsCache] = useState(() => new UploadFieldsCache())
  const uploadFieldsCatalogRef = useRef(plugins)
  const [uploadValueState, setUploadValueState] = useState<{ context: string; values: Record<string, string> }>({ context: '', values: {} })
  const [savedSearchScope, setSavedSearchScope] = useState<SearchScope | null>(() => restoredSession?.savedSearchScope || null)
  const [probeTargetFields, setProbeTargetFields] = useState<UploadTargetField[]>([])
  const [probeTargetValues, setProbeTargetValues] = useState<Record<string, string>>({})
  const [probeTargetsLoading, setProbeTargetsLoading] = useState(false)
  const [pipeTargetFields, setPipeTargetFields] = useState<UploadTargetField[]>([])
  const [pipeTargetValues, setPipeTargetValues] = useState<Record<string, string>>({})
  const [pipeTargetsLoading, setPipeTargetsLoading] = useState(false)
  const [noticesByScope, setNoticesByScope] = useState<Record<string, string>>({})
  const [command, setCommand] = useState('')
  // Result tables are kept per workbench mode so a Probe playlist table never
  // shows on Search/Upload and Search results never show on Probe/Upload.
  const [tablesByMode, setTablesByMode] = useState<Record<string, ResultTable | null>>(() => restoredSession?.tablesByMode || {})
  const [lastSearchCommand, setLastSearchCommand] = useState(() => restoredSession?.lastSearchCommand || '')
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
  const [deleteClipCount, setDeleteClipCount] = useState(0)
  const [deleteClipsToo, setDeleteClipsToo] = useState(false)
  const [deletingFile, setDeletingFile] = useState(false)
  const [selectedRowsByMode, setSelectedRowsByMode] = useState<Record<string, Set<number>>>(() => {
    const restored: Record<string, Set<number>> = {}
    for (const [mode, list] of Object.entries(restoredSession?.selectedRowsByMode || {})) restored[mode] = new Set(list)
    return restored
  })
  const [pipePlugin, setPipePlugin] = useState('hydrusnetwork')
  const [pipeInstance, setPipeInstance] = useState('')
  const [pipeTags, setPipeTags] = useState('')
  const [errorsByScope, setErrorsByScope] = useState<Record<string, string>>({})
  const [ocrText, setOcrText] = useState('')
  const [busy, setBusy] = useState('')
  const [clearingJobsHistory, setClearingJobsHistory] = useState(false)
  const [pendingScrapeJobId, setPendingScrapeJobId] = useState('')
  const [page, setPage] = useState<'workbench' | 'advanced'>(() => restoredSession?.page || 'workbench')
  const tableModeRef = useRef(action)
  tableModeRef.current = action
  const messageScopeRef = useRef('search')
  messageScopeRef.current = page === 'advanced' ? 'advanced' : action

  const table = tablesByMode[action] ?? null
  const selectedRows = selectedRowsByMode[action] ?? EMPTY_SELECTION

  const setSelectedRows = useCallback((update: Set<number> | ((prev: Set<number>) => Set<number>)) => {
    const mode = tableModeRef.current || 'search'
    setSelectedRowsByMode((prev) => {
      const current = prev[mode] ?? EMPTY_SELECTION
      const next = typeof update === 'function' ? update(current) : update
      if (next === current) return prev
      return { ...prev, [mode]: next }
    })
  }, [])
  const error = errorsByScope[messageScopeRef.current] ?? ''
  const submissionNotice = noticesByScope[messageScopeRef.current] ?? ''

  const setTable = useCallback((
    update: ResultTable | null | ((prev: ResultTable | null) => ResultTable | null),
    owner?: string,
  ) => {
    const mode = owner || tableModeRef.current || 'search'
    setTablesByMode((prev) => {
      const current = prev[mode] ?? null
      const next = typeof update === 'function' ? update(current) : update
      if (next === current) return prev
      return { ...prev, [mode]: next }
    })
  }, [])

  const setScopedMessage = useCallback((
    setter: typeof setErrorsByScope,
    value: string | ((prev: string) => string),
    owner?: string,
  ) => {
    const scope = owner || messageScopeRef.current
    setter((prev) => {
      const current = prev[scope] ?? ''
      const next = typeof value === 'function' ? value(current) : value
      return current === next ? prev : { ...prev, [scope]: next }
    })
  }, [])

  const setError = useCallback((value: string | ((prev: string) => string), owner?: string) => {
    setScopedMessage(setErrorsByScope, value, owner)
  }, [setScopedMessage])

  const setSubmissionNotice = useCallback((value: string | ((prev: string) => string), owner?: string) => {
    setScopedMessage(setNoticesByScope, value, owner)
  }, [setScopedMessage])
  const [historyAvailability, setHistoryAvailability] = useState({ previous: false, next: false })

  // Keep the exact table (page, query, selection, scroll) from which each detail
  // view was opened. The API reports no history for overlay-style item details.
  const [detailsBackByMode, setDetailsBackByMode] = useState<DetailsBackByMode>(() => restoredSession?.detailsBackByMode || {})
  const detailsBackRef = useRef(detailsBackByMode)
  const writeDetailsBack = useCallback((mode: string, stack: DetailsReturnPoint[]) => {
    const current = detailsBackRef.current
    if (!stack.length && !current[mode]?.length) return
    const next = { ...current }
    if (stack.length) next[mode] = stack
    else delete next[mode]
    detailsBackRef.current = next
    setDetailsBackByMode(next)
  }, [])
  const navigationContextRef = useRef({ tablesByMode, selectedRowsByMode, query, querySpecials, lastSearchCommand })
  navigationContextRef.current = { tablesByMode, selectedRowsByMode, query, querySpecials, lastSearchCommand }
  const pendingRowSelectionRef = useRef<{ jobId: string; mode: string; view?: string; origin: DetailsReturnPoint } | null>(null)
  const preservedSelectionsRef = useRef<Record<string, { table: ResultTable; rows: number[] }>>({})
  const pendingScrollRestoreRef = useRef<{ table: ResultTable; scrollTop: number; windowScrollY: number } | null>(null)
  const detailsBackLockRef = useRef(false)
  const skipDetailsPopRef = useRef(false)

  const captureReturnPoint = useCallback((mode: string): DetailsReturnPoint | null => {
    const context = navigationContextRef.current
    const previous = context.tablesByMode[mode]
    if (!previous) return null
    const container = document.querySelector<HTMLElement>('[data-result-table]')
    return {
      table: previous,
      selectedRows: Array.from(context.selectedRowsByMode[mode] || []),
      query: context.query,
      querySpecials: { ...context.querySpecials },
      lastSearchCommand: mode === 'search' ? context.lastSearchCommand : '',
      scrollTop: container?.scrollTop || 0,
      windowScrollY: window.scrollY || 0,
    }
  }, [])

  const rememberReturnPoint = useCallback((mode: string, view: string | undefined, origin: DetailsReturnPoint | null, next: ResultTable) => {
    if (!origin || !shouldRememberOrigin(view, next)) return
    const point = view === 'browse' ? { ...origin, browsed: true } : origin
    writeDetailsBack(mode, pushReturnPoint(detailsBackRef.current[mode], point))
  }, [writeDetailsBack])

  const {
    job,
    setJob,
    jobs,
    setJobs,
    jobsOpen,
    selectedJobId,
    jobDetail,
    setJobDetail,
    registerJob,
    loadJobDetail,
    openJobs,
    closeJobs,
    clearJobsHistory,
  } = useJobs({
    online,
    apiUrl,
    token,
    onCompletedResult: (result, jobId) => {
      const next = resultTable(result)
      const pending = pendingRowSelectionRef.current
      if (pending && pending.jobId === jobId) {
        pendingRowSelectionRef.current = null
        rememberReturnPoint(pending.mode, pending.view, pending.origin, next)
        setTable(next, pending.mode)
        return
      }
      pendingRowSelectionRef.current = null
      setTable(next)
    },
    onFailed: (message) => setError(message),
  })

  const {
    multiUrls,
    setMultiUrls,
    multiMerge,
    setMultiMerge,
    multiFormat,
    setMultiFormat,
    multiOutputPath,
    setMultiOutputPath,
    multiDelete,
    setMultiDelete,
    multiDuplicatePolicy,
    setMultiDuplicatePolicy,
    multiUrlStage,
    setMultiUrlStage,
    multiUrlStagedSelected,
    setMultiUrlStagedSelected,
    multiUrlStaging,
    multiPlugin,
    setMultiPlugin,
    multiInstance,
    setMultiInstance,
    multiTags,
    setMultiTags,
    multiPicking,
    multiPluginChange,
    pickMultiOutput,
    stageMultiUrls,
    toggleMultiUrlStaged,
    builtMultiCommand,
    runMultiPipeline,
    multiUrlValues,
    multiStagedEntries,
    multiStagedSelectedCount,
    allMultiStagedSelected,
    someMultiStagedSelected,
    multiInstanceChoices,
    multiTagsAllowed,
  } = useMultiUrl({
    apiUrl,
    token,
    plugins,
    defaultStore,
    setCommand,
    setBusy,
    setError,
    registerJob,
  })

  const stagedFiles = uploadStage?.files || []
  const uploadDestinationPlugin = uploadStage?.plugin || plugin || defaultStore
  const uploadTagsAllowed = Boolean(plugins.find((item) => item.name === uploadDestinationPlugin)?.supports_tags)
  const stagedSelectable = stagedFiles.filter((item) => item.supported !== false)
  const stagedSelectedCount = stagedSelectable.filter((item) => stagedSelected.has(Number(item.index))).length
  const allStagedSelected = stagedSelectable.length > 0 && stagedSelectedCount === stagedSelectable.length
  const someStagedSelected = stagedSelectedCount > 0 && !allStagedSelected

  // Prefetch the destination that opening Upload will select, so its first render
  // can show the final fields instead of a temporary loading panel.
  const upcomingUploadScope = action === 'add'
    ? { plugin, instance, changedPlugin: false }
    : resolveUploadScope({ plugin, instance }, plugins, defaultStore)
  const uploadFieldsTarget = {
    apiUrl,
    token,
    plugin: upcomingUploadScope.plugin,
    instance: upcomingUploadScope.instance,
  }
  const uploadFieldsEnabled = Boolean(online && plugins.length && uploadFieldsTarget.plugin)
  const uploadFieldsEntry = useSyncExternalStore(
    uploadFieldsCache.subscribe,
    () => uploadFieldsCache.get(uploadFieldsTarget),
  )
  const activeUploadFields = action === 'add' && uploadFieldsEnabled
  const uploadTargetFields = activeUploadFields && uploadFieldsEntry ? uploadFieldsEntry.fields : EMPTY_UPLOAD_FIELDS
  const uploadTargetsLoading = activeUploadFields && (!uploadFieldsEntry || uploadFieldsEntry.status === 'loading')
  const uploadValueContext = activeUploadFields ? uploadFieldsKey(uploadFieldsTarget) : ''
  const uploadTargetValues = useMemo(
    () => activeUploadFields
      ? resolveUploadTargetValues(uploadTargetFields, uploadValueState.context === uploadValueContext ? uploadValueState.values : {})
      : {},
    [activeUploadFields, uploadTargetFields, uploadValueState, uploadValueContext],
  )
  if (uploadValueState.context !== uploadValueContext) {
    // Preserve matching values when changing destinations within Upload, as before.
    // Leaving Upload resets the values for the next visit.
    const previous = uploadValueState.context && uploadValueContext ? uploadValueState.values : {}
    setUploadValueState({ context: uploadValueContext, values: previous })
  }
  const setUploadTargetValues: React.Dispatch<React.SetStateAction<Record<string, string>>> = (update) => {
    setUploadValueState((prev) => {
      const previous = resolveUploadTargetValues(
        uploadTargetFields,
        prev.context === uploadValueContext ? prev.values : {},
      )
      return {
        context: uploadValueContext,
        values: typeof update === 'function' ? update(previous) : update,
      }
    })
  }

  const uploadFieldsPlugin = uploadFieldsTarget.plugin
  const uploadFieldsInstance = uploadFieldsTarget.instance
  useEffect(() => {
    if (uploadFieldsCatalogRef.current !== plugins) {
      uploadFieldsCatalogRef.current = plugins
      uploadFieldsCache.invalidate()
    }
    if (!uploadFieldsEnabled) return
    void uploadFieldsCache.load(
      { apiUrl, token, plugin: uploadFieldsPlugin, instance: uploadFieldsInstance },
      // Refresh silently when visiting Upload without replacing cached fields with a loading panel.
      { refresh: action === 'add' },
    )
  }, [action, uploadFieldsEnabled, uploadFieldsPlugin, uploadFieldsInstance, apiUrl, token, plugins, uploadFieldsCache])

  useEffect(() => {
    if (!probe || !online || !probePlugin) {
      setProbeTargetFields([])
      setProbeTargetValues({})
      setProbeTargetsLoading(false)
      return
    }
    const controller = new AbortController()
    let cancelled = false
    setProbeTargetsLoading(true)
    const params = new URLSearchParams({ plugin: probePlugin, instance: probeInstance || '' })
    fetch(`${apiUrl.replace(/\/+$/, '')}/upload/fields?${params.toString()}`, {
      headers: authHeaders(token),
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}))
        if (!response.ok || data.ok === false) throw new Error(data.error || 'Could not load destination fields.')
        const fields: UploadTargetField[] = Array.isArray(data.fields) ? data.fields : []
        if (cancelled) return
        setProbeTargetFields(fields)
        setProbeTargetValues((prev) => {
          const next: Record<string, string> = {}
          for (const field of fields) {
            next[field.key] = prev[field.key] ?? (field.default === undefined || field.default === null ? '' : String(field.default))
          }
          return next
        })
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) return
        setProbeTargetFields([])
        setProbeTargetValues({})
      })
      .finally(() => {
        if (!cancelled) setProbeTargetsLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [probe, probePlugin, probeInstance, online, apiUrl, token])

  useEffect(() => {
    if (!online || !pipePlugin) {
      setPipeTargetFields([])
      setPipeTargetValues({})
      setPipeTargetsLoading(false)
      return
    }
    const controller = new AbortController()
    let cancelled = false
    setPipeTargetsLoading(true)
    const params = new URLSearchParams({ plugin: pipePlugin, instance: pipeInstance || '' })
    fetch(`${apiUrl.replace(/\/+$/, '')}/upload/fields?${params.toString()}`, {
      headers: authHeaders(token),
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}))
        if (!response.ok || data.ok === false) throw new Error(data.error || 'Could not load destination fields.')
        const fields: UploadTargetField[] = Array.isArray(data.fields) ? data.fields : []
        if (cancelled) return
        setPipeTargetFields(fields)
        setPipeTargetValues((prev) => {
          const next: Record<string, string> = {}
          for (const field of fields) {
            next[field.key] = prev[field.key] ?? (field.default === undefined || field.default === null ? '' : String(field.default))
          }
          return next
        })
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) return
        setPipeTargetFields([])
        setPipeTargetValues({})
      })
      .finally(() => {
        if (!cancelled) setPipeTargetsLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [pipePlugin, pipeInstance, online, apiUrl, token])

  useEffect(() => {
    if (!online) {
      setHistoryAvailability({ previous: false, next: false })
      return
    }
    let cancelled = false
    const timer = window.setTimeout(() => {
      fetch(`${apiUrl.replace(/\/+$/, '')}/history/status`, { headers: authHeaders(token) })
        .then(async (response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (cancelled || !data || data.ok === false) return
          setHistoryAvailability({
            previous: Boolean(data.can_go_previous),
            next: Boolean(data.can_go_next),
          })
        })
        .catch(() => {})
    }, 120)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [online, apiUrl, token, table, job?.job_id, job?.status])

  async function refresh(base = apiUrl, tokenOverride = token, signal?: AbortSignal) {
    const response = await fetch(`${base.replace(/\/+$/, '')}/status`, {
      headers: authHeaders(tokenOverride),
      ...(signal ? { signal } : {}),
    })
    let invalidStatus = false
    const data = await response.json().catch(() => { invalidStatus = true; return {} })
    if (signal?.aborted) throw new DOMException('Connection timed out', 'AbortError')
    if (!response.ok || data.ok === false) {
      throw new ApiResponseError(response.status, data.error || (response.ok ? 'API is not reachable' : 'Request failed (' + response.status + ')'))
    }
    if (signal && (invalidStatus || !data || typeof data !== 'object' || data.ok !== true)) {
      throw new Error('The server at ' + base + ' responded, but it does not appear to be the Medeia API. Check the address and port (the API default is 8765).')
    }
    setOnline(true)
    setAuthRequired(Boolean(data.auth))
    setVersions(data.versions && typeof data.versions === 'object' ? data.versions : {})
    const catalogResponse = await fetch(`${base.replace(/\/+$/, '')}/catalog`, {
      headers: authHeaders(tokenOverride),
      ...(signal ? { signal } : {}),
    })
    const catalog = await catalogResponse.json().catch(() => ({}))
    if (signal?.aborted) throw new DOMException('Connection timed out', 'AbortError')
    if (!catalogResponse.ok) throw new ApiResponseError(catalogResponse.status, catalog.error || 'Could not load catalog')
    const pluginList: PluginInfo[] = Array.isArray(catalog.plugins) ? catalog.plugins : []
    const catalogDefaultStore = String(catalog.default_store || '').trim() || 'hydrusnetwork'
    setDefaultStore(catalogDefaultStore)
    setPlugins(pluginList)
    setActions(Array.isArray(catalog.actions) ? catalog.actions : [])
    setCommands(Array.isArray(catalog.commands) ? catalog.commands : [])
    const findInstances = (name: string) => pluginList.find((item) => item.name === name)?.instances || []
    const saved = readClientPrefs(base)
    const savedPlugin = saved.plugin && pluginList.some((item) => item.name === saved.plugin) ? saved.plugin : ''
    const initialPlugin = savedPlugin
      || (plugin === 'hydrusnetwork' && catalogDefaultStore !== 'hydrusnetwork' && pluginList.some((item) => item.name === catalogDefaultStore)
        ? catalogDefaultStore
        : '')
    if (initialPlugin) setPlugin(initialPlugin)
    setDeleteHydrusPlugin((current) => (current === 'hydrusnetwork' && catalogDefaultStore !== 'hydrusnetwork' ? catalogDefaultStore : current))
    const scopePlugin = initialPlugin || plugin
    setInstance((current) => {
      const preferred = saved.instance
      const list = findInstances(scopePlugin)
      if (preferred && (preferred === '*' || list.includes(preferred))) return preferred
      if (list.length && current === '*' && action === 'search') return '*'
      if (current && list.includes(current)) return current
      if (action === 'search' && list.length) return '*'
      return list[0] || current || ''
    })
    setPipePlugin((current) => {
      if (saved.pipePlugin && pluginList.some((item) => item.name === saved.pipePlugin)) return saved.pipePlugin
      if (pluginList.some((item) => item.name === current) && !(current === 'hydrusnetwork' && catalogDefaultStore !== 'hydrusnetwork')) return current
      if (pluginList.some((item) => item.name === catalogDefaultStore)) return catalogDefaultStore
      return pluginList[0]?.name || current
    })
    setPipeInstance((current) => {
      const pluginName = saved.pipePlugin && pluginList.some((item) => item.name === saved.pipePlugin) ? saved.pipePlugin : pipePlugin
      const list = findInstances(pluginName)
      if (saved.pipeInstance && list.includes(saved.pipeInstance)) return saved.pipeInstance
      if (current && list.includes(current)) return current
      return list[0] || current || ''
    })
    setProbePlugin((current) => {
      if (saved.probePlugin && pluginList.some((item) => item.name === saved.probePlugin)) return saved.probePlugin
      if (pluginList.some((item) => item.name === current) && !(current === 'hydrusnetwork' && catalogDefaultStore !== 'hydrusnetwork')) return current
      if (pluginList.some((item) => item.name === catalogDefaultStore)) return catalogDefaultStore
      return pluginList[0]?.name || current
    })
    setProbeInstance((current) => {
      const pluginName = saved.probePlugin && pluginList.some((item) => item.name === saved.probePlugin) ? saved.probePlugin : probePlugin
      const list = findInstances(pluginName)
      if (saved.probeInstance && list.includes(saved.probeInstance)) return saved.probeInstance
      if (current && list.includes(current)) return current
      return list[0] || current || ''
    })
    clientPrefsReady.current = true
  }

  useEffect(() => {
    void refresh().catch(() => setOnline(false))
  }, [])
  useEffect(() => { setCommand('') }, [action, plugin, instance, query, querySpecials, url])
  useEffect(() => {
    if (!clientPrefsReady.current) return
    writeClientPrefs(apiUrl, { plugin, instance, pipePlugin, pipeInstance, probePlugin, probeInstance })
  }, [apiUrl, plugin, instance, pipePlugin, pipeInstance, probePlugin, probeInstance])
  useEffect(() => {
    setTitleEditing(false)
    setTitleDraft('')
    setUrlEditing(false)
    setUrlDraft('')
    setEditingUrl('')
  }, [table?.details?.target?.hash, table?.details?.target?.instance])
  // Start from the restored tables so restoring them is not treated as a table replacement that clears selection.
  const seenTablesRef = useRef<Record<string, ResultTable | null>>(tablesByMode)
  useEffect(() => {
    const previous = seenTablesRef.current
    seenTablesRef.current = tablesByMode
    const changedModes = Array.from(new Set([...Object.keys(previous), ...Object.keys(tablesByMode)]))
      .filter((mode) => (previous[mode] ?? null) !== (tablesByMode[mode] ?? null))
    if (!changedModes.length) return
    // Capture restored selections outside the updater: StrictMode may invoke updaters twice.
    const preserved = { ...preservedSelectionsRef.current }
    for (const mode of changedModes) delete preservedSelectionsRef.current[mode]
    // Clear row selection only for the mode whose table was replaced, not when switching modes.
    setSelectedRowsByMode((prev) => {
      let next = prev
      for (const mode of changedModes) {
        const restored = preserved[mode]
        if (restored) {
          if (restored.table === tablesByMode[mode]) {
            next = { ...next, [mode]: new Set(restored.rows) }
            continue
          }
        }
        if (next[mode]?.size) next = { ...next, [mode]: new Set() }
      }
      return next
    })
    if (changedModes.includes(tableModeRef.current)) setPipeTags('')
  }, [tablesByMode])

  // Persist the active search/workbench view for this browser tab so a reload or an
  // Edge sleeping-tab discard (which reloads the tab when you come back) restores it.
  const sessionSnapshot = useMemo(() => buildSearchSession({
    page,
    action,
    plugin,
    instance,
    query,
    querySpecials,
    url,
    lastSearchCommand,
    tablesByMode,
    selectedRowsByMode: Object.fromEntries(
      Object.entries(selectedRowsByMode).map(([mode, rows]) => [mode, Array.from(rows)]),
    ),
    detailsBackByMode,
    ...(savedSearchScope ? { savedSearchScope } : {}),
  }), [page, action, plugin, instance, query, querySpecials, url, lastSearchCommand, tablesByMode, selectedRowsByMode, detailsBackByMode, savedSearchScope])
  const sessionSnapshotRef = useRef(sessionSnapshot)
  sessionSnapshotRef.current = sessionSnapshot
  const pendingRestoredSearchRef = useRef(shouldRerunRestoredSearch(restoredSession))
  useEffect(() => {
    // Don't overwrite a saved session while its omitted results are still being re-fetched.
    if (pendingRestoredSearchRef.current) return
    saveSearchSession(sessionSnapshot)
  }, [sessionSnapshot])
  useEffect(() => {
    const flush = () => {
      if (!pendingRestoredSearchRef.current) saveSearchSession(sessionSnapshotRef.current)
    }
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush() }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])
  useEffect(() => {
    if (!pendingRestoredSearchRef.current || !online) return
    const command = restoredSession?.lastSearchCommand || ''
    if (!command) {
      pendingRestoredSearchRef.current = false
      return
    }
    void (async () => {
      try {
        const data = await postApi(apiUrl, '/search', { command }, token)
        setTable(resultTable(data), 'search')
      } catch {
        // Leave the restored query in place so the user can search again.
      } finally {
        // Allow saving again (the snapshot effect re-runs when the table arrives).
        pendingRestoredSearchRef.current = false
        saveSearchSession(sessionSnapshotRef.current)
      }
    })()
  }, [online, apiUrl, token, restoredSession, setTable])

  const toggleRow = useCallback((index: number) => {
    setSelectedRows((prev) => {
      const next = new Set(prev)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }, [])

  const clearSelection = useCallback(() => {
    setSelectedRows(new Set())
  }, [])

  async function connectToApi(nextUrl: string, nextToken: string) {
    const base = normalizeApiUrl(nextUrl)
    const cleanToken = nextToken.trim()
    if (Array.from(cleanToken).some((ch) => ch.charCodeAt(0) > 255 || ch === '\n' || ch === '\r')) {
      throw new Error('The token contains invalid characters. Copy the current API token and enter it again.')
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 15000)
    try {
      await refresh(base, cleanToken, controller.signal)
    } catch (err) {
      setOnline(false)
      throw await diagnoseConnectionError(err, base, window.location)
    } finally {
      window.clearTimeout(timer)
    }
    localStorage.setItem(STORAGE_URL_KEY, base)
    localStorage.setItem(STORAGE_TOKEN_KEY, cleanToken)
    setApiUrl(base)
    setToken(cleanToken)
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

  async function clearHistory() {
    if (!online || clearingJobsHistory) return
    setClearingJobsHistory(true)
    setError('')
    try {
      await clearJobsHistory()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setClearingJobsHistory(false)
    }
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

  const uploadPlugins = plugins.filter((item) => isUploadPlugin(item) && isConfiguredPlugin(item))
  const searchPlugins = plugins.filter((item) => isSearchPlugin(item) && isConfiguredPlugin(item))
  const isPluginAvailable = useCallback((name: string) => {
    const found = plugins.find((item) => String(item.name || '').toLowerCase() === name.toLowerCase())
    return Boolean(found && found.available !== false && found.configured !== false)
  }, [plugins])
  const mpvAvailable = isPluginAvailable('mpv')
  const bookReaderAvailable = isPluginAvailable('foliate')

  function pluginSupportsAllFilesToggle(name: string) {
    const fields = plugins.find((item) => item.name === name)?.query_fields || []
    return fields.some((field) => (
      String(field.key).toLowerCase() === 'all'
      && Array.isArray(field.choices)
      && field.choices.includes('true')
      && field.choices.includes('false')
    ))
  }

  function chooseScope(nextPlugin: string, nextInstance?: string) {
    const list = instancesFor(nextPlugin)
    const allowAllInstances = action === 'search' && list.length > 0
    let resolvedInstance = nextInstance !== undefined
      ? nextInstance
      : (allowAllInstances ? '*' : (list[0] || ''))
    if (action !== 'search' && resolvedInstance === '*') resolvedInstance = list[0] || ''
    if (nextPlugin !== plugin) setQuerySpecials({})
    setPlugin(nextPlugin)
    setInstance(resolvedInstance)
    writeClientPrefs(apiUrl, { plugin: nextPlugin, instance: resolvedInstance })
    if (action === 'add') {
      setUploadStage(null)
      setStagedSelected(new Set())
    }
  }

  function handlePipePluginChange(name: string) {
    const nextInstance = instancesFor(name)[0] || ''
    setPipePlugin(name)
    setPipeInstance(nextInstance)
    writeClientPrefs(apiUrl, { pipePlugin: name, pipeInstance: nextInstance })
  }

  function handleProbePluginChange(name: string) {
    setProbePlugin(name)
    const list = instancesFor(name)
    const nextInstance = list[0] || ''
    setProbeInstance(nextInstance)
    writeClientPrefs(apiUrl, { probePlugin: name, probeInstance: nextInstance })
  }

  const toggleProbeSelected = useCallback((id: string) => {
    setProbeSelectedIds((prev) => toggleSelectedId(prev, id))
  }, [])

  async function runProbeMultiDownload(scope: 'selected' | 'all') {
    if (!probe) return
    const missingTargetField = probeTargetFields.find(
      (field) => field.required && !String(probeTargetValues[field.key] || '').trim(),
    )
    if (missingTargetField) {
      setError(`${missingTargetField.label || missingTargetField.key} is required for ${probePlugin} downloads.`, 'probe')
      return
    }
    const selectedIds = new Set(probeSelectedIds)
    const rows = scope === 'all'
      ? filteredProbeFormats.filter(isDownloadableProbeRow)
      : probeFormats.filter((row) => selectedIds.has(row.id) && isDownloadableProbeRow(row))
    const urls = probeRowDownloadUrls(rows)
    if (!urls.length) return
    const targetInstances = instancesFor(probePlugin)
    const tagsAllowed = Boolean(plugins.find((item) => item.name === probePlugin)?.supports_tags)
    const targetQuery = Object.entries(probeTargetValues)
      .filter(([key, value]) => key.trim() && String(value || '').trim())
      .map(([key, value]) => {
        const text = String(value).trim()
        const formatted = /[\s,"\[\]]/.test(text) ? `"${text.replace(/"/g, '')}"` : text
        return `${key}:${formatted}`
      })
      .join(',')
    const downloadPlugin = probe.download_plugin !== undefined ? probe.download_plugin : (probe.plugin || 'ytdlp')
    const tokens: string[] = ['file', '-download', ...probeDownloadUrlArgs(urls)]
    if (downloadPlugin && downloadPlugin !== 'direct') tokens.push('-plugin', downloadPlugin)
    tokens.push('|', 'file', '-add', '-plugin', probePlugin)
    if (targetInstances.length > 0) tokens.push('-instance', probeInstance)
    if (targetQuery) tokens.push('-query', targetQuery)
    const tags = tagsAllowed
      ? probeTags.split(/[\n,]/).map((value) => value.trim()).filter(Boolean)
      : []
    if (tags.length && targetInstances.length > 0) {
      tokens.push('|', 'metadata', '-add', '-instance', probeInstance, '-tag', tags.join(','))
    }
    const quoteToken = (token: string) => (
      token === '|' ? '|' : /[\s"|]/.test(token) ? `"${token.replace(/"/g, '')}"` : token
    )
    const nextCommand = tokens.map(quoteToken).join(' ')
    const destinationLabel = `${probePlugin}${targetInstances.length > 0 && probeInstance ? ` / ${probeInstance}` : ''}`
    const countLabel = urls.length === 1
      ? (rows[0]?.label || rows[0]?.id || '1 file')
      : `${urls.length} files`
    setProbe(null)
    setProbeFormat('')
    setProbeSelectedIds([])
    setProbeFilter('all')
    setProbeTags('')
    setProbeOptions({})
    setUrl('')
    setSubmissionNotice(`Download submitted: ${countLabel} → ${destinationLabel}. Track progress at the bottom of the page.`, 'probe')
    setCommand(nextCommand)
    setBusy('run')
    setError('', 'probe')
    try {
      const start = await postApi(apiUrl, '/run', { command: nextCommand, tokens }, token)
      registerJob(start as JobSnapshot)
    } catch (err) {
      setSubmissionNotice('', 'probe')
      setError(err instanceof Error ? err.message : String(err), 'probe')
    } finally {
      setBusy('')
    }
  }

  async function runProbeDownload() {
    if (!probe || !probeFormat) return
    const missingTargetField = probeTargetFields.find(
      (field) => field.required && !String(probeTargetValues[field.key] || '').trim(),
    )
    if (missingTargetField) {
      setError(`${missingTargetField.label || missingTargetField.key} is required for ${probePlugin} downloads.`, 'probe')
      return
    }
    const selectedFormat = probe.formats?.find((row) => row.id === probeFormat)
    const targetInstances = instancesFor(probePlugin)
    const tagsAllowed = Boolean(plugins.find((item) => item.name === probePlugin)?.supports_tags)
    const targetQuery = Object.entries(probeTargetValues)
      .filter(([key, value]) => key.trim() && String(value || '').trim())
      .map(([key, value]) => {
        const text = String(value).trim()
        const formatted = /[\s,"\[\]]/.test(text) ? `"${text.replace(/"/g, '')}"` : text
        return `${key}:${formatted}`
      })
      .join(',')
    const tokens: string[] = []
    if (probeFormat === '__screenshot__') {
      const shotUrl = probe.url || url
      tokens.push('file', '-screenshot', shotUrl, '-query', 'format:webp mode:full')
      tokens.push('|', 'file', '-add', '-plugin', probePlugin)
    } else if (probeFormat === '__borrow__') {
      const borrowSourceUrl = probe.read_url || probe.url || url
      tokens.push('file', '-download', '-url', borrowSourceUrl)
      const quality = probeOptions.quality
      if (quality) tokens.push('-query', `quality:${quality}`)
      tokens.push('-plugin', probe.plugin || 'archiveorg', '|', 'file', '-add', '-plugin', probePlugin)
    } else if (selectedFormat?.url) {
      const sourceUrl = selectedFormat.url || probe.url || url
      const downloadPlugin = probe.download_plugin !== undefined ? probe.download_plugin : (probe.plugin || 'ytdlp')
      tokens.push('file', '-download', '-url', sourceUrl)
      if (downloadPlugin && downloadPlugin !== 'direct') tokens.push('-plugin', downloadPlugin)
      tokens.push('|', 'file', '-add', '-plugin', probePlugin)
    } else {
      const sourceUrl = probe.url || url
      tokens.push(
        'file', '-download', '-url', sourceUrl,
        '-query', `format:${probeFormat}`,
        '-plugin', 'ytdlp',
        '|', 'file', '-add', '-plugin', probePlugin,
      )
    }
    if (targetInstances.length > 0) tokens.push('-instance', probeInstance)
    if (targetQuery) tokens.push('-query', targetQuery)
    const tags = tagsAllowed
      ? probeTags.split(/[\n,]/).map((value) => value.trim()).filter(Boolean)
      : []
    if (tags.length && targetInstances.length > 0) {
      tokens.push('|', 'metadata', '-add', '-instance', probeInstance, '-tag', tags.join(','))
    }
    const quoteToken = (token: string) => (
      token === '|' ? '|' : /[\s"|]/.test(token) ? `"${token.replace(/"/g, '')}"` : token
    )
    const nextCommand = tokens.map(quoteToken).join(' ')
    const formatLabel = selectedFormat?.label || selectedFormat?.id || probeFormat
    const destinationLabel = `${probePlugin}${targetInstances.length > 0 && probeInstance ? ` / ${probeInstance}` : ''}`
    setProbe(null)
    setProbeFormat('')
    setProbeSelectedIds([])
    setProbeFilter('all')
    setProbeTags('')
    setProbeOptions({})
    setUrl('')
    setSubmissionNotice(`Download submitted: ${formatLabel} → ${destinationLabel}. Track progress at the bottom of the page.`, 'probe')
    setCommand(nextCommand)
    setBusy('run')
    setError('', 'probe')
    try {
      const start = await postApi(apiUrl, '/run', { command: nextCommand, tokens }, token)
      registerJob(start as JobSnapshot)
    } catch (err) {
      setSubmissionNotice('', 'probe')
      setError(err instanceof Error ? err.message : String(err), 'probe')
    } finally {
      setBusy('')
    }
  }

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
  const allQueryFields = selectedPlugin?.query_fields || []
  const supportsAllFilesToggle = pluginSupportsAllFilesToggle(plugin)
  const specialFields = allQueryFields.filter((field) => !['instance', 'store', 'all'].includes(String(field.key).toLowerCase()))
  const activeSpecials = specialFields
    .map((field) => ({ ...field, value: String(querySpecials[field.key] || '').trim() }))
    .filter((field) => field.value)

  function composedSearchQuery() {
    const parts: string[] = []
    const allValue = String(querySpecials.all || '').trim()
    if (supportsAllFilesToggle && allValue) parts.push(`all:${allValue}`)
    for (const field of activeSpecials) parts.push(`${field.key}:${field.value}`)
    const free = query.trim()
    if (parts.length && free) return `${parts.join(', ')}, ${free}`
    if (parts.length) return parts.join(', ')
    return free
  }

  function builtCommand() {
    const quoted = (value: string) => `"${value.replace(/"/g, '')}"`
    const searchInstanceArg = instance ? ` -instance ${quoted(instance)}` : ''
    const targetInstanceArg = instance && instance !== '*' ? ` -instance ${quoted(instance)}` : ''
    if (action === 'search') {
      return `file -search ${quoted(composedSearchQuery())}${plugin ? ` -plugin ${plugin}` : ''}${searchInstanceArg}`
    }
    if (action === 'probe') {
      return url.trim() ? `probe ${quoted(url)}` : ''
    }
    if (action === 'add') {
      const targetQuery = Object.entries(uploadTargetValues)
        .filter(([key, value]) => key.trim() && String(value || '').trim())
        .map(([key, value]) => `${key}:${String(value).trim()}`)
        .join(',')
      return uploadPath.trim()
        ? `file -add ${quoted(uploadPath)} -plugin ${plugin || defaultStore}${targetInstanceArg}${targetQuery ? ` -query ${quoted(targetQuery)}` : ''}`
        : ''
    }
    return `file -download -url ${quoted(url)} | file -add -plugin ${plugin || defaultStore}${targetInstanceArg}`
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
    setProbeSelectedIds([])
    setProbeFilter('all')
    setProbeTags('')
    setProbeOptions({})
    setSubmissionNotice('', 'probe')
    setBusy('probe')
    setError('', 'probe')
    writeDetailsBack('probe', [])
    setTable(null, 'probe')
    try {
      const data = await postApi(apiUrl, '/probe', { url: probeUrl }, token)
      setProbe(data)
      if (Array.isArray(data.result_table?.columns) && data.result_table.columns.length) {
        setTable(resultTable(data.result_table), 'probe')
      }
      const nativeFormats = Array.isArray(data.formats) ? data.formats : []
      const playlistDefault = data.playlist
        ? nativeFormats.find((row: { id?: string }) => row.id === '720')?.id || nativeFormats[0]?.id || ''
        : ''
      setProbeFormat(nativeFormats.length === 1 ? nativeFormats[0].id : playlistDefault)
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
      setError(err instanceof Error ? err.message : String(err), 'probe')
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
      const data = await postApi(apiUrl, '/upload/stage', { path, plugin, instance: instance === '*' ? '' : instance }, token)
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
        plugin: uploadStage.plugin || plugin || defaultStore,
        instance: uploadStage.instance ?? (instance === '*' ? '' : instance),
        targets: uploadTargetValues,
        tags,
      }, token)
      registerJob(data as JobSnapshot)
      const destination = `${uploadStage.plugin || plugin || defaultStore}${uploadStage.instance ? ` / ${uploadStage.instance}` : ''}`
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

  useEffect(() => {
    setDeleteClipCount(0)
    setDeleteClipsToo(false)
    if (!deleteDialogOpen || deleteKind === 'file') return
    let cancelled = false
    const hashes = deleteKind === 'hydrus'
      ? [deleteHydrusHash]
      : deleteBulkIndices.map((idx) => String(playbackMetaFromRow(table?.rows?.[idx]).hash || '')).filter(Boolean)
    const instance = deleteKind === 'hydrus' ? deleteHydrusInstance : String(playbackMetaFromRow(table?.rows?.[deleteBulkIndices[0]]).instance || '')
    if (!hashes.length) return
    deletePreview(apiUrl, token, instance, hashes).then((count) => { if (!cancelled) setDeleteClipCount(count) }).catch(() => {})
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deleteDialogOpen, deleteKind, deleteHydrusHash, deleteHydrusInstance, deleteBulkIndices])

  async function confirmDelete() {
    if (deleteKind === 'file' && !deleteTargetPath) return
    if (deleteKind === 'hydrus' && (!deleteHydrusHash || !deleteHydrusInstance)) return
    if (deleteKind === 'hydrus-bulk' && !deleteBulkIndices.length) return
    setDeletingFile(true)
    setError('')
    try {
      if (deleteKind === 'hydrus-bulk') {
        const data = await postApi(apiUrl, '/items/delete', { indices: deleteBulkIndices, delete_clips: deleteClipsToo }, token)
        setDeleteDialogOpen(false)
        setDeleteBulkIndices([])
        setSelectedRows(new Set())
        if (Array.isArray(data.columns) || Array.isArray(data.rows) || typeof data.title === 'string') {
          setTable(resultTable(data))
        } else {
          setTable((prev) => (prev ? { ...prev, details: undefined, message: String(data.message || 'Deleted selected items.') } : prev))
        }
        if (data.ok === false && data.error) setError(String(data.error))
      } else if (deleteKind === 'hydrus') {
        const data = await postApi(apiUrl, '/item/delete', {
          plugin: deleteHydrusPlugin || defaultStore,
          hash: deleteHydrusHash,
          instance: deleteHydrusInstance,
          delete_clips: deleteClipsToo,
        }, token)
        setDeleteDialogOpen(false)
        setDeleteHydrusHash('')
        setDeleteHydrusInstance('')
        if (Array.isArray(data.columns) || Array.isArray(data.rows) || typeof data.title === 'string') {
          setTable(resultTable(data))
        } else {
          setTable((prev) => (prev ? { ...prev, details: undefined, message: String(data.message || `Deleted item ${deleteHydrusHash.slice(0, 12)}…`) } : prev))
        }
      } else {
        const deletedPath = deleteTargetPath
        const data = await postApi(apiUrl, '/file/delete', {
          path: deletedPath,
          instance: table?.details?.target?.instance || undefined,
          hash: table?.details?.target?.hash || undefined,
        }, token)
        const deletedName = deletedPath.split(/[\\/]/).pop() || deletedPath
        setDeleteDialogOpen(false)
        setDeleteTargetPath('')
        setSelectedRows(new Set())
        if (Array.isArray(data.columns) || Array.isArray(data.rows) || typeof data.title === 'string') {
          setTable(resultTable({ ...data, message: data.message || `Deleted file: ${deletedPath}` }))
        } else {
          setTable((prev) => {
            if (!prev) return prev
            const rows = prev.rows.filter((row) => !row.some((cell) => (
              String(cell) === deletedPath || String(cell) === deletedName
            )))
            const removed = prev.rows.length - rows.length
            const total = typeof prev.total === 'number' ? Math.max(0, prev.total - removed) : prev.total
            return {
              ...prev,
              rows,
              total,
              details: undefined,
              message: String(data.message || `Deleted file: ${deletedPath}`),
            }
          })
        }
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

  function pluginRoutePath(pluginName: string, method: string, subpath: string, fallbackPath: string): string {
    const entry = plugins.find((item) => item.name === pluginName)
    const routes = entry?.http_routes || []
    const normMethod = method.toUpperCase()
    const normSub = subpath.startsWith('/') ? subpath : `/${subpath}`
    const match = routes.find(
      (route) =>
        (route.method.toUpperCase() === normMethod || route.method.toUpperCase() === 'ANY')
        && route.subpath === normSub,
    )
    return match?.path || fallbackPath
  }

  async function extractOcr() {
    setBusy('ocr')
    setError('')
    setOcrText('')
    try {
      if (detailTextNoteTarget) {
        // Hydrus book: extract its text and store it in the Hydrus note "text".
        const hash = detailPlaybackMeta.hash || String(table?.details?.target?.hash || '')
        const instance = detailPlaybackMeta.instance || String(table?.details?.target?.instance || '')
        const request = { path: detailPathValue, hash, instance }
        let result = await saveTextNote(apiUrl, token, request)
        if (result.exists && !result.saved) {
          const replace = window.confirm('This file already has a "text" note in Hydrus. Overwrite it with the extracted text?')
          if (!replace) {
            setOcrText('Kept the existing "text" note.')
            return
          }
          result = await saveTextNote(apiUrl, token, { ...request, overwrite: true })
        }
        setOcrText(String(result.message || (result.saved ? 'Saved to the Hydrus note "text".' : 'Nothing was saved.')))
        return
      }
      const ocrPath = pluginRoutePath('ocr', 'POST', '/note', '/ocr/note')
      const data = await postApi(apiUrl, ocrPath, {
        hash: detailPlaybackMeta.hash,
        instance: detailPlaybackMeta.instance,
        path: detailPathValue,
      }, token)
      setOcrText(String(data.text || data.message || 'No text found.'))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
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


  const selectedIndices = useMemo(() => Array.from(selectedRows).sort((a, b) => a - b), [selectedRows])
  const selectedActions = useMemo(() => selectedIndices.map((rowIndex) => table?.actions[rowIndex - 1]), [selectedIndices, table])
  const anyNeedsDestination = useMemo(() => selectedActions.some((item) => Boolean(item?.needs_destination)), [selectedActions])
  const pipeTagsAllowed = Boolean(plugins.find((item) => item.name === pipePlugin)?.supports_tags)

  async function runPipe() {
    if (!selectedIndices.length) return
    setBusy('run')
    setError('')
    try {
      const missingTargetField = pipeTargetFields.find(
        (field) => field.required && !String(pipeTargetValues[field.key] || '').trim(),
      )
      if (missingTargetField) {
        throw new Error(`${missingTargetField.label || missingTargetField.key} is required for ${pipePlugin}${pipeInstance ? ` / ${pipeInstance}` : ''}.`)
      }
      const targets = Object.fromEntries(
        Object.entries(pipeTargetValues)
          .map(([key, value]) => [key, String(value || '').trim()])
          .filter(([key, value]) => key.trim() && value),
      )
      const tags = pipeTagsAllowed
        ? pipeTags.split(/[\n,]/).map((value) => value.trim()).filter(Boolean)
        : []
      const start = await postApi(apiUrl, '/pipe', {
        indices: selectedIndices,
        action: 'add',
        plugin: pipePlugin,
        instance: pipeInstance,
        tags,
        targets,
        format: probe?.playlist ? probeFormat : '',
      }, token)
      registerJob(start as JobSnapshot)
      const destination = `${pipePlugin || 'plugin'}${pipeInstance ? ` / ${pipeInstance}` : ''}`
      setSubmissionNotice(`Submitted ${selectedIndices.length} item(s) → ${destination}. Track progress at the bottom of the page.`)
      setSelectedRows(new Set())
      setPipeTags('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  async function copyCurrentItem() {
    if (!pipePlugin) return
    setBusy('run')
    setError('')
    try {
      const missingTargetField = pipeTargetFields.find(
        (field) => field.required && !String(pipeTargetValues[field.key] || '').trim(),
      )
      if (missingTargetField) {
        throw new Error(`${missingTargetField.label || missingTargetField.key} is required for ${pipePlugin}${pipeInstance ? ` / ${pipeInstance}` : ''}.`)
      }
      const targets = Object.fromEntries(
        Object.entries(pipeTargetValues)
          .map(([key, value]) => [key, String(value || '').trim()])
          .filter(([key, value]) => key.trim() && value),
      )
      const tags = pipeTagsAllowed
        ? pipeTags.split(/[\n,]/).map((value) => value.trim()).filter(Boolean)
        : []
      const start = await postApi(apiUrl, '/pipe', {
        index: 1,
        action: 'add',
        plugin: pipePlugin,
        instance: pipeInstance,
        tags,
        targets,
      }, token)
      registerJob(start as JobSnapshot)
      const destination = `${pipePlugin || 'plugin'}${pipeInstance ? ` / ${pipeInstance}` : ''}`
      setSubmissionNotice(`Copy submitted: ${detailTitle || 'current item'} → ${destination}. Track progress at the bottom of the page.`)
      setPipeTags('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }

  const playInMpv = useCallback(async (path: string, meta?: PlaybackMeta) => {
    if (!online || !mpvAvailable || busy === 'mpv') return
    setBusy('mpv')
    setError('')
    try {
      const device = currentDeviceInfo()
      const baseUrl = browserApiBase(apiUrl)
      if (resolveMpvPlaybackTarget(loadMpvPlaybackSetting(), baseUrl, device) === 'device') {
        const platform = detectClientPlatform(device)
        const data = await postApi(apiUrl, '/mpv/client-link', clientLinkRequest(path, meta, platform, baseUrl), token)
        const link = validateClientLink(data, platform)
        openClientPlayer(link, setMpvClientLink)
        return
      }
      const mpvEntry = plugins.find((item) => item.name === 'mpv')
      const mpvMatch = (mpvEntry?.http_routes || []).find(
        (route) =>
          (route.method.toUpperCase() === 'POST' || route.method.toUpperCase() === 'ANY')
          && route.subpath === '/play',
      )
      const mpvPath = mpvMatch?.path || '/mpv/play'
      await postApi(apiUrl, mpvPath, {
        path,
        title: meta?.title || undefined,
        instance: meta?.instance || undefined,
        hash: meta?.hash || undefined,
      }, token)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }, [online, mpvAvailable, busy, apiUrl, token, plugins])

  const openBook = useCallback((path: string, meta?: PlaybackMeta, goto?: string | ReaderTarget) => {
    if (!online || !bookReaderAvailable) return
    const filename = bookFilenameForTarget(path, meta?.title, meta?.mime, meta?.ext)
    const params = new URLSearchParams({ token, filename })
    if (isLocalPath(path)) params.set('path', path)
    else {
      params.set('url', path)
      if (meta?.instance) params.set('instance', meta.instance)
      if (meta?.hash) params.set('hash', meta.hash)
    }
    const fileUrl = `${apiUrl.replace(/\/+$/, '')}/reader/file?${params.toString()}`
    const readerUrl = new URL(`${apiUrl.replace(/\/+$/, '')}/reader.html`)
    readerUrl.searchParams.set('src', fileUrl)
    readerUrl.searchParams.set('filename', filename)
    readerUrl.searchParams.set('mime', meta?.mime || '')
    readerUrl.searchParams.set('title', meta?.title || filename)
    // Lets the reader store bookmarks in the Hydrus note "bookmarks" on this file.
    if (meta?.hash) readerUrl.searchParams.set('hash', meta.hash)
    if (meta?.instance) readerUrl.searchParams.set('instance', meta.instance)
    // The reader is served by the API; tell it where this GUI lives.
    readerUrl.searchParams.set('gui', currentGuiUrl())
    setReaderTarget(readerUrl.searchParams, goto)
    window.open(readerUrl.toString(), '_blank', 'noopener')
  }, [online, bookReaderAvailable, apiUrl, token])

  const playbackMetaFromRow = useCallback((row?: string[]) => {
    if (!row || !table) return {}
    const lookup = (names: string[]) => {
      const idx = table.columns.findIndex((column) => names.includes(String(column || '').trim().toLowerCase()))
      return idx >= 0 ? String(row[idx] ?? '') : ''
    }
    return {
      title: lookup(['title', 'name']),
      instance: lookup(['instance', 'store']),
      hash: lookup(['hash']),
      mime: lookup(['mime', 'type']),
      ext: lookup(['ext', 'extension']),
    }
  }, [table])

  const renderCellValue = useCallback((value: string, row?: string[]) => {
    const text = String(value ?? '')
    if (isLocalPath(text) || /^https?:\/\//i.test(text)) {
      const meta = playbackMetaFromRow(row)
      if (bookReaderAvailable && isBookTarget(text, meta.mime, meta.ext)) {
        return (
          <Tooltip title="Open in ebook reader">
            <Link
              component="span"
              role="button"
              tabIndex={0}
              aria-label={`Open ${text} in ebook reader`}
              onClick={(event) => {
                if (hasActiveTextSelection()) return
                event.preventDefault()
                openBook(text, meta)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  openBook(text, meta)
                }
              }}
              sx={{ wordBreak: 'break-all', textAlign: 'left', userSelect: 'text' }}
            >
              {text}
            </Link>
          </Tooltip>
        )
      }
      return (
        <MpvMediaLink
          path={text}
          meta={meta}
          apiUrl={apiUrl}
          token={token}
          online={online}
          available={mpvAvailable}
          busy={busy === 'mpv'}
          onPlay={(target, meta) => void playInMpv(target, meta)}
        />
      )
    }
    return text
  }, [playbackMetaFromRow, apiUrl, token, online, mpvAvailable, bookReaderAvailable, busy, playInMpv, openBook])


  async function scrapeItems(indices: number[]) {
    if (!indices.length || !online || busy === 'run') return
    setBusy('run')
    setError('')
    try {
      const start = await postApi(apiUrl, '/pipe', {
        indices,
        action: 'scrape',
      }, token)
      const started = start as JobSnapshot
      registerJob(started)
      setPendingScrapeJobId(String(started.job_id || ''))
      setSubmissionNotice(`Metadata scrape submitted for ${indices.length} item${indices.length === 1 ? '' : 's'}. Track progress at the bottom of the page.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }


  useEffect(() => {
    if (!pendingScrapeJobId || !job || job.job_id !== pendingScrapeJobId) return
    if (job.status === 'completed') {
      const message = String(job.result?.message || '').trim()
      setSubmissionNotice(message || 'Metadata scrape completed.')
      setPendingScrapeJobId('')
    } else if (job.status === 'failed') {
      setPendingScrapeJobId('')
    }
  }, [job, pendingScrapeJobId])

  const restoreReturnPoint = useCallback((mode: string, restored: ResultTable, rows: number[], point: DetailsReturnPoint) => {
    preservedSelectionsRef.current[mode] = { table: restored, rows }
    pendingScrollRestoreRef.current = { table: restored, scrollTop: point.scrollTop, windowScrollY: point.windowScrollY }
    setTable(restored, mode)
    setSelectedRowsByMode((prev) => ({ ...prev, [mode]: new Set(rows) }))
    if (mode === 'search') {
      setQuery(point.query)
      setQuerySpecials(point.querySpecials)
      setLastSearchCommand(point.lastSearchCommand)
    }
  }, [setTable])

  const goBackFromDetails = useCallback(async (fromBrowser = false) => {
    if (detailsBackLockRef.current) return
    const mode = tableModeRef.current || 'search'
    const stack = detailsBackRef.current[mode] || []
    const point = stack[stack.length - 1]
    detailsBackLockRef.current = true
    setBusy('history')
    setError('', messageScopeRef.current)
    try {
      if (point) {
        const restored = await restoreDetailsOrigin(point, mode, {
          online,
          post: (path, body) => postApi(apiUrl, path, body, token),
          normalize: resultTable,
        })
        writeDetailsBack(mode, (detailsBackRef.current[mode] || []).slice(0, -1))
        restoreReturnPoint(mode, restored.table, restored.selectedRows, point)
      } else {
        // Details saved by an older version have no local return point.
        let restored: ResultTable | null = null
        if (online) {
          try {
            const data = await postApi(apiUrl, '/history', { direction: 'previous' }, token)
            if (data.found) {
              const candidate = resultTable(data)
              if (candidate.columns.length || (!isDetailsView(candidate) && !isSearchCommand(navigationContextRef.current.lastSearchCommand))) {
                restored = candidate
              }
            }
          } catch {
            // Fall back to the last search.
          }
          const command = navigationContextRef.current.lastSearchCommand
          if (!restored && mode === 'search' && isSearchCommand(command)) {
            restored = resultTable(await postApi(apiUrl, '/search', { command }, token))
          }
        }
        if (!restored) {
          setError('No previous result table.', messageScopeRef.current)
          return
        }
        setTable(restored, mode)
      }
      if (!fromBrowser) {
        const state = window.history.state
        const depth = (detailsBackRef.current[mode] || []).length
        if (state && state.medeiaDetailsMode === mode && typeof state.medeiaDetailsDepth === 'number' && state.medeiaDetailsDepth > depth) {
          skipDetailsPopRef.current = true
          window.history.back()
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err), messageScopeRef.current)
    } finally {
      detailsBackLockRef.current = false
      setBusy('')
    }
  }, [apiUrl, token, online, setError, setTable, writeDetailsBack, restoreReturnPoint])

  const navigateHistory = useCallback(async (direction: 'previous' | 'next') => {
    const mode = tableModeRef.current || 'search'
    if (direction === 'previous' && detailsBackRef.current[mode]?.length) {
      await goBackFromDetails()
      return
    }
    const origin = direction === 'next' ? captureReturnPoint(mode) : null
    setBusy('history')
    setError('')
    try {
      const data = await postApi(apiUrl, '/history', { direction }, token)
      if (!data.found) {
        setHistoryAvailability((prev) => ({
          previous: direction === 'previous' ? false : prev.previous,
          next: direction === 'next' ? false : prev.next,
        }))
        setError(direction === 'previous' ? 'No previous result table.' : 'No forward history available.')
        return
      }
      const next = resultTable(data)
      if (origin) rememberReturnPoint(mode, undefined, origin, next)
      setTable(next, mode)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }, [apiUrl, token, setError, setTable, goBackFromDetails, captureReturnPoint, rememberReturnPoint])

  // Deep link from the reader: ?details=<sha256>&instance=<store> opens that item's details.
  const detailsLinkHandledRef = useRef(false)
  useEffect(() => {
    if (detailsLinkHandledRef.current || typeof window === 'undefined') return
    const link = parseDetailsLink(window.location.search)
    if (!link) return
    detailsLinkHandledRef.current = true
    const { hash, instance } = link
    const params = new URLSearchParams(window.location.search)
    params.delete('details')
    params.delete('instance')
    params.delete('store')
    const rest = params.toString()
    window.history.replaceState(window.history.state, '', window.location.pathname + (rest ? '?' + rest : '') + window.location.hash)
    // A restored search or the advanced page must not hide the requested item.
    pendingRestoredSearchRef.current = false
    setPage('workbench')
    if (tableModeRef.current !== 'search') {
      tableModeRef.current = 'search'
      setAction('search')
    }
    void openRelatedItem(hash, instance)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const openRelatedItem = useCallback(async (hash: string, instance: string) => {
    const mode = tableModeRef.current || 'search'
    const origin = captureReturnPoint(mode)
    setBusy('run')
    setError('')
    try {
      const data = await fetchDetailsItem(apiUrl, token, instance, hash)
      const next = resultTable(data)
      rememberReturnPoint(mode, 'item', origin, next)
      setTable(next, mode)
      window.scrollTo({ top: 0 })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }, [apiUrl, token, captureReturnPoint, rememberReturnPoint, setError, setTable])

  const selectRow = useCallback(async (index: number) => {
    const mode = tableModeRef.current || 'search'
    const view = navigationContextRef.current.tablesByMode[mode]?.actions?.[index - 1]?.view
    const origin = captureReturnPoint(mode)
    pendingRowSelectionRef.current = null
    setBusy('run')
    setError('')
    try {
      const data = await postApi(apiUrl, '/select', { index }, token)
      if (data.job_id) {
        if (origin) pendingRowSelectionRef.current = { jobId: String(data.job_id), mode, view, origin }
        registerJob(data as JobSnapshot)
        return
      }
      const next = resultTable(data)
      rememberReturnPoint(mode, view, origin, next)
      setTable(next, mode)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy('')
    }
  }, [apiUrl, token, registerJob, setError, setTable, captureReturnPoint, rememberReturnPoint])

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
    const finalCommand = command || builtCommand()
    const isSearch = action === 'search' || /^file\s+-search\b/i.test(finalCommand)
    const directSearch = isSearch && !finalCommand.includes('|')
    // Keep a Search error with Search even if the user switches modes while it runs.
    const searchOwner = directSearch && action === 'search' ? 'search' : undefined
    setBusy(directSearch ? 'search' : 'run')
    setError('', searchOwner)
    try {
      if (directSearch) {
        const data = await postApi(apiUrl, '/search', { command: finalCommand }, token)
        setLastSearchCommand(finalCommand)
        writeDetailsBack('search', [])
        pendingRowSelectionRef.current = null
        setTable(resultTable(data), 'search')
        return
      }
      const start = await postApi(apiUrl, '/run', { command: finalCommand }, token)
      registerJob(start as JobSnapshot)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err), searchOwner)
    } finally {
      setBusy('')
    }
  }

  const tablePagination = useMemo(
    () => computePaginationState({
      rowCount: table?.rows?.length ?? 0,
      total: table?.total,
      limit: table?.limit,
      offset: table?.offset,
    }),
    [table?.rows?.length, table?.total, table?.limit, table?.offset],
  )

  const handlePageChange = useCallback((nextOffset: number, nextLimit: number) => {
    const baseCmd = lastSearchCommand || (action === 'search' ? builtCommand() : '')
    if (!baseCmd || !/^file\s+-search\b/i.test(baseCmd)) return
    const nextCmd = buildPaginatedSearchCommand(baseCmd, { limit: nextLimit, offset: nextOffset })
    if (!nextCmd) return
    void (async () => {
      setBusy('search')
      setError('', 'search')
      try {
        const data = await postApi(apiUrl, '/search', { command: nextCmd }, token)
        clearSelection()
        setLastSearchCommand(nextCmd)
        writeDetailsBack('search', [])
        setTable(resultTable(data), 'search')
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err), 'search')
      } finally {
        setBusy('')
      }
    })()
  }, [lastSearchCommand, action, apiUrl, token, clearSelection, setTable, setError, writeDetailsBack])

  const probeRows = useMemo<string[][]>(() => (probe ? [
    ['Title', probe.title],
    ['Extractor', probe.extractor],
    ['Uploader', probe.uploader],
    ['Duration', formatDuration(Number(probe.duration) || 0)],
    ['Playlist', probe.playlist ? `${probe.entries} entries` : 'no'],
    ['URL', probe.url],
  ] : []), [probe])
  const probeInstances = instancesFor(probePlugin)
  const probeTagsAllowed = Boolean(plugins.find((item) => item.name === probePlugin)?.supports_tags)
  // Derived probe lists are memoized so typing in Tags / destination inputs keeps the same
  // array identities and the memoized probe table can skip re-rendering.
  const nativeProbeFormats = useMemo(() => probe?.formats || [], [probe])
  const probeFormats = useMemo(() => {
    if (!probe?.borrowable) return nativeProbeFormats
    const borrowProbeFormat = {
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
    return [borrowProbeFormat, ...nativeProbeFormats]
  }, [probe, nativeProbeFormats])
  const selectedProbeFormat = useMemo(
    () => probeFormats.find((row) => row.id === probeFormat) || null,
    [probeFormats, probeFormat],
  )
  const filteredProbeFormats = useMemo(
    () => (probeFilter === 'all'
      ? probeFormats
      : probeFormats.filter((row) => (row.kind || 'file') === probeFilter)),
    [probeFormats, probeFilter],
  )
  const probeMultiSelect = useMemo(() => probeAllowsMultiSelect(probe, probeFormats), [probe, probeFormats])
  const probeSelectedIdSet = useMemo(() => selectedIdSetOf(probeSelectedIds), [probeSelectedIds])
  const probeTableResetKey = `${probe?.url || ''}|${probeFilter}|${probeFormats.length}`
  const fileListMode = useMemo(
    () => Boolean(probe?.plugin && probe.plugin !== 'ytdlp')
      || nativeProbeFormats.some((row) => Boolean(row.url || row.label)),
    [probe, nativeProbeFormats],
  )
  const probeKindOptions = useMemo(() => {
    const probeKindOrder = ['borrow', 'video', 'muxed', 'audio', 'text', 'image', 'file', 'screenshot']
    return Array.from(new Set(probeFormats.map((row) => row.kind || 'file'))).sort(
      (a, b) => probeKindOrder.indexOf(a) - probeKindOrder.indexOf(b),
    )
  }, [probeFormats])
  const extraProbeFields = useMemo(() => (probe?.fields || []).filter(
    (field) => !probeRows.some(([label]) => label.toLowerCase() === field.label.toLowerCase()),
  ), [probe, probeRows])
  const bestVideoFormat = useMemo(() => {
    const videoFormats = probeFormats.filter((row) => row.kind === 'video' || row.kind === 'muxed')
    return [...videoFormats].sort((a, b) => ((b.height || 0) - (a.height || 0)) || ((b.size || 0) - (a.size || 0)))[0] || null
  }, [probeFormats])
  const bestAudioFormat = useMemo(() => {
    const audioFormats = probeFormats.filter((row) => row.kind === 'audio')
    return [...audioFormats].sort((a, b) => ((b.size || 0) - (a.size || 0)) || ((b.abr || 0) - (a.abr || 0)))[0] || null
  }, [probeFormats])
  const urlIntent = detectUrlKind(action === 'search' ? query : url)

  const tagEditable = Boolean(table?.details?.capabilities?.tags)
  const urlEditable = Boolean(table?.details?.capabilities?.urls)
  const deleteFileEditable = Boolean(table?.details?.capabilities?.delete_file)
  const deleteItemEditable = Boolean(table?.details?.capabilities?.delete_item)
  const currentUrlLinks = table?.details?.fields?.find((field) => field.label === 'Url')?.links || []
  const hasUrlField = Boolean(table?.details?.fields?.some((field) => field.label === 'Url'))
  const detailTitle = table?.details?.fields?.find((field) => field.label === 'Title')?.value || table?.details?.title || 'Item Details'
  const detailFieldValues: Record<string, string> = {}
  for (const field of table?.details?.fields || []) {
    detailFieldValues[String(field.label || '').trim().toLowerCase()] = String(field.value ?? '')
  }
  const detailPlaybackMeta = {
    title: detailFieldValues['title'] || '',
    instance: detailFieldValues['instance'] || detailFieldValues['store'] || String(table?.details?.target?.instance || ''),
    hash: detailFieldValues['hash'] || String(table?.details?.target?.hash || ''),
    mime: detailFieldValues['mime'] || '',
    ext: detailFieldValues['ext'] || detailFieldValues['extension'] || '',
  }
  const detailPathValue = String(detailFieldValues['path'] || '').trim()
  const detailPlayableTarget = (
    mpvAvailable
    && detailPathValue
    && (isLocalPath(detailPathValue) || /^https?:\/\//i.test(detailPathValue))
    && isMpvPlayableTarget(detailPathValue, detailPlaybackMeta.mime, detailPlaybackMeta.ext)
  ) ? detailPathValue : ''
  const detailImage = (() => {
    const mime = detailPlaybackMeta.mime.toLowerCase()
    const ext = detailPlaybackMeta.ext.toLowerCase().replace(/^\./, '')
    if (mime.startsWith('image/') && !mime.includes('djvu')) return true
    return ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tif', 'tiff'].includes(ext)
  })()
  const detailBookTarget = (
    bookReaderAvailable
    && detailPathValue
    && (isLocalPath(detailPathValue) || /^https?:\/\//i.test(detailPathValue))
    && isBookTarget(detailPathValue, detailPlaybackMeta.mime, detailPlaybackMeta.ext)
  ) ? detailPathValue : ''
  const hasDetails = Boolean(table?.details?.fields?.length || table?.details?.namespace_tags?.length || table?.details?.freeform_tags?.length)
  const hasTable = Boolean(table?.columns?.length && !table?.details?.fields?.length)
  const storePlugins = useMemo(() => plugins.filter((item) => (
    isConfiguredPlugin(item)
    && (item.supports_upload ?? (item.cmdlets || []).includes('add-file'))
    && (item.name === defaultStore
      || item.name === 'local'
      || (item.cmdlets || []).includes('add-file'))
  )), [plugins, defaultStore])
  const detailSourcePlugin = String(
    table?.details?.target?.plugin
    || detailFieldValues['plugin']
    || table?.details?.fields?.find((field) => field.label.toLowerCase() === 'plugin')?.value
    || '',
  ).trim()
  const detailTextNoteTarget = (
    bookReaderAvailable
    && detailSourcePlugin.toLowerCase() === 'hydrusnetwork'
    && Boolean(detailPlaybackMeta.hash || table?.details?.target?.hash)
    && isTextNoteTarget(detailPathValue, detailPlaybackMeta.mime, detailPlaybackMeta.ext)
  )
  const detailSourceInstance = String(
    table?.details?.target?.instance
    || detailFieldValues['instance']
    || detailFieldValues['store']
    || table?.details?.fields?.find((field) => ['instance', 'store'].includes(field.label.toLowerCase()))?.value
    || '',
  ).trim()
  const copySourcePairs: Array<{ plugin: string; instance: string }> = hasDetails
    ? ((detailSourcePlugin || detailSourceInstance) ? [{ plugin: detailSourcePlugin, instance: detailSourceInstance }] : [])
    : selectedIndices.map((rowIndex) => {
      const fromApi = table?.row_sources?.[rowIndex - 1]
      if (fromApi && (fromApi.plugin || fromApi.instance)) {
        return { plugin: String(fromApi.plugin || '').trim(), instance: String(fromApi.instance || '').trim() }
      }
      const columns = table?.columns || []
      const row = table?.rows?.[rowIndex - 1] || []
      const pluginColumn = columns.findIndex((column) => ['plugin', 'provider'].includes(String(column || '').trim().toLowerCase()))
      const instanceColumn = columns.findIndex((column) => ['instance', 'store'].includes(String(column || '').trim().toLowerCase()))
      return {
        plugin: pluginColumn >= 0 ? String(row[pluginColumn] || '').trim() : '',
        instance: instanceColumn >= 0 ? String(row[instanceColumn] || '').trim() : '',
      }
    }).filter((pair) => pair.plugin || pair.instance)
  const isSameDestination = (pluginName: string, instanceName: string) => copySourcePairs.some((source) => {
    if (!source.plugin || source.plugin.toLowerCase() !== pluginName.toLowerCase()) return false
    if (!source.instance || !instanceName) return true
    return source.instance.toLowerCase() === instanceName.toLowerCase()
  })
  const allowedStorePlugins = storePlugins.filter((item) => {
    const list = instancesFor(item.name)
    if (!list.length) return !isSameDestination(item.name, '')
    return list.some((name) => !isSameDestination(item.name, name))
  })
  const pipeInstances = instancesFor(pipePlugin).filter((name) => !isSameDestination(pipePlugin, name))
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
  const showDestinationPanel = rowSelectable && selectedIndices.length > 0 && allowedStorePlugins.length > 0
  const showBulkActionPanel = bulkActionsEditable && selectedIndices.length > 0
  const bulkModeCount = Number(bulkTagEditable) + Number(bulkUrlEditable) + Number(bulkTagEditable)
  const allRowsSelected = useMemo(
    () => Boolean(table?.rows?.length && table.rows.every((_, index) => selectedRows.has(index + 1))),
    [table, selectedRows],
  )
  const someRowsSelected = selectedIndices.length > 0
  const activeJobCount = useMemo(
    () => jobs.filter((item) => item.status === 'queued' || item.status === 'running').length,
    [jobs],
  )
  // Restore the table's scroll position after returning from details.
  useEffect(() => {
    const pending = pendingScrollRestoreRef.current
    if (!pending || !Object.values(tablesByMode).some((item) => item === pending.table)) return
    pendingScrollRestoreRef.current = null
    const apply = () => {
      const container = document.querySelector<HTMLElement>('[data-result-table]')
      if (container) {
        container.scrollTop = pending.scrollTop
        container.dispatchEvent(new Event('scroll'))
      }
      window.scrollTo({ top: pending.windowScrollY })
    }
    apply()
    const frame = window.requestAnimationFrame(apply)
    return () => window.cancelAnimationFrame(frame)
  }, [tablesByMode])

  const detailsBackStack = detailsBackByMode[action] || []
  const topReturnPoint = detailsBackStack[detailsBackStack.length - 1]
  const currentIsDetails = isDetailsView(table)
  const legacyDetails = Boolean(
    !topReturnPoint && table && currentIsDetails && !table.columns.length
    && (historyAvailability.previous || (action === 'search' && isSearchCommand(lastSearchCommand))),
  )
  const showDetailsBack = Boolean(
    table && (
      (topReturnPoint && (currentIsDetails || topReturnPoint.browsed || !table.columns.length))
      || legacyDetails
    )
  )

  // Give opened details a browser-history entry so the browser's Back button
  // returns to the results instead of leaving the GUI.
  const browserDetailsRef = useRef<DetailsBackByMode>(restoredSession?.detailsBackByMode || {})
  const browserHistoryStateRef = useRef<any>(typeof window !== 'undefined' ? window.history.state : null)
  useEffect(() => {
    const previous = browserDetailsRef.current
    browserDetailsRef.current = detailsBackByMode
    for (const [mode, stack] of Object.entries(detailsBackByMode)) {
      if (stack.length > (previous[mode]?.length || 0)) {
        const state = window.history.state
        const base = state && typeof state === 'object' ? state : {}
        const index = typeof base.medeiaHistoryIndex === 'number' ? base.medeiaHistoryIndex : 0
        const next = { ...base, medeiaDetailsMode: mode, medeiaDetailsDepth: stack.length, medeiaHistoryIndex: index + 1 }
        window.history.pushState(next, '')
        browserHistoryStateRef.current = next
      }
    }
  }, [detailsBackByMode])

  const detailsNavigationRef = useRef({ goBackFromDetails, showDetailsBack, page, action, busy })
  detailsNavigationRef.current = { goBackFromDetails, showDetailsBack, page, action, busy }
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const previous = browserHistoryStateRef.current
      browserHistoryStateRef.current = event.state
      if (skipDetailsPopRef.current) {
        skipDetailsPopRef.current = false
        return
      }
      const current = detailsNavigationRef.current
      const mode = tableModeRef.current || 'search'
      const stack = detailsBackRef.current[mode] || []
      const depth = event.state && event.state.medeiaDetailsMode === mode ? Number(event.state.medeiaDetailsDepth || 0) : 0
      const previousIndex = typeof previous?.medeiaHistoryIndex === 'number' ? previous.medeiaHistoryIndex : 0
      const nextIndex = typeof event.state?.medeiaHistoryIndex === 'number' ? event.state.medeiaHistoryIndex : 0
      if (nextIndex > previousIndex) return
      // Earlier entries can still carry details markers after a new search,
      // so use the direction of travel when the entries are indexed.
      const wentBackFromDetails = previous?.medeiaDetailsMode === mode && nextIndex < previousIndex
      if (stack.length && (wentBackFromDetails || depth < stack.length)) {
        if (current.page !== 'workbench') return
        void current.goBackFromDetails(true)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      const current = detailsNavigationRef.current
      if (!current.showDetailsBack || current.page !== 'workbench') return
      if (current.busy === 'run' || current.busy === 'history' || current.busy === 'search') return
      if (document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')) return
      const target = event.target as HTMLElement | null
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
      event.preventDefault()
      void current.goBackFromDetails()
    }
    window.addEventListener('popstate', onPopState)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('popstate', onPopState)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  const handleSelectJob = useCallback((jobId: string) => { void loadJobDetail(jobId) }, [loadJobDetail])
  const handleLoadJobFiles = useCallback(async (selected: JobSnapshot) => {
    try {
      const data = await postApi(apiUrl, '/jobs/load', { job_id: selected.job_id }, token)
      if (data.columns?.length) {
        writeDetailsBack(tableModeRef.current || 'search', [])
        setTable(resultTable(data))
        closeJobs()
      } else {
        setError('No downloadable files are available for that job.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [apiUrl, token, setTable, closeJobs, setError])
  const handleLoadJobResults = useCallback((selected: JobSnapshot) => {
    if (selected.result?.columns?.length) {
      writeDetailsBack(tableModeRef.current || 'search', [])
      setTable(resultTable(selected.result))
      closeJobs()
    }
  }, [setTable, closeJobs])
  function rememberSearchScope() {
    if (action === 'search') {
      setSavedSearchScope({ plugin, instance, querySpecials: { ...querySpecials } })
    }
  }

  function handleNavChange(value: string) {
    if (value === 'advanced') {
      setPage('advanced')
      return
    }
    if (value !== action) rememberSearchScope()
    setPage('workbench')
    setAction(value)
    if (value === 'search') {
      const restored = action !== 'search' ? restoreSearchScope(savedSearchScope, plugins) : null
      if (restored) {
        setPlugin(restored.plugin)
        setInstance(restored.instance)
        setQuerySpecials(restored.querySpecials)
      } else {
        const current = plugins.find((item) => item.name === plugin)
        if (!current || !isSearchPlugin(current) || !isConfiguredPlugin(current)) {
          const preferred = searchPlugins.find((item) => item.name === defaultStore) || searchPlugins[0]
          if (preferred) {
            setPlugin(preferred.name)
            setQuerySpecials({})
            setInstance(preferred.instances?.length ? '*' : '')
          }
        }
      }
    }
    if (value === 'add') {
      const destination = resolveUploadScope({ plugin, instance }, plugins, defaultStore)
      if (destination.changedPlugin) {
        setPlugin(destination.plugin)
        setInstance(destination.instance)
        setQuerySpecials({})
      } else if (instance === '*') {
        const current = plugins.find((item) => item.name === plugin)
        if (current && isUploadPlugin(current) && isConfiguredPlugin(current)) {
          setInstance(destination.instance)
        }
      }
    }
    if (value !== 'add') {
      setUploadStage(null)
      setStagedSelected(new Set())
    }
  }

  const selectedIndicesKey = selectedIndices.join(',')

  useEffect(() => {
    const allowedPlugins = allowedStorePlugins
    if (!allowedPlugins.length) return
    const currentPlugin = allowedPlugins.find((item) => item.name === pipePlugin)
    if (!currentPlugin) {
      const preferred = allowedPlugins.find((item) => item.name === defaultStore) || allowedPlugins[0]
      setPipePlugin(preferred.name)
      const preferredInstances = instancesFor(preferred.name).filter((name) => !isSameDestination(preferred.name, name))
      setPipeInstance(preferredInstances[0] || '')
      return
    }
    const allowedInstances = instancesFor(currentPlugin.name).filter((name) => !isSameDestination(currentPlugin.name, name))
    if (allowedInstances.length > 0) {
      if (!allowedInstances.includes(pipeInstance)) setPipeInstance(allowedInstances[0])
    } else if (!instancesFor(currentPlugin.name).length && pipeInstance) {
      setPipeInstance('')
    }
  }, [selectedIndicesKey, hasDetails, detailSourcePlugin, detailSourceInstance, pipePlugin, pipeInstance, plugins, table, defaultStore])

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
    <Box sx={{ minHeight: '100dvh', pb: page === 'workbench' && hasTable && table ? '12px' : 6 }}>
      <TopNav
        online={online}
        authRequired={authRequired}
        activeJobCount={activeJobCount}
        page={page}
        action={action}
        actionChoices={actionChoices}
        onNavChange={handleNavChange}
        onOpenJobs={openJobs}
        onOpenTools={() => setToolsOpen(true)}
        onOpenPlugins={() => setPluginsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <Container maxWidth="lg" sx={{ pt: { xs: 2, md: 3 }, px: { xs: 1, sm: 2, md: 3 } }}>
        {error ? <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert> : null}
        {submissionNotice ? <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSubmissionNotice('')}>{submissionNotice}</Alert> : null}
        {page === 'workbench' && action === 'probe' && busy === 'probe' ? <Alert severity="info" sx={{ mb: 2 }}>Probing URL…</Alert> : null}

        {page === 'workbench' ? (
          <>
        <WorkbenchCard
          action={action}
          query={query}
          setQuery={setQuery}
          url={url}
          setUrl={setUrl}
          uploadPath={uploadPath}
          pickingPath={pickingPath}
          pickUploadPath={pickUploadPath}
          online={online}
          busy={busy}
          stagingUpload={stagingUpload}
          plugins={action === 'add' ? uploadPlugins : action === 'search' ? searchPlugins : plugins}
          plugin={plugin}
          instance={instance}
          querySpecials={querySpecials}
          setQuerySpecials={setQuerySpecials}
          specialFields={specialFields}
          selectedPlugin={selectedPlugin}
          urlIntent={urlIntent}
          composedSearchQuery={composedSearchQuery}
          runCommand={runCommand}
          runProbe={runProbe}
          stageUpload={stageUpload}
          uploadTargetFields={uploadTargetFields}
          uploadTargetValues={uploadTargetValues}
          setUploadTargetValues={setUploadTargetValues}
          uploadTargetsLoading={uploadTargetsLoading}
          chooseScope={chooseScope}
          onDetectUrlProbe={(value) => {
            rememberSearchScope()
            setAction('probe')
            setQuery('')
            setUrl(value)
            void runProbe(value)
          }}
        />

        {action === 'add' && uploadStage ? (
          <UploadStagingCard
            uploadStage={uploadStage}
            stagedFiles={stagedFiles}
            stagedSelectable={stagedSelectable}
            stagedSelected={stagedSelected}
            setStagedSelected={setStagedSelected}
            stagedSelectedCount={stagedSelectedCount}
            allStagedSelected={allStagedSelected}
            someStagedSelected={someStagedSelected}
            uploadPath={uploadPath}
            plugin={plugin}
            defaultStore={defaultStore}
            instance={instance}
            uploadTagsAllowed={uploadTagsAllowed}
            uploadTags={uploadTags}
            setUploadTags={setUploadTags}
            online={online}
            uploadingSelected={uploadingSelected}
            uploadSelected={uploadSelected}
            toggleStaged={toggleStaged}
            onClear={() => { setUploadStage(null); setStagedSelected(new Set()) }}
          />
        ) : null}

        {action === 'probe' && probe ? (
          <ProbeResultCard
            probe={probe}
            setProbe={setProbe}
            probeRows={probeRows}
            extraProbeFields={extraProbeFields}
            runProbe={runProbe}
            probeOptions={probeOptions}
            setProbeOptions={setProbeOptions}
            probeFormats={probeFormats}
            filteredProbeFormats={filteredProbeFormats}
            probeKindOptions={probeKindOptions}
            probeFilter={probeFilter}
            setProbeFilter={setProbeFilter}
            fileListMode={fileListMode}
            bestVideoFormat={bestVideoFormat}
            bestAudioFormat={bestAudioFormat}
            setProbeFormat={setProbeFormat}
            probeFormat={probeFormat}
            kindLabel={probeKindLabel}
            selectedProbeFormat={selectedProbeFormat}
            probePlugin={probePlugin}
            handleProbePluginChange={handleProbePluginChange}
            probeInstances={probeInstances}
            probeInstance={probeInstance}
            setProbeInstance={setProbeInstance}
            storePlugins={storePlugins}
            online={online}
            busy={busy}
            runProbeDownload={runProbeDownload}
            multiSelect={probeMultiSelect}
            selectedIdSet={probeSelectedIdSet}
            tableResetKey={probeTableResetKey}
            toggleProbeSelected={toggleProbeSelected}
            setProbeSelectedIds={setProbeSelectedIds}
            runProbeMultiDownload={runProbeMultiDownload}
            probeTagsAllowed={probeTagsAllowed}
            probeTags={probeTags}
            setProbeTags={setProbeTags}
            probeTargetFields={probeTargetFields}
            probeTargetValues={probeTargetValues}
            setProbeTargetValues={setProbeTargetValues}
            probeTargetsLoading={probeTargetsLoading}
          />
        ) : null}

        <Card sx={{ mb: hasTable && table && !job ? 0 : 2 }}>
          <CardContent sx={{
            p: { xs: 1, sm: 2, md: 2.5 },
            ...(hasTable && table ? { '&:last-child': { pb: { xs: 2, md: 2 } } } : {}),
          }}>
            <ResultsCardHeader
              table={table}
              job={job}
              online={online}
              busy={busy}
              searching={action === 'probe' ? busy === 'probe' : action === 'search' ? busy === 'search' : false}
              loadingLabel={action === 'probe' ? 'Probing…' : 'Searching…'}
              canGoPrevious={historyAvailability.previous && !showDetailsBack}
              canGoNext={historyAvailability.next}
              navigateHistory={navigateHistory}
            />

            {showDetailsBack ? (
              <Box sx={{ mb: 1.5 }}>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<ArrowBackIcon />}
                  onClick={() => void goBackFromDetails()}
                  disabled={busy === 'history' || busy === 'run' || busy === 'search'}
                  sx={{ '@media (max-width:599.95px)': { minHeight: 44, minWidth: 44 } }}
                >
                  Back to results
                </Button>
              </Box>
            ) : null}

            {hasDetails && table?.details ? (
              <ItemDetailsPanel
                table={table as ResultTable & { details: NonNullable<ResultTable['details']> }}
                hasTable={hasTable}
                detailTitle={detailTitle}
                detailPlaybackMeta={detailPlaybackMeta}
                detailPlayableTarget={detailPlayableTarget}
                detailBookTarget={detailBookTarget}
                openBook={openBook}
                openRelatedItem={openRelatedItem}
                apiUrl={apiUrl}
                token={token}
                online={online}
                mpvAvailable={mpvAvailable}
                bookReaderAvailable={bookReaderAvailable}
                ocrAvailable={detailTextNoteTarget || (detailImage && Boolean(detailPlaybackMeta.hash || detailPathValue))}
                ocrLabel={detailTextNoteTarget ? 'Save text to note' : 'Extract text'}
                ocrText={ocrText}
                extractOcr={extractOcr}
                busy={busy}
                playInMpv={playInMpv}
                tagEditable={tagEditable}
                urlEditable={urlEditable}
                deleteFileEditable={deleteFileEditable}
                deleteItemEditable={deleteItemEditable}
                currentUrlLinks={currentUrlLinks}
                hasUrlField={hasUrlField}
                titleEditing={titleEditing}
                setTitleEditing={setTitleEditing}
                titleDraft={titleDraft}
                setTitleDraft={setTitleDraft}
                editTitle={editTitle}
                urlEditing={urlEditing}
                setUrlEditing={setUrlEditing}
                urlDraft={urlDraft}
                setUrlDraft={setUrlDraft}
                editingUrl={editingUrl}
                setEditingUrl={setEditingUrl}
                editUrls={editUrls}
                setDeleteKind={setDeleteKind}
                setDeleteTargetPath={setDeleteTargetPath}
                setDeleteHydrusHash={setDeleteHydrusHash}
                setDeleteHydrusInstance={setDeleteHydrusInstance}
                setDeleteHydrusPlugin={setDeleteHydrusPlugin}
                defaultStore={defaultStore}
                setDeleteDialogOpen={setDeleteDialogOpen}
                editTags={editTags}
                editingTag={editingTag}
                setEditingTag={setEditingTag}
                tagDraft={tagDraft}
                setTagDraft={setTagDraft}
                storePlugins={allowedStorePlugins}
                pipePlugin={pipePlugin}
                handlePipePluginChange={handlePipePluginChange}
                pipeInstances={pipeInstances}
                pipeInstance={pipeInstance}
                setPipeInstance={setPipeInstance}
                pipeTagsAllowed={pipeTagsAllowed}
                pipeTags={pipeTags}
                setPipeTags={setPipeTags}
                pipeTargetFields={pipeTargetFields}
                pipeTargetValues={pipeTargetValues}
                setPipeTargetValues={setPipeTargetValues}
                pipeTargetsLoading={pipeTargetsLoading}
                copyCurrentItem={copyCurrentItem}
                scrapeItem={() => scrapeItems([1])}
              />
            ) : null}

            {showDestinationPanel ? (
              <DestinationPanel
                anyNeedsDestination={anyNeedsDestination}
                selectedIndices={selectedIndices}
                toggleRow={toggleRow}
                clearSelection={clearSelection}
                storePlugins={allowedStorePlugins}
                pipePlugin={pipePlugin}
                handlePipePluginChange={handlePipePluginChange}
                pipeInstances={pipeInstances}
                pipeInstance={pipeInstance}
                setPipeInstance={setPipeInstance}
                busy={busy}
                runPipe={runPipe}
                pipeTagsAllowed={pipeTagsAllowed}
                pipeTags={pipeTags}
                setPipeTags={setPipeTags}
                pipeTargetFields={pipeTargetFields}
                pipeTargetValues={pipeTargetValues}
                setPipeTargetValues={setPipeTargetValues}
                pipeTargetsLoading={pipeTargetsLoading}
                formatHint={probe?.playlist && probeFormat ? (probe.formats.find((row) => row.id === probeFormat)?.label || probeFormat) : ''}
              />
            ) : null}

            {showBulkActionPanel ? (
              <BulkActionPanel
                selectedIndices={selectedIndices}
                toggleRow={toggleRow}
                clearSelection={clearSelection}
                bulkModeCount={bulkModeCount}
                activeBulkMode={activeBulkMode}
                setBulkActionMode={setBulkActionMode}
                bulkTagEditable={bulkTagEditable}
                bulkUrlEditable={bulkUrlEditable}
                bulkTagMode={bulkTagMode}
                setBulkTagMode={setBulkTagMode}
                bulkTagDraft={bulkTagDraft}
                setBulkTagDraft={setBulkTagDraft}
                editBulkTags={editBulkTags}
                bulkUrlAction={bulkUrlAction}
                setBulkUrlAction={setBulkUrlAction}
                bulkUrlDraft={bulkUrlDraft}
                setBulkUrlDraft={setBulkUrlDraft}
                editBulkUrls={editBulkUrls}
                advancedAction={advancedAction}
                setAdvancedAction={setAdvancedAction}
                advancedTemplates={advancedTemplates}
                setAdvancedTemplates={setAdvancedTemplates}
                advancedPreview={advancedPreview}
                advancedLoading={advancedLoading}
                advancedApplying={advancedApplying}
                applyAdvancedTags={applyAdvancedTags}
                bulkDeleteEditable={bulkDeleteEditable}
                busy={busy}
                setDeleteKind={setDeleteKind}
                setDeleteBulkIndices={setDeleteBulkIndices}
                setDeleteDialogOpen={setDeleteDialogOpen}
                onScrapeSelected={() => scrapeItems(selectedIndices)}
              />
            ) : null}

            {hasTable && table && Boolean(lastSearchCommand) && (tablePagination.showBar || tablePagination.total > 50) ? (
              <TablePaginationBar
                pagination={tablePagination}
                disabled={!online || busy === 'search'}
                onPageChange={handlePageChange}
                hideRangeOnMobile={typeof table.total === 'number' && Number.isFinite(table.total)}
              />
            ) : null}

            {hasTable && table ? (
              <ResultTablePanel
                table={table}
                rowSelectable={rowSelectable}
                selectedRows={selectedRows}
                allRowsSelected={allRowsSelected}
                someRowsSelected={someRowsSelected}
                busy={busy}
                clearSelection={clearSelection}
                setSelectedRows={setSelectedRows}
                toggleRow={toggleRow}
                selectRow={selectRow}
                renderCellValue={renderCellValue}
              />
            ) : null}

            {hasTable && table && !table.rows.length ? (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>No rows returned.</Typography>
            ) : null}
          </CardContent>
        </Card>
          </>
        ) : (
          <>
        <RestoreDeletedTitlesCard apiUrl={apiUrl} token={token} online={online} plugins={plugins} />
        <BulkTagEditorCard apiUrl={apiUrl} token={token} online={online} plugins={plugins} />
        <MultiUrlCard
          multiUrlValues={multiUrlValues}
          multiUrls={multiUrls}
          setMultiUrls={setMultiUrls}
          multiUrlStage={multiUrlStage}
          setMultiUrlStage={setMultiUrlStage}
          multiUrlStagedSelected={multiUrlStagedSelected}
          setMultiUrlStagedSelected={setMultiUrlStagedSelected}
          stageMultiUrls={stageMultiUrls}
          multiUrlStaging={multiUrlStaging}
          online={online}
          multiStagedSelectedCount={multiStagedSelectedCount}
          multiStagedEntries={multiStagedEntries}
          allMultiStagedSelected={allMultiStagedSelected}
          someMultiStagedSelected={someMultiStagedSelected}
          toggleMultiUrlStaged={toggleMultiUrlStaged}
          multiDuplicatePolicy={multiDuplicatePolicy}
          setMultiDuplicatePolicy={setMultiDuplicatePolicy}
          multiMerge={multiMerge}
          setMultiMerge={setMultiMerge}
          multiFormat={multiFormat}
          setMultiFormat={setMultiFormat}
          multiOutputPath={multiOutputPath}
          setMultiOutputPath={setMultiOutputPath}
          pickMultiOutput={pickMultiOutput}
          multiPicking={multiPicking}
          multiDelete={multiDelete}
          setMultiDelete={setMultiDelete}
          plugins={plugins}
          multiPlugin={multiPlugin}
          multiPluginChange={multiPluginChange}
          multiInstanceChoices={multiInstanceChoices}
          multiInstance={multiInstance}
          setMultiInstance={setMultiInstance}
          multiTagsAllowed={multiTagsAllowed}
          multiTags={multiTags}
          setMultiTags={setMultiTags}
          builtMultiCommand={builtMultiCommand}
          runMultiPipeline={runMultiPipeline}
          busy={busy}
          setCommand={setCommand}
        />

        <CommandBuilderAccordion
          commands={commands}
          builderName={builderName}
          selectBuilderCommand={selectBuilderCommand}
          builderSelection={builderSelection}
          setBuilderSelection={setBuilderSelection}
          builderInfo={builderInfo}
          builderArgs={builderArgs}
          builderFlags={builderFlags}
          setBuilderFlags={setBuilderFlags}
          builderValues={builderValues}
          setBuilderValues={setBuilderValues}
          builderExtra={builderExtra}
          setBuilderExtra={setBuilderExtra}
          builtFromBuilder={builtFromBuilder}
          setCommand={setCommand}
          runBuilt={runBuilt}
          online={online}
          busy={busy}
        />

        <PipelineConsoleAccordion
          command={command}
          builtCommand={builtCommand}
          setCommand={setCommand}
          runCommand={runCommand}
          online={online}
          busy={busy}
        />
          </>
        )}

        {job ? <JobProgressPanel key={job.job_id} job={job} showCommand={false} /> : null}
      </Container>

      <MpvClientPlaybackDialog link={mpvClientLink} onClose={() => setMpvClientLink(null)} />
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
      <ToolsDialog
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        apiUrl={apiUrl}
        token={token}
        online={online}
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
          {deleteKind !== 'file' && deleteClipCount > 0 ? (
            <Box sx={{ mt: 1.5 }} data-testid="delete-clips-option">
              <DialogContentText>
                {deleteKind === 'hydrus-bulk' ? 'These items have ' : 'This book has '}{deleteClipCount} screen clip{deleteClipCount === 1 ? '' : 's'}.
              </DialogContentText>
              <FormControlLabel
                control={<Checkbox checked={deleteClipsToo} onChange={(event) => setDeleteClipsToo(event.target.checked)} />}
                label="Also delete the screen clips"
              />
            </Box>
          ) : null}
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
        onSelectJob={handleSelectJob}
        jobDetail={jobDetail}
        onClearHistory={clearHistory}
        clearingHistory={clearingJobsHistory}
        onLoadFiles={handleLoadJobFiles}
        onLoadResults={handleLoadJobResults}
      />
    </Box>
  )
}
