import type {
  AppSettings,
  BackupExportResult,
  BackupImportResult,
  CreateNoteInput,
  DraftState,
  DuplicateLinkMatch,
  MarkdownExportResult,
  NoteAttachment,
  NoteRecord,
  NoteSearchFilter,
  NoteStatus,
  SaveDraftInput,
  SettingsStatus,
  StageFilesResult,
  UpdateCheckResult,
  UpdateNoteInput,
  VaultFacets
} from './types'

export const IPC = {
  NOTES_CREATE: 'notes:create',
  NOTES_UPDATE: 'notes:update',
  NOTES_SET_STATUS: 'notes:set-status',
  NOTES_TOGGLE_PIN: 'notes:toggle-pin',
  NOTES_DELETE: 'notes:delete',
  NOTES_LIST: 'notes:list',
  NOTES_FACETS: 'notes:facets',
  NOTES_FIND_DUPLICATES: 'notes:find-duplicates',
  NOTES_EXPORT_MARKDOWN: 'notes:export-markdown',
  DRAFT_GET: 'draft:get',
  DRAFT_SAVE: 'draft:save',
  DRAFT_CLEAR: 'draft:clear',
  ATTACHMENTS_STAGE_CLIPBOARD: 'attachments:stage-clipboard',
  ATTACHMENTS_STAGE_PATHS: 'attachments:stage-paths',
  ATTACHMENTS_PICK_FILES: 'attachments:pick-files',
  ATTACHMENTS_REMOVE_STAGED: 'attachments:remove-staged',
  WINDOW_SET_CAPTURE_PINNED: 'window:set-capture-pinned',
  WINDOW_SHOW_CAPTURE: 'window:show-capture',
  WINDOW_HIDE_CAPTURE: 'window:hide-capture',
  WINDOW_OPEN_VAULT: 'window:open-vault',
  OS_OPEN_EXTERNAL: 'os:open-external',
  OS_REVEAL_ATTACHMENT: 'os:reveal-attachment',
  OS_COPY_TEXT: 'os:copy-text',
  OS_OPEN_DATA_FOLDER: 'os:open-data-folder',
  BACKUP_EXPORT_ZIP: 'backup:export-zip',
  BACKUP_IMPORT_ZIP: 'backup:import-zip',
  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  APP_CHECK_UPDATES: 'app:check-updates',
  EVENT_NOTES_CHANGED: 'event:notes-changed',
  EVENT_CAPTURE_OPENED: 'event:capture-opened',
  EVENT_FOCUS_NOTE: 'event:focus-note',
  EVENT_SETTINGS_CHANGED: 'event:settings-changed'
} as const

export interface KlipApi {
  createNote(input: CreateNoteInput): Promise<NoteRecord>
  updateNote(id: string, input: UpdateNoteInput): Promise<NoteRecord>
  setNoteStatus(id: string, status: NoteStatus): Promise<NoteRecord>
  togglePin(id: string): Promise<NoteRecord>
  deleteNote(id: string): Promise<void>
  listNotes(filter?: NoteSearchFilter): Promise<NoteRecord[]>
  listFacets(): Promise<VaultFacets>
  findDuplicateLinks(urls: string[]): Promise<DuplicateLinkMatch[]>
  exportNoteMarkdown(id: string): Promise<MarkdownExportResult>
  getDraft(): Promise<DraftState>
  saveDraft(input: SaveDraftInput): Promise<void>
  clearDraft(): Promise<void>
  stageClipboardImage(): Promise<NoteAttachment | null>
  stageDroppedFiles(files: File[]): Promise<StageFilesResult>
  pickFiles(): Promise<StageFilesResult>
  removeStagedAttachment(id: string): Promise<void>
  setCapturePinned(pinned: boolean): Promise<boolean>
  showCapture(): Promise<void>
  hideCapture(): Promise<void>
  openVault(focusNoteId?: string): Promise<void>
  openExternalUrl(url: string): Promise<void>
  revealAttachment(storedPath: string): Promise<void>
  copyText(text: string): Promise<void>
  openDataFolder(): Promise<void>
  exportBackupZip(): Promise<BackupExportResult>
  importBackupZip(): Promise<BackupImportResult>
  getSettings(): Promise<SettingsStatus>
  updateSettings(patch: Partial<AppSettings>): Promise<SettingsStatus>
  checkForUpdates(): Promise<UpdateCheckResult>
  onNotesChanged(cb: () => void): () => void
  onCaptureOpened(cb: () => void): () => void
  onFocusNote(cb: (noteId: string) => void): () => void
  onSettingsChanged(cb: (settings: SettingsStatus) => void): () => void
}
