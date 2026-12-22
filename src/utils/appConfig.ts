export interface AppRuntimeConfig {
  homeUrl: string | null
}

let configPromise: Promise<AppRuntimeConfig> | null = null

const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/

/**
 * Validates runtime HOME_URL values so only safe same-site paths or http(s) URLs are rendered.
 */
export const sanitizeHomeUrl = (raw: unknown, baseOrigin?: string): string | null => {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed)) return null

  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return null
    const origin =
      baseOrigin ?? (typeof window !== 'undefined' ? window.location.origin : 'http://localhost')
    try {
      const parsed = new URL(trimmed, origin)
      return parsed.origin === origin ? trimmed : null
    } catch {
      return null
    }
  }

  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? trimmed : null
  } catch {
    return null
  }
}

const resolveConfigUrl = (): string => {
  const baseUrl = import.meta.env.BASE_URL || '/'
  if (typeof window !== 'undefined') {
    return new URL('config.json', new URL(baseUrl, window.location.href)).toString()
  }
  return `${baseUrl}config.json`.replace(/\/+/g, '/').replace(':/', '://')
}

/**
 * Loads optional runtime configuration from `./config.json` without failing when absent.
 */
export const loadAppConfig = (): Promise<AppRuntimeConfig> => {
  if (configPromise) return configPromise

  configPromise = (async () => {
    try {
      const response = await fetch(resolveConfigUrl(), { cache: 'no-cache' })
      if (!response.ok) {
        if (response.status >= 500) {
          configPromise = null
        }
        return { homeUrl: null }
      }
      const contentType = response.headers.get('content-type')?.toLowerCase() ?? ''
      if (contentType.includes('text/html')) {
        return { homeUrl: null }
      }
      const data = await response.json()
      const rawHomeUrl = data?.HOME_URL ?? data?.homeUrl
      return { homeUrl: sanitizeHomeUrl(rawHomeUrl) }
    } catch {
      configPromise = null
      return { homeUrl: null }
    }
  })()

  return configPromise
}
