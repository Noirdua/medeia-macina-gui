export type FormatRow = {
  id: string
  ext: string
  resolution: string
  size: number
  vcodec: string
  acodec: string
  kind?: string
  height?: number
  abr?: number
  label?: string
  url?: string
  format?: string
  source?: string
  type_label?: string
}
export type ProbeField = { label: string; value: string }
export type ProbeOption = { key: string; label?: string; type?: string; choices?: string[]; default?: string }
export type ProbeEdition = {
  edition_id: string
  title?: string
  publish_date?: string
  publishers?: string
  languages?: string
  isbn_10?: string
  isbn_13?: string
  archive_id?: string
  borrowable?: boolean
  status?: string
  current?: boolean
  url?: string
  read_url?: string
  borrow_url?: string
}
export type Probe = {
  title: string
  extractor: string
  uploader: string
  duration: number
  url: string
  playlist: boolean
  entries: number
  formats: FormatRow[]
  warning?: string
  plugin?: string
  download_plugin?: string
  fields?: ProbeField[]
  options?: ProbeOption[]
  editions?: ProbeEdition[]
  borrowable?: boolean
  selection_mode?: string
  media_type?: string
  read_url?: string
  borrow_url?: string
  duplicate_check?: {
    checked?: boolean
    duplicate?: boolean
    count?: number
    summary?: string
    error?: string
    matches?: Array<{
      title?: string
      store?: string
      instance?: string
      hash?: string
      ext?: string
      size?: number
      url?: string
      plugin?: string
    }>
  }
}
export type RowAction = { label: string; command: string; pipe?: boolean; view?: string; auto_stage?: boolean; needs_destination?: boolean }
export type DetailLink = { href: string; label: string }
export type DetailField = { label: string; value: string; href?: string; links?: DetailLink[] }
export type TagGroup = { namespace: string; values: string[] }
export type JobStage = { index: number; label: string; status: string; percent: number; done: number; total: number; state: string }
export type JobTransfer = { label: string; completed: number; total: number; percent: number; state: string; path?: string }
export type ItemDetails = {
  title?: string
  fields: DetailField[]
  links?: DetailLink[]
  tag_groups?: TagGroup[]
  tags?: string[]
  namespace_tags: string[]
  freeform_tags: string[]
  target?: { hash: string; instance: string; plugin?: string }
  capabilities?: {
    tags?: boolean
    urls?: boolean
    title?: boolean
    delete_file?: boolean
    delete_item?: boolean
    delete_plugin?: string
    file_path?: string
    select?: string
  }
}
export type UrlStageMatch = {
  title?: string
  store?: string
  instance?: string
  hash?: string
  ext?: string
  size?: number
  url?: string
  plugin?: string
}
export type UrlStageEntry = {
  index: number
  url: string
  kind?: string
  tool?: string
  label?: string
  ext?: string
  format?: string
  duplicate?: boolean
  duplicate_checked?: boolean
  available?: boolean | null
  status_code?: number | null
  check_error?: string
  matches?: UrlStageMatch[]
}
export type UrlStageResult = {
  ok?: boolean
  urls?: UrlStageEntry[]
  count?: number
  duplicate_count?: number
  duplicate_checked?: boolean
  duplicate_summary?: string
  duplicate_error?: string
}
export type UploadStageFile = {
  index: number
  path: string
  name: string
  relative_path?: string
  ext?: string
  size?: number
  hash?: string
  supported?: boolean
  duplicate_in_store?: boolean
  duplicate_in_selection?: boolean
  duplicate?: boolean
  duplicate_checked?: boolean
}
export type UploadStageResult = {
  ok?: boolean
  path?: string
  kind?: string
  plugin?: string
  instance?: string
  files?: UploadStageFile[]
  count?: number
  duplicate_count?: number
  duplicate_checked?: boolean
  duplicate_error?: string
  skipped_unsupported?: number
  truncated?: boolean
}
export type TagTemplatePreviewItem = {
  index: number
  hash?: string
  instance?: string
  title?: string
  before?: string[]
  after?: string[]
  added?: string[]
  removed?: string[]
  resolved?: string[]
  unresolved?: string[]
}
export type ResultPayload = {
  title?: string
  columns?: string[]
  rows?: string[][]
  actions?: RowAction[]
  details?: ItemDetails
  message?: string
  total?: number
  limit?: number
  offset?: number
  bulk?: { tags?: boolean; urls?: boolean; delete?: boolean }
  row_sources?: { plugin?: string; instance?: string }[]
}
export type JobSnapshot = {
  job_id: string
  number?: number
  status: string
  command: string
  error: string
  percent: number
  status_text: string
  stages: JobStage[]
  transfers: JobTransfer[]
  result?: ResultPayload
  logs?: string
  created?: number
  updated?: number
  started?: number | null
  finished?: number | null
}
export type ResultTable = {
  title?: string
  columns: string[]
  rows: string[][]
  actions: RowAction[]
  details?: ItemDetails
  message?: string
  total?: number
  limit?: number
  offset?: number
  bulk?: { tags?: boolean; urls?: boolean; delete?: boolean }
  row_sources?: { plugin?: string; instance?: string }[]
}
export type QueryField = { key: string; choices: string[] }
export type PluginHttpRoute = { method: string; subpath: string; path: string }
export type PluginInfo = { name: string; label: string; cmdlets: string[]; instances: string[]; query_fields?: QueryField[]; supports_tags?: boolean; supports_upload?: boolean; supports_search?: boolean; configured?: boolean; available?: boolean; http_routes?: PluginHttpRoute[] }
export type ActionInfo = { id: string; flag: string; label: string; needs: string[] }
export type CommandArg = {
  name: string
  type: string
  required: boolean
  description: string
  choices: string[]
  alias: string
  variadic: boolean
  usage: string
  query_only?: boolean
}
export type PluginConfigField = {
  key: string
  label?: string
  type?: string
  default?: unknown
  required?: boolean
  secret?: boolean
  choices?: string[]
  placeholder?: string
  help?: string
  group?: string
}
export type PluginConfigInstance = {
  name: string
  values: Record<string, unknown>
  secret_set: Record<string, boolean>
}
export type AvailablePlugin = {
  name: string
  kind: string
  installed: boolean
  version: string
  author: string
  description: string
  path?: string
  /** Catalog version (same as `version`). */
  available_version?: string
  /** Locally installed PLUGIN_VERSION, or '' when not installed. */
  installed_version?: string
  /** Installed copy differs from the catalog (version or files). */
  update_available?: boolean
  /** Why an update is available: 'version' (newer PLUGIN_VERSION), 'files' (same version, files changed), or ''. */
  update_reason?: 'version' | 'files' | ''
}
export type PluginInstallResult = {
  name: string
  ok: boolean
  status: string
  from?: string
  to?: string
  source?: string
  detail?: string
}
export type PluginConfigEntry = {
  name: string
  label: string
  description: string
  helper?: string
  multi_instance: boolean
  schema: PluginConfigField[]
  values?: Record<string, unknown>
  secret_set?: Record<string, boolean>
  instances?: PluginConfigInstance[]
  config_key?: string
  auth?: { kind?: string; status?: Record<string, unknown> } | null
  /** Locally installed PLUGIN_VERSION. */
  version?: string
}
export type CommandInfo = {
  name: string
  group: string
  summary: string
  usage: string
  aliases: string[]
  args: CommandArg[]
  examples: string[]
}

export type PluginToolField = {
  key: string
  label: string
  type: string
  required: boolean
  placeholder: string
  help: string
  default?: unknown
  choices?: string[]
}

export type PluginTool = {
  plugin: string
  plugin_label: string
  id: string
  label: string
  description: string
  submit_label: string
  ui?: string
  fields: PluginToolField[]
  history?: boolean
  history_entries?: Array<Record<string, unknown>>
  hosters?: string[]
}

export type PluginToolData = Record<string, unknown>

export type UploadTargetField = {
  key: string
  label: string
  type: string
  required: boolean
  placeholder: string
  help: string
  default?: unknown
  choices?: string[]
}
