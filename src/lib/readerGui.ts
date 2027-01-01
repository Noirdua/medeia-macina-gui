// Base URL of this GUI, without query parameters (which may contain credentials).
export function currentGuiUrl(loc: { origin: string; pathname: string } = window.location): string {
  let path = loc.pathname || '/'
  if (!path.endsWith('/')) path = path.slice(0, path.lastIndexOf('/') + 1)
  return loc.origin + path
}

export function parseDetailsLink(search: string): { hash: string; instance: string } | null {
  const params = new URLSearchParams(search)
  const hash = String(params.get('details') || '').trim().toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(hash)) return null
  return { hash, instance: String(params.get('instance') || params.get('store') || '').trim() }
}
