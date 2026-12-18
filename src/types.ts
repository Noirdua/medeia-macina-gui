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
}
export type Probe = { title: string; extractor: string; uploader: string; duration: number; url: string; playlist: boolean; entries: number; formats: FormatRow[]; warning?: string }
export type RowAction = { label: string; command: string; pipe?: boolean; view?: string; auto_stage?: boolean; needs_destination?: boolean }
export type DetailLink = { href: string; label: string }
export type DetailField = { label: string; value: string; href?: string; links?: DetailLink[] }
export type TagGroup = { namespace: string; values: string[] }
export type JobStage = { index: number; label: string; status: string; percent: number; done: number; total: number; state: string }
export type JobTransfer = { label: string; completed: number; total: number; percent: number; state: string }
export type ItemDetails = {
  title?: string
  fields: DetailField[]
  links?: DetailLink[]
  tag_groups?: TagGroup[]
  tags?: string[]
  namespace_tags: string[]
  freeform_tags: string[]
  target?: { hash: string; instance: string }
  capabilities?: { tags?: boolean; select?: string }
}
export type ResultPayload = {
  title?: string
  columns?: string[]
  rows?: string[][]
  actions?: RowAction[]
  details?: ItemDetails
  message?: string
}
export type JobSnapshot = {
  job_id: string
  status: string
  command: string
  error: string
  percent: number
  status_text: string
  stages: JobStage[]
  transfers: JobTransfer[]
  result?: ResultPayload
  logs?: string
}
export type ResultTable = {
  title?: string
  columns: string[]
  rows: string[][]
  actions: RowAction[]
  details?: ItemDetails
  message?: string
}
export type QueryField = { key: string; choices: string[] }
export type PluginInfo = { name: string; label: string; cmdlets: string[]; instances: string[]; query_fields?: QueryField[]; supports_tags?: boolean }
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
