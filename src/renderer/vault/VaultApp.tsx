import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement
} from 'react'
import { Undo2, X } from 'lucide-react'
import {
  DEFAULT_HOTKEY,
  type AppSettings,
  type NoteRecord,
  type NoteSearchFilter,
  type NoteStatus,
  type SettingsStatus,
  type VaultFacets
} from '../../shared/types'
import { useTheme } from '../shared/useTheme'
import { LeftRail } from './LeftRail'
import { NoteCard } from './NoteCard'
import { NoteDetailDrawer } from './NoteDetailDrawer'
import { SettingsModal } from './SettingsModal'
import { TopCommandBar } from './TopCommandBar'

type FilterBase = Omit<NoteSearchFilter, 'query'>

const KIND_PILLS: readonly { id: NonNullable<NoteSearchFilter['kind']>; label: string }[] = [
  { id: 'all', label: 'All types' },
  { id: 'link', label: 'Links' },
  { id: 'image', label: 'Images' },
  { id: 'file', label: 'Files' }
]

const EMPTY_FACETS: VaultFacets = {
  counts: { inbox: 0, all: 0, done: 0, pinned: 0 },
  sources: [],
  tags: []
}

const DEFAULT_SETTINGS: SettingsStatus = {
  hotkey: DEFAULT_HOTKEY,
  theme: 'system',
  autoStart: false,
  hotkeyRegistered: true
}

const INITIAL_FILTER_BASE: FilterBase = {
  view: 'inbox',
  kind: 'all',
  source: null,
  tag: null
}

const SEARCH_DEBOUNCE_MS = 100
const UNDO_DELETE_TIMEOUT_MS = 5000

const ROOT_STYLE: CSSProperties = { backgroundColor: 'var(--bg-canvas)' }

const PILL_ACTIVE_STYLE: CSSProperties = {
  backgroundColor: 'var(--text-primary)',
  color: 'var(--bg-canvas)'
}

const PILL_INACTIVE_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-subtle)',
  color: 'var(--text-secondary)'
}

const ACTIVE_CHIP_STYLE: CSSProperties = {
  backgroundColor: 'var(--accent-soft)',
  color: 'var(--accent-text)'
}

const TEXT_MUTED_STYLE: CSSProperties = { color: 'var(--text-muted)' }
const ACCENT_TEXT_STYLE: CSSProperties = { color: 'var(--accent-text)' }

const EMPTY_STATE_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-surface)',
  borderColor: 'var(--border-subtle)'
}

const CLEAR_FILTER_BUTTON_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-subtle)',
  color: 'var(--text-primary)'
}

const TOAST_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-elevated)',
  borderColor: 'var(--border-strong)',
  boxShadow: 'var(--shadow-popup)'
}

