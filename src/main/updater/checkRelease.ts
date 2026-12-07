import type { UpdateCheckResult } from '../../shared/types'

export const GITHUB_LATEST_RELEASE_URL =
  'https://api.github.com/repos/ALIFKA-HUB/klipstash/releases/latest'

const ALLOWED_RELEASE_ORIGIN = 'https://github.com'
const ALLOWED_RELEASE_PATH_PREFIX = '/ALIFKA-HUB/klipstash/releases/'
const DEFAULT_TIMEOUT_MS = 5000
const DEFAULT_MAX_BYTES = 128 * 1024
const DIGITS_RE = /^\d+$/
const PRERELEASE_IDENT_RE = /^[0-9A-Za-z-]+$/

export interface CheckReleaseOptions {
  fetchImpl?: typeof fetch
  timeoutMs?: number
  maxBytes?: number
}

interface ParsedSemver {
  major: number
  minor: number
  patch: number
  prerelease: string[]
}

class PayloadTooLargeError extends Error {
  constructor() {
    super('Release metadata response exceeded size limit.')
    this.name = 'PayloadTooLargeError'
  }
}

function stripLeadingV(raw: string): string {
  const trimmed = raw.trim()
  return trimmed.startsWith('v') || trimmed.startsWith('V') ? trimmed.slice(1) : trimmed
}

function parseSemver(raw: string): ParsedSemver | null {
  const normalized = stripLeadingV(raw)
  if (!normalized) return null

  const plusIdx = normalized.indexOf('+')
  const withoutBuild = plusIdx === -1 ? normalized : normalized.slice(0, plusIdx)
  const dashIdx = withoutBuild.indexOf('-')
  const corePart = dashIdx === -1 ? withoutBuild : withoutBuild.slice(0, dashIdx)
  const prePart = dashIdx === -1 ? '' : withoutBuild.slice(dashIdx + 1)

  const segments = corePart.split('.')
  if (segments.length !== 3) return null
  if (!segments.every((seg) => DIGITS_RE.test(seg))) return null

  const [major, minor, patch] = segments.map((seg) => Number(seg))
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) {
    return null
  }

  let prerelease: string[] = []
  if (dashIdx !== -1) {
    if (!prePart) return null
    const idents = prePart.split('.')
    if (!idents.every((ident) => ident.length > 0 && PRERELEASE_IDENT_RE.test(ident))) {
      return null
    }
    prerelease = idents
  }

  return { major, minor, patch, prerelease }
}

/** Compares two SemVer strings (`-1` if current < latest, `0` if equal, `1` if current > latest). */
export function compareSemver(current: string, latest: string): -1 | 0 | 1 {
  const a = parseSemver(current)
  const b = parseSemver(latest)
  if (!a || !b) {
    throw new Error(`Invalid semantic version comparison: "${current}" vs "${latest}"`)
  }

  if (a.major !== b.major) return a.major < b.major ? -1 : 1
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1
  if (a.patch !== b.patch) return a.patch < b.patch ? -1 : 1

  const aHasPre = a.prerelease.length > 0
  const bHasPre = b.prerelease.length > 0
  if (!aHasPre && !bHasPre) return 0
  if (!aHasPre && bHasPre) return 1
  if (aHasPre && !bHasPre) return -1

  const len = Math.min(a.prerelease.length, b.prerelease.length)
  for (let i = 0; i < len; i++) {
    const aId = a.prerelease[i]
    const bId = b.prerelease[i]
    if (aId === bId) continue

    const aNum = DIGITS_RE.test(aId)
    const bNum = DIGITS_RE.test(bId)
    if (aNum && bNum) {
      return Number(aId) < Number(bId) ? -1 : 1
    }
    if (aNum !== bNum) {
      return aNum ? -1 : 1
    }
    return aId < bId ? -1 : 1
  }

  if (a.prerelease.length === b.prerelease.length) return 0
  return a.prerelease.length < b.prerelease.length ? -1 : 1
}

function validateReleaseUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'https:') return null
    if (parsed.origin !== ALLOWED_RELEASE_ORIGIN) return null
    if (parsed.username !== '' || parsed.password !== '') return null
    if (!parsed.pathname.startsWith(ALLOWED_RELEASE_PATH_PREFIX)) return null
    if (parsed.pathname.length <= ALLOWED_RELEASE_PATH_PREFIX.length) return null
    return parsed.toString()
  } catch {
    return null
  }
}

