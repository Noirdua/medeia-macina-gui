import type { UploadTargetField } from '../types'

export type UploadFieldsTarget = {
  apiUrl: string
  token: string
  plugin: string
  instance: string
}

export type UploadFieldsEntry = Readonly<{
  status: 'loading' | 'ready' | 'error'
  fields: UploadTargetField[]
}>

type RecordEntry = {
  entry: UploadFieldsEntry
  stale: boolean
  request: number
  pending: boolean
}

export const EMPTY_UPLOAD_FIELDS: UploadTargetField[] = []

export function uploadFieldsKey(target: UploadFieldsTarget): string {
  return JSON.stringify([
    target.apiUrl.replace(/\/+$/, ''),
    target.token,
    target.plugin,
    target.instance === '*' ? '' : target.instance,
  ])
}

export function resolveUploadTargetValues(
  fields: UploadTargetField[],
  previous: Record<string, string> = {},
): Record<string, string> {
  const next: Record<string, string> = {}
  for (const field of fields) {
    next[field.key] = previous[field.key] ?? (field.default === undefined || field.default === null ? '' : String(field.default))
  }
  return next
}

/** Destination metadata shared by prefetching and the Upload view. */
export class UploadFieldsCache {
  private records = new Map<string, RecordEntry>()
  private listeners = new Set<() => void>()
  private sequence = 0
  private fetcher: typeof fetch

  constructor(fetcher: typeof fetch = (...args) => fetch(...args)) {
    this.fetcher = fetcher
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private notify() {
    for (const listener of this.listeners) listener()
  }

  get(target: UploadFieldsTarget): UploadFieldsEntry | undefined {
    return this.records.get(uploadFieldsKey(target))?.entry
  }

  /** Keep visible data while marking it for a silent refresh after catalog changes. */
  invalidate() {
    for (const record of this.records.values()) {
      record.stale = true
      record.pending = false
      record.request = ++this.sequence
    }
  }

  async load(target: UploadFieldsTarget, options: { refresh?: boolean } = {}): Promise<void> {
    const key = uploadFieldsKey(target)
    let record = this.records.get(key)
    if (record?.pending) return
    if (record && record.entry.status === 'ready' && !record.stale && !options.refresh) return

    const request = ++this.sequence
    if (!record) {
      record = { entry: { status: 'loading', fields: EMPTY_UPLOAD_FIELDS }, stale: false, request, pending: true }
      this.records.set(key, record)
    } else {
      record.request = request
      record.pending = true
      record.stale = false
      if (record.entry.status === 'error') {
        record.entry = { status: 'loading', fields: EMPTY_UPLOAD_FIELDS }
        this.notify()
      }
    }
    const current = record
    try {
      const params = new URLSearchParams({
        plugin: target.plugin,
        instance: target.instance === '*' ? '' : target.instance,
      })
      const headers: Record<string, string> = {}
      if (target.token) headers['X-Medeia-Token'] = target.token
      const response = await this.fetcher(
        target.apiUrl.replace(/\/+$/, '') + '/upload/fields?' + params.toString(),
        { headers },
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok || data.ok === false) throw new Error(data.error || 'Could not load upload destination fields.')
      if (current.request !== request) return
      const fields: UploadTargetField[] = Array.isArray(data.fields) ? data.fields : []
      current.pending = false
      if (current.entry.status !== 'ready' || JSON.stringify(current.entry.fields) !== JSON.stringify(fields)) {
        current.entry = { status: 'ready', fields }
        this.notify()
      }
    } catch {
      if (current.request !== request) return
      current.pending = false
      if (current.entry.status === 'ready') {
        // A failed background refresh must not remove a destination the user can already see.
        current.stale = true
        return
      }
      current.entry = { status: 'error', fields: EMPTY_UPLOAD_FIELDS }
      this.notify()
    }
  }
}
