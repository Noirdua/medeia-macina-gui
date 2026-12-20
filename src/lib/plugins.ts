import type { PluginInfo } from '../types'

export function pluginInstances(plugins: PluginInfo[], name: string): string[] {
  return plugins.find((item) => item.name === name)?.instances || []
}

export function pluginSupportsAllFilesToggle(plugins: PluginInfo[], name: string): boolean {
  const fields = plugins.find((item) => item.name === name)?.query_fields || []
  return fields.some((field) => (
    String(field.key).toLowerCase() === 'all'
    && Array.isArray(field.choices)
    && field.choices.includes('true')
    && field.choices.includes('false')
  ))
}
