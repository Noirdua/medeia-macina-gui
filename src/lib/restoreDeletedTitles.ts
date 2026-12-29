import { authHeaders } from './api.ts'
import { isHydrusDetailsTarget } from './debugMetadata.ts'

export type RestoreTitleSample = {
  hash: string
  title: string
  deleted_titles?: string[]
  deleted_in?: string[]
}

export type RestoreTitlesResult = {
  ok: boolean
  instance?: string
  dry_run: boolean
  files_total?: number
  files_scanned?: number
  count: number
  multiple_deleted_titles?: number
  samples: RestoreTitleSample[]
  target_service?: string
  restored?: number
  failed?: number
  failures?: { hash: string; title?: string; error?: string }[]
}

export type HydrusInstanceChoice = { instance: string; plugin: string }

/** Hydrus instances from the plugin catalog (plugin hydrusnetwork, or instances named *hydrus*). */
export function hydrusInstanceChoices(plugins: { name: string; instances?: string[] }[]): HydrusInstanceChoice[] {
  const out: HydrusInstanceChoice[] = []
  const seen = new Set<string>()
  for (const plugin of plugins || []) {
    for (const instance of plugin.instances || []) {
      const name = String(instance || '').trim()
      if (!name || seen.has(name)) continue
      if (!isHydrusDetailsTarget(plugin.name, name)) continue
      seen.add(name)
      out.push({ instance: name, plugin: plugin.name })
    }
  }
  return out
}

export async function restoreDeletedTitles(
  apiUrl: string,
  token: string,
  instance: string,
  dryRun: boolean,
  sampleLimit = 50,
): Promise<RestoreTitlesResult> {
  const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/maintenance/restore-deleted-titles`, {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify({ instance, dry_run: dryRun, sample_limit: sampleLimit }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || data.ok === false) {
    if (response.status === 404 && !data.unsupported && !data.error?.includes('not available')) {
      throw new Error('Restore deleted titles endpoint not found. Update and restart the Medeia API.')
    }
    if (response.status === 404 && data.unsupported) {
      throw new Error(`${data.error} Update the hydrusnetwork plugin in the plugin manager.`)
    }
    throw new Error(data.error || `Request failed (${response.status})`)
  }
  return { ...data, samples: Array.isArray(data.samples) ? data.samples : [], count: Number(data.count) || 0 }
}

export function restoreButtonLabel(count: number): string {
  return `Restore ${count} title${count === 1 ? '' : 's'}`
}