async function readTextStrictlyCapped(response: Response, maxBytes: number): Promise<string> {
  const cap = Number.isFinite(maxBytes) ? Math.max(1, Math.floor(maxBytes)) : DEFAULT_MAX_BYTES

  const contentLengthHeader = response.headers.get('content-length')
  if (contentLengthHeader && DIGITS_RE.test(contentLengthHeader.trim())) {
    const declared = Number(contentLengthHeader.trim())
    if (declared > cap) {
      await response.body?.cancel().catch(() => {})
      throw new PayloadTooLargeError()
    }
  }

  if (!response.body) {
    const text = await response.text()
    const bytes = new TextEncoder().encode(text)
    if (bytes.byteLength > cap) {
      throw new PayloadTooLargeError()
    }
    return text
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done || !value) break

      if (total + value.byteLength > cap) {
        await reader.cancel().catch(() => {})
        throw new PayloadTooLargeError()
      }

      chunks.push(value)
      total += value.byteLength
    }
  } finally {
    reader.releaseLock()
  }

  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(merged)
}

/** Checks the pinned GitHub Releases API for newer versions of KlipStash. */
export async function checkLatestGitHubRelease(
  currentVersion: string,
  options: CheckReleaseOptions = {}
): Promise<UpdateCheckResult> {
  const normalizedCurrent = stripLeadingV(currentVersion) || currentVersion.trim()
  if (!parseSemver(normalizedCurrent)) {
    return {
      status: 'error',
      currentVersion: normalizedCurrent,
      error: 'Invalid current application version.'
    }
  }

  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetchImpl(GITHUB_LATEST_RELEASE_URL, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'KlipStash-Desktop'
      }
    })

    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel().catch(() => {})
      return {
        status: 'error',
        currentVersion: normalizedCurrent,
        error: 'Unexpected redirect from GitHub Releases API.'
      }
    }

    if (response.status === 404) {
      await response.body?.cancel().catch(() => {})
      return {
        status: 'error',
        currentVersion: normalizedCurrent,
        error: 'No published releases found yet.'
      }
    }

    if (response.status === 403 || response.status === 429) {
      await response.body?.cancel().catch(() => {})
      return {
        status: 'error',
        currentVersion: normalizedCurrent,
        error: 'GitHub API rate limit reached. Try again later.'
      }
    }

    if (!response.ok) {
      await response.body?.cancel().catch(() => {})
      return {
        status: 'error',
        currentVersion: normalizedCurrent,
        error: `GitHub Releases check failed (HTTP ${response.status}).`
      }
    }

    const rawJson = await readTextStrictlyCapped(response, maxBytes)
    const payload = JSON.parse(rawJson) as {
      tag_name?: unknown
      html_url?: unknown
      published_at?: unknown
      draft?: unknown
    }

    if (!payload || typeof payload !== 'object' || payload.draft === true) {
      return {
        status: 'error',
        currentVersion: normalizedCurrent,
        error: 'Invalid release metadata returned by GitHub.'
      }
    }

    const rawTag = typeof payload.tag_name === 'string' ? payload.tag_name : ''
    const latestVersion = stripLeadingV(rawTag)
    if (!parseSemver(latestVersion)) {
      return {
        status: 'error',
        currentVersion: normalizedCurrent,
        error: 'Invalid release version tag returned by GitHub.'
      }
    }

    const releaseUrl = validateReleaseUrl(payload.html_url)
    if (!releaseUrl) {
      return {
        status: 'error',
        currentVersion: normalizedCurrent,
        error: 'Invalid release URL returned by GitHub.'
      }
    }

    const publishedAt =
      typeof payload.published_at === 'string' && payload.published_at.trim()
        ? payload.published_at.trim()
        : undefined

    const cmp = compareSemver(normalizedCurrent, latestVersion)
    return {
      status: cmp < 0 ? 'update-available' : 'up-to-date',
      currentVersion: normalizedCurrent,
      latestVersion,
      releaseUrl,
      ...(publishedAt ? { publishedAt } : {})
    }
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      return {
        status: 'error',
        currentVersion: normalizedCurrent,
        error: err.message
      }
    }
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        status: 'error',
        currentVersion: normalizedCurrent,
        error: 'Update check timed out.'
      }
    }
    if (err instanceof SyntaxError) {
      return {
        status: 'error',
        currentVersion: normalizedCurrent,
        error: 'Invalid release metadata returned by GitHub.'
      }
    }
    return {
      status: 'error',
      currentVersion: normalizedCurrent,
      error: 'Unable to reach GitHub Releases.'
    }
  } finally {
    clearTimeout(timer)
  }
}
