import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactElement
} from 'react'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Inbox,
  Pencil,
  Pin,
  Save,
  Trash2,
  X,
  ZoomIn
} from 'lucide-react'
import type { LinkSource, NoteAttachment, NoteRecord, NoteStatus } from '../../shared/types'
import { MarkdownContent } from '../shared/MarkdownContent'
import { SmartLinkCard } from '../shared/SmartLinkCard'
import { SourceBadge } from '../shared/SourceBadge'

interface NoteDetailDrawerProps {
  note: NoteRecord
  onClose: () => void
  onSaveEdit: (id: string, body: string, extraTags: string[]) => Promise<void>
  onSetStatus: (id: string, status: NoteStatus) => void
  onTogglePin: (id: string) => void
  onDelete: (note: NoteRecord) => void
  onFilterTag?: (tag: string) => void
}

interface LightboxImage {
  src: string
  name: string
}

interface ExportFeedback {
  ok: boolean
  text: string
}

const FULL_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short'
})

function formatFullDate(ts: number): string {
  return FULL_DATE_FORMATTER.format(ts)
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function extractBasename(filePath: string): string {
  const parts = filePath.split(/[/\\]/).filter(Boolean)
  return parts[parts.length - 1] ?? 'note.md'
}

const DRAWER_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-surface)',
  borderColor: 'var(--border-subtle)'
}

const BORDER_SUBTLE_STYLE: CSSProperties = { borderColor: 'var(--border-subtle)' }
const TEXT_MUTED_STYLE: CSSProperties = { color: 'var(--text-muted)' }
const TEXT_SECONDARY_STYLE: CSSProperties = { color: 'var(--text-secondary)' }
const ACCENT_TEXT_STYLE: CSSProperties = { color: 'var(--accent-text)' }
const DANGER_TEXT_STYLE: CSSProperties = { color: 'var(--danger)' }

const STATUS_DONE_STYLE: CSSProperties = {
  backgroundColor: 'var(--accent-soft)',
  color: 'var(--accent-text)'
}

const STATUS_INBOX_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-subtle)',
  color: 'var(--text-primary)'
}

const SUBTLE_BUTTON_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-subtle)',
  color: 'var(--text-secondary)'
}

const SUBTLE_PRIMARY_BUTTON_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-subtle)',
  color: 'var(--text-primary)'
}

const PIN_BADGE_STYLE: CSSProperties = {
  backgroundColor: 'var(--accent-soft)',
  color: 'var(--accent-text)'
}

const TEXTAREA_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-canvas)',
  borderColor: 'var(--border-strong)',
  color: 'var(--text-primary)'
}

const TAGS_INPUT_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-canvas)',
  borderColor: 'var(--border-subtle)',
  color: 'var(--text-primary)'
}

const SAVE_BUTTON_STYLE: CSSProperties = {
  backgroundColor: 'var(--accent-bright)'
}

const TAG_CHIP_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-subtle)',
  color: 'var(--text-secondary)'
}

const FILE_ROW_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-canvas)',
  borderColor: 'var(--border-subtle)'
}

const EXPORT_FEEDBACK_OK_STYLE: CSSProperties = {
  backgroundColor: 'var(--accent-soft)',
  borderColor: 'var(--border-subtle)',
  color: 'var(--accent-text)'
}

const EXPORT_FEEDBACK_ERR_STYLE: CSSProperties = {
  backgroundColor: 'var(--danger-soft)',
  borderColor: 'var(--border-subtle)',
  color: 'var(--danger)'
}

