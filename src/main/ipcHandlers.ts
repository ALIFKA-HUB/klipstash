import { writeFile } from 'node:fs/promises'
import { app, clipboard, dialog, ipcMain, nativeImage, shell, type Tray } from 'electron'
import { IPC } from '../shared/ipc'
import {
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_NOTE,
  type AppSettings,
  type BackupExportResult,
  type BackupImportResult,
  type LinkSource,
  type MarkdownExportResult,
  type NoteAttachment,
  type NoteRecord,
  type NoteSearchFilter,
  type NoteStatus,
  type SettingsStatus,
  type StageFilesResult,
  type UpdateCheckResult
} from '../shared/types'
import type { NotesRepository } from './db/notesRepo'
import { SqliteStore } from './db/sqlite'
import type { HotkeyManager } from './hotkey'
import { fetchLinkMetadata } from './metadata/linkFetcher'
import { isValidStoredFilename, type AttachmentStore } from './storage/attachments'
import { exportVaultBackupZip, importVaultBackupZip } from './storage/backup'
import { buildSafeMarkdownFilename, serializeNoteToMarkdown } from './storage/markdownExport'
import { formatTrayTooltip } from './tray'
import { checkLatestGitHubRelease } from './updater/checkRelease'
import type { WindowManager } from './windows'

export interface IpcDeps {
  getRepo: () => NotesRepository
  reloadStore: () => Promise<NotesRepository>
  dbFilePath: string
  userDataDir: string
  attachments: AttachmentStore
  windows: WindowManager
  hotkeys: HotkeyManager
  getTray: () => Tray | null
}

const VALID_VIEWS = new Set(['inbox', 'all', 'done', 'pinned'])
const VALID_KINDS = new Set(['all', 'link', 'image', 'file'])
const VALID_SOURCES = new Set<LinkSource>([
  'GitHub',
  'Threads',
  'X',
  'YouTube',
  'Reddit',
  'Hacker News',
  'Web'
])

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isBlobLike(value: unknown): value is Blob {
  return (
    typeof value === 'object' &&
    value !== null &&
    'arrayBuffer' in value &&
    typeof (value as { arrayBuffer: unknown }).arrayBuffer === 'function'
  )
}

function requireNonEmptyString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 512) {
    throw new Error(`Invalid ${fieldName}`)
  }
  return value
}

function sanitizeStringArray(value: unknown, maxItems = 100): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string').slice(0, maxItems)
}

function sanitizeDraftAttachments(value: unknown): NoteAttachment[] {
  if (!Array.isArray(value)) return []
  const valid: NoteAttachment[] = []
  for (const item of value) {
    if (!isPlainObject(item)) continue
    if (
      typeof item.id !== 'string' ||
      !item.id.trim() ||
      (item.kind !== 'image' && item.kind !== 'file') ||
      typeof item.originalName !== 'string' ||
      typeof item.storedPath !== 'string' ||
      !isValidStoredFilename(item.storedPath) ||
      typeof item.mimeType !== 'string' ||
      typeof item.sizeBytes !== 'number' ||
      !Number.isFinite(item.sizeBytes) ||
      item.sizeBytes < 0
    ) {
      continue
    }
    valid.push({
      id: item.id,
      kind: item.kind,
      originalName: item.originalName,
      storedPath: item.storedPath,
      mimeType: item.mimeType,
      sizeBytes: item.sizeBytes,
      width: typeof item.width === 'number' && Number.isFinite(item.width) ? item.width : null,
      height: typeof item.height === 'number' && Number.isFinite(item.height) ? item.height : null
    })
    if (valid.length >= MAX_ATTACHMENTS_PER_NOTE) break
  }
  return valid
}

