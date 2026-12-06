import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent,
  type ReactElement
} from 'react'
import { Check, CheckCircle2, Copy, FileText, Inbox, Pin, Trash2 } from 'lucide-react'
import type { LinkSource, NoteAttachment, NoteRecord, NoteStatus } from '../../shared/types'
import { MarkdownContent } from '../shared/MarkdownContent'
import { SmartLinkCard } from '../shared/SmartLinkCard'
import { SourceBadge } from '../shared/SourceBadge'

interface NoteCardProps {
  note: NoteRecord
  selected: boolean
  onSelect: (note: NoteRecord) => void
  onSetStatus: (id: string, status: NoteStatus) => void
  onTogglePin: (id: string) => void
  onDelete: (note: NoteRecord) => void
  onFilterTag: (tag: string) => void
}

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit'
})

function formatShortDate(ts: number): string {
  return SHORT_DATE_FORMATTER.format(ts)
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const IMAGE_CONTAINER_STYLE: CSSProperties = { borderColor: 'var(--border-subtle)' }
const PIN_BADGE_STYLE: CSSProperties = {
  backgroundColor: 'var(--accent-soft)',
  color: 'var(--accent-text)'
}
const TEXT_MUTED_STYLE: CSSProperties = { color: 'var(--text-muted)' }
const TEXT_SECONDARY_STYLE: CSSProperties = { color: 'var(--text-secondary)' }
const ACCENT_TEXT_STYLE: CSSProperties = { color: 'var(--accent-text)' }
const FILE_CHIP_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-subtle)',
  borderColor: 'var(--border-subtle)'
}
const TAG_CHIP_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-subtle)',
  color: 'var(--text-secondary)'
}

const CARD_BASE_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-surface)',
  boxShadow: 'var(--shadow-card)'
}

const CARD_SELECTED_STYLE: CSSProperties = {
  ...CARD_BASE_STYLE,
  borderColor: 'var(--accent)'
}

const CARD_PINNED_STYLE: CSSProperties = {
  ...CARD_BASE_STYLE,
  borderColor: 'var(--border-strong)'
}

const CARD_DEFAULT_STYLE: CSSProperties = {
  ...CARD_BASE_STYLE,
  borderColor: 'var(--border-subtle)'
}

