export type LinkSource =
  | 'GitHub'
  | 'Threads'
  | 'X'
  | 'YouTube'
  | 'Reddit'
  | 'Hacker News'
  | 'Web'

export type LinkFetchStatus = 'pending' | 'ok' | 'failed'
export type AttachmentKind = 'image' | 'file'
export type NoteStatus = 'inbox' | 'done'
export type ThemeMode = 'system' | 'dark' | 'light'

export type LinkSmartMeta =
  | {
      kind: 'github'
      ownerRepo: string
      stars: number | null
      language: string | null
    }
  | {
      kind: 'social'
      handle: string | null
    }
  | {
      kind: 'youtube'
      videoId: string
      channel: string | null
    }
  | {
      kind: 'web'
    }

export interface NoteLink {
  id: string
  url: string
  normalizedUrl: string
  domain: string
  source: LinkSource
  title: string | null
  description: string | null
  imageUrl: string | null
  meta: LinkSmartMeta
  fetchStatus: LinkFetchStatus
}

export interface DuplicateLinkMatch {
  url: string
  normalizedUrl: string
  noteId: string
  createdAt: number
  snippet: string
}

export interface NoteAttachment {
  id: string
  kind: AttachmentKind
  originalName: string
  storedPath: string
  mimeType: string
  sizeBytes: number
  width: number | null
  height: number | null
}

export interface NoteRecord {
  id: string
  body: string
  status: NoteStatus
  pinned: boolean
  tags: string[]
  links: NoteLink[]
  attachments: NoteAttachment[]
  createdAt: number
  updatedAt: number
}

export interface DraftState {
  body: string
  extraTags: string[]
  attachments: NoteAttachment[]
  updatedAt: number
}

export interface NoteSearchFilter {
  query?: string
  view?: 'inbox' | 'all' | 'done' | 'pinned'
  kind?: 'all' | 'link' | 'image' | 'file'
  source?: LinkSource | null
  tag?: string | null
}

export interface VaultFacets {
  counts: {
    inbox: number
    all: number
    done: number
    pinned: number
  }
  sources: { source: LinkSource; count: number }[]
  tags: { tag: string; count: number }[]
}

export interface AppSettings {
  hotkey: string
  theme: ThemeMode
  autoStart: boolean
}

export interface SettingsStatus extends AppSettings {
  hotkeyRegistered: boolean
  error?: string
}

export interface StageFilesResult {
  added: NoteAttachment[]
  rejected: { name: string; reason: string }[]
}

export interface BackupExportResult {
  canceled: boolean
  filePath?: string
  error?: string
}

export interface BackupImportResult {
  canceled: boolean
  importedNotes?: number
  error?: string
}

export interface MarkdownExportResult {
  canceled: boolean
  filePath?: string
  error?: string
}

export interface UpdateCheckResult {
  status: 'up-to-date' | 'update-available' | 'error'
  currentVersion: string
  latestVersion?: string
  releaseUrl?: string
  publishedAt?: string
  error?: string
}

export interface CreateNoteInput {
  body: string
  extraTags?: string[]
  stagedAttachmentIds: string[]
}

export interface UpdateNoteInput {
  body: string
  extraTags?: string[]
}

export interface SaveDraftInput {
  body: string
  extraTags: string[]
  attachments: NoteAttachment[]
}

export const DEFAULT_HOTKEY = 'CommandOrControl+Shift+Space'
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024
export const MAX_ATTACHMENTS_PER_NOTE = 10