function sanitizeSearchFilter(value: unknown): NoteSearchFilter {
  if (!isPlainObject(value)) return {}
  const filter: NoteSearchFilter = {}
  if (typeof value.query === 'string') {
    filter.query = value.query.slice(0, 500)
  }
  if (typeof value.view === 'string' && VALID_VIEWS.has(value.view)) {
    filter.view = value.view as NoteSearchFilter['view']
  }
  if (typeof value.kind === 'string' && VALID_KINDS.has(value.kind)) {
    filter.kind = value.kind as NoteSearchFilter['kind']
  }
  if (value.source === null) {
    filter.source = null
  } else if (typeof value.source === 'string' && VALID_SOURCES.has(value.source as LinkSource)) {
    filter.source = value.source as LinkSource
  }
  if (value.tag === null) {
    filter.tag = null
  } else if (typeof value.tag === 'string') {
    filter.tag = value.tag.slice(0, 128)
  }
  return filter
}

function sanitizeSettingsPatch(value: unknown): Partial<AppSettings> {
  if (!isPlainObject(value)) return {}
  const patch: Partial<AppSettings> = {}
  if (typeof value.hotkey === 'string') {
    const trimmed = value.hotkey.trim()
    if (trimmed.length > 0 && trimmed.length <= 128) {
      patch.hotkey = trimmed
    }
  }
  if (value.theme === 'system' || value.theme === 'dark' || value.theme === 'light') {
    patch.theme = value.theme
  }
  if (typeof value.autoStart === 'boolean') {
    patch.autoStart = value.autoStart
  }
  return patch
}

function isAllowedExternalUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

