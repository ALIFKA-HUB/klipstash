import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type ReactElement
} from 'react'
import { AlertCircle, ArrowUpRight, FolderOpen, Paperclip, Pin, PinOff, Trash2, X } from 'lucide-react'
import { extractUrls, mergeTags, normalizeTag } from '../../shared/parsers'
import type { DuplicateLinkMatch, NoteAttachment, ThemeMode } from '../../shared/types'
import { BrandMark } from '../shared/BrandMark'
import { SourceBadge } from '../shared/SourceBadge'
import { useTheme } from '../shared/useTheme'

interface DraftSnapshot {
  body: string
  extraTags: string[]
  attachments: NoteAttachment[]
}

const EMPTY_SNAPSHOT: DraftSnapshot = {
  body: '',
  extraTags: [],
  attachments: []
}

const HEADER_BORDER_STYLE: CSSProperties = { borderColor: 'var(--border-subtle)' }
const TEXT_PRIMARY_STYLE: CSSProperties = { color: 'var(--text-primary)' }
const TEXT_SECONDARY_STYLE: CSSProperties = { color: 'var(--text-secondary)' }
const TEXT_MUTED_STYLE: CSSProperties = { color: 'var(--text-muted)' }
const DUPLICATE_BANNER_STYLE: CSSProperties = {
  backgroundColor: 'var(--accent-soft)',
  borderColor: 'var(--border-subtle)',
  color: 'var(--accent-text)'
}
const ATTACHMENT_CHIP_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-subtle)',
  borderColor: 'var(--border-subtle)'
}
const TAG_CHIP_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-subtle)',
  color: 'var(--text-secondary)'
}
const FOOTER_BAR_STYLE: CSSProperties = {
  borderColor: 'var(--border-subtle)',
  backgroundColor: 'rgba(0, 0, 0, 0.06)'
}
const ATTACH_BTN_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-surface)',
  borderColor: 'var(--border-subtle)',
  color: 'var(--text-secondary)'
}
const SAVE_BTN_STYLE: CSSProperties = { backgroundColor: 'var(--accent-bright)' }
const DANGER_TEXT_STYLE: CSSProperties = { color: 'var(--danger)' }

function formatRelativeAge(ts: number): string {
  const diffMin = Math.max(1, Math.floor((Date.now() - ts) / 60000))
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHrs = Math.floor(diffMin / 60)
  if (diffHrs < 24) return `${diffHrs}h ago`
  return `${Math.floor(diffHrs / 24)}d ago`
}

function snapshotsEqual(a: DraftSnapshot, b: DraftSnapshot): boolean {
  if (a.body !== b.body) return false
  if (a.extraTags.length !== b.extraTags.length) return false
  if (a.attachments.length !== b.attachments.length) return false
  for (let i = 0; i < a.extraTags.length; i += 1) {
    if (a.extraTags[i] !== b.extraTags[i]) return false
  }
  for (let i = 0; i < a.attachments.length; i += 1) {
    if (a.attachments[i].id !== b.attachments[i].id) return false
  }
  return true
}

function hasDraggedFiles(e: DragEvent<HTMLDivElement>): boolean {
  return Array.from(e.dataTransfer.types).includes('Files')
}

