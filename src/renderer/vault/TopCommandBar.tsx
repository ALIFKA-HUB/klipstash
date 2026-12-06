import {
  memo,
  useCallback,
  useEffect,
  useRef,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactElement
} from 'react'
import { Moon, PanelLeft, Plus, Search, Settings, Sun, X } from 'lucide-react'
import { BrandMark } from '../shared/BrandMark'

interface TopCommandBarProps {
  query: string
  railOpen: boolean
  resolvedTheme: 'dark' | 'light'
  hotkeyLabel: string
  hotkeyConflict: boolean
  onQueryChange: (q: string) => void
  onToggleRail: () => void
  onToggleTheme: () => void
  onOpenSettings: () => void
  onQuickCapture: () => void
}

const HEADER_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-canvas)',
  borderColor: 'var(--border-subtle)'
}

const SEARCH_CONTAINER_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-surface)',
  borderColor: 'var(--border-subtle)'
}

const SEARCH_INPUT_STYLE: CSSProperties = {
  color: 'var(--text-primary)'
}

const TEXT_SECONDARY_STYLE: CSSProperties = { color: 'var(--text-secondary)' }
const TEXT_MUTED_STYLE: CSSProperties = { color: 'var(--text-muted)' }
const CAPTURE_BUTTON_STYLE: CSSProperties = { backgroundColor: 'var(--accent-bright)' }

const SURFACE_BUTTON_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-surface)',
  borderColor: 'var(--border-subtle)',
  color: 'var(--text-secondary)'
}

const CONFLICT_BUTTON_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-surface)',
  borderColor: 'var(--danger)',
  color: 'var(--danger)'
}

const CONFLICT_DOT_STYLE: CSSProperties = { backgroundColor: 'var(--danger)' }

/** Sticky Vault top command bar with Ctrl+K search focus, Escape clear/blur, and quick actions. */
export const TopCommandBar = memo(function TopCommandBar({
  query,
  railOpen,
  resolvedTheme,
  hotkeyLabel,
  hotkeyConflict,
  onQueryChange,
  onToggleRail,
  onToggleTheme,
  onOpenSettings,
  onQuickCapture
}: TopCommandBarProps): ReactElement {
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const handleSearchKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLInputElement>): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        if (query) {
          onQueryChange('')
        }
        inputRef.current?.blur()
      }
    },
    [query, onQueryChange]
  )

  const handleClear = useCallback((): void => {
    onQueryChange('')
    inputRef.current?.focus()
  }, [onQueryChange])

  const formattedHotkey = hotkeyLabel.replace('CommandOrControl', 'Ctrl')

  return (
    <header
      className="flex h-14 shrink-0 items-center gap-3 border-b px-4"
      style={HEADER_STYLE}
    >
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onToggleRail}
          aria-label={railOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          aria-expanded={railOpen}
          title={railOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          className="rounded-lg p-1.5 transition-colors hover:bg-[var(--bg-subtle)]"
          style={TEXT_SECONDARY_STYLE}
        >
          <PanelLeft size={16} />
        </button>
        <BrandMark size={24} />
        <span className="text-sm font-bold tracking-tight">KlipStash</span>
      </div>

      <div
        className="mx-auto flex w-full max-w-xl items-center gap-2 rounded-xl border px-3.5 py-1.5 transition-colors focus-within:border-[var(--border-strong)]"
        style={SEARCH_CONTAINER_STYLE}
      >
        <Search size={14} className="shrink-0" style={TEXT_MUTED_STYLE} aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={handleSearchKeyDown}
          aria-label="Search vault notes"
          placeholder="Search notes, GitHub repos, @handles, files, or #tags..."
          className="w-full bg-transparent text-[13.5px] outline-none placeholder:text-[var(--text-muted)]"
          style={SEARCH_INPUT_STYLE}
        />
        {query ? (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear search"
            title="Clear search (Esc)"
            className="rounded p-0.5 transition-colors hover:bg-[var(--bg-subtle)]"
            style={TEXT_MUTED_STYLE}
          >
            <X size={14} />
          </button>
        ) : (
          <kbd className="kbd-cap shrink-0">Ctrl+K</kbd>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onQuickCapture}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#141416] transition-opacity hover:opacity-90"
          style={CAPTURE_BUTTON_STYLE}
        >
          <Plus size={14} />
          Capture
        </button>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Switch Light / Dark theme"
          title="Switch Light / Dark theme"
          className="rounded-lg border p-1.5 transition-colors hover:border-[var(--border-strong)]"
          style={SURFACE_BUTTON_STYLE}
        >
          {resolvedTheme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label={
            hotkeyConflict
              ? `Settings (Global shortcut ${formattedHotkey} unavailable)`
              : `Settings (${formattedHotkey})`
          }
          title={
            hotkeyConflict
              ? `Settings — shortcut conflict (${formattedHotkey})`
              : `Settings (${formattedHotkey})`
          }
          className="relative rounded-lg border p-1.5 transition-colors hover:border-[var(--border-strong)]"
          style={hotkeyConflict ? CONFLICT_BUTTON_STYLE : SURFACE_BUTTON_STYLE}
        >
          <Settings size={15} />
          {hotkeyConflict && (
            <span
              className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full"
              style={CONFLICT_DOT_STYLE}
              aria-hidden="true"
            />
          )}
        </button>
      </div>
    </header>
  )
})
