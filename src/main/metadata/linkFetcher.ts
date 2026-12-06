import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import type { LinkSmartMeta } from '../../shared/types'

export interface LinkMetadataResult {
  title: string | null
  description: string | null
  imageUrl: string | null
  meta: LinkSmartMeta
  fetchStatus: 'ok' | 'failed'
}

export interface FetchLinkOptions {
  timeoutMs?: number
  maxBytes?: number
  lookupIp?: (hostname: string) => Promise<string[]>
  fetchImpl?: typeof fetch
}

const DEFAULT_TIMEOUT_MS = 5000
const DEFAULT_MAX_BYTES = 512 * 1024
const MAX_REDIRECT_HOPS = 3
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
const GITHUB_OWNER_REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{6,32}$/

function isPrivateIpv4Tuple(a: number, b: number): boolean {
  if (a === 127 || a === 10 || a === 0) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  if (a >= 224) return true
  return false
}

function parseIpv6Groups(ip: string): number[] | null {
  let addr = ip
  const lastColon = addr.lastIndexOf(':')
  if (lastColon !== -1 && addr.slice(lastColon + 1).includes('.')) {
    const ipv4Part = addr.slice(lastColon + 1)
    if (isIP(ipv4Part) !== 4) return null
    const octets = ipv4Part.split('.').map(Number)
    const high = ((octets[0] << 8) | octets[1]).toString(16)
    const low = ((octets[2] << 8) | octets[3]).toString(16)
    addr = `${addr.slice(0, lastColon + 1)}${high}:${low}`
  }

  const parts = addr.split('::')
  if (parts.length > 2) return null

  const parseSegment = (segment: string): number[] | null => {
    if (!segment) return []
    const tokens = segment.split(':')
    const values: number[] = []
    for (const token of tokens) {
      if (!/^[0-9a-f]{1,4}$/.test(token)) return null
      values.push(parseInt(token, 16))
    }
    return values
  }

  if (parts.length === 1) {
    const groups = parseSegment(parts[0])
    return groups && groups.length === 8 ? groups : null
  }

  const head = parseSegment(parts[0])
  const tail = parseSegment(parts[1])
  if (!head || !tail) return null
  const missing = 8 - (head.length + tail.length)
  if (missing < 1) return null
  return [...head, ...new Array<number>(missing).fill(0), ...tail]
}

export function isPrivateOrLoopbackIp(ip: string): boolean {
  const withoutZone = ip.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0]
  const normalized = withoutZone.replace(/^::ffff:/, '')
  const version = isIP(normalized)

  if (version === 4) {
    const [a, b] = normalized.split('.').map(Number)
    return isPrivateIpv4Tuple(a, b)
  }

  if (version === 6) {
    const groups = parseIpv6Groups(normalized)
    if (!groups) return true

    const isUnspecified = groups.every((g) => g === 0)
    if (isUnspecified) return true

    const isLoopback = groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1
    if (isLoopback) return true

    // IPv4-mapped (::ffff:0:0/96) or IPv4-compatible (::/96)
    const isIpv4Mapped =
      groups.slice(0, 5).every((g) => g === 0) && (groups[5] === 0xffff || groups[5] === 0)
    if (isIpv4Mapped) {
      const a = (groups[6] >> 8) & 0xff
      const b = groups[6] & 0xff
      return isPrivateIpv4Tuple(a, b)
    }

    // Unique local fc00::/7
    if ((groups[0] & 0xfe00) === 0xfc00) return true
    // Link-local fe80::/10
    if ((groups[0] & 0xffc0) === 0xfe80) return true
    // Multicast ff00::/8
    if ((groups[0] & 0xff00) === 0xff00) return true

    return false
  }

  return true
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (match, hex: string) => {
      const code = parseInt(hex, 16)
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
    })
    .replace(/&#(\d+);/g, (match, num: string) => {
      const code = Number(num)
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match
    })
    .replace(/\s+/g, ' ')
    .trim()
}

function extractMetaMap(html: string): Map<string, string> {
  const map = new Map<string, string>()
  const metaTagRe = /<meta\b[^>]*>/gi
  const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g

  let tagMatch: RegExpExecArray | null
  while ((tagMatch = metaTagRe.exec(html)) !== null) {
    const tag = tagMatch[0]
    let key: string | null = null
    let content: string | null = null

    attrRe.lastIndex = 0
    let attrMatch: RegExpExecArray | null
    while ((attrMatch = attrRe.exec(tag)) !== null) {
      const attrName = attrMatch[1].toLowerCase()
      const attrVal = attrMatch[2] ?? attrMatch[3] ?? ''
      if (attrName === 'property' || attrName === 'name') {
        key = attrVal.trim().toLowerCase()
      } else if (attrName === 'content') {
        content = decodeHtmlEntities(attrVal)
      }
    }

    if (key && content && !map.has(key)) {
      map.set(key, content)
    }
  }

  return map
}