/** Smart-Clamp masonry note card with 1 hero image, 6-line Markdown, max 2 link cards, and quick actions. */
export const NoteCard = memo(function NoteCard({
  note,
  selected,
  onSelect,
  onSetStatus,
  onTogglePin,
  onDelete,
  onFilterTag
}: NoteCardProps): ReactElement {
  const [copied, setCopied] = useState(false)
  const [failedHeroPath, setFailedHeroPath] = useState<string | null>(null)
  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const { images, files } = useMemo(() => {
    const imgs: NoteAttachment[] = []
    const fls: NoteAttachment[] = []
    for (const attachment of note.attachments) {
      if (attachment.kind === 'image') imgs.push(attachment)
      else fls.push(attachment)
    }
    return { images: imgs, files: fls }
  }, [note.attachments])

  const uniqueSources = useMemo(() => {
    const seen = new Set<LinkSource>()
    const result: LinkSource[] = []
    for (const link of note.links) {
      if (!seen.has(link.source)) {
        seen.add(link.source)
        result.push(link.source)
        if (result.length >= 2) break
      }
    }
    return result
  }, [note.links])

  const visibleLinks = useMemo(() => note.links.slice(0, 2), [note.links])
  const hiddenLinksCount = Math.max(0, note.links.length - visibleLinks.length)
  const visibleFiles = useMemo(() => files.slice(0, 2), [files])
  const hiddenFilesCount = Math.max(0, files.length - visibleFiles.length)
  const heroImage = images[0] ?? null
  const showHeroImage = Boolean(heroImage && failedHeroPath !== heroImage.storedPath)

  const handleQuickCopy = useCallback(
    (e: MouseEvent<HTMLButtonElement>): void => {
      e.stopPropagation()
      const payload = note.links[0]?.url ?? note.body
      if (!payload) return
      void window.klipApi.copyText(payload)
      setCopied(true)
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null
        setCopied(false)
      }, 1500)
    },
    [note.links, note.body]
  )

  const handleCardKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLElement>): void => {
      if (e.target !== e.currentTarget) return
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        onSelect(note)
      }
    },
    [note, onSelect]
  )

  const handleStatusClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>): void => {
      e.stopPropagation()
      onSetStatus(note.id, note.status === 'inbox' ? 'done' : 'inbox')
    },
    [note.id, note.status, onSetStatus]
  )

  const handlePinClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>): void => {
      e.stopPropagation()
      onTogglePin(note.id)
    },
    [note.id, onTogglePin]
  )

  const handleDeleteClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>): void => {
      e.stopPropagation()
      onDelete(note)
    },
    [note, onDelete]
  )

  const cardStyle = selected
    ? CARD_SELECTED_STYLE
    : note.pinned
      ? CARD_PINNED_STYLE
      : CARD_DEFAULT_STYLE

  return (
    <article
      tabIndex={0}
      onClick={() => onSelect(note)}
      onKeyDown={handleCardKeyDown}
      className="masonry-item group cursor-pointer overflow-hidden rounded-2xl border transition-colors hover:border-[var(--border-strong)]"
      style={cardStyle}
    >
      {/* Smart Clamp: Max 1 hero image + "+N images" badge */}
      {showHeroImage && heroImage && (
        <div className="relative overflow-hidden border-b" style={IMAGE_CONTAINER_STYLE}>
          <img
            src={`klip-media://${heroImage.storedPath}`}
            alt={heroImage.originalName}
            loading="lazy"
            onError={() => setFailedHeroPath(heroImage.storedPath)}
            className="max-h-64 w-full object-cover"
          />
          {images.length > 1 && (
            <span className="font-mono-meta absolute right-2 bottom-2 rounded-md bg-black/75 px-2 py-0.5 text-[11px] text-[#E8E6E1]">
              +{images.length - 1} images
            </span>
          )}
        </div>
      )}

      <div className="p-4">
        {/* Header: Sources + Pin + Hover/Focus Quick Actions */}
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {note.pinned && (
              <span
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium"
                style={PIN_BADGE_STYLE}
              >
                <Pin size={10} />
                Pinned
              </span>
            )}
            {uniqueSources.map((source) => (
              <SourceBadge key={source} source={source} compact />
            ))}
          </div>

          <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
            <button
              type="button"
              onClick={handleStatusClick}
              aria-label={note.status === 'inbox' ? 'Mark Done' : 'Move to Inbox'}
              title={note.status === 'inbox' ? 'Mark Done' : 'Move to Inbox'}
              className="rounded-md p-1 transition-colors hover:bg-[var(--bg-subtle)]"
              style={note.status === 'done' ? ACCENT_TEXT_STYLE : TEXT_MUTED_STYLE}
            >
              {note.status === 'inbox' ? <CheckCircle2 size={14} /> : <Inbox size={14} />}
            </button>
            <button
              type="button"
              onClick={handleQuickCopy}
              aria-label={copied ? 'Copied' : 'Copy primary link or text'}
              title={copied ? 'Copied' : 'Copy primary link or text'}
              className="rounded-md p-1 transition-colors hover:bg-[var(--bg-subtle)]"
              style={copied ? ACCENT_TEXT_STYLE : TEXT_MUTED_STYLE}
            >
              {copied ? <Check size={14} /> : <Copy size={13} />}
            </button>
            <button
              type="button"
              onClick={handlePinClick}
              aria-label={note.pinned ? 'Unpin' : 'Pin'}
              title={note.pinned ? 'Unpin' : 'Pin'}
              className="rounded-md p-1 transition-colors hover:bg-[var(--bg-subtle)]"
              style={note.pinned ? ACCENT_TEXT_STYLE : TEXT_MUTED_STYLE}
            >
              <Pin size={13} />
            </button>
            <button
              type="button"
              onClick={handleDeleteClick}
              aria-label="Delete"
              title="Delete"
              className="rounded-md p-1 transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
              style={TEXT_MUTED_STYLE}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        {/* Smart Clamp: 6 lines Markdown preview */}
        {note.body && <MarkdownContent content={note.body} clampLines={6} />}

        {/* Smart Clamp: Max 2 SmartLinkCards + "+N more links" */}
        {visibleLinks.length > 0 && (
          <div className="mt-3 flex flex-col gap-2">
            {visibleLinks.map((link) => (
              <SmartLinkCard key={link.id} link={link} />
            ))}
            {hiddenLinksCount > 0 && (
              <span className="font-mono-meta text-[11px]" style={TEXT_MUTED_STYLE}>
                +{hiddenLinksCount} more link{hiddenLinksCount > 1 ? 's' : ''}
              </span>
            )}
          </div>
        )}

        {/* File Chips */}
        {visibleFiles.length > 0 && (
          <div className="mt-2.5 flex flex-col gap-1.5">
            {visibleFiles.map((file) => (
              <button
                key={file.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  void window.klipApi.revealAttachment(file.storedPath)
                }}
                className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors hover:border-[var(--border-strong)]"
                style={FILE_CHIP_STYLE}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <FileText size={13} className="shrink-0" style={TEXT_SECONDARY_STYLE} />
                  <span className="truncate font-medium">{file.originalName}</span>
                </span>
                <span className="font-mono-meta shrink-0 text-[11px]" style={TEXT_MUTED_STYLE}>
                  {formatBytes(file.sizeBytes)}
                </span>
              </button>
            ))}
            {hiddenFilesCount > 0 && (
              <span className="font-mono-meta text-[11px]" style={TEXT_MUTED_STYLE}>
                +{hiddenFilesCount} more file{hiddenFilesCount > 1 ? 's' : ''}
              </span>
            )}
          </div>
        )}

        {/* Footer: Tags + Monospace Timestamp */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-1">
            {note.tags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onFilterTag(tag)
                }}
                className="rounded-md px-1.5 py-0.5 text-[11px] transition-colors hover:text-[var(--text-primary)]"
                style={TAG_CHIP_STYLE}
              >
                #{tag}
              </button>
            ))}
          </div>
          <span className="font-mono-meta text-[11px]" style={TEXT_MUTED_STYLE}>
            {formatShortDate(note.createdAt)}
          </span>
        </div>
      </div>
    </article>
  )
})
