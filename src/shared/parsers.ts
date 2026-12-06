import type { LinkSmartMeta, LinkSource } from './types'

export interface ExtractedUrl {
  url: string
  normalizedUrl: string
  domain: string
  source: LinkSource
  initialMeta: LinkSmartMeta
}

const URL_REGEX = /https?:\/\/[^\s<>"'`]+/gi
const TRAILING_PUNCTUATION_REGEX = /[),.;:!?\]}]+$/
const INLINE_TAG_REGEX = /(?:^|[\s(])#([a-zA-Z][a-zA-Z0-9_-]{0,31})\b/g
const HEX_COLOR_REGEX = /^([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const TAG_BODY_REGEX = /^[a-z][a-z0-9_-]{0,31}$/
const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{6,20}$/

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'igshid',
  'xmt',
  'ref',
  's',
  't'
])

const GITHUB_RESERVED_ROOTS = new Set([
  'trending',
  'explore',
  'topics',
  'settings',
  'notifications',
  'marketplace',
  'orgs',
  'search',
  'sponsors',
  'features',
  'pricing'
])

const X_RESERVED_ROOTS = new Set(['home', 'explore', 'search', 'i', 'intent', 'hashtag'])

const SOURCE_RULES: ReadonlyArray<{
  source: LinkSource
  domains: readonly string[]
  allowSubdomains: boolean
}> = [
  { source: 'GitHub', domains: ['github.com'], allowSubdomains: true },
  { source: 'Threads', domains: ['threads.net', 'threads.com'], allowSubdomains: true },
  { source: 'X', domains: ['x.com', 'twitter.com'], allowSubdomains: true },
  { source: 'YouTube', domains: ['youtube.com'], allowSubdomains: true },
  { source: 'YouTube', domains: ['youtu.be'], allowSubdomains: false },
  { source: 'Reddit', domains: ['reddit.com'], allowSubdomains: true },
  { source: 'Reddit', domains: ['redd.it'], allowSubdomains: false },
  { source: 'Hacker News', domains: ['news.ycombinator.com'], allowSubdomains: false }
]

function stripWwwPrefix(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/^www\./, '')
}

/**
 * Classifies a URL hostname into one of the supported KlipStash link sources.
 */
export function classifySource(hostname: string): LinkSource {
  const host = stripWwwPrefix(hostname)
  for (const rule of SOURCE_RULES) {
    for (const domain of rule.domains) {
      if (host === domain || (rule.allowSubdomains && host.endsWith(`.${domain}`))) {
        return rule.source
      }
    }
  }
  return 'Web'
}

/**
 * Normalizes a URL for deduplication by stripping `www.`, tracking parameters,
 * trailing slashes, and fragments, while sorting remaining query parameters.
 */
export function normalizeUrlForDedup(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl)
    const host = stripWwwPrefix(parsed.hostname)
    const keptParams: [string, string][] = []
    parsed.searchParams.forEach((value, key) => {
      if (!TRACKING_PARAMS.has(key.toLowerCase())) {
        keptParams.push([key, value])
      }
    })
    keptParams.sort(([a], [b]) => a.localeCompare(b))
    const query = keptParams.length > 0 ? `?${new URLSearchParams(keptParams).toString()}` : ''
    const pathname = parsed.pathname.replace(/\/+$/, '') || ''
    return `${parsed.protocol}//${host}${pathname}${query}`
  } catch {
    return rawUrl.trim()
  }
}

/**
 * Infers initial platform-specific smart metadata from a parsed URL without network calls.
 */
export function inferInitialSmartMeta(parsed: URL, source: LinkSource): LinkSmartMeta {
  const segments = parsed.pathname.split('/').filter(Boolean)
  const host = stripWwwPrefix(parsed.hostname)

  if (source === 'GitHub') {
    if (host === 'github.com' && segments.length >= 2 && !GITHUB_RESERVED_ROOTS.has(segments[0].toLowerCase())) {
      const ownerRepo = `${segments[0]}/${segments[1].replace(/\.git$/, '')}`
      return { kind: 'github', ownerRepo, stars: null, language: null }
    }
    return { kind: 'web' }
  }

  if (source === 'Threads') {
    const first = segments[0]
    const handle = first?.startsWith('@') ? first : first ? `@${first}` : null
    return { kind: 'social', handle }
  }

  if (source === 'X') {
    const first = segments[0]
    const handle = first && !X_RESERVED_ROOTS.has(first.toLowerCase()) ? `@${first.replace(/^@/, '')}` : null
    return { kind: 'social', handle }
  }

  if (source === 'YouTube') {
    let videoId: string | null = null
    if (host === 'youtu.be' && segments[0]) {
      videoId = segments[0]
    } else if (parsed.searchParams.get('v')) {
      videoId = parsed.searchParams.get('v')
    } else if ((segments[0] === 'shorts' || segments[0] === 'embed') && segments[1]) {
      videoId = segments[1]
    }
    if (videoId && YOUTUBE_ID_REGEX.test(videoId)) {
      return { kind: 'youtube', videoId, channel: null }
    }
    return { kind: 'web' }
  }

  return { kind: 'web' }
}

/**
 * Extracts unique HTTP/HTTPS URLs from note text with normalized dedup keys and smart metadata.
 */
export function extractUrls(text: string): ExtractedUrl[] {
  const matches = text.match(URL_REGEX) ?? []
  const seenNormalized = new Set<string>()
  const results: ExtractedUrl[] = []

  for (const rawMatch of matches) {
    const cleaned = rawMatch.replace(TRAILING_PUNCTUATION_REGEX, '')
    let parsed: URL
    try {
      parsed = new URL(cleaned)
    } catch {
      continue
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue
    const normalizedUrl = normalizeUrlForDedup(cleaned)
    if (seenNormalized.has(normalizedUrl)) continue
    seenNormalized.add(normalizedUrl)

    const domain = stripWwwPrefix(parsed.hostname)
    const source = classifySource(parsed.hostname)
    results.push({
      url: cleaned,
      normalizedUrl,
      domain,
      source,
      initialMeta: inferInitialSmartMeta(parsed, source)
    })
  }

  return results
}

/**
 * Normalizes a tag string by stripping leading `#` and lowercasing, rejecting hex colors and invalid tokens.
 */
export function normalizeTag(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#+/, '').toLowerCase()
  if (!TAG_BODY_REGEX.test(cleaned)) return null
  if (HEX_COLOR_REGEX.test(cleaned)) return null
  return cleaned
}

/**
 * Extracts normalized, deduplicated inline `#tags` from note text while ignoring URLs and hex colors.
 */
export function extractInlineTags(text: string): string[] {
  // Strip URLs first so URL hash fragments like #intro are never treated as inline tags.
  const withoutUrls = text.replace(URL_REGEX, ' ')
  const found = new Set<string>()
  let match: RegExpExecArray | null
  INLINE_TAG_REGEX.lastIndex = 0
  while ((match = INLINE_TAG_REGEX.exec(withoutUrls)) !== null) {
    const normalized = normalizeTag(match[1])
    if (normalized) found.add(normalized)
  }
  return Array.from(found)
}

/**
 * Merges inline hashtags extracted from a note body with explicit extra tags, preserving unique normalized tags.
 */
export function mergeTags(body: string, extraTags: string[] = []): string[] {
  const merged = new Set<string>(extractInlineTags(body))
  for (const raw of extraTags) {
    const normalized = normalizeTag(raw)
    if (normalized) merged.add(normalized)
  }
  return Array.from(merged)
}