/** Main KlipStash Vault workspace assembling command bar, slim rail, masonry grid, 480px detail drawer, and settings modal. */
export function VaultApp(): ReactElement {
  const [notes, setNotes] = useState<NoteRecord[]>([])
  const [facets, setFacets] = useState<VaultFacets>(EMPTY_FACETS)
  const [filterBase, setFilterBase] = useState<FilterBase>(INITIAL_FILTER_BASE)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [railOpen, setRailOpen] = useState(true)
  const [selectedNote, setSelectedNote] = useState<NoteRecord | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settings, setSettings] = useState<SettingsStatus>(DEFAULT_SETTINGS)

  const [pendingDelete, setPendingDelete] = useState<NoteRecord | null>(null)
  const deleteTimerRef = useRef<number | null>(null)
  const pendingDeleteRef = useRef<NoteRecord | null>(null)
  const queryDebounceRef = useRef<number | null>(null)
  const fetchSeqRef = useRef(0)

  const resolvedTheme = useTheme(settings.theme)

  const displayFilter = useMemo<NoteSearchFilter>(
    () => ({ ...filterBase, query }),
    [filterBase, query]
  )

  const effectiveFilter = useMemo<NoteSearchFilter>(
    () => ({ ...filterBase, query: debouncedQuery }),
    [filterBase, debouncedQuery]
  )

  const effectiveFilterRef = useRef<NoteSearchFilter>(effectiveFilter)

  useEffect(() => {
    effectiveFilterRef.current = effectiveFilter
  }, [effectiveFilter])

  const refreshData = useCallback(async (activeFilter: NoteSearchFilter): Promise<void> => {
    const seq = ++fetchSeqRef.current
    const [nextNotes, nextFacets] = await Promise.all([
      window.klipApi.listNotes(activeFilter),
      window.klipApi.listFacets()
    ])
    if (seq !== fetchSeqRef.current) return
    setNotes(nextNotes)
    setFacets(nextFacets)
    setSelectedNote((cur) => (cur ? (nextNotes.find((n) => n.id === cur.id) ?? cur) : null))
  }, [])

  // Initial settings load + live sync across windows
  useEffect(() => {
    void window.klipApi.getSettings().then(setSettings)
    return window.klipApi.onSettingsChanged(setSettings)
  }, [])

  // Fetch notes immediately on filter clicks and after 100ms debounce on search query typing
  useEffect(() => {
    void refreshData(effectiveFilter)
  }, [effectiveFilter, refreshData])

  // Subscribe once to main-process push events (notes changed + Duplicate Link Guard focus)
  useEffect(() => {
    const offChanged = window.klipApi.onNotesChanged(() => {
      void refreshData(effectiveFilterRef.current)
    })
    const offFocus = window.klipApi.onFocusNote((noteId) => {
      if (queryDebounceRef.current !== null) {
        window.clearTimeout(queryDebounceRef.current)
        queryDebounceRef.current = null
      }
      setQuery('')
      setDebouncedQuery('')
      setFilterBase({ view: 'all', kind: 'all', source: null, tag: null })
      setSettingsOpen(false)
      void window.klipApi.listNotes({ view: 'all' }).then((all) => {
        const found = all.find((n) => n.id === noteId) ?? null
        setSelectedNote(found)
      })
    })
    return () => {
      offChanged()
      offFocus()
    }
  }, [refreshData])

  // Flush any pending undoable delete before window closes and clean up timers on unmount
  useEffect(() => {
    const onUnload = (): void => {
      const target = pendingDeleteRef.current
      if (target) {
        pendingDeleteRef.current = null
        if (deleteTimerRef.current !== null) {
          window.clearTimeout(deleteTimerRef.current)
          deleteTimerRef.current = null
        }
        void window.klipApi.deleteNote(target.id)
      }
    }
    window.addEventListener('beforeunload', onUnload)
    return () => {
      window.removeEventListener('beforeunload', onUnload)
      if (queryDebounceRef.current !== null) {
        window.clearTimeout(queryDebounceRef.current)
        queryDebounceRef.current = null
      }
      if (deleteTimerRef.current !== null) {
        window.clearTimeout(deleteTimerRef.current)
        deleteTimerRef.current = null
      }
    }
  }, [])

  // Fallback Escape handling (SettingsModal handles capture phase; NoteDetailDrawer handles lightbox & edit mode first)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (settingsOpen) {
        e.preventDefault()
        setSettingsOpen(false)
        return
      }
      if (selectedNote) {
        const target = e.target
        if (
          target instanceof HTMLElement &&
          (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
        ) {
          return
        }
        e.preventDefault()
        setSelectedNote(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [settingsOpen, selectedNote])

  const handleQueryChange = useCallback((nextQuery: string): void => {
    setQuery(nextQuery)
    if (queryDebounceRef.current !== null) {
      window.clearTimeout(queryDebounceRef.current)
      queryDebounceRef.current = null
    }
    if (nextQuery === '') {
      setDebouncedQuery('')
      return
    }
    queryDebounceRef.current = window.setTimeout(() => {
      queryDebounceRef.current = null
      setDebouncedQuery(nextQuery)
    }, SEARCH_DEBOUNCE_MS)
  }, [])

  const handleFilterChange = useCallback((patch: Partial<NoteSearchFilter>): void => {
    if (patch.query !== undefined) {
      if (queryDebounceRef.current !== null) {
        window.clearTimeout(queryDebounceRef.current)
        queryDebounceRef.current = null
      }
      setQuery(patch.query)
      setDebouncedQuery(patch.query)
    }
    setFilterBase((prev) => ({
      view: patch.view !== undefined ? patch.view : prev.view,
      kind: patch.kind !== undefined ? patch.kind : prev.kind,
      source: patch.source !== undefined ? patch.source : prev.source,
      tag: patch.tag !== undefined ? patch.tag : prev.tag
    }))
  }, [])

  const handleToggleRail = useCallback((): void => {
    setRailOpen((open) => !open)
  }, [])

  const handleOpenSettings = useCallback((): void => {
    setSettingsOpen(true)
  }, [])

  const handleCloseSettings = useCallback((): void => {
    setSettingsOpen(false)
  }, [])

  const handleQuickCapture = useCallback((): void => {
    void window.klipApi.showCapture()
  }, [])

  const handleUpdateSettings = useCallback(
    async (patch: Partial<AppSettings>): Promise<SettingsStatus> => {
      const updated = await window.klipApi.updateSettings(patch)
      setSettings(updated)
      return updated
    },
    []
  )

  const handleToggleTheme = useCallback((): void => {
    void handleUpdateSettings({ theme: resolvedTheme === 'dark' ? 'light' : 'dark' })
  }, [handleUpdateSettings, resolvedTheme])

  const handleSelectNote = useCallback((note: NoteRecord): void => {
    setSelectedNote(note)
  }, [])

  const handleCloseDrawer = useCallback((): void => {
    setSelectedNote(null)
  }, [])

  const handleFilterTag = useCallback((tag: string): void => {
    setFilterBase((prev) => ({ ...prev, view: 'all', tag }))
  }, [])

  const handleClearFilters = useCallback((): void => {
    if (queryDebounceRef.current !== null) {
      window.clearTimeout(queryDebounceRef.current)
      queryDebounceRef.current = null
    }
    setQuery('')
    setDebouncedQuery('')
    setFilterBase((prev) => ({ ...prev, kind: 'all', source: null, tag: null }))
  }, [])

  const handleScheduleDelete = useCallback((note: NoteRecord): void => {
    if (deleteTimerRef.current !== null && pendingDeleteRef.current) {
      window.clearTimeout(deleteTimerRef.current)
      void window.klipApi.deleteNote(pendingDeleteRef.current.id)
    }
    pendingDeleteRef.current = note
    setPendingDelete(note)
    setSelectedNote((cur) => (cur?.id === note.id ? null : cur))

    deleteTimerRef.current = window.setTimeout(() => {
      const target = pendingDeleteRef.current
      pendingDeleteRef.current = null
      deleteTimerRef.current = null
      setPendingDelete(null)
      if (target) {
        void window.klipApi.deleteNote(target.id)
      }
    }, UNDO_DELETE_TIMEOUT_MS)
  }, [])

  const handleUndoDelete = useCallback((): void => {
    if (deleteTimerRef.current !== null) {
      window.clearTimeout(deleteTimerRef.current)
    }
    deleteTimerRef.current = null
    pendingDeleteRef.current = null
    setPendingDelete(null)
  }, [])

  const handleSetStatus = useCallback((id: string, status: NoteStatus): void => {
    void window.klipApi.setNoteStatus(id, status).then((updated) => {
      setSelectedNote((cur) => (cur?.id === id ? updated : cur))
    })
  }, [])

  const handleTogglePin = useCallback((id: string): void => {
    void window.klipApi.togglePin(id).then((updated) => {
      setSelectedNote((cur) => (cur?.id === id ? updated : cur))
    })
  }, [])

  const handleSaveEdit = useCallback(
    async (id: string, body: string, extraTags: string[]): Promise<void> => {
      const updated = await window.klipApi.updateNote(id, { body, extraTags })
      setSelectedNote((cur) => (cur?.id === id ? updated : cur))
    },
    []
  )

  const visibleNotes = useMemo(
    () => (pendingDelete ? notes.filter((n) => n.id !== pendingDelete.id) : notes),
    [notes, pendingDelete]
  )

  const activeKind = filterBase.kind ?? 'all'
  const hasNarrowingFilter = Boolean(
    query.trim() || filterBase.source || filterBase.tag || activeKind !== 'all'
  )
  const formattedHotkey = settings.hotkey.replace('CommandOrControl', 'Ctrl')

  const emptyHeadline = hasNarrowingFilter
    ? 'No matching notes'
    : filterBase.view === 'inbox'
      ? 'Your Inbox is clear'
      : filterBase.view === 'done'
        ? 'No completed notes yet'
        : filterBase.view === 'pinned'
          ? 'No pinned notes'
          : 'Your vault is empty'

  return (
    <div className="flex h-full flex-col" style={ROOT_STYLE}>
      <TopCommandBar
        query={query}
        railOpen={railOpen}
        resolvedTheme={resolvedTheme}
        hotkeyLabel={settings.hotkey}
        hotkeyConflict={!settings.hotkeyRegistered}
        onQueryChange={handleQueryChange}
        onToggleRail={handleToggleRail}
        onToggleTheme={handleToggleTheme}
        onOpenSettings={handleOpenSettings}
        onQuickCapture={handleQuickCapture}
      />

      <div className="flex min-h-0 flex-1">
        <LeftRail
          open={railOpen}
          filter={displayFilter}
          facets={facets}
          onFilterChange={handleFilterChange}
        />

        <main className="flex-1 overflow-y-auto px-5 py-4">
          {/* Kind Strip + Active Filter Context */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {KIND_PILLS.map((pill) => {
                const active = activeKind === pill.id
                return (
                  <button
                    key={pill.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilterBase((prev) => ({ ...prev, kind: pill.id }))}
                    className="rounded-lg px-2.5 py-1 text-xs font-medium transition-colors"
                    style={active ? PILL_ACTIVE_STYLE : PILL_INACTIVE_STYLE}
                  >
                    {pill.label}
                  </button>
                )
              })}

              {filterBase.source && (
                <button
                  type="button"
                  onClick={() => setFilterBase((prev) => ({ ...prev, source: null }))}
                  aria-label={`Remove ${filterBase.source} source filter`}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-opacity hover:opacity-85"
                  style={ACTIVE_CHIP_STYLE}
                >
                  <span>{filterBase.source}</span>
                  <X size={12} aria-hidden="true" />
                </button>
              )}

              {filterBase.tag && (
                <button
                  type="button"
                  onClick={() => setFilterBase((prev) => ({ ...prev, tag: null }))}
                  aria-label={`Remove #${filterBase.tag} tag filter`}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-opacity hover:opacity-85"
                  style={ACTIVE_CHIP_STYLE}
                >
                  <span>#{filterBase.tag}</span>
                  <X size={12} aria-hidden="true" />
                </button>
              )}
            </div>

            <span className="font-mono-meta text-[11px]" style={TEXT_MUTED_STYLE}>
              {visibleNotes.length} {visibleNotes.length === 1 ? 'note' : 'notes'}
            </span>
          </div>

          {visibleNotes.length === 0 ? (
            <div
              className="mx-auto mt-16 max-w-md rounded-2xl border p-8 text-center"
              style={EMPTY_STATE_STYLE}
            >
              <p className="text-sm font-semibold">{emptyHeadline}</p>
              <p className="mt-1.5 text-xs leading-relaxed" style={TEXT_MUTED_STYLE}>
                {hasNarrowingFilter ? (
                  'Try broadening your search or clearing the active filters.'
                ) : (
                  <>
                    Press <kbd className="kbd-cap">{formattedHotkey}</kbd> from anywhere to catch a
                    GitHub repo, Threads link, or screenshot.
                  </>
                )}
              </p>
              {hasNarrowingFilter && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="mt-4 rounded-lg px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-85"
                  style={CLEAR_FILTER_BUTTON_STYLE}
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className={`masonry-grid ${selectedNote ? 'drawer-open' : ''}`}>
              {visibleNotes.map((note) => (
                <NoteCard
                  key={note.id}
                  note={note}
                  selected={selectedNote?.id === note.id}
                  onSelect={handleSelectNote}
                  onSetStatus={handleSetStatus}
                  onTogglePin={handleTogglePin}
                  onDelete={handleScheduleDelete}
                  onFilterTag={handleFilterTag}
                />
              ))}
            </div>
          )}
        </main>

        {selectedNote && (
          <NoteDetailDrawer
            key={selectedNote.id}
            note={selectedNote}
            onClose={handleCloseDrawer}
            onSaveEdit={handleSaveEdit}
            onSetStatus={handleSetStatus}
            onTogglePin={handleTogglePin}
            onDelete={handleScheduleDelete}
            onFilterTag={handleFilterTag}
          />
        )}
      </div>

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onClose={handleCloseSettings}
          onUpdate={handleUpdateSettings}
        />
      )}

      {pendingDelete && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-5 z-50 flex items-center gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium"
          style={TOAST_STYLE}
        >
          <span>Note deleted.</span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold transition-colors hover:bg-[var(--accent-soft)]"
            style={ACCENT_TEXT_STYLE}
          >
            <Undo2 size={13} aria-hidden="true" />
            Undo
          </button>
        </div>
      )}
    </div>
  )
}
