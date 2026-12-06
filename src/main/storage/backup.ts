import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { unzipSync, zipSync, type UnzipFileInfo, type Zippable } from 'fflate'
import { isValidStoredFilename } from './attachments'

const SQLITE_MAGIC = 'SQLite format 3\0'
const MAX_ZIP_ENTRIES = 5000
const MAX_ZIP_UNCOMPRESSED_BYTES = 250 * 1024 * 1024

type BackupEntryKind = 'meta' | 'dir' | 'attachment'

function classifyBackupEntry(entryName: string): BackupEntryKind {
  if (
    !entryName ||
    entryName.includes('..') ||
    entryName.includes('\\') ||
    entryName.startsWith('/') ||
    entryName.includes('\0')
  ) {
    throw new Error(`Invalid backup entry path: ${entryName}`)
  }

  if (entryName.endsWith('/')) {
    return 'dir'
  }

  if (entryName === 'vault.db' || entryName === 'manifest.json') {
    return 'meta'
  }

  if (!entryName.startsWith('attachments/')) {
    throw new Error(`Invalid backup entry path: ${entryName}`)
  }

  const filename = entryName.slice('attachments/'.length)
  if (!isValidStoredFilename(filename)) {
    throw new Error(`Invalid backup entry filename: ${entryName}`)
  }

  return 'attachment'
}

function getDeclaredUncompressedSize(info: UnzipFileInfo): number {
  if (
    !Number.isFinite(info.originalSize) ||
    info.originalSize < 0 ||
    !Number.isFinite(info.size) ||
    info.size < 0
  ) {
    throw new Error(`Backup archive contains invalid entry size for: ${info.name}`)
  }
  // Stored entries (compression === 0) slice `info.size` directly in fflate.
  return info.compression === 0 ? Math.max(info.originalSize, info.size) : info.originalSize
}

function cleanupQuietly(targetPath: string, recursive = false): void {
  try {
    rmSync(targetPath, { recursive, force: true })
  } catch {
    // Best-effort cleanup during rollback
  }
}

/** Exports vault.db, manifest.json, and valid attachments into a portable .zip archive. */
export function exportVaultBackupZip(
  dbPath: string,
  attachmentsDir: string,
  destZipPath: string
): void {
  if (!existsSync(dbPath)) {
    throw new Error('Database file does not exist')
  }

  const files: Zippable = {
    'manifest.json': new TextEncoder().encode(
      JSON.stringify(
        { app: 'KlipStash', schemaVersion: 1, exportedAt: new Date().toISOString() },
        null,
        2
      )
    ),
    'vault.db': new Uint8Array(readFileSync(dbPath))
  }

  if (existsSync(attachmentsDir)) {
    for (const entry of readdirSync(attachmentsDir)) {
      if (!isValidStoredFilename(entry)) continue
      const entryPath = join(attachmentsDir, entry)
      if (!statSync(entryPath).isFile()) continue
      files[`attachments/${entry}`] = new Uint8Array(readFileSync(entryPath))
    }
  }

  const zipped = zipSync(files, { level: 6 })
  const resolvedDest = resolve(destZipPath)
  const tempDest = `${resolvedDest}.tmp`
  mkdirSync(dirname(resolvedDest), { recursive: true })
  try {
    writeFileSync(tempDest, Buffer.from(zipped))
    renameSync(tempDest, resolvedDest)
  } catch (err) {
    cleanupQuietly(tempDest)
    throw err
  }
}

