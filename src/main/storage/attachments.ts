import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, resolve, sep } from 'node:path'
import { MAX_ATTACHMENT_BYTES, type AttachmentKind, type NoteAttachment } from '../../shared/types'

const SAFE_STORED_FILENAME_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{1,10}$/i
const SAFE_EXTENSION_REGEX = /^\.[a-z0-9]{1,10}$/
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'])

const MIME_MAP: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.json': 'application/json',
  '.csv': 'text/csv',
  '.ts': 'text/plain',
  '.tsx': 'text/plain',
  '.js': 'text/javascript',
  '.py': 'text/plain',
  '.zip': 'application/zip'
}

/** Validates that a stored attachment filename is a flat UUID with a safe extension. */
export function isValidStoredFilename(name: string): boolean {
  return typeof name === 'string' && SAFE_STORED_FILENAME_REGEX.test(name)
}

/** Resolves a MIME type from a file extension, defaulting to application/octet-stream. */
export function getMimeType(ext: string): string {
  return MIME_MAP[ext.toLowerCase()] ?? 'application/octet-stream'
}

/** Manages local attachment storage with strict flat UUID filenames and traversal guards. */
export class AttachmentStore {
  public readonly rootDir: string

  constructor(attachmentsDir: string) {
    this.rootDir = resolve(attachmentsDir)
    mkdirSync(this.rootDir, { recursive: true })
  }

  /** Saves a clipboard PNG buffer to disk after enforcing the 25 MB size limit. */
  public saveImageBuffer(
    buffer: Buffer,
    dimensions?: { width: number; height: number }
  ): NoteAttachment {
    if (buffer.byteLength > MAX_ATTACHMENT_BYTES) {
      throw new Error('Image exceeds the 25 MB limit')
    }
    const id = randomUUID()
    const storedPath = `${id}.png`
    writeFileSync(join(this.rootDir, storedPath), buffer)

    return {
      id,
      kind: 'image',
      originalName: `screenshot-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`,
      storedPath,
      mimeType: 'image/png',
      sizeBytes: buffer.byteLength,
      width: dimensions?.width ?? null,
      height: dimensions?.height ?? null
    }
  }

  /** Validates and copies a local file into the attachment root directory. */
  public copyLocalFile(
    sourceFilePath: string
  ): { ok: true; attachment: NoteAttachment } | { ok: false; reason: string } {
    if (!existsSync(sourceFilePath)) {
      return { ok: false, reason: 'File not found' }
    }
    const stat = statSync(sourceFilePath)
    if (!stat.isFile()) {
      return { ok: false, reason: 'Folders cannot be attached' }
    }
    if (stat.size > MAX_ATTACHMENT_BYTES) {
      return { ok: false, reason: 'File exceeds the 25 MB limit' }
    }

    const originalName = basename(sourceFilePath)
    const rawExt = extname(originalName).toLowerCase()
    const safeExt = SAFE_EXTENSION_REGEX.test(rawExt) ? rawExt : '.bin'
    const id = randomUUID()
    const storedPath = `${id}${safeExt}`
    copyFileSync(sourceFilePath, join(this.rootDir, storedPath))

    const kind: AttachmentKind = IMAGE_EXTENSIONS.has(safeExt) ? 'image' : 'file'

    return {
      ok: true,
      attachment: {
        id,
        kind,
        originalName,
        storedPath,
        mimeType: getMimeType(safeExt),
        sizeBytes: stat.size,
        width: null,
        height: null
      }
    }
  }

  /** Resolves a stored filename only if it stays directly inside rootDir. */
  public resolveSafePath(storedPath: string): string | null {
    if (!isValidStoredFilename(storedPath)) return null
    const candidate = resolve(this.rootDir, storedPath)
    const requiredPrefix = this.rootDir.endsWith(sep) ? this.rootDir : this.rootDir + sep
    if (dirname(candidate) !== this.rootDir || !candidate.startsWith(requiredPrefix)) {
      return null
    }
    return candidate
  }

  /** Deletes a stored attachment file if its path resolves safely inside rootDir. */
  public deleteStoredFile(storedPath: string): void {
    const safePath = this.resolveSafePath(storedPath)
    if (!safePath || !existsSync(safePath)) return
    unlinkSync(safePath)
  }
}
