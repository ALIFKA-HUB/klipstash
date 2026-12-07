import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { IPC, type KlipApi } from '../shared/ipc'
import type { SettingsStatus } from '../shared/types'

function subscribeVoid(channel: string, cb: () => void): () => void {
  const listener = (): void => cb()
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

function subscribePayload<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T): void => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const klipApi: KlipApi = {
  createNote: (input) => ipcRenderer.invoke(IPC.NOTES_CREATE, input),
  updateNote: (id, input) => ipcRenderer.invoke(IPC.NOTES_UPDATE, id, input),
  setNoteStatus: (id, status) => ipcRenderer.invoke(IPC.NOTES_SET_STATUS, id, status),
  togglePin: (id) => ipcRenderer.invoke(IPC.NOTES_TOGGLE_PIN, id),
  deleteNote: (id) => ipcRenderer.invoke(IPC.NOTES_DELETE, id),
  listNotes: (filter) => ipcRenderer.invoke(IPC.NOTES_LIST, filter),
  listFacets: () => ipcRenderer.invoke(IPC.NOTES_FACETS),
  findDuplicateLinks: (urls) => ipcRenderer.invoke(IPC.NOTES_FIND_DUPLICATES, urls),
  exportNoteMarkdown: (id) => ipcRenderer.invoke(IPC.NOTES_EXPORT_MARKDOWN, id),
  getDraft: () => ipcRenderer.invoke(IPC.DRAFT_GET),
  saveDraft: (input) => ipcRenderer.invoke(IPC.DRAFT_SAVE, input),
  clearDraft: () => ipcRenderer.invoke(IPC.DRAFT_CLEAR),
  stageClipboardImage: () => ipcRenderer.invoke(IPC.ATTACHMENTS_STAGE_CLIPBOARD),
  stageDroppedFiles: (files) => {
    const paths = files.map((file) => webUtils.getPathForFile(file)).filter(Boolean)
    return ipcRenderer.invoke(IPC.ATTACHMENTS_STAGE_PATHS, paths)
  },
  pickFiles: () => ipcRenderer.invoke(IPC.ATTACHMENTS_PICK_FILES),
  removeStagedAttachment: (id) => ipcRenderer.invoke(IPC.ATTACHMENTS_REMOVE_STAGED, id),
  setCapturePinned: (pinned) => ipcRenderer.invoke(IPC.WINDOW_SET_CAPTURE_PINNED, pinned),
  showCapture: () => ipcRenderer.invoke(IPC.WINDOW_SHOW_CAPTURE),
  hideCapture: () => ipcRenderer.invoke(IPC.WINDOW_HIDE_CAPTURE),
  openVault: (focusNoteId) => ipcRenderer.invoke(IPC.WINDOW_OPEN_VAULT, focusNoteId),
  openExternalUrl: (url) => ipcRenderer.invoke(IPC.OS_OPEN_EXTERNAL, url),
  revealAttachment: (storedPath) => ipcRenderer.invoke(IPC.OS_REVEAL_ATTACHMENT, storedPath),
  copyText: (text) => ipcRenderer.invoke(IPC.OS_COPY_TEXT, text),
  openDataFolder: () => ipcRenderer.invoke(IPC.OS_OPEN_DATA_FOLDER),
  exportBackupZip: () => ipcRenderer.invoke(IPC.BACKUP_EXPORT_ZIP),
  importBackupZip: () => ipcRenderer.invoke(IPC.BACKUP_IMPORT_ZIP),
  getSettings: () => ipcRenderer.invoke(IPC.SETTINGS_GET),
  updateSettings: (patch) => ipcRenderer.invoke(IPC.SETTINGS_UPDATE, patch),
  checkForUpdates: () => ipcRenderer.invoke(IPC.APP_CHECK_UPDATES),
  onNotesChanged: (cb) => subscribeVoid(IPC.EVENT_NOTES_CHANGED, cb),
  onCaptureOpened: (cb) => subscribeVoid(IPC.EVENT_CAPTURE_OPENED, cb),
  onFocusNote: (cb) => subscribePayload<string>(IPC.EVENT_FOCUS_NOTE, cb),
  onSettingsChanged: (cb) => subscribePayload<SettingsStatus>(IPC.EVENT_SETTINGS_CHANGED, cb)
}

contextBridge.exposeInMainWorld('klipApi', klipApi)
