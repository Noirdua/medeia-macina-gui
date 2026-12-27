// Helpers for probe-table multi-select and multi-file downloads.
// Kept free of React/MUI imports so they can be unit tested with `node --test`.

export type ProbeSelectionRow = {
  id: string
  url?: string
  kind?: string
  label?: string
}

export type ProbeSelectionInfo = {
  plugin?: string
  extractor?: string
  url?: string
  playlist?: boolean
  selection_mode?: string
  download_plugin?: string
}

const SPECIAL_IDS = new Set(['__borrow__', '__screenshot__'])

/** Borrow and screenshot rows trigger their own single action, never a multi-file download. */
export function isSpecialProbeRow(row: ProbeSelectionRow): boolean {
  const kind = String(row.kind || '').toLowerCase()
  return SPECIAL_IDS.has(String(row.id || '')) || kind === 'borrow' || kind === 'screenshot'
}

/** A row that points at its own downloadable file. */
export function isDownloadableProbeRow(row: ProbeSelectionRow): boolean {
  return !isSpecialProbeRow(row) && Boolean(String(row.url || '').trim())
}

function isYouTubeProbe(probe: ProbeSelectionInfo): boolean {
  const plugin = String(probe.plugin || '').toLowerCase()
  const extractor = String(probe.extractor || '').toLowerCase()
  const url = String(probe.url || '').toLowerCase()
  if (extractor.includes('youtube')) return true
  if (/(^|\/\/|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)\//.test(url)) return true
  // yt-dlp rows are alternative formats/qualities of one video, not separate files.
  return plugin === 'ytdlp' || plugin === 'yt-dlp'
}

/**
 * Multi-select is offered when the probe explicitly says `selection_mode: "multiple"`,
 * or (fallback for plugins that do not send it yet) when a non-YouTube, non-playlist
 * probe lists 2+ downloadable rows that each carry their own distinct direct URL.
 * An explicit `selection_mode: "single"` always keeps radio-button selection.
 */
export function probeAllowsMultiSelect(
  probe: ProbeSelectionInfo | null | undefined,
  rows: ProbeSelectionRow[],
): boolean {
  if (!probe || probe.playlist) return false
  const mode = String(probe.selection_mode || '').trim().toLowerCase()
  if (mode === 'single') return false
  const downloadable = rows.filter((row) => !isSpecialProbeRow(row))
  if (mode === 'multiple') return downloadable.filter(isDownloadableProbeRow).length >= 1
  if (isYouTubeProbe(probe)) return false
  if (downloadable.length < 2) return false
  if (!downloadable.every(isDownloadableProbeRow)) return false
  const urls = downloadable.map((row) => String(row.url || '').trim())
  return new Set(urls).size === urls.length
}

/** Distinct direct URLs of the given rows, in row order, skipping special/non-URL rows. */
export function probeRowDownloadUrls(rows: ProbeSelectionRow[]): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    if (!isDownloadableProbeRow(row)) continue
    const url = String(row.url || '').trim()
    if (seen.has(url)) continue
    seen.add(url)
    out.push(url)
  }
  return out
}

/** `file -download` accepts repeated `-url` flags: ["-url", u1, "-url", u2, ...]. */
export function probeDownloadUrlArgs(urls: string[]): string[] {
  const args: string[] = []
  for (const url of urls) {
    const text = String(url || '').trim()
    if (text) args.push('-url', text)
  }
  return args
}
