import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactElement
} from 'react'
import {
  AlertTriangle,
  Check,
  Download,
  ExternalLink,
  FolderOpen,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
  Upload,
  X
} from 'lucide-react'
import {
  DEFAULT_HOTKEY,
  type AppSettings,
  type SettingsStatus,
  type ThemeMode,
  type UpdateCheckResult
} from '../../shared/types'

interface SettingsModalProps {
  settings: SettingsStatus
  onClose: () => void
  onUpdate: (patch: Partial<AppSettings>) => Promise<SettingsStatus>
}

interface StatusFeedback {
  ok: boolean
  text: string
}

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta'])
const ALLOWED_NAMED_KEYS = new Set([
  'F1',
  'F2',
  'F3',
  'F4',
  'F5',
  'F6',
  'F7',
  'F8',
  'F9',
  'F10',
  'F11',
  'F12',
  'Enter',
  'Backspace',
  'Delete',
  'Insert',
  'Home',
  'End',
  'PageUp',
  'PageDown'
])

const THEME_OPTIONS: readonly { mode: ThemeMode; label: string; icon: ReactElement }[] = [
  { mode: 'system', label: 'System', icon: <Monitor size={13} aria-hidden="true" /> },
  { mode: 'light', label: 'Paper Light', icon: <Sun size={13} aria-hidden="true" /> },
  { mode: 'dark', label: 'Charcoal Dark', icon: <Moon size={13} aria-hidden="true" /> }
]

const DIALOG_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-surface)',
  borderColor: 'var(--border-strong)',
  boxShadow: 'var(--shadow-popup)'
}

const TEXT_SECONDARY_STYLE: CSSProperties = { color: 'var(--text-secondary)' }
const TEXT_MUTED_STYLE: CSSProperties = { color: 'var(--text-muted)' }
const ACCENT_TEXT_STYLE: CSSProperties = { color: 'var(--accent-text)' }
const DANGER_TEXT_STYLE: CSSProperties = { color: 'var(--danger)' }
const BORDER_SUBTLE_STYLE: CSSProperties = { borderColor: 'var(--border-subtle)' }

const HOTKEY_INPUT_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-canvas)',
  borderColor: 'var(--border-subtle)',
  color: 'var(--text-primary)'
}

const HOTKEY_INPUT_RECORDING_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-canvas)',
  borderColor: 'var(--accent)',
  color: 'var(--text-primary)'
}

const APPLY_BUTTON_STYLE: CSSProperties = {
  backgroundColor: 'var(--accent-bright)'
}

const THEME_ACTIVE_STYLE: CSSProperties = {
  backgroundColor: 'var(--accent-soft)',
  borderColor: 'var(--accent)',
  color: 'var(--accent-text)'
}

const THEME_INACTIVE_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-canvas)',
  borderColor: 'var(--border-subtle)',
  color: 'var(--text-secondary)'
}

const CARD_ROW_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-canvas)',
  borderColor: 'var(--border-subtle)'
}

const ACTION_BUTTON_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-canvas)',
  borderColor: 'var(--border-subtle)',
  color: 'var(--text-primary)'
}

const SECONDARY_ACTION_BUTTON_STYLE: CSSProperties = {
  backgroundColor: 'var(--bg-canvas)',
  borderColor: 'var(--border-subtle)',
  color: 'var(--text-secondary)'
}

const SWITCH_ON_STYLE: CSSProperties = {
  backgroundColor: 'var(--accent-bright)'
}

const SWITCH_OFF_STYLE: CSSProperties = {
  backgroundColor: 'var(--border-strong)'
}

const RELEASE_BUTTON_STYLE: CSSProperties = {
  backgroundColor: 'var(--accent-soft)',
  color: 'var(--accent-text)'
}

function formatAccelerator(accelerator: string): string {
  return accelerator.replace('CommandOrControl', 'Ctrl')
}

function eventToAccelerator(e: ReactKeyboardEvent<HTMLInputElement>): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null
  if (e.key === 'Escape' || e.key === 'Tab') return null

  const mods: string[] = []
  if (e.ctrlKey || e.metaKey) mods.push('CommandOrControl')
  if (e.altKey) mods.push('Alt')
  if (e.shiftKey) mods.push('Shift')
  if (mods.length === 0) return null

  let keyName: string | null = null
  if (e.key === ' ' || e.code === 'Space') {
    keyName = 'Space'
  } else if (e.code.startsWith('Key') && e.code.length === 4) {
    keyName = e.code.slice(3)
  } else if (e.code.startsWith('Digit') && e.code.length === 6) {
    keyName = e.code.slice(5)
  } else if (e.key.startsWith('Arrow')) {
    keyName = e.key.slice(5)
  } else if (ALLOWED_NAMED_KEYS.has(e.key)) {
    keyName = e.key
  } else if (e.key.length === 1) {
    keyName = e.key.toUpperCase()
  }

  if (!keyName) return null
  return [...mods, keyName].join('+')
}