/** Validates, stages, and atomically restores a KlipStash .zip backup with rollback safety. */
export async function importVaultBackupZip(
  zipPath: string,
  targetDbPath: string,
  targetAttachmentsDir: string,
  options?: { validateDbBytes?: (bytes: Uint8Array) => Promise<void> | void }
): Promise<{ restoredFiles: number }> {
  const raw = new Uint8Array(readFileSync(zipPath))

  let entryCount = 0
  let declaredTotalBytes = 0

  const entries = unzipSync(raw, {
    filter: (info) => {
      entryCount += 1
      if (entryCount > MAX_ZIP_ENTRIES) {
        throw new Error(`Backup archive exceeds maximum entry limit (${MAX_ZIP_ENTRIES})`)
      }

      const kind = classifyBackupEntry(info.name)
      declaredTotalBytes += getDeclaredUncompressedSize(info)
      if (declaredTotalBytes > MAX_ZIP_UNCOMPRESSED_BYTES) {
        throw new Error(
          `Backup archive exceeds maximum uncompressed size limit (${MAX_ZIP_UNCOMPRESSED_BYTES} bytes)`
        )
      }

      return kind !== 'dir'
    }
  })

  let actualTotalBytes = 0
  for (const data of Object.values(entries)) {
    actualTotalBytes += data.byteLength
    if (actualTotalBytes > MAX_ZIP_UNCOMPRESSED_BYTES) {
      throw new Error(
        `Backup archive exceeds maximum uncompressed size limit (${MAX_ZIP_UNCOMPRESSED_BYTES} bytes)`
      )
    }
  }

  const dbBytes = entries['vault.db']
  if (!dbBytes || dbBytes.byteLength < 16) {
    throw new Error('Backup archive does not contain a valid SQLite vault.db')
  }
  const header = new TextDecoder('ascii').decode(dbBytes.subarray(0, 16))
  if (header !== SQLITE_MAGIC) {
    throw new Error('vault.db failed SQLite format header verification')
  }

  const attachmentEntries: [string, Uint8Array][] = []
  for (const [entryName, data] of Object.entries(entries)) {
    if (entryName === 'vault.db' || entryName === 'manifest.json') {
      continue
    }
    if (classifyBackupEntry(entryName) !== 'attachment') {
      throw new Error(`Invalid backup entry path: ${entryName}`)
    }
    const filename = entryName.slice('attachments/'.length)
    attachmentEntries.push([filename, data])
  }

  if (options?.validateDbBytes) {
    await options.validateDbBytes(dbBytes)
  }

  const resolvedDbPath = resolve(targetDbPath)
  const resolvedAttachmentsDir = resolve(targetAttachmentsDir)
  const tempDbPath = `${resolvedDbPath}.import.tmp`
  const tempAttachmentsDir = `${resolvedAttachmentsDir}.import.tmp`
  const backupDbPath = `${resolvedDbPath}.bak`
  const backupAttachmentsDir = `${resolvedAttachmentsDir}.bak`

  mkdirSync(dirname(resolvedDbPath), { recursive: true })
  mkdirSync(dirname(resolvedAttachmentsDir), { recursive: true })

  rmSync(tempDbPath, { force: true })
  rmSync(tempAttachmentsDir, { recursive: true, force: true })

  try {
    writeFileSync(tempDbPath, Buffer.from(dbBytes))
    mkdirSync(tempAttachmentsDir, { recursive: true })
    for (const [filename, data] of attachmentEntries) {
      writeFileSync(join(tempAttachmentsDir, filename), Buffer.from(data))
    }
  } catch (stageErr) {
    cleanupQuietly(tempDbPath)
    cleanupQuietly(tempAttachmentsDir, true)
    throw stageErr
  }

  rmSync(backupDbPath, { force: true })
  rmSync(backupAttachmentsDir, { recursive: true, force: true })

  let dbBackedUp = false
  let dbSwapped = false
  let attachmentsBackedUp = false
  let attachmentsSwapped = false

  try {
    if (existsSync(resolvedDbPath)) {
      renameSync(resolvedDbPath, backupDbPath)
      dbBackedUp = true
    }
    renameSync(tempDbPath, resolvedDbPath)
    dbSwapped = true

    if (existsSync(resolvedAttachmentsDir)) {
      renameSync(resolvedAttachmentsDir, backupAttachmentsDir)
      attachmentsBackedUp = true
    }
    renameSync(tempAttachmentsDir, resolvedAttachmentsDir)
    attachmentsSwapped = true
  } catch (swapErr) {
    if (attachmentsSwapped) {
      cleanupQuietly(resolvedAttachmentsDir, true)
    }
    if (attachmentsBackedUp && existsSync(backupAttachmentsDir)) {
      try {
        renameSync(backupAttachmentsDir, resolvedAttachmentsDir)
      } catch {
        // Continue rolling back database even if attachments restore fails
      }
    }
    if (dbSwapped) {
      cleanupQuietly(resolvedDbPath)
    }
    if (dbBackedUp && existsSync(backupDbPath)) {
      try {
        renameSync(backupDbPath, resolvedDbPath)
      } catch {
        // Best-effort restore
      }
    }
    cleanupQuietly(tempDbPath)
    cleanupQuietly(tempAttachmentsDir, true)
    throw swapErr
  }

  if (dbBackedUp) {
    rmSync(backupDbPath, { force: true })
  }
  if (attachmentsBackedUp) {
    rmSync(backupAttachmentsDir, { recursive: true, force: true })
  }

  return { restoredFiles: attachmentEntries.length }
}
