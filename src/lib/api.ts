import type { ResultPayload, ResultTable } from '../types'

export const STORAGE_URL_KEY = 'medeia_api_url'
export const STORAGE_TOKEN_KEY = 'medeia_api_token'

export function defaultApiUrl() {
  const host = window.location.hostname || '127.0.0.1'
  return `http://${host}:8765`
}

export function formatBytes(size: number) {
  if (!size) return ''
  const units = ['B', 'KB', 'MB', 'GB']
  let value = size
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`
}

export function formatDuration(seconds: number) {
  if (!seconds) return ''
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours) return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

export function isLocalPath(value: string): boolean {
  const text = String(value || '').trim()
  if (!text) return false
  return /^[A-Za-z]:[\\/]/.test(text) || text.startsWith('\\\\') || (text.startsWith('/') && !text.startsWith('//'))
}

export function fileViewUrl(base: string, token: string, path: string): string {
  const params = new URLSearchParams({ path })
  if (token) params.set('token', token)
  return `${base.replace(/\/+$/, '')}/file?${params.toString()}`
}

export function resultTable(data: ResultPayload): ResultTable {
  return {
    title: data.title,
    columns: data.columns || [],
    rows: data.rows || [],
    actions: data.actions || [],
    details: data.details,
    message: data.message,
    bulk: data.bulk,
  }
}

export function authHeaders(token: string, json = false): Record<string, string> {
  const headers: Record<string, string> = {}
  if (json) headers['content-type'] = 'application/json'
  if (token) headers['X-Medeia-Token'] = token
  return headers
}

export async function postApi(base: string, path: string, body: unknown, token: string) {
  const response = await fetch(`${base.replace(/\/+$/, '')}${path}`, {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || data.ok === false) {
    throw new Error(data.error || data.command || `Request failed (${response.status})`)
  }
  return data
}