/** Registers validated Electron IPC handlers for notes, attachments, backups, windows, and settings. */
export function registerIpcHandlers(deps: IpcDeps): void {
  const { getRepo, reloadStore, dbFilePath, userDataDir, attachments, windows, hotkeys, getTray } =
    deps

  const buildSettingsStatus = (settings: AppSettings, error?: string): SettingsStatus => ({
    ...settings,
    hotkeyRegistered: hotkeys.isRegistered(),
    ...(error ? { error } : {})
  })

  const applyRuntimeSettings = (settings: AppSettings, applyAutoStart: boolean): SettingsStatus => {
    if (applyAutoStart && app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: settings.autoStart })
    }
    const status = buildSettingsStatus(settings)
    const tray = getTray()
    if (tray) {
      tray.setToolTip(formatTrayTooltip(status.hotkeyRegistered, status.hotkey))
    }
    return status
  }

  const fetchPendingLinksInBackground = (note: NoteRecord): void => {
    const pending = note.links.filter((l) => l.fetchStatus === 'pending')
    for (const link of pending) {
      void fetchLinkMetadata(link.url, link.meta)
        .then((result) => {
          getRepo().updateLinkMetadata(link.id, result)
          windows.broadcastNotesChanged()
        })
        .catch(() => {
          try {
            getRepo().updateLinkMetadata(link.id, {
              title: null,
              description: null,
              imageUrl: null,
              meta: link.meta,
              fetchStatus: 'failed'
            })
            windows.broadcastNotesChanged()
          } catch {
            // Ignore failures if store was closed or swapped mid-fetch
          }
        })
    }
  }

  ipcMain.handle(IPC.NOTES_CREATE, (_event, input: unknown): NoteRecord => {
    if (!isPlainObject(input)) {
      throw new Error('Invalid note input')
    }
    const repo = getRepo()
    const draft = repo.getDraft()
    const allowedIds = new Set(sanitizeStringArray(input.stagedAttachmentIds, MAX_ATTACHMENTS_PER_NOTE))
    const chosen = draft.attachments.filter((a) => allowedIds.has(a.id))
    const unused = draft.attachments.filter((a) => !allowedIds.has(a.id))

    const note = repo.createNote({
      body: typeof input.body === 'string' ? input.body : '',
      extraTags: sanitizeStringArray(input.extraTags),
      attachments: chosen
    })

    repo.clearDraft()
    for (const orphan of unused) {
      attachments.deleteStoredFile(orphan.storedPath)
    }

    windows.broadcastNotesChanged()
    fetchPendingLinksInBackground(note)
    return note
  })

  ipcMain.handle(IPC.NOTES_UPDATE, (_event, id: unknown, input: unknown): NoteRecord => {
    const safeId = requireNonEmptyString(id, 'note id')
    if (!isPlainObject(input)) {
      throw new Error('Invalid note update input')
    }
    const updated = getRepo().updateNote(safeId, {
      body: typeof input.body === 'string' ? input.body : '',
      extraTags: sanitizeStringArray(input.extraTags)
    })
    windows.broadcastNotesChanged()
    fetchPendingLinksInBackground(updated)
    return updated
  })

  ipcMain.handle(IPC.NOTES_SET_STATUS, (_event, id: unknown, status: unknown): NoteRecord => {
    const safeId = requireNonEmptyString(id, 'note id')
    if (status !== 'inbox' && status !== 'done') {
      throw new Error('Invalid note status')
    }
    const safeStatus: NoteStatus = status
    const updated = getRepo().setNoteStatus(safeId, safeStatus)
    windows.broadcastNotesChanged()
    return updated
  })

  ipcMain.handle(IPC.NOTES_TOGGLE_PIN, (_event, id: unknown): NoteRecord => {
    const safeId = requireNonEmptyString(id, 'note id')
    const updated = getRepo().togglePin(safeId)
    windows.broadcastNotesChanged()
    return updated
  })

  ipcMain.handle(IPC.NOTES_DELETE, (_event, id: unknown): void => {
    const safeId = requireNonEmptyString(id, 'note id')
    const removed = getRepo().deleteNote(safeId)
    for (const att of removed) {
      attachments.deleteStoredFile(att.storedPath)
    }
    windows.broadcastNotesChanged()
  })

  ipcMain.handle(IPC.NOTES_LIST, (_event, filter?: unknown) => {
    return getRepo().listNotes(sanitizeSearchFilter(filter))
  })

  ipcMain.handle(IPC.NOTES_FACETS, () => getRepo().listFacets())

  ipcMain.handle(IPC.NOTES_FIND_DUPLICATES, (_event, urls: unknown) => {
    if (!Array.isArray(urls)) return []
    return getRepo().findDuplicateLinks(sanitizeStringArray(urls, 50))
  })

  ipcMain.handle(
    IPC.NOTES_EXPORT_MARKDOWN,
    async (_event, id: unknown): Promise<MarkdownExportResult> => {
      const safeId = requireNonEmptyString(id, 'note id')
      const note = getRepo().getNoteById(safeId)
      if (!note) {
        return { canceled: false, error: 'Note not found.' }
      }
      const res = await dialog.showSaveDialog({
        title: 'Export Note as Markdown',
        defaultPath: buildSafeMarkdownFilename(note),
        filters: [{ name: 'Markdown File', extensions: ['md'] }]
      })
      if (res.canceled || !res.filePath) {
        return { canceled: true }
      }
      try {
        const markdown = serializeNoteToMarkdown(note)
        await writeFile(res.filePath, markdown, 'utf8')
        return { canceled: false, filePath: res.filePath }
      } catch (err) {
        return {
          canceled: false,
          error: err instanceof Error ? err.message : 'Markdown export failed.'
        }
      }
    }
  )

  ipcMain.handle(IPC.DRAFT_GET, () => getRepo().getDraft())

  ipcMain.handle(IPC.DRAFT_SAVE, (_event, input: unknown): void => {
    if (!isPlainObject(input)) return
    getRepo().saveDraft({
      body: typeof input.body === 'string' ? input.body : '',
      extraTags: sanitizeStringArray(input.extraTags),
      attachments: sanitizeDraftAttachments(input.attachments)
    })
  })

  ipcMain.handle(IPC.DRAFT_CLEAR, (): void => {
    const removed = getRepo().clearDraft()
    for (const att of removed) {
      attachments.deleteStoredFile(att.storedPath)
    }
  })

  ipcMain.handle(IPC.ATTACHMENTS_STAGE_CLIPBOARD, async (): Promise<NoteAttachment | null> => {
    const repo = getRepo()
    const draft = repo.getDraft()
    if (draft.attachments.length >= MAX_ATTACHMENTS_PER_NOTE) return null

    const items = await clipboard.read()
    for (const item of items) {
      const imageType =
        item.types.find((t) => t === 'image/png') ??
        item.types.find((t) => t.startsWith('image/'))
      if (!imageType) continue

      const blob = await item.getType(imageType)
      if (!isBlobLike(blob)) continue
      const rawBuffer = Buffer.from(await blob.arrayBuffer())
      if (rawBuffer.byteLength === 0) continue
      if (rawBuffer.byteLength > MAX_ATTACHMENT_BYTES) {
        throw new Error('Image exceeds the 25 MB limit')
      }

      const img = nativeImage.createFromBuffer(rawBuffer)
      if (img.isEmpty()) continue

      const size = img.getSize()
      const saved = attachments.saveImageBuffer(img.toPNG(), {
        width: size.width,
        height: size.height
      })
      repo.saveDraft({
        body: draft.body,
        extraTags: draft.extraTags,
        attachments: [...draft.attachments, saved]
      })
      return saved
    }
    return null
  })

  const stagePaths = (paths: string[]): StageFilesResult => {
    const repo = getRepo()
    const draft = repo.getDraft()
    const added: NoteAttachment[] = []
    const rejected: { name: string; reason: string }[] = []
    let remainingSlots = MAX_ATTACHMENTS_PER_NOTE - draft.attachments.length

    for (const filePath of paths) {
      if (!filePath.trim()) continue
      if (remainingSlots <= 0) {
        rejected.push({
          name: filePath,
          reason: `Maximum ${MAX_ATTACHMENTS_PER_NOTE} attachments per note`
        })
        continue
      }
      const res = attachments.copyLocalFile(filePath)
      if (res.ok) {
        added.push(res.attachment)
        remainingSlots -= 1
      } else {
        rejected.push({ name: filePath, reason: res.reason })
      }
    }

    if (added.length > 0) {
      repo.saveDraft({
        body: draft.body,
        extraTags: draft.extraTags,
        attachments: [...draft.attachments, ...added]
      })
    }
    return { added, rejected }
  }

  ipcMain.handle(IPC.ATTACHMENTS_STAGE_PATHS, (_event, paths: unknown): StageFilesResult => {
    if (!Array.isArray(paths)) return { added: [], rejected: [] }
    return stagePaths(sanitizeStringArray(paths, 50))
  })

  ipcMain.handle(IPC.ATTACHMENTS_PICK_FILES, async (): Promise<StageFilesResult> => {
    const result = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'] })
    if (result.canceled || result.filePaths.length === 0) return { added: [], rejected: [] }
    return stagePaths(result.filePaths)
  })

  ipcMain.handle(IPC.ATTACHMENTS_REMOVE_STAGED, (_event, id: unknown): void => {
    const safeId = requireNonEmptyString(id, 'attachment id')
    const repo = getRepo()
    const draft = repo.getDraft()
    const target = draft.attachments.find((a) => a.id === safeId)
    if (!target) return
    attachments.deleteStoredFile(target.storedPath)
    repo.saveDraft({
      body: draft.body,
      extraTags: draft.extraTags,
      attachments: draft.attachments.filter((a) => a.id !== safeId)
    })
  })

  ipcMain.handle(IPC.WINDOW_SET_CAPTURE_PINNED, (_event, pinned: unknown): boolean => {
    return windows.setCapturePinned(Boolean(pinned))
  })

  ipcMain.handle(IPC.WINDOW_SHOW_CAPTURE, (): void => {
    windows.showCapture()
  })

  ipcMain.handle(IPC.WINDOW_HIDE_CAPTURE, (): void => {
    windows.hideCapture()
  })

  ipcMain.handle(IPC.WINDOW_OPEN_VAULT, (_event, focusNoteId?: unknown): void => {
    const safeFocusId =
      typeof focusNoteId === 'string' && focusNoteId.trim() ? focusNoteId : undefined
    windows.openVault(safeFocusId)
  })

  ipcMain.handle(IPC.OS_OPEN_EXTERNAL, async (_event, url: unknown): Promise<void> => {
    if (typeof url === 'string' && isAllowedExternalUrl(url)) {
      await shell.openExternal(url)
    }
  })

  ipcMain.handle(IPC.OS_REVEAL_ATTACHMENT, (_event, storedPath: unknown): void => {
    if (typeof storedPath !== 'string') return
    const safePath = attachments.resolveSafePath(storedPath)
    if (safePath) shell.showItemInFolder(safePath)
  })

  ipcMain.handle(IPC.OS_COPY_TEXT, async (_event, text: unknown): Promise<void> => {
    if (typeof text === 'string') {
      await clipboard.writeText(text)
    }
  })

  ipcMain.handle(IPC.OS_OPEN_DATA_FOLDER, async (): Promise<void> => {
    await shell.openPath(userDataDir)
  })

  ipcMain.handle(IPC.BACKUP_EXPORT_ZIP, async (): Promise<BackupExportResult> => {
    const stamp = new Date().toISOString().slice(0, 10)
    const res = await dialog.showSaveDialog({
      title: 'Export KlipStash Backup',
      defaultPath: `klipstash-backup-${stamp}.zip`,
      filters: [{ name: 'ZIP Archive', extensions: ['zip'] }]
    })
    if (res.canceled || !res.filePath) return { canceled: true }
    try {
      exportVaultBackupZip(dbFilePath, attachments.rootDir, res.filePath)
      return { canceled: false, filePath: res.filePath }
    } catch (err) {
      return { canceled: false, error: err instanceof Error ? err.message : 'Backup export failed' }
    }
  })

  ipcMain.handle(IPC.BACKUP_IMPORT_ZIP, async (): Promise<BackupImportResult> => {
    const res = await dialog.showOpenDialog({
      title: 'Import KlipStash Backup (.zip)',
      properties: ['openFile'],
      filters: [{ name: 'ZIP Archive', extensions: ['zip'] }]
    })
    if (res.canceled || res.filePaths.length === 0) return { canceled: true }
    try {
      await importVaultBackupZip(res.filePaths[0], dbFilePath, attachments.rootDir, {
        validateDbBytes: SqliteStore.validateDatabaseBytes
      })
      const nextRepo = await reloadStore()
      const importedNotes = nextRepo.listFacets().counts.all
      const importedSettings = nextRepo.getSettings()
      hotkeys.register(importedSettings.hotkey)
      const nextSettingsStatus = applyRuntimeSettings(importedSettings, true)
      windows.broadcastSettingsChanged(nextSettingsStatus)
      windows.broadcastNotesChanged()
      return { canceled: false, importedNotes }
    } catch (err) {
      return { canceled: false, error: err instanceof Error ? err.message : 'Backup import failed' }
    }
  })

  ipcMain.handle(IPC.SETTINGS_GET, (): SettingsStatus => {
    return buildSettingsStatus(getRepo().getSettings())
  })

  ipcMain.handle(IPC.SETTINGS_UPDATE, (_event, rawPatch: unknown): SettingsStatus => {
    const patch = sanitizeSettingsPatch(rawPatch)
    const repo = getRepo()
    const prev = repo.getSettings()

    if (patch.hotkey && patch.hotkey !== prev.hotkey) {
      const ok = hotkeys.register(patch.hotkey)
      if (!ok) {
        hotkeys.register(prev.hotkey)
        return buildSettingsStatus(
          prev,
          `Shortcut "${patch.hotkey}" is already in use or invalid.`
        )
      }
    }

    const updated = repo.updateSettings(patch)
    const status = applyRuntimeSettings(updated, typeof patch.autoStart === 'boolean')
    windows.broadcastSettingsChanged(status)
    return status
  })

  ipcMain.handle(IPC.APP_CHECK_UPDATES, async (): Promise<UpdateCheckResult> => {
    return checkLatestGitHubRelease(app.getVersion())
  })
}
