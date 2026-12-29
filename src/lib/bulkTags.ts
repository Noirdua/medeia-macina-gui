import { authHeaders } from './api.ts'

export type BulkTagOp = 'add' | 'remove' | 'rename'

export type BulkTagSample = {
  hash: string
  title: string
  before: string[]
  after: string[]
  add?: string[]
  remove?: string[]
}

export type BulkTagsResult = {
  ok: boolean
  instance?: string
  dry_run: boolean
  op: BulkTagOp
  matched: number
  count: number
  samples: BulkTagSample[]
  tag_services?: string[]
  target_service?: string
  changed?: number
  failed?: number
  failures?: { hash: string; title?: string; error?: string }[]
  verified?: number
}

export type BulkTagsRequest = {
  query: string
  op: BulkTagOp
  tags: string[]
  newTag?: string
  service?: string
}

/** Split a tag input on newlines or commas (tags may contain spaces). */
export function parseTagInput(text: string): string[] {
  const out: string[] = []
  for (const part of String(text || '').split(/[\n,]+/)) {
    const tag = part.trim()
    if (tag && !out.some((t) => t.toLowerCase() === tag.toLowerCase())) out.push(tag)
  }
  return out
}

export function bulkApplyLabel(count: number): string {
  return `Apply to ${count} file${count === 1 ? '' : 's'}`
}

export async function bulkEditTags(
  apiUrl: string,
  token: string,
  instance: string,
  request: BulkTagsRequest,
  dryRun: boolean,
  sampleLimit = 50,
): Promise<BulkTagsResult> {
  const response = await fetch(`${apiUrl.replace(/\/+$/, '')}/maintenance/bulk-tags`, {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify({
      instance,
      query: request.query,
      op: request.op,
      tags: request.tags,
      new_tag: request.newTag || undefined,
      service: request.service || 'my tags',
      dry_run: dryRun,
      sample_limit: sampleLimit,
    }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || data.ok === false) {
    if (response.status === 404 && !data.unsupported && !data.error?.includes('not available')) {
      throw new Error('Bulk tag editor endpoint not found. Update and restart the Medeia API.')
    }
    if (response.status === 404 && data.unsupported) {
      throw new Error(`${data.error} Update the hydrusnetwork plugin in the plugin manager.`)
    }
    throw new Error(data.error || `Request failed (${response.status})`)
  }
  return {
    ...data,
    samples: Array.isArray(data.samples) ? data.samples : [],
    count: Number(data.count) || 0,
    matched: Number(data.matched) || 0,
  }
}
