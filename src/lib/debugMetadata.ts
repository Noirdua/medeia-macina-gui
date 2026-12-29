import { authHeaders } from './api.ts'

export function isHydrusDetailsTarget(plugin?: string, instance?: string): boolean {
  const p = String(plugin || '').trim().toLowerCase()
  if (p) return p === 'hydrusnetwork' || p === 'hydrus'
  return String(instance || '').trim().toLowerCase().includes('hydrus')
}

export async function fetchDebugMetadata(apiUrl: string, token: string, instance: string, hash: string) {
  const params = new URLSearchParams({ instance, hash })
  const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/debug-metadata?${params.toString()}`, {
    headers: authHeaders(token),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || data.ok === false) {
    if (response.status === 404 && !data.unsupported) {
      throw new Error(data.error || 'Debug metadata endpoint not found. Update and restart the Medeia API.')
    }
    throw new Error(data.error || `Request failed (${response.status})`)
  }
  return data
}