/** 480px slide-over note inspector with full Markdown, inline editing, SmartLinkCards, image Lightbox, and attachments. */
export const NoteDetailDrawer = memo(function NoteDetailDrawer({
  note,
  onClose,
  onSaveEdit,
  onSetStatus,
  onTogglePin,
  onDelete,
  onFilterTag
}: NoteDetailDrawerProps): ReactElement {
  const [editing, setEditing] = useState(false)
  const [body, setBody] = useState(note.body)
  const [tagsText, setTagsText] = useState(() => note.tags.join(', '))
  const [lightboxImage, setLightboxImage] = useState<LightboxImage | null>(null)
  const [failedImages, setFailedImages] = useState<ReadonlySet<string>>(() => new Set())
  const [copied, setCopied] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportFeedback, setExportFeedback] = useState<ExportFeedback | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const drawerRef = useRef<HTMLElement | null>(null)
  const copyTimerRef = useRef<number | null>(null)
  const exportTimerRef = useRef<number | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
      if (exportTimerRef.current !== null) {
        window.clearTimeout(exportTimerRef.current)
      }
    }
  }, [])

  const startEditing = useCallback((): void => {
    setBody(note.body)
    setTagsText(note.tags.join(', '))
    setSaveError(null)
    setEditing(true)
  }, [note.body, note.tags])

  const cancelEditing = useCallback((): void => {
    setBody(note.body)
    setTagsText(note.tags.join(', '))
    setSaveError(null)
    setEditing(false)
  }, [note.body, note.tags])

  const handleToggleEdit = useCallback((): void => {
    if (editing) {
      cancelEditing()
    } else {
      startEditing()
    }
  }, [editing, cancelEditing, startEditing])

  const handleSave = useCallback(async (): Promise<void> => {
    if (saving) return
    setSaving(true)
    setSaveError(null)
    try {
      const extraTags = tagsText
        .split(/[,\s]+/)
        .map((t) => t.replace(/^#+/, '').trim())
        .filter(Boolean)
      await onSaveEdit(note.id, body, extraTags)
      setEditing(false)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save changes.')
    } finally {
      setSaving(false)
    }
  }, [saving, tagsText, onSaveEdit, note.id, body])

  const handleEditorKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLTextAreaElement | HTMLInputElement>): void => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        void handleSave()
      }
    },
    [handleSave]
  )

  // Layered Escape handling: Lightbox first -> Edit mode second -> Close drawer third.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return

      if (lightboxImage) {
        e.preventDefault()
        setLightboxImage(null)
        return
      }

      if (editing) {
        e.preventDefault()
        cancelEditing()
        return
      }

      const target = e.target
      const isExternalInput =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') &&
        !drawerRef.current?.contains(target)

      if (isExternalInput) return

      e.preventDefault()
      onClose()
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [lightboxImage, editing, cancelEditing, onClose])

  const handleCopy = useCallback((): void => {
    const payload = note.body || note.links[0]?.url || ''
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
  }, [note.body, note.links])

  const scheduleClearExportFeedback = useCallback((): void => {
    if (exportTimerRef.current !== null) {
      window.clearTimeout(exportTimerRef.current)
    }
    exportTimerRef.current = window.setTimeout(() => {
      exportTimerRef.current = null
      if (mountedRef.current) {
        setExportFeedback(null)
      }
    }, 4000)
  }, [])

  const handleExportMarkdown = useCallback(async (): Promise<void> => {
    if (exporting) return
    setExporting(true)
    try {
      const res = await window.klipApi.exportNoteMarkdown(note.id)
      if (!mountedRef.current || res.canceled) return
      if (res.error) {
        setExportFeedback({ ok: false, text: res.error })
      } else {
        const filename = extractBasename(res.filePath ?? 'note.md')
        setExportFeedback({ ok: true, text: `Exported to ${filename}` })
      }
      scheduleClearExportFeedback()
    } catch (err) {
      if (!mountedRef.current) return
      setExportFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Markdown export failed.'
      })
      scheduleClearExportFeedback()
    } finally {
      if (mountedRef.current) {
        setExporting(false)
      }
    }
  }, [exporting, note.id, scheduleClearExportFeedback])

  const handleDeleteClick = useCallback((): void => {
    onDelete(note)
    onClose()
  }, [note, onDelete, onClose])

  const handleImageError = useCallback((storedPath: string): void => {
    setFailedImages((prev) => {
      if (prev.has(storedPath)) return prev
      const next = new Set(prev)
      next.add(storedPath)
      return next
    })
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
      }
    }
    return result
  }, [note.links])

  const createdLabel = formatFullDate(note.createdAt)
  const editedTitle =
    note.updatedAt > note.createdAt + 60_000
      ? `Created ${createdLabel} · Updated ${formatFullDate(note.updatedAt)}`
      : `Created ${createdLabel}`
  const canCopy = Boolean(note.body || note.links[0]?.url)

  return (
    <>
      <aside
        ref={drawerRef}
        aria-label="Note details"
        className="flex h-full w-[480px] shrink-0 flex-col border-l"
        style={DRAWER_STYLE}
      >
        {/* Drawer Header Actions */}
        <div
          className="flex items-center justify-between gap-2 border-b px-5 py-3"
          style={BORDER_SUBTLE_STYLE}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSetStatus(note.id, note.status === 'inbox' ? 'done' : 'inbox')}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-opacity hover:opacity-90"
              style={note.status === 'done' ? STATUS_DONE_STYLE : STATUS_INBOX_STYLE}
            >
              {note.status === 'inbox' ? (
                <CheckCircle2 size={13} aria-hidden="true" />
              ) : (
                <Inbox size={13} aria-hidden="true" />
              )}
              {note.status === 'inbox' ? 'Mark Done' : 'Back to Inbox'}
            </button>
            <button
              type="button"
              onClick={handleCopy}
              disabled={!canCopy}
              aria-label={copied ? 'Copied to clipboard' : 'Copy note text or link'}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors hover:text-[var(--text-primary)] disabled:opacity-45"
              style={copied ? STATUS_DONE_STYLE : SUBTLE_BUTTON_STYLE}
            >
              {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={() => void handleExportMarkdown()}
              disabled={exporting}
              aria-label="Export note as Markdown"
              title="Export note as Obsidian-friendly Markdown (.md)"
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors hover:text-[var(--text-primary)] disabled:opacity-55"
              style={SUBTLE_BUTTON_STYLE}
            >
              <Download size={13} aria-hidden="true" />
              {exporting ? 'Exporting...' : 'Export .md'}
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onTogglePin(note.id)}
              aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
              aria-pressed={note.pinned}
              title={note.pinned ? 'Unpin' : 'Pin'}
              className="rounded-lg p-1.5 transition-colors hover:bg-[var(--bg-subtle)]"
              style={note.pinned ? ACCENT_TEXT_STYLE : TEXT_MUTED_STYLE}
            >
              <Pin size={14} />
            </button>
            <button
              type="button"
              onClick={handleToggleEdit}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-opacity hover:opacity-90"
              style={SUBTLE_PRIMARY_BUTTON_STYLE}
            >
              {!editing && <Pencil size={12} aria-hidden="true" />}
              {editing ? 'Cancel' : 'Edit'}
            </button>
            <button
              type="button"
              onClick={handleDeleteClick}
              aria-label="Delete note"
              title="Delete note"
              className="rounded-lg p-1.5 transition-colors hover:bg-[var(--danger-soft)]"
              style={DANGER_TEXT_STYLE}
            >
              <Trash2 size={14} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close note details"
              title="Close (Esc)"
              className="rounded-lg p-1.5 transition-colors hover:bg-[var(--bg-subtle)]"
              style={TEXT_MUTED_STYLE}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {exportFeedback && (
          <div
            role="status"
            aria-live="polite"
            title={exportFeedback.text}
            className="flex items-center gap-1.5 border-b px-5 py-2 text-xs font-medium"
            style={exportFeedback.ok ? EXPORT_FEEDBACK_OK_STYLE : EXPORT_FEEDBACK_ERR_STYLE}
          >
            {exportFeedback.ok ? (
              <Check size={13} className="shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle size={13} className="shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">{exportFeedback.text}</span>
          </div>
        )}

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* Source Badges + Timestamp */}
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {note.pinned && (
                <span
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium"
                  style={PIN_BADGE_STYLE}
                >
                  <Pin size={10} aria-hidden="true" />
                  Pinned
                </span>
              )}
              {uniqueSources.map((source) => (
                <SourceBadge key={source} source={source} compact />
              ))}
            </div>
            <time
              dateTime={new Date(note.createdAt).toISOString()}
              title={editedTitle}
              className="font-mono-meta text-[11px]"
              style={TEXT_MUTED_STYLE}
            >
              {createdLabel}
            </time>
          </div>

          {/* Markdown Body or Inline Editor */}
          {editing ? (
            <div className="flex flex-col gap-3">
              <div>
                <label htmlFor="drawer-edit-body" className="sr-only">
                  Note content
                </label>
                <textarea
                  id="drawer-edit-body"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  onKeyDown={handleEditorKeyDown}
                  rows={10}
                  autoFocus
                  placeholder="Write Markdown notes, paste links, or add #tags..."
                  className="w-full resize-y rounded-xl border p-3 text-sm leading-relaxed outline-none focus:border-[var(--accent)]"
                  style={TEXTAREA_STYLE}
                />
              </div>
              <div>
                <label
                  htmlFor="drawer-edit-tags"
                  className="mb-1 block text-[11px] font-medium"
                  style={TEXT_MUTED_STYLE}
                >
                  Tags
                </label>
                <input
                  id="drawer-edit-tags"
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  onKeyDown={handleEditorKeyDown}
                  placeholder="Tags separated by comma (e.g. ai, github, research)"
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[var(--border-strong)]"
                  style={TAGS_INPUT_STYLE}
                />
              </div>
              {saveError && (
                <p role="alert" className="text-xs" style={DANGER_TEXT_STYLE}>
                  {saveError}
                </p>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px]" style={TEXT_MUTED_STYLE}>
                  <kbd className="kbd-cap">Ctrl+Enter</kbd> save · <kbd className="kbd-cap">Esc</kbd>{' '}
                  cancel
                </span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave()}
                  className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-[#141416] transition-opacity hover:opacity-90 disabled:opacity-60"
                  style={SAVE_BUTTON_STYLE}
                >
                  <Save size={13} aria-hidden="true" />
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          ) : note.body ? (
            <MarkdownContent content={note.body} />
          ) : null}

          {/* Tags */}
          {note.tags.length > 0 && !editing && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {note.tags.map((tag) =>
                onFilterTag ? (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onFilterTag(tag)}
                    className="rounded-md px-2 py-0.5 text-xs transition-colors hover:text-[var(--text-primary)]"
                    style={TAG_CHIP_STYLE}
                  >
                    #{tag}
                  </button>
                ) : (
                  <span
                    key={tag}
                    className="rounded-md px-2 py-0.5 text-xs"
                    style={TAG_CHIP_STYLE}
                  >
                    #{tag}
                  </span>
                )
              )}
            </div>
          )}

          {/* Full Link Cards */}
          {note.links.length > 0 && (
            <section className="mt-5 flex flex-col gap-2.5" aria-label="Detected links">
              <div className="text-[11px] font-semibold" style={TEXT_MUTED_STYLE}>
                Links ({note.links.length})
              </div>
              {note.links.map((link) => (
                <SmartLinkCard key={link.id} link={link} />
              ))}
            </section>
          )}

          {/* Full Images Gallery */}
          {images.length > 0 && (
            <section className="mt-5" aria-label="Attached images">
              <div className="mb-2 text-[11px] font-semibold" style={TEXT_MUTED_STYLE}>
                Images ({images.length})
              </div>
              <div className={images.length === 1 ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-2 gap-2.5'}>
                {images.map((img) => {
                  const mediaSrc = `klip-media://${img.storedPath}`
                  const failed = failedImages.has(img.storedPath)
                  return (
                    <button
                      key={img.id}
                      type="button"
                      disabled={failed}
                      onClick={() => setLightboxImage({ src: mediaSrc, name: img.originalName })}
                      aria-label={`Zoom image ${img.originalName}`}
                      className="group relative overflow-hidden rounded-xl border text-left transition-colors hover:border-[var(--border-strong)] disabled:cursor-default"
                      style={BORDER_SUBTLE_STYLE}
                    >
                      {failed ? (
                        <div
                          className="flex h-32 items-center justify-center px-3 text-center text-xs"
                          style={TEXT_MUTED_STYLE}
                        >
                          Image unavailable ({img.originalName})
                        </div>
                      ) : (
                        <>
                          <img
                            src={mediaSrc}
                            alt={img.originalName}
                            loading="lazy"
                            onError={() => handleImageError(img.storedPath)}
                            className={
                              images.length === 1
                                ? 'max-h-72 w-full object-cover'
                                : 'h-36 w-full object-cover'
                            }
                          />
                          <span
                            className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] text-[#E8E6E1] opacity-0 transition-opacity group-hover:opacity-100"
                            aria-hidden="true"
                          >
                            <ZoomIn size={11} />
                            Zoom
                          </span>
                        </>
                      )}
                    </button>
                  )
                })}
              </div>
            </section>
          )}

          {/* Local Files */}
          {files.length > 0 && (
            <section className="mt-5 flex flex-col gap-2" aria-label="Local file attachments">
              <div className="text-[11px] font-semibold" style={TEXT_MUTED_STYLE}>
                Attachments ({files.length})
              </div>
              {files.map((file) => (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => void window.klipApi.revealAttachment(file.storedPath)}
                  className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left text-xs transition-colors hover:border-[var(--border-strong)]"
                  style={FILE_ROW_STYLE}
                >
                  <span className="flex min-w-0 items-center gap-2 font-medium">
                    <FileText
                      size={14}
                      className="shrink-0"
                      style={TEXT_SECONDARY_STYLE}
                      aria-hidden="true"
                    />
                    <span className="truncate">{file.originalName}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2.5">
                    <span className="font-mono-meta text-[11px]" style={TEXT_MUTED_STYLE}>
                      {formatBytes(file.sizeBytes)}
                    </span>
                    <span className="text-[11px] font-medium" style={ACCENT_TEXT_STYLE}>
                      Show in Explorer
                    </span>
                  </span>
                </button>
              ))}
            </section>
          )}
        </div>
      </aside>

      {/* Fullscreen Image Lightbox */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Image preview: ${lightboxImage.name}`}
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-6"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label="Close image preview"
            title="Close preview (Esc)"
            className="absolute top-4 right-4 inline-flex items-center gap-1.5 rounded-lg bg-black/65 px-2.5 py-1.5 text-xs text-[#E8E6E1] transition-colors hover:bg-black/85"
          >
            <X size={15} />
            Close
          </button>
          <img
            src={lightboxImage.src}
            alt={lightboxImage.name}
            onClick={(e) => e.stopPropagation()}
            className="max-h-full max-w-full rounded-xl object-contain"
          />
        </div>
      )}
    </>
  )
})
