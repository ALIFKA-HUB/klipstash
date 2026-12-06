import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, sep } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  AttachmentStore,
  getMimeType,
  isValidStoredFilename
} from '../src/main/storage/attachments'
import { MAX_ATTACHMENT_BYTES } from '../src/shared/types'

let tempDir: string
let store: AttachmentStore

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'klipstash-att-'))
  store = new AttachmentStore(join(tempDir, 'attachments'))
})

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true })
})

describe('isValidStoredFilename', () => {
  it('accepts flat UUID filenames with safe extensions', () => {
    expect(isValidStoredFilename('550e8400-e29b-41d4-a716-446655440000.png')).toBe(true)
    expect(isValidStoredFilename('550E8400-E29B-41D4-A716-446655440000.PDF')).toBe(true)
  })

  it('rejects path traversal, nested paths, Windows drive paths, and non-UUID names', () => {
    expect(isValidStoredFilename('../secret.txt')).toBe(false)
    expect(isValidStoredFilename('../evil.png')).toBe(false)
    expect(isValidStoredFilename('sub/file.png')).toBe(false)
    expect(isValidStoredFilename('550e8400-e29b-41d4-a716-446655440000.png/extra')).toBe(false)
    expect(isValidStoredFilename('C:\\Windows\\win.ini')).toBe(false)
    expect(isValidStoredFilename('------------------------------------.png')).toBe(false)
    expect(isValidStoredFilename('plain-name.png')).toBe(false)
    expect(isValidStoredFilename('')).toBe(false)
  })
})

describe('getMimeType', () => {
  it('maps known extensions and falls back to application/octet-stream', () => {
    expect(getMimeType('.png')).toBe('image/png')
    expect(getMimeType('.JPG')).toBe('image/jpeg')
    expect(getMimeType('.pdf')).toBe('application/pdf')
    expect(getMimeType('.unknown')).toBe('application/octet-stream')
  })
})

describe('AttachmentStore', () => {
  it('saves clipboard PNG buffer, resolves flat UUID path safely inside rootDir, and deletes cleanly', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const att = store.saveImageBuffer(png, { width: 400, height: 300 })

    expect(att.kind).toBe('image')
    expect(att.mimeType).toBe('image/png')
    expect(att.width).toBe(400)
    expect(att.height).toBe(300)
    expect(att.sizeBytes).toBe(png.byteLength)
    expect(isValidStoredFilename(att.storedPath)).toBe(true)

    const fullPath = store.resolveSafePath(att.storedPath)
    expect(fullPath).not.toBeNull()
    expect(dirname(fullPath!)).toBe(store.rootDir)
    expect(fullPath!.startsWith(store.rootDir + sep)).toBe(true)
    expect(existsSync(fullPath!)).toBe(true)
    expect(readFileSync(fullPath!)).toEqual(png)

    store.deleteStoredFile(att.storedPath)
    expect(existsSync(fullPath!)).toBe(false)
  })

  it('blocks path traversal in resolveSafePath and deleteStoredFile', () => {
    const outsideSecret = join(tempDir, 'secret.txt')
    writeFileSync(outsideSecret, 'top-secret')

    expect(store.resolveSafePath('../secret.txt')).toBeNull()
    expect(store.resolveSafePath('sub/file.png')).toBeNull()
    expect(store.resolveSafePath('..\\secret.txt')).toBeNull()
    expect(store.resolveSafePath('550e8400-e29b-41d4-a716-446655440000.png/../secret.txt')).toBeNull()

    store.deleteStoredFile('../secret.txt')
    expect(existsSync(outsideSecret)).toBe(true)
  })

  it('rejects clipboard image buffers larger than 25 MB', () => {
    const hugePng = Buffer.alloc(MAX_ATTACHMENT_BYTES + 1)
    expect(() => store.saveImageBuffer(hugePng)).toThrow(/25 MB/)
  })

  it('copies valid local files and rejects folders, missing files, and files above 25 MB', () => {
    const doc = join(tempDir, 'notes.md')
    writeFileSync(doc, '# Research')
    const okDoc = store.copyLocalFile(doc)
    expect(okDoc.ok).toBe(true)
    if (okDoc.ok) {
      expect(okDoc.attachment.kind).toBe('file')
      expect(okDoc.attachment.mimeType).toBe('text/markdown')
      expect(isValidStoredFilename(okDoc.attachment.storedPath)).toBe(true)
      expect(existsSync(store.resolveSafePath(okDoc.attachment.storedPath)!)).toBe(true)
    }

    const photo = join(tempDir, 'photo.jpg')
    writeFileSync(photo, Buffer.from([0xff, 0xd8, 0xff, 0xe0]))
    const okPhoto = store.copyLocalFile(photo)
    expect(okPhoto.ok).toBe(true)
    if (okPhoto.ok) {
      expect(okPhoto.attachment.kind).toBe('image')
      expect(okPhoto.attachment.mimeType).toBe('image/jpeg')
    }

    const huge = join(tempDir, 'huge.bin')
    writeFileSync(huge, Buffer.alloc(MAX_ATTACHMENT_BYTES + 1))
    const failSize = store.copyLocalFile(huge)
    expect(failSize.ok).toBe(false)

    const folder = join(tempDir, 'subdir')
    mkdirSync(folder)
    const failFolder = store.copyLocalFile(folder)
    expect(failFolder.ok).toBe(false)

    const failMissing = store.copyLocalFile(join(tempDir, 'missing.txt'))
    expect(failMissing.ok).toBe(false)
  })
})