function sanitizeImageUrl(raw: string | null, baseUrl: string): string | null {
  if (!raw) return null
  try {
    const resolved = new URL(raw, baseUrl)
    if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') return null
    return resolved.toString()
  } catch {
    return null
  }
}

export function parseHtmlMetadata(
  html: string,
  baseUrl: string
): { title: string | null; description: string | null; imageUrl: string | null } {
  const metaMap = extractMetaMap(html)
  const ogTitle = metaMap.get('og:title') ?? metaMap.get('twitter:title') ?? null
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const fallbackTitle = titleMatch?.[1] ? decodeHtmlEntities(titleMatch[1]) : null
  const description =
    metaMap.get('og:description') ??
    metaMap.get('twitter:description') ??
    metaMap.get('description') ??
    null
  const rawImage = metaMap.get('og:image') ?? metaMap.get('twitter:image') ?? null

  return {
    title: (ogTitle ?? fallbackTitle)?.slice(0, 240) || null,
    description: description?.slice(0, 400) || null,
    imageUrl: sanitizeImageUrl(rawImage, baseUrl)
  }
}

async function defaultLookupIp(hostname: string): Promise<string[]> {
  const records = await lookup(hostname, { all: true })
  return records.map((r) => r.address)
}

async function assertSafeHostname(
  hostname: string,
  lookupIp: (host: string) => Promise<string[]>
): Promise<boolean> {
  const cleanHost = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '')
  if (
    !cleanHost ||
    cleanHost === 'localhost' ||
    cleanHost.endsWith('.localhost') ||
    cleanHost.endsWith('.local') ||
    cleanHost.endsWith('.internal')
  ) {
    return false
  }
  try {
    const ips = isIP(cleanHost) ? [cleanHost] : await lookupIp(cleanHost)
    return ips.length > 0 && !ips.some((ip) => isPrivateOrLoopbackIp(ip))
  } catch {
    return false
  }
}

export async function readStreamCapped(
  response: Response,
  maxBytes: number = DEFAULT_MAX_BYTES
): Promise<string> {
  const cap = Number.isFinite(maxBytes) ? Math.max(0, Math.floor(maxBytes)) : DEFAULT_MAX_BYTES
  if (cap === 0) {
    await response.body?.cancel().catch(() => {})
    return ''
  }

  if (!response.body) {
    const text = await response.text()
    const bytes = new TextEncoder().encode(text)
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, cap))
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done || !value) break

      const remaining = cap - total
      if (remaining <= 0) {
        await reader.cancel().catch(() => {})
        break
      }

      if (value.byteLength >= remaining) {
        chunks.push(value.subarray(0, remaining))
        total += remaining
        await reader.cancel().catch(() => {})
        break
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

async function fetchSafe(
  targetUrl: string,
  signal: AbortSignal,
  fetchImpl: typeof fetch,
  lookupIp: (host: string) => Promise<string[]>,
  accept: string
): Promise<{ response: Response; finalUrl: string }> {
  let currentParsed: URL
  try {
    currentParsed = new URL(targetUrl)
  } catch {
    throw new Error('Invalid URL')
  }

  if (currentParsed.protocol !== 'http:' && currentParsed.protocol !== 'https:') {
    throw new Error('Blocked non-HTTP(S) URL')
  }

  if (!(await assertSafeHostname(currentParsed.hostname, lookupIp))) {
    throw new Error('Blocked unsafe hostname')
  }

  let currentUrl = currentParsed.toString()
  const visited = new Set<string>([currentUrl])

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    const response = await fetchImpl(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      signal,
      headers: {
        'User-Agent': 'KlipStash/1.0 (+local-desktop-vault)',
        Accept: accept
      }
    })

    if (!REDIRECT_STATUSES.has(response.status)) {
      return { response, finalUrl: currentUrl }
    }

    await response.body?.cancel().catch(() => {})

    if (hop >= MAX_REDIRECT_HOPS) {
      throw new Error('Too many redirects')
    }

    const location = response.headers.get('location')
    if (!location) {
      return { response, finalUrl: currentUrl }
    }

    let nextParsed: URL
    try {
      nextParsed = new URL(location, currentUrl)
    } catch {
      throw new Error('Invalid redirect location')
    }

    if (nextParsed.protocol !== 'http:' && nextParsed.protocol !== 'https:') {
      throw new Error('Blocked non-HTTP(S) redirect target')
    }

    const nextUrl = nextParsed.toString()
    if (visited.has(nextUrl)) {
      throw new Error('Redirect loop detected')
    }

    if (!(await assertSafeHostname(nextParsed.hostname, lookupIp))) {
      throw new Error('Blocked unsafe redirect target')
    }

    visited.add(nextUrl)
    currentUrl = nextUrl
  }

  throw new Error('Too many redirects')
}

