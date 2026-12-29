import type { ResultTable } from '../types'
import { sanitizeDetailsBack, type DetailsBackByMode } from './detailsBack.ts'
import type { SearchScope } from './workbenchNavigation.ts'

/**
 * Keeps the active workbench view (search query, source, result tables, selection)
 * across page reloads in the same browser tab.
 *
 * Edge "Sleeping Tabs" / tab discarding unloads a background tab and reloads it
 * when the user comes back, which otherwise resets every React state value and
 * makes the search results disappear. sessionStorage survives reloads of the
 * same tab and is cleared when the tab is closed, which matches that lifetime.
 *
 * A module-level copy also survives React remounts within the same page load.
 */

export const SEARCH_SESSION_KEY = 'medeia_search_session_v1'
const SESSION_VERSION = 1

export type StorageLike = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export type SearchSessionSnapshot = {
  version: number
  page: 'workbench' | 'advanced'
  action: string
  plugin: string
  instance: string
  query: string
  querySpecials: Record<string, string>
  url: string
  lastSearchCommand: string
  tablesByMode: Record<string, ResultTable | null>
  selectedRowsByMode: Record<string, number[]>
  /** Tables to return to from item details, per workbench mode. */
  detailsBackByMode?: DetailsBackByMode
  /** Search scope saved when leaving Search for another workbench tab. */
  savedSearchScope?: SearchScope
  /** True when the result tables were too large for sessionStorage and were dropped. */
  resultsOmitted?: boolean
}

let memorySnapshot: SearchSessionSnapshot | null = null

function sessionStorageOrNull(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null
  } catch {
    return null
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function sanitizeTables(value: unknown): Record<string, ResultTable | null> {
  if (!isRecord(value)) return {}
  const out: Record<string, ResultTable | null> = {}
  for (const [mode, table] of Object.entries(value)) {
    if (table === null) {
      out[mode] = null
      continue
    }
    if (!isRecord(table) || !Array.isArray(table.columns) || !Array.isArray(table.rows)) continue
    out[mode] = {
      ...(table as unknown as ResultTable),
      columns: table.columns as string[],
      rows: table.rows as string[][],
      actions: Array.isArray(table.actions) ? (table.actions as ResultTable['actions']) : [],
    }
  }
  return out
}

function sanitizeSelection(value: unknown): Record<string, number[]> {
  if (!isRecord(value)) return {}
  const out: Record<string, number[]> = {}
  for (const [mode, list] of Object.entries(value)) {
    if (!Array.isArray(list)) continue
    out[mode] = list.map(Number).filter((n) => Number.isInteger(n) && n > 0)
  }
  return out
}

function sanitizeSpecials(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {}
  const out: Record<string, string> = {}
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string') out[key] = item
  }
  return out
}

export function normalizeSearchSession(value: unknown): SearchSessionSnapshot | null {
  if (!isRecord(value) || value.version !== SESSION_VERSION) return null
  const str = (item: unknown, fallback = '') => (typeof item === 'string' ? item : fallback)
  return {
    version: SESSION_VERSION,
    page: value.page === 'advanced' ? 'advanced' : 'workbench',
    action: str(value.action, 'search') || 'search',
    plugin: str(value.plugin),
    instance: str(value.instance),
    query: str(value.query),
    querySpecials: sanitizeSpecials(value.querySpecials),
    url: str(value.url),
    lastSearchCommand: str(value.lastSearchCommand),
    tablesByMode: sanitizeTables(value.tablesByMode),
    selectedRowsByMode: sanitizeSelection(value.selectedRowsByMode),
    ...(value.detailsBackByMode !== undefined ? { detailsBackByMode: sanitizeDetailsBack(value.detailsBackByMode) } : {}),
    ...(isRecord(value.savedSearchScope)
      && typeof value.savedSearchScope.plugin === 'string'
      && typeof value.savedSearchScope.instance === 'string'
      ? {
          savedSearchScope: {
            plugin: value.savedSearchScope.plugin,
            instance: value.savedSearchScope.instance,
            querySpecials: sanitizeSpecials(value.savedSearchScope.querySpecials),
          },
        }
      : {}),
    resultsOmitted: value.resultsOmitted === true,
  }
}

