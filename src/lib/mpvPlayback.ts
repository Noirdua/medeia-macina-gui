// Where "Play with mpv" should play: on the API server (host mpv) or on this device.

export type MpvPlaybackSetting = 'auto' | 'device' | 'server'
export type MpvClientPlatform = 'ios' | 'android' | 'desktop'

export const MPV_PLAYBACK_STORAGE_KEY = 'medeia.mpvPlaybackTarget'

export const MPV_PLAYBACK_OPTIONS: { value: MpvPlaybackSetting; label: string; help: string }[] = [
  { value: 'auto', label: 'Auto', help: 'This device on phones, or when the API is on another computer; otherwise the server.' },
  { value: 'device', label: 'This device', help: 'Open a link in this device\'s player app (VLC on iPhone/iPad, mpv-android, mpv-handler on desktop).' },
  { value: 'server', label: 'Server', help: 'Open mpv on the computer running the Medeia API.' },
]

export function normalizeMpvPlaybackSetting(value: unknown): MpvPlaybackSetting {
  const text = String(value ?? '').trim().toLowerCase()
  return text === 'device' || text === 'server' ? text : 'auto'
}

export function loadMpvPlaybackSetting(): MpvPlaybackSetting {
  try {
    return normalizeMpvPlaybackSetting(localStorage.getItem(MPV_PLAYBACK_STORAGE_KEY))
  } catch {
    return 'auto'
  }
}

export function saveMpvPlaybackSetting(value: MpvPlaybackSetting): void {
  try {
    localStorage.setItem(MPV_PLAYBACK_STORAGE_KEY, normalizeMpvPlaybackSetting(value))
  } catch {}
}

export function isLoopbackHost(hostname: string): boolean {
  const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '')
  return host === 'localhost' || host === '::1' || host === '0.0.0.0' || /^127(\.\d{1,3}){3}$/.test(host) || host.endsWith('.localhost')
}

export type DeviceInfo = { userAgent?: string; platform?: string; maxTouchPoints?: number }

export function detectClientPlatform(device: DeviceInfo): MpvClientPlatform {
  const ua = device.userAgent || ''
  const platform = device.platform || ''
  // iPadOS reports itself as a Mac but has a touch screen.
  if (/iPhone|iPod|iPad/i.test(ua) || (/Mac/i.test(platform) && (device.maxTouchPoints || 0) > 1)) return 'ios'
  if (/Android/i.test(ua)) return 'android'
  return 'desktop'
}

export function currentDeviceInfo(): DeviceInfo {
  if (typeof navigator === 'undefined') return {}
  return { userAgent: navigator.userAgent, platform: navigator.platform, maxTouchPoints: navigator.maxTouchPoints }
}

/** True when the API base points at the computer this browser runs on. */
export function apiIsOnThisMachine(apiUrl: string): boolean {
  try {
    return isLoopbackHost(new URL(apiUrl).hostname)
  } catch {
    return false
  }
}

export function resolveMpvPlaybackTarget(
  setting: MpvPlaybackSetting,
  apiUrl: string,
  device: DeviceInfo,
): 'device' | 'server' {
  if (setting === 'device' || setting === 'server') return setting
  if (detectClientPlatform(device) !== 'desktop') return 'device'
  return apiIsOnThisMachine(apiUrl) ? 'server' : 'device'
}

export type MpvClientLink = {
  ok: boolean
  href: string
  stream_url: string
  platform: MpvClientPlatform
  app?: string
  title?: string
  warning?: string
  links?: Partial<Record<MpvClientPlatform, string>>
}

export function clientPlayerName(platform: MpvClientPlatform): string {
  if (platform === 'ios') return 'VLC'
  if (platform === 'android') return 'mpv'
  return 'mpv'
}

export function browserApiBase(apiUrl: string): string {
  return new URL(apiUrl.replace(/\/+$/, '') || window.location.origin, window.location.href).href.replace(/\/+$/, '')
}

export function clientLinkRequest(
  path: string,
  meta: { title?: string; instance?: string; hash?: string; mime?: string; ext?: string } | undefined,
  platform: MpvClientPlatform,
  baseUrl: string,
) {
  return {
    path,
    title: meta?.title || undefined,
    instance: meta?.instance || undefined,
    hash: meta?.hash || undefined,
    mime: meta?.mime || undefined,
    ext: meta?.ext || undefined,
    platform,
    base_url: baseUrl,
  }
}

export function validateClientLink(data: unknown, platform: MpvClientPlatform): MpvClientLink {
  const link = data as Partial<MpvClientLink> | null
  if (!link || typeof link.href !== 'string' || typeof link.stream_url !== 'string'
      || !/^https?:\/\//i.test(link.stream_url)) {
    throw new Error('The mpv plugin did not return a playback link. Update the mpv plugin.')
  }
  const allowed = {
    ios: 'vlc-x-callback://',
    android: 'intent://',
    desktop: 'mpv-handler://',
  }[platform]
  if (!allowed || !link.href.startsWith(allowed)) {
    throw new Error('The mpv plugin returned an unsupported playback link.')
  }
  return { ...link, ok: true, platform } as MpvClientLink
}

let cancelFallback: (() => void) | undefined

export function openClientPlayer(link: MpvClientLink, showFallback: (link: MpvClientLink) => void): void {
  cancelFallback?.()
  let timer = 0
  const cleanup = () => {
    window.clearTimeout(timer)
    document.removeEventListener('visibilitychange', onHide)
    window.removeEventListener('blur', onBlur)
    window.removeEventListener('pagehide', cleanup)
    if (cancelFallback === cleanup) cancelFallback = undefined
  }
  const onHide = () => {
    if (document.visibilityState === 'hidden') cleanup()
  }
  const onBlur = () => cleanup()
  cancelFallback = cleanup
  document.addEventListener('visibilitychange', onHide)
  window.addEventListener('blur', onBlur)
  window.addEventListener('pagehide', cleanup)
  timer = window.setTimeout(() => {
    const visible = document.visibilityState !== 'hidden'
    cleanup()
    if (visible) showFallback(link)
  }, 1200)
  try {
    window.location.href = link.href
  } catch {
    cleanup()
    showFallback(link)
  }
}