export function QuickCaptureApp(): ReactElement {
  const [body, setBody] = useState('')
  const [extraTags, setExtraTags] = useState<string[]>([])
  const [tagInput, setTagInput] = useState('')
  const [attachments, setAttachments] = useState<NoteAttachment[]>([])
  const [duplicates, setDuplicates] = useState<DuplicateLinkMatch[]>([])
  const [pinned, setPinned] = useState(false)
  const [themeMode, setThemeMode] = useState<ThemeMode>('system')
  const [dragging, setDragging] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const hydratedRef = useRef(false)
  const dragDepthRef = useRef(0)
  const saveDraftTimerRef = useRef<number | null>(null)
  const skipSnapshotRef = useRef<DraftSnapshot | null>(null)
  const statusTimerRef = useRef<number | null>(null)

  useTheme(themeMode)

  const cancelPendingDraftSave = useCallback((): void => {
    if (saveDraftTimerRef.current !== null) {
      window.clearTimeout(saveDraftTimerRef.current)
      saveDraftTimerRef.current = null
    }
  }, [])

  const flashStatus = useCallback((msg: string): void => {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current)
    }
    setStatusMessage(msg)
    statusTimerRef.current = window.setTimeout(() => {
      statusTimerRef.current = null
      setStatusMessage((cur) => (cur === msg ? null : cur))
    }, 3200)
  }, [])

  const loadInitialState = useCallback(async (): Promise<void> => {
    const [draft, settings] = await Promise.all([
      window.klipApi.getDraft(),
      window.klipApi.getSettings()
    ])
    cancelPendingDraftSave()
    dragDepthRef.current = 0
    setDragging(false)
    skipSnapshotRef.current = {
      body: draft.body,
      extraTags: draft.extraTags,
      attachments: draft.attachments
    }
    setBody(draft.body)
    setExtraTags(draft.extraTags)
    setAttachments(draft.attachments)
    setThemeMode(settings.theme)
    hydratedRef.current = true
    requestAnimationFrame(() => textareaRef.current?.focus())
  }, [cancelPendingDraftSave])

  useEffect(() => {
    void loadInitialState()
    const unsubCapture = window.klipApi.onCaptureOpened(() => {
      void loadInitialState()
    })
    const unsubSettings = window.klipApi.onSettingsChanged((next) => {
      setThemeMode(next.theme)
    })
    return () => {
      unsubCapture()
      unsubSettings()
      cancelPendingDraftSave()
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current)
      }
    }
  }, [loadInitialState, cancelPendingDraftSave])

  // Auto-save unfinished draft on edit
  useEffect(() => {
    if (!hydratedRef.current) return
    const current: DraftSnapshot = { body, extraTags, attachments }
    if (skipSnapshotRef.current && snapshotsEqual(skipSnapshotRef.current, current)) {
      skipSnapshotRef.current = null
      return
    }
    skipSnapshotRef.current = null
    cancelPendingDraftSave()
    saveDraftTimerRef.current = window.setTimeout(() => {
      saveDraftTimerRef.current = null
      void window.klipApi.saveDraft(current)
    }, 180)
    return cancelPendingDraftSave
  }, [body, extraTags, attachments, cancelPendingDraftSave])

  const detectedLinks = useMemo(() => extractUrls(body), [body])
  const allTags = useMemo(() => mergeTags(body, extraTags), [body, extraTags])

  // Live duplicate-link check inside popup
  useEffect(() => {
    if (detectedLinks.length === 0) {
      setDuplicates([])
      return
    }
    let cancelled = false
    const urls = detectedLinks.map((l) => l.url)
    const timer = window.setTimeout(() => {
      void window.klipApi.findDuplicateLinks(urls).then((matches) => {
        if (!cancelled) {
          setDuplicates(matches)
        }
      })
    }, 160)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [detectedLinks])

  const handleSave = useCallback(async (): Promise<void> => {
    if (saving) return
    if (!body.trim() && attachments.length === 0) {
      flashStatus('Add a note, link, or screenshot first')
      return
    }
    setSaving(true)
    cancelPendingDraftSave()
    try {
      await window.klipApi.createNote({
        body,
        extraTags,
        stagedAttachmentIds: attachments.map((a) => a.id)
      })
      cancelPendingDraftSave()
      skipSnapshotRef.current = EMPTY_SNAPSHOT
      setBody('')
      setExtraTags([])
      setTagInput('')
      setAttachments([])
      setDuplicates([])
      await window.klipApi.hideCapture()
    } catch {
      flashStatus('Could not save note — please try again')
    } finally {
      setSaving(false)
    }
  }, [saving, body, extraTags, attachments, cancelPendingDraftSave, flashStatus])

  const handleClear = useCallback(async (): Promise<void> => {
    cancelPendingDraftSave()
    skipSnapshotRef.current = EMPTY_SNAPSHOT
    await window.klipApi.clearDraft()
    cancelPendingDraftSave()
    setBody('')
    setExtraTags([])
    setTagInput('')
    setAttachments([])
    setDuplicates([])
    textareaRef.current?.focus()
  }, [cancelPendingDraftSave])

  const handleTogglePin = useCallback(async (): Promise<void> => {
    const next = await window.klipApi.setCapturePinned(!pinned)
    setPinned(next)
  }, [pinned])

  const handlePaste = useCallback(
    async (e: ClipboardEvent<HTMLTextAreaElement>): Promise<void> => {
      const hasImageItem = Array.from(e.clipboardData.items).some((item) =>
        item.type.startsWith('image/')
      )
      if (!hasImageItem) return
      e.preventDefault()
      try {
        const staged = await window.klipApi.stageClipboardImage()
        if (staged) {
          setAttachments((prev) => [...prev, staged])
        } else {
          flashStatus('Maximum 10 attachments per note reached')
        }
      } catch (err) {
        flashStatus(err instanceof Error ? err.message : 'Failed to paste clipboard image')
      }
    },
    [flashStatus]
  )

  const handleDragEnter = useCallback((e: DragEvent<HTMLDivElement>): void => {
    if (!hasDraggedFiles(e)) return
    e.preventDefault()
    dragDepthRef.current += 1
    setDragging(true)
  }, [])

  const handleDragOver = useCallback((e: DragEvent<HTMLDivElement>): void => {
    if (!hasDraggedFiles(e)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  }, [])

  const handleDragLeave = useCallback((e: DragEvent<HTMLDivElement>): void => {
    if (!hasDraggedFiles(e) && dragDepthRef.current === 0) return
    e.preventDefault()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) {
      setDragging(false)
    }
  }, [])

  const handleDrop = useCallback(
    async (e: DragEvent<HTMLDivElement>): Promise<void> => {
      e.preventDefault()
      dragDepthRef.current = 0
      setDragging(false)
      const dropped = Array.from(e.dataTransfer.files)
      if (dropped.length === 0) return
      const result = await window.klipApi.stageDroppedFiles(dropped)
      if (result.added.length > 0) setAttachments((prev) => [...prev, ...result.added])
      if (result.rejected.length > 0) flashStatus(result.rejected[0].reason)
    },
    [flashStatus]
  )

  const handlePickFiles = useCallback(async (): Promise<void> => {
    const result = await window.klipApi.pickFiles()
    if (result.added.length > 0) setAttachments((prev) => [...prev, ...result.added])
    if (result.rejected.length > 0) flashStatus(result.rejected[0].reason)
  }, [flashStatus])

  const handleRemoveAttachment = useCallback(async (id: string): Promise<void> => {
    await window.klipApi.removeStagedAttachment(id)
    setAttachments((prev) => prev.filter((a) => a.id !== id))
  }, [])

  const handleAddTag = useCallback((): void => {
    const normalized = normalizeTag(tagInput)
    if (normalized) {
      setExtraTags((prev) => (prev.includes(normalized) ? prev : [...prev, normalized]))
    }
    setTagInput('')
  }, [tagInput])

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>): void => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        void handleSave()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        void window.klipApi.hideCapture()
      }
    },
    [handleSave]
  )

  const handleOpenDuplicate = useCallback((): void => {
    if (duplicates.length === 0) return
    void window.klipApi.openVault(duplicates[0].noteId)
    void window.klipApi.hideCapture()
  }, [duplicates])

  const rootStyle = useMemo<CSSProperties>(
    () => ({
      borderColor: dragging ? 'var(--accent)' : 'var(--border-strong)'
    }),
    [dragging]
  )

  const pinBtnStyle = useMemo<CSSProperties>(
    () => ({
      backgroundColor: pinned ? 'var(--accent-soft)' : 'transparent',
      color: pinned ? 'var(--accent-text)' : 'var(--text-secondary)'
    }),
    [pinned]
  )

  const canClear = body.trim().length > 0 || attachments.length > 0 || extraTags.length > 0

  return (
    <div
      onKeyDown={handleKeyDown}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(e) => void handleDrop(e)}
      className="popup-glass flex h-full flex-col overflow-hidden rounded-2xl border transition-colors"
      style={rootStyle}
    >
      {/* Top Drag Header */}
      <div
        className="drag-region flex items-center justify-between border-b px-3.5 py-2.5"
        style={HEADER_BORDER_STYLE}
      >
        <div className="flex min-w-0 items-center gap-2">
          <BrandMark size={19} />
          <span className="text-xs font-semibold tracking-tight" style={TEXT_PRIMARY_STYLE}>
            Quick Capture
          </span>
          {detectedLinks.slice(0, 3).map((l) => (
            <SourceBadge key={l.normalizedUrl} source={l.source} compact />
          ))}
        </div>

        <div className="no-drag flex items-center gap-1">
          <button
            type="button"
            onClick={() => void handleTogglePin()}
            aria-pressed={pinned}
            title={pinned ? 'Unpin (auto-hide on blur)' : 'Pin always-on-top'}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors hover:bg-[var(--bg-subtle)]"
            style={pinBtnStyle}
          >
            {pinned ? <Pin size={13} /> : <PinOff size={13} />}
            {pinned ? 'Pinned' : 'Pin'}
          </button>
          <button
            type="button"
            onClick={() => void window.klipApi.openVault()}
            aria-label="Open Vault"
            title="Open Vault"
            className="cursor-pointer rounded-md p-1.5 transition-colors hover:bg-[var(--bg-subtle)]"
            style={TEXT_SECONDARY_STYLE}
          >
            <FolderOpen size={14} />
          </button>
          <button
            type="button"
            onClick={() => void window.klipApi.hideCapture()}
            aria-label="Hide Quick Capture"
            title="Hide (Esc)"
            className="cursor-pointer rounded-md p-1.5 transition-colors hover:bg-[var(--bg-subtle)]"
            style={TEXT_SECONDARY_STYLE}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Live Duplicate Link Guard Banner */}
      {duplicates.length > 0 && (
        <div
          className="flex items-center justify-between gap-2 border-b px-4 py-2 text-xs"
          style={DUPLICATE_BANNER_STYLE}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <AlertCircle size={13} className="shrink-0" />
            <span className="truncate">
              Already saved {formatRelativeAge(duplicates[0].createdAt)} — keep typing to save new,
              or view existing.
            </span>
          </span>
          <button
            type="button"
            onClick={handleOpenDuplicate}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 font-semibold underline transition-opacity hover:opacity-85"
          >
            Open Existing
            <ArrowUpRight size={12} />
          </button>
        </div>
      )}

      {/* Main Editor */}
      <div className="flex flex-1 flex-col overflow-y-auto px-4 pt-3 pb-2">
        <textarea
          ref={textareaRef}
          aria-label="Quick capture note"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onPaste={(e) => void handlePaste(e)}
          placeholder="Paste a GitHub repo, Threads link, snippet, #tag, or Ctrl+V screenshot..."
          className="min-h-[120px] flex-1 resize-none border-0 bg-transparent text-[14px] leading-relaxed outline-none"
          style={TEXT_PRIMARY_STYLE}
        />

        {attachments.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-2 rounded-lg border px-2 py-1.5"
                style={ATTACHMENT_CHIP_STYLE}
              >
                {att.kind === 'image' ? (
                  <img
                    src={`klip-media://${att.storedPath}`}
                    alt={att.originalName}
                    className="h-11 w-14 rounded object-cover"
                  />
                ) : (
                  <Paperclip size={14} style={TEXT_SECONDARY_STYLE} />
                )}
                <span className="max-w-[140px] truncate text-xs">{att.originalName}</span>
                <button
                  type="button"
                  onClick={() => void handleRemoveAttachment(att.id)}
                  className="cursor-pointer rounded p-0.5 transition-opacity hover:opacity-80"
                  style={TEXT_MUTED_STYLE}
                  aria-label={`Remove ${att.originalName}`}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {allTags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs"
              style={TAG_CHIP_STYLE}
            >
              #{tag}
              {extraTags.includes(tag) && (
                <button
                  type="button"
                  onClick={() => setExtraTags((prev) => prev.filter((t) => t !== tag))}
                  className="cursor-pointer rounded p-0.5 transition-opacity hover:opacity-80"
                  aria-label={`Remove tag ${tag}`}
                >
                  <X size={10} />
                </button>
              )}
            </span>
          ))}
          <input
            type="text"
            aria-label="Add tag"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' && !e.ctrlKey && !e.metaKey) || e.key === ',') {
                e.preventDefault()
                handleAddTag()
              }
            }}
            placeholder="+ tag"
            className="w-24 rounded-md bg-transparent px-1.5 py-0.5 text-xs outline-none focus:bg-[var(--bg-subtle)]"
            style={TEXT_SECONDARY_STYLE}
          />
        </div>
      </div>

      {/* Footer Actions */}
      <div
        className="flex items-center justify-between border-t px-3.5 py-2.5"
        style={FOOTER_BAR_STYLE}
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void handlePickFiles()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-opacity hover:opacity-90"
            style={ATTACH_BTN_STYLE}
          >
            <Paperclip size={13} />
            Attach
          </button>
          {canClear && (
            <button
              type="button"
              onClick={() => void handleClear()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs transition-opacity hover:opacity-80"
              style={TEXT_MUTED_STYLE}
            >
              <Trash2 size={12} />
              Clear
            </button>
          )}
          {statusMessage && (
            <span
              role="status"
              aria-live="polite"
              className="truncate text-xs font-medium"
              style={DANGER_TEXT_STYLE}
            >
              {statusMessage}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <span
            className="hidden items-center gap-1 text-[11px] sm:inline-flex"
            style={TEXT_MUTED_STYLE}
          >
            <kbd className="kbd-cap">Esc</kbd> Hide
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#141416] transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
            style={SAVE_BTN_STYLE}
          >
            Save
            <kbd className="rounded bg-black/15 px-1.5 py-0.5 font-mono text-[10px]">Ctrl+↵</kbd>
          </button>
        </div>
      </div>
    </div>
  )
}