/** True when the snapshot has nothing worth restoring. */
export function isEmptySearchSession(snapshot: SearchSessionSnapshot): boolean {
  const hasTable = Object.values(snapshot.tablesByMode).some((table) => Boolean(table))
  return !hasTable
    && !snapshot.query
    && !snapshot.url
    && !snapshot.lastSearchCommand
    && !Object.values(snapshot.querySpecials).some(Boolean)
    && snapshot.page === 'workbench'
    && snapshot.action === 'search'
}

export function buildSearchSession(
  input: Omit<SearchSessionSnapshot, 'version' | 'resultsOmitted'>,
): SearchSessionSnapshot {
  return { version: SESSION_VERSION, ...input }
}

function readStored(storage: StorageLike | null): SearchSessionSnapshot | null {
  if (!storage) return null
  try {
    const raw = storage.getItem(SEARCH_SESSION_KEY)
    if (!raw) return null
    return normalizeSearchSession(JSON.parse(raw))
  } catch {
    return null
  }
}

/**
 * Load the saved session. Prefers the in-memory copy (it always has the full
 * result tables) and falls back to sessionStorage (after a reload / tab discard).
 */
export function loadSearchSession(storage: StorageLike | null = sessionStorageOrNull()): SearchSessionSnapshot | null {
  if (memorySnapshot) return memorySnapshot
  const stored = readStored(storage)
  if (stored) memorySnapshot = stored
  return stored
}

export type SaveOutcome = 'memory' | 'full' | 'without-results' | 'cleared' | 'failed'

/**
 * Save the session. Always keeps a full in-memory copy. If sessionStorage
 * rejects the full payload (quota exceeded), stores everything except the
 * result tables and marks resultsOmitted so the GUI can re-run the last search.
 */
export function saveSearchSession(
  snapshot: SearchSessionSnapshot,
  storage: StorageLike | null = sessionStorageOrNull(),
): SaveOutcome {
  if (isEmptySearchSession(snapshot)) {
    memorySnapshot = null
    try { storage?.removeItem(SEARCH_SESSION_KEY) } catch { /* ignore */ }
    return 'cleared'
  }
  memorySnapshot = snapshot
  if (!storage) return 'memory'
  try {
    storage.setItem(SEARCH_SESSION_KEY, JSON.stringify({ ...snapshot, resultsOmitted: false }))
    return 'full'
  } catch {
    // Quota exceeded (large result tables) or storage disabled.
  }
  try {
    const slim: SearchSessionSnapshot = {
      ...snapshot,
      tablesByMode: {},
      selectedRowsByMode: {},
      ...(snapshot.detailsBackByMode !== undefined ? { detailsBackByMode: {} } : {}),
      resultsOmitted: true,
    }
    storage.setItem(SEARCH_SESSION_KEY, JSON.stringify(slim))
    return 'without-results'
  } catch {
    return 'failed'
  }
}

export function clearSearchSession(storage: StorageLike | null = sessionStorageOrNull()): void {
  memorySnapshot = null
  try { storage?.removeItem(SEARCH_SESSION_KEY) } catch { /* ignore */ }
}

/** Test helper: drop only the in-memory copy, simulating a page reload. */
export function forgetInMemorySearchSession(): void {
  memorySnapshot = null
}

/**
 * Whether a restored session should re-run its last search because the result
 * tables could not be stored.
 */
export function shouldRerunRestoredSearch(snapshot: SearchSessionSnapshot | null): boolean {
  if (!snapshot || !snapshot.resultsOmitted) return false
  if (Object.values(snapshot.tablesByMode).some((table) => Boolean(table))) return false
  return /^file\s+-search\b/i.test(snapshot.lastSearchCommand.trim())
}