/** Modal dialog for Global Shortcut recording, Appearance, Windows startup, and .zip Backup/Import. */
export const SettingsModal = memo(function SettingsModal({
  settings,
  onClose,
  onUpdate
}: SettingsModalProps): ReactElement {
  const [hotkeyInput, setHotkeyInput] = useState(settings.hotkey)
  const [recordingHotkey, setRecordingHotkey] = useState(false)
  const [savingHotkey, setSavingHotkey] = useState(false)
  const [hotkeyMsg, setHotkeyMsg] = useState<StatusFeedback | null>(null)
  const [backupBusy, setBackupBusy] = useState<'export' | 'import' | null>(null)
  const [backupMsg, setBackupMsg] = useState<StatusFeedback | null>(null)
  const [checkingUpdates, setCheckingUpdates] = useState(false)
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  // Capture-phase Escape so SettingsModal always closes before NoteDetailDrawer or VaultApp.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])

  const handleHotkeyKeyDown = useCallback((e: ReactKeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Tab' || e.key === 'Escape') return
    e.preventDefault()
    const accel = eventToAccelerator(e)
    if (accel) {
      setHotkeyInput(accel)
      setHotkeyMsg(null)
    }
  }, [])

  const applyHotkey = useCallback(
    async (targetHotkey: string): Promise<void> => {
      if (savingHotkey) return
      setSavingHotkey(true)
      try {
        const res = await onUpdate({ hotkey: targetHotkey })
        setHotkeyInput(res.hotkey)
        if (res.error) {
          setHotkeyMsg({ ok: false, text: res.error })
        } else if (!res.hotkeyRegistered) {
          setHotkeyMsg({
            ok: false,
            text: `Shortcut ${formatAccelerator(res.hotkey)} conflicts with another Windows app.`
          })
        } else {
          setHotkeyMsg({
            ok: true,
            text: `Active shortcut: ${formatAccelerator(res.hotkey)}`
          })
        }
      } catch (err) {
        setHotkeyMsg({
          ok: false,
          text: err instanceof Error ? err.message : 'Unable to update shortcut.'
        })
      } finally {
        setSavingHotkey(false)
      }
    },
    [savingHotkey, onUpdate]
  )

  const handleExport = useCallback(async (): Promise<void> => {
    if (backupBusy) return
    setBackupBusy('export')
    try {
      const res = await window.klipApi.exportBackupZip()
      if (res.canceled) return
      if (res.error) {
        setBackupMsg({ ok: false, text: res.error })
      } else {
        setBackupMsg({ ok: true, text: `Backup exported to ${res.filePath ?? 'archive.zip'}` })
      }
    } catch (err) {
      setBackupMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Backup export failed.'
      })
    } finally {
      setBackupBusy(null)
    }
  }, [backupBusy])

  const handleImport = useCallback(async (): Promise<void> => {
    if (backupBusy) return
    setBackupBusy('import')
    try {
      const res = await window.klipApi.importBackupZip()
      if (res.canceled) return
      if (res.error) {
        setBackupMsg({ ok: false, text: res.error })
      } else {
        const count = res.importedNotes ?? 0
        setBackupMsg({
          ok: true,
          text: `Restored ${count} ${count === 1 ? 'note' : 'notes'} from backup.`
        })
      }
    } catch (err) {
      setBackupMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Backup import failed.'
      })
    } finally {
      setBackupBusy(null)
    }
  }, [backupBusy])

  const handleCheckUpdates = useCallback(async (): Promise<void> => {
    if (checkingUpdates) return
    setCheckingUpdates(true)
    try {
      const res = await window.klipApi.checkForUpdates()
      if (!mountedRef.current) return
      setUpdateResult(res)
    } catch (err) {
      if (!mountedRef.current) return
      setUpdateResult({
        status: 'error',
        currentVersion: '',
        error: err instanceof Error ? err.message : 'Unable to check for updates.'
      })
    } finally {
      if (mountedRef.current) {
        setCheckingUpdates(false)
      }
    }
  }, [checkingUpdates])

  const handleOpenRelease = useCallback((): void => {
    if (updateResult?.releaseUrl) {
      void window.klipApi.openExternalUrl(updateResult.releaseUrl)
    }
  }, [updateResult])

  const isCustomHotkey = hotkeyInput !== DEFAULT_HOTKEY

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border p-5"
        style={DIALOG_STYLE}
      >
        <div className="flex items-center justify-between pb-3">
          <h2 id="settings-modal-title" className="text-sm font-bold tracking-tight">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            title="Close settings (Esc)"
            className="rounded-lg p-1 transition-colors hover:bg-[var(--bg-subtle)]"
            style={TEXT_MUTED_STYLE}
          >
            <X size={16} />
          </button>
        </div>

        {/* Global Hotkey */}
        <div className="mt-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="settings-hotkey-input"
              className="block text-xs font-semibold"
              style={TEXT_SECONDARY_STYLE}
            >
              Global Quick Capture Shortcut
            </label>
            {isCustomHotkey && (
              <button
                type="button"
                disabled={savingHotkey}
                onClick={() => void applyHotkey(DEFAULT_HOTKEY)}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] transition-colors hover:bg-[var(--bg-subtle)]"
                style={TEXT_MUTED_STYLE}
              >
                <RotateCcw size={11} aria-hidden="true" />
                Reset default
              </button>
            )}
          </div>
          <p className="mt-0.5 text-[11.5px]" style={TEXT_MUTED_STYLE}>
            {recordingHotkey
              ? 'Press a modifier plus key (e.g. Ctrl+Shift+Space), then click Apply.'
              : 'Focus the field below and press a new key combination.'}
          </p>
          <div className="mt-2 flex gap-2">
            <input
              id="settings-hotkey-input"
              type="text"
              readOnly
              value={formatAccelerator(hotkeyInput)}
              onFocus={() => setRecordingHotkey(true)}
              onBlur={() => setRecordingHotkey(false)}
              onKeyDown={handleHotkeyKeyDown}
              aria-describedby="settings-hotkey-status"
              className="font-mono-meta flex-1 rounded-xl border px-3 py-2 text-xs outline-none transition-colors"
              style={recordingHotkey ? HOTKEY_INPUT_RECORDING_STYLE : HOTKEY_INPUT_STYLE}
            />
            <button
              type="button"
              disabled={savingHotkey}
              onClick={() => void applyHotkey(hotkeyInput)}
              className="rounded-xl px-3.5 py-2 text-xs font-semibold text-[#141416] transition-opacity hover:opacity-90 disabled:opacity-60"
              style={APPLY_BUTTON_STYLE}
            >
              {savingHotkey ? 'Saving...' : 'Apply'}
            </button>
          </div>
          <div id="settings-hotkey-status" role="status" aria-live="polite">
            {!settings.hotkeyRegistered && !hotkeyMsg && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs" style={DANGER_TEXT_STYLE}>
                <AlertTriangle size={13} className="shrink-0" aria-hidden="true" />
                <span>
                  Current shortcut ({formatAccelerator(settings.hotkey)}) conflicts with another
                  Windows app.
                </span>
              </p>
            )}
            {hotkeyMsg && (
              <p
                className="mt-1.5 flex items-center gap-1.5 text-xs"
                style={hotkeyMsg.ok ? ACCENT_TEXT_STYLE : DANGER_TEXT_STYLE}
              >
                {hotkeyMsg.ok ? (
                  <Check size={13} className="shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle size={13} className="shrink-0" aria-hidden="true" />
                )}
                <span>{hotkeyMsg.text}</span>
              </p>
            )}
          </div>
        </div>

        {/* Appearance */}
        <div className="mt-5">
          <div
            id="settings-appearance-label"
            className="block text-xs font-semibold"
            style={TEXT_SECONDARY_STYLE}
          >
            Appearance
          </div>
          <div
            role="radiogroup"
            aria-labelledby="settings-appearance-label"
            className="mt-2 grid grid-cols-3 gap-2"
          >
            {THEME_OPTIONS.map(({ mode, label, icon }) => {
              const active = settings.theme === mode
              return (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => void onUpdate({ theme: mode })}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium transition-colors hover:border-[var(--border-strong)]"
                  style={active ? THEME_ACTIVE_STYLE : THEME_INACTIVE_STYLE}
                >
                  {icon}
                  {label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Windows Startup */}
        <div
          className="mt-5 flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3"
          style={CARD_ROW_STYLE}
        >
          <label htmlFor="settings-autostart-toggle" className="cursor-pointer">
            <div className="text-xs font-semibold">Launch at Windows startup</div>
            <div className="text-[11px]" style={TEXT_MUTED_STYLE}>
              Runs quietly in the System Tray so your shortcut is always ready.
            </div>
          </label>
          <button
            id="settings-autostart-toggle"
            type="button"
            role="switch"
            aria-checked={settings.autoStart}
            aria-label="Launch at Windows startup"
            onClick={() => void onUpdate({ autoStart: !settings.autoStart })}
            className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors"
            style={settings.autoStart ? SWITCH_ON_STYLE : SWITCH_OFF_STYLE}
          >
            <span
              aria-hidden="true"
              className={`h-4 w-4 rounded-full bg-[#fbfbf9] shadow-xs transition-transform ${
                settings.autoStart ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Local Backup & Portability (.zip) */}
        <div className="mt-5 border-t pt-4" style={BORDER_SUBTLE_STYLE}>
          <div className="text-xs font-semibold" style={TEXT_SECONDARY_STYLE}>
            Local Backup &amp; Portability
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={backupBusy !== null}
              onClick={() => void handleExport()}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors hover:border-[var(--border-strong)] disabled:opacity-60"
              style={ACTION_BUTTON_STYLE}
            >
              <Download size={13} aria-hidden="true" />
              {backupBusy === 'export' ? 'Exporting...' : 'Export Backup (.zip)'}
            </button>
            <button
              type="button"
              disabled={backupBusy !== null}
              onClick={() => void handleImport()}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors hover:border-[var(--border-strong)] disabled:opacity-60"
              style={ACTION_BUTTON_STYLE}
            >
              <Upload size={13} aria-hidden="true" />
              {backupBusy === 'import' ? 'Importing...' : 'Import Backup (.zip)'}
            </button>
            <button
              type="button"
              onClick={() => void window.klipApi.openDataFolder()}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors hover:border-[var(--border-strong)]"
              style={SECONDARY_ACTION_BUTTON_STYLE}
            >
              <FolderOpen size={13} aria-hidden="true" />
              Open Data Folder
            </button>
          </div>
          {backupMsg && (
            <p
              role="status"
              aria-live="polite"
              title={backupMsg.text}
              className="mt-2 truncate text-xs"
              style={backupMsg.ok ? ACCENT_TEXT_STYLE : DANGER_TEXT_STYLE}
            >
              {backupMsg.text}
            </p>
          )}
        </div>

        {/* Updates */}
        <div className="mt-5 border-t pt-4" style={BORDER_SUBTLE_STYLE}>
          <div className="text-xs font-semibold" style={TEXT_SECONDARY_STYLE}>
            Updates
          </div>
          <div
            className="mt-2.5 rounded-xl border px-3.5 py-3"
            style={CARD_ROW_STYLE}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold">GitHub Releases</div>
                <div className="text-[11px]" style={TEXT_MUTED_STYLE}>
                  Check manually for newer Windows portable builds.
                </div>
              </div>
              <button
                type="button"
                disabled={checkingUpdates}
                onClick={() => void handleCheckUpdates()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors hover:border-[var(--border-strong)] disabled:opacity-60"
                style={ACTION_BUTTON_STYLE}
              >
                <span
                  className={checkingUpdates ? 'inline-flex animate-spin' : 'inline-flex'}
                  aria-hidden="true"
                >
                  <RefreshCw size={12} />
                </span>
                {checkingUpdates ? 'Checking...' : 'Check for Updates'}
              </button>
            </div>

            {updateResult && (
              <div
                role="status"
                aria-live="polite"
                className="mt-2.5 flex items-center justify-between gap-2 border-t pt-2.5 text-xs"
                style={BORDER_SUBTLE_STYLE}
              >
                {updateResult.status === 'up-to-date' ? (
                  <span className="inline-flex items-center gap-1.5 font-medium" style={ACCENT_TEXT_STYLE}>
                    <Check size={13} className="shrink-0" aria-hidden="true" />
                    <span>Up to date (v{updateResult.currentVersion})</span>
                  </span>
                ) : updateResult.status === 'update-available' ? (
                  <>
                    <span className="inline-flex min-w-0 items-center gap-1.5 font-medium" style={ACCENT_TEXT_STYLE}>
                      <Download size={13} className="shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        Update available (v{updateResult.latestVersion})
                      </span>
                    </span>
                    {updateResult.releaseUrl && (
                      <button
                        type="button"
                        onClick={handleOpenRelease}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-opacity hover:opacity-90"
                        style={RELEASE_BUTTON_STYLE}
                      >
                        <ExternalLink size={12} aria-hidden="true" />
                        Open Release
                      </button>
                    )}
                  </>
                ) : (
                  <span className="inline-flex min-w-0 items-center gap-1.5" style={DANGER_TEXT_STYLE}>
                    <AlertTriangle size={13} className="shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {updateResult.error ?? 'Unable to check for updates.'}
                    </span>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
})
