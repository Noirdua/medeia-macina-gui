import type { PluginInfo } from '../types'

export type WorkbenchScope = {
  plugin: string
  instance: string
}

export type SearchScope = WorkbenchScope & {
  querySpecials: Record<string, string>
}

export function isUploadPlugin(item: PluginInfo) {
  return item.supports_upload ?? (item.cmdlets || []).includes('add-file')
}

export function isSearchPlugin(item: PluginInfo) {
  return item.supports_search ?? (item.cmdlets || []).includes('search-file')
}

export function isConfiguredPlugin(item: PluginInfo) {
  return item.configured !== false && item.available !== false
}

/** The destination Upload will use, shared by navigation and background prefetching. */
export function resolveUploadScope(
  current: WorkbenchScope,
  plugins: PluginInfo[],
  defaultStore: string,
): WorkbenchScope & { changedPlugin: boolean } {
  const selected = plugins.find((item) => item.name === current.plugin)
  if (!selected || !isUploadPlugin(selected) || !isConfiguredPlugin(selected)) {
    const available = plugins.filter((item) => isUploadPlugin(item) && isConfiguredPlugin(item))
    const preferred = available.find((item) => item.name === defaultStore) || available[0]
    if (preferred) {
      return { plugin: preferred.name, instance: preferred.instances?.[0] || '', changedPlugin: true }
    }
    return { ...current, changedPlugin: false }
  }
  if (current.instance === '*') {
    return { plugin: current.plugin, instance: selected.instances?.[0] || '', changedPlugin: false }
  }
  return { ...current, changedPlugin: false }
}

/** Restore the Search tab's own scope, including an empty plugin meaning "Any plugin". */
export function restoreSearchScope(saved: SearchScope | null, plugins: PluginInfo[]): SearchScope | null {
  if (!saved) return null
  if (!saved.plugin) {
    return { plugin: '', instance: '', querySpecials: { ...saved.querySpecials } }
  }
  const selected = plugins.find((item) => item.name === saved.plugin)
  if (!selected || !isSearchPlugin(selected) || !isConfiguredPlugin(selected)) return null
  const instances = selected.instances || []
  const instance = saved.instance === '' || saved.instance === '*' || instances.includes(saved.instance)
    ? saved.instance
    : (instances.length ? '*' : '')
  return { plugin: saved.plugin, instance, querySpecials: { ...saved.querySpecials } }
}