export async function fetchLinkMetadata(
  url: string,
  initialMeta: LinkSmartMeta,
  options: FetchLinkOptions = {}
): Promise<LinkMetadataResult> {
  const youtubeThumb =
    initialMeta.kind === 'youtube' && YOUTUBE_VIDEO_ID_RE.test(initialMeta.videoId)
      ? `https://i.ytimg.com/vi/${initialMeta.videoId}/hqdefault.jpg`
      : null

  const failed: LinkMetadataResult = {
    title: null,
    description: null,
    imageUrl: youtubeThumb,
    meta: initialMeta,
    fetchStatus: 'failed'
  }

  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return failed
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return failed

  const lookupIp = options.lookupIp ?? defaultLookupIp
  const fetchImpl = options.fetchImpl ?? fetch
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES

  if (!(await assertSafeHostname(parsed.hostname, lookupIp))) return failed

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS)

  try {
    // Strategy 1: GitHub public repo API
    if (initialMeta.kind === 'github' && GITHUB_OWNER_REPO_RE.test(initialMeta.ownerRepo)) {
      try {
        const { response: apiRes } = await fetchSafe(
          `https://api.github.com/repos/${initialMeta.ownerRepo}`,
          controller.signal,
          fetchImpl,
          lookupIp,
          'application/vnd.github+json'
        )
        if (apiRes.ok) {
          const rawJson = await readStreamCapped(apiRes, maxBytes)
          const json = JSON.parse(rawJson) as {
            full_name?: unknown
            description?: unknown
            stargazers_count?: unknown
            language?: unknown
          }
          if (json && typeof json === 'object') {
            const fullName =
              typeof json.full_name === 'string' && json.full_name.trim()
                ? json.full_name
                : initialMeta.ownerRepo
            const description =
              typeof json.description === 'string' ? json.description : null
            const stars =
              typeof json.stargazers_count === 'number' && Number.isFinite(json.stargazers_count)
                ? json.stargazers_count
                : null
            const language = typeof json.language === 'string' ? json.language : null

            return {
              title: fullName,
              description,
              imageUrl: null,
              meta: {
                kind: 'github',
                ownerRepo: fullName,
                stars,
                language
              },
              fetchStatus: 'ok'
            }
          }
        } else {
          await apiRes.body?.cancel().catch(() => {})
        }
      } catch {
        // Fall back to standard OG HTML fetch below
      }
    }

    // Strategy 2: YouTube oEmbed
    if (initialMeta.kind === 'youtube') {
      try {
        const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(parsed.toString())}&format=json`
        const { response: res } = await fetchSafe(
          oembedUrl,
          controller.signal,
          fetchImpl,
          lookupIp,
          'application/json'
        )
        if (res.ok) {
          const rawJson = await readStreamCapped(res, maxBytes)
          const data = JSON.parse(rawJson) as { title?: unknown; author_name?: unknown }
          if (data && typeof data === 'object') {
            const title = typeof data.title === 'string' ? data.title : null
            const channel =
              typeof data.author_name === 'string' && data.author_name.trim()
                ? data.author_name
                : null

            return {
              title,
              description: channel ? `YouTube · ${channel}` : null,
              imageUrl: youtubeThumb,
              meta: {
                kind: 'youtube',
                videoId: initialMeta.videoId,
                channel
              },
              fetchStatus: 'ok'
            }
          }
        } else {
          await res.body?.cancel().catch(() => {})
        }
      } catch {
        return { ...failed, imageUrl: youtubeThumb }
      }
    }

    // Strategy 3: Generic OG / HTML title fetch (also Threads/X best-effort & GitHub 403 fallback)
    const { response, finalUrl } = await fetchSafe(
      parsed.toString(),
      controller.signal,
      fetchImpl,
      lookupIp,
      'text/html,application/xhtml+xml'
    )
    if (!response.ok) {
      await response.body?.cancel().catch(() => {})
      return failed
    }

    const contentType = response.headers.get('content-type') ?? ''
    if (!contentType.toLowerCase().includes('text/html') && !contentType.toLowerCase().includes('xhtml')) {
      await response.body?.cancel().catch(() => {})
      return failed
    }

    const html = await readStreamCapped(response, maxBytes)
    const metaParsed = parseHtmlMetadata(html, finalUrl)
    if (!metaParsed.title && !metaParsed.description && !metaParsed.imageUrl) {
      return failed
    }

    return {
      ...metaParsed,
      imageUrl: metaParsed.imageUrl ?? youtubeThumb,
      meta: initialMeta,
      fetchStatus: 'ok'
    }
  } catch {
    return failed
  } finally {
    clearTimeout(timeout)
  }
}
