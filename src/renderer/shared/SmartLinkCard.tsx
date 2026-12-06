import { memo, useCallback, useState, type CSSProperties, type MouseEvent, type ReactElement } from 'react'
import { ExternalLink, GitBranch, Play, Star } from 'lucide-react'
import type { NoteLink } from '../../shared/types'

const LANG_COLORS: Record<string, string> = {
  TypeScript: '#3178c6',
  JavaScript: '#e0c03c',
  Rust: '#dea584',
  Python: '#4b8bbe',
  Go: '#00add8',
  Swift: '#f05138',
  Kotlin: '#7f52ff',
  C: '#888888'
}

const LANG_DOT_STYLES: Record<string, CSSProperties> = Object.fromEntries(
  Object.entries(LANG_COLORS).map(([lang, color]) => [lang, { backgroundColor: color }])
)
const DEFAULT_LANG_DOT_STYLE: CSSProperties = { backgroundColor: 'var(--accent)' }

const TEXT_PRIMARY_STYLE: CSSProperties = { color: 'var(--text-primary)' }
const TEXT_SECONDARY_STYLE: CSSProperties = { color: 'var(--text-secondary)' }
const TEXT_MUTED_STYLE: CSSProperties = { color: 'var(--text-muted)' }
const ACCENT_TEXT_STYLE: CSSProperties = { color: 'var(--accent-text)' }
const STAR_PILL_STYLE: CSSProperties = {
  backgroundColor: 'var(--accent-soft)',
  color: 'var(--accent-text)'
}

function formatStars(count: number): string {
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`
  return String(count)
}

function getSafeExternalUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString()
    }
    return null
  } catch {
    return null
  }
}

interface SmartLinkCardProps {
  link: NoteLink
  compact?: boolean
}

/** Platform-aware smart link preview card for GitHub, social, YouTube, and web links. */
export const SmartLinkCard = memo(function SmartLinkCard({
  link,
  compact = false
}: SmartLinkCardProps): ReactElement {
  const [failedImgUrl, setFailedImgUrl] = useState<string | null>(null)
  const safeUrl = getSafeExternalUrl(link.url)
  const safeImageUrl = link.imageUrl ? getSafeExternalUrl(link.imageUrl) : null
  const showImage = Boolean(safeImageUrl && failedImgUrl !== safeImageUrl)

  const open = useCallback(
    (e: MouseEvent<HTMLButtonElement>): void => {
      e.stopPropagation()
      if (safeUrl) {
        void window.klipApi.openExternalUrl(safeUrl)
      }
    },
    [safeUrl]
  )

  const handleImageError = useCallback((): void => {
    if (safeImageUrl) {
      setFailedImgUrl(safeImageUrl)
    }
  }, [safeImageUrl])

  // Dedicated GitHub Repo Smart Card
  if (link.meta.kind === 'github') {
    const langDotStyle = link.meta.language
      ? (LANG_DOT_STYLES[link.meta.language] ?? DEFAULT_LANG_DOT_STYLE)
      : null
    return (
      <button
        type="button"
        onClick={open}
        className={`smart-link-card w-full rounded-xl border text-left transition-colors ${compact ? 'p-2.5' : 'p-3'}`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold">
            <GitBranch size={13} className="shrink-0" style={ACCENT_TEXT_STYLE} />
            <span className="font-mono-meta truncate">{link.meta.ownerRepo}</span>
          </span>
          {link.meta.stars !== null && (
            <span
              className="font-mono-meta inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px]"
              style={STAR_PILL_STYLE}
            >
              <Star size={10} />
              {formatStars(link.meta.stars)}
            </span>
          )}
        </div>
        {link.description && (
          <p className="mt-1.5 line-clamp-2 text-[12px] leading-snug" style={TEXT_SECONDARY_STYLE}>
            {link.description}
          </p>
        )}
        <div
          className="mt-2 flex items-center justify-between text-[11px]"
          style={TEXT_MUTED_STYLE}
        >
          <span className="flex items-center gap-1.5">
            {link.meta.language && langDotStyle && (
              <>
                <span className="h-2 w-2 rounded-full" style={langDotStyle} />
                <span>{link.meta.language}</span>
              </>
            )}
          </span>
          <ExternalLink size={12} />
        </div>
      </button>
    )
  }

  // Dedicated Threads / X Social Smart Card (resilient on login-wall fallback)
  if (link.meta.kind === 'social') {
    return (
      <button
        type="button"
        onClick={open}
        className={`smart-link-card w-full rounded-xl border text-left transition-colors ${compact ? 'p-2.5' : 'p-3'}`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono-meta truncate text-xs font-semibold" style={TEXT_PRIMARY_STYLE}>
            {link.meta.handle ?? link.domain}
          </span>
          <span className="text-[11px]" style={ACCENT_TEXT_STYLE}>
            {link.source}
          </span>
        </div>
        {link.title && (
          <div className="mt-1 line-clamp-2 text-[12px]" style={TEXT_SECONDARY_STYLE}>
            {link.title}
          </div>
        )}
        <div
          className="mt-1.5 flex items-center justify-between gap-2 text-[11px]"
          style={TEXT_MUTED_STYLE}
        >
          <span className="font-mono-meta truncate">{link.domain}</span>
          <ExternalLink size={12} className="shrink-0" />
        </div>
      </button>
    )
  }

  // Dedicated YouTube Smart Card
  if (link.meta.kind === 'youtube') {
    return (
      <button
        type="button"
        onClick={open}
        className={`smart-link-card flex w-full items-center gap-2.5 overflow-hidden rounded-xl border text-left transition-colors ${compact ? 'p-1.5' : 'p-2'}`}
      >
        <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-black/30">
          {showImage && safeImageUrl && (
            <img
              src={safeImageUrl}
              alt=""
              loading="lazy"
              onError={handleImageError}
              className="h-full w-full object-cover"
            />
          )}
          <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white">
            <Play size={14} />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-xs font-semibold">
            {link.title ?? 'YouTube Video'}
          </div>
          <div className="mt-0.5 truncate text-[11px]" style={TEXT_MUTED_STYLE}>
            {link.meta.channel ?? link.domain}
          </div>
        </div>
      </button>
    )
  }

  // Generic Web OG Card
  return (
    <button
      type="button"
      onClick={open}
      className={`smart-link-card flex w-full items-start justify-between gap-2.5 rounded-xl border text-left transition-colors ${compact ? 'p-2' : 'p-2.5'}`}
    >
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs font-semibold">{link.title ?? link.domain}</div>
        {link.description ? (
          <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug" style={TEXT_SECONDARY_STYLE}>
            {link.description}
          </p>
        ) : (
          <p className="font-mono-meta mt-0.5 truncate text-[11px]" style={TEXT_MUTED_STYLE}>
            {link.url}
          </p>
        )}
      </div>
      {showImage && safeImageUrl ? (
        <img
          src={safeImageUrl}
          alt=""
          loading="lazy"
          onError={handleImageError}
          className="h-12 w-16 shrink-0 rounded-lg object-cover"
        />
      ) : (
        <ExternalLink size={13} className="mt-0.5 shrink-0" style={TEXT_MUTED_STYLE} />
      )}
    </button>
  )
})
