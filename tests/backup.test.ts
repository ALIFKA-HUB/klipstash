import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zipSync, type Zippable } from 'fflate'
import initSqlJs, { type SqlJsStatic } from 'sql.js'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AttachmentStore } from '../src/main/storage/attachments'
import { exportVaultBackupZip, importVaultBackupZip } from '../src/main/storage/backup'

const require = createRequire(import.meta.url)

let sqlJsPromise: Promise<SqlJsStatic> | null = null
async function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    const rawWasm = readFileSync(require.resolve('sql.js/dist/sql-wasm.wasm'))
    const wasmBinary = rawWasm.buffer.slice(
      rawWasm.byteOffset,
      rawWasm.byteOffset + rawWasm.byteLength
    )
    sqlJsPromise = initSqlJs({ wasmBinary })
  }
  return sqlJsPromise
}

async function createSampleDbFile(dbPath: string, noteBody: string): Promise<Uint8Array> {
  const SQL = await getSqlJs()
  const db = new SQL.Database()
  db.run('CREATE TABLE notes (id TEXT PRIMARY KEY, body TEXT NOT NULL);')
  db.run('INSERT INTO notes (id, body) VALUES (?, ?);', ['note-1', noteBody])
  const bytes = db.export()
  db.close()
  writeFileSync(dbPath, Buffer.from(bytes))
  return bytes
}

async function readNoteBodiesFromDbFile(dbPath: string): Promise<string[]> {
  const SQL = await getSqlJs()
  const db = new SQL.Database(readFileSync(dbPath))
  const res = db.exec('SELECT body FROM notes;')
  db.close()
  if (res.length === 0) return []
  return res[0].values.map((row) => String(row[0]))
}

let tempDir: string

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'klipstash-backup-'))
})

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true })
})

describe('Vault .zip backup & restore', () => {
  it('exports vault.db + attachments to .zip and restores cleanly into a fresh folder', async () => {
    const srcDir = join(tempDir, 'src')
    const srcDbPath = join(srcDir, 'vault.db')
    const srcAttDir = join(srcDir, 'attachments')
    const attStore = new AttachmentStore(srcAttDir)

    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const img = attStore.saveImageBuffer(pngBytes)
    await createSampleDbFile(srcDbPath, 'Backup test note')

    const zipPath = join(tempDir, 'klipstash-backup.zip')
    exportVaultBackupZip(srcDbPath, srcAttDir, zipPath)
    expect(existsSync(zipPath)).toBe(true)

    const destDbPath = join(tempDir, 'dest', 'vault.db')
    const destAttDir = join(tempDir, 'dest', 'attachments')
    const result = await importVaultBackupZip(zipPath, destDbPath, destAttDir, {
      validateDbBytes: async (bytes) => {
        const SQL = await getSqlJs()
        const db = new SQL.Database(bytes)
        const tables = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name='notes';")
        db.close()
        if (tables.length === 0 || tables[0].values.length === 0) {
          throw new Error('Missing notes table')
        }
      }
    })

    expect(result.restoredFiles).toBe(1)
    expect(existsSync(join(destAttDir, img.storedPath))).toBe(true)
    expect(readFileSync(join(destAttDir, img.storedPath))).toEqual(pngBytes)
    expect(await readNoteBodiesFromDbFile(destDbPath)).toEqual(['Backup test note'])
  })

  it('rejects backups with missing or invalid SQLite magic headers', async () => {
    const badHeaderZip = join(tempDir, 'corrupt-header.zip')
    writeFileSync(
      badHeaderZip,
      Buffer.from(zipSync({ 'vault.db': new TextEncoder().encode('NOT_A_SQLITE_DB_HEADER') }))
    )

    await expect(
      importVaultBackupZip(
        badHeaderZip,
        join(tempDir, 'out', 'vault.db'),
        join(tempDir, 'out', 'attachments')
      )
    ).rejects.toThrow(/SQLite/i)

    const shortZip = join(tempDir, 'short.zip')
    writeFileSync(
      shortZip,
      Buffer.from(zipSync({ 'vault.db': new TextEncoder().encode('SQLite format 3') }))
    )

    await expect(
      importVaultBackupZip(
        shortZip,
        join(tempDir, 'out2', 'vault.db'),
        join(tempDir, 'out2', 'attachments')
      )
    ).rejects.toThrow(/SQLite|vault\.db/i)
  })

  it('blocks malicious Zip-Slip entries (.., backslash, leading slash, non-UUID names)', async () => {
    const maliciousEntries = [
      '../evil.txt',
      'attachments/../../evil.png',
      'attachments\\evil.png',
      'attachments\\550e8400-e29b-41d4-a716-446655440000.png',
      '/evil.txt',
      'attachments/not-a-uuid.png',
      'unexpected/file.txt'
    ]

    for (const [index, entryName] of maliciousEntries.entries()) {
      const badZip = join(tempDir, `malicious-${index}.zip`)
      const payload = zipSync({
        'vault.db': new TextEncoder().encode('SQLite format 3\0dummy-payload'),
        [entryName]: new TextEncoder().encode('pwned')
      })
      writeFileSync(badZip, Buffer.from(payload))

      const outDir = join(tempDir, `out-${index}`)
      await expect(
        importVaultBackupZip(badZip, join(outDir, 'vault.db'), join(outDir, 'attachments'))
      ).rejects.toThrow(/Invalid backup entry/)
      expect(existsSync(join(tempDir, 'evil.txt'))).toBe(false)
      expect(existsSync(join(tempDir, 'evil.png'))).toBe(false)
    }
  })

  it('enforces max 5,000 zip entries limit', async () => {
    const validHeaderBytes = new TextEncoder().encode('SQLite format 3\0dummy-payload')

    const tooManyFiles: Zippable = {
      'vault.db': validHeaderBytes
    }
    const emptyBytes = new Uint8Array(0)
    for (let i = 0; i < 5000; i++) {
      const hex = i.toString(16).padStart(12, '0')
      tooManyFiles[`attachments/550e8400-e29b-41d4-a716-${hex}.png`] = emptyBytes
    }
    const manyEntriesZip = join(tempDir, 'too-many.zip')
    writeFileSync(manyEntriesZip, Buffer.from(zipSync(tooManyFiles, { level: 0 })))

    await expect(
      importVaultBackupZip(
        manyEntriesZip,
        join(tempDir, 'out-many', 'vault.db'),
        join(tempDir, 'out-many', 'attachments')
      )
    ).rejects.toThrow(/entry limit|5,?000/i)
  })

  it('enforces max 250 MB uncompressed size zip-bomb guard', async () => {
    const validHeaderBytes = new TextEncoder().encode('SQLite format 3\0dummy-payload')
    const chunk50Mb = new Uint8Array(50 * 1024 * 1024)
    // 5 * 50 MB + vault.db header (> 250 MB boundary by 29 bytes)
    const zipBombFiles: Zippable = {
      'vault.db': validHeaderBytes,
      'attachments/550e8400-e29b-41d4-a716-000000000001.bin': chunk50Mb,
      'attachments/550e8400-e29b-41d4-a716-000000000002.bin': chunk50Mb,
      'attachments/550e8400-e29b-41d4-a716-000000000003.bin': chunk50Mb,
      'attachments/550e8400-e29b-41d4-a716-000000000004.bin': chunk50Mb,
      'attachments/550e8400-e29b-41d4-a716-000000000005.bin': chunk50Mb
    }
    const zipBombPath = join(tempDir, 'zip-bomb.zip')
    writeFileSync(zipBombPath, Buffer.from(zipSync(zipBombFiles, { level: 1 })))

    await expect(
      importVaultBackupZip(
        zipBombPath,
        join(tempDir, 'out-bomb', 'vault.db'),
        join(tempDir, 'out-bomb', 'attachments')
      )
    ).rejects.toThrow(/uncompressed size|250 MB/i)
  }, 30_000)

  it('preserves live vault.db and attachments untouched if validateDbBytes rejects corrupt DB content', async () => {
    const liveDir = join(tempDir, 'live')
    const liveDbPath = join(liveDir, 'vault.db')
    const liveAttDir = join(liveDir, 'attachments')
    const liveStore = new AttachmentStore(liveAttDir)

    const liveImg = liveStore.saveImageBuffer(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x01, 0x02]))
    const originalDbBytes = await createSampleDbFile(liveDbPath, 'Original live note')

    const incomingUuid = '11111111-2222-4333-8444-555555555555.png'
    const corruptZipPath = join(tempDir, 'corrupt-content.zip')
    writeFileSync(
      corruptZipPath,
      Buffer.from(
        zipSync({
          'vault.db': new TextEncoder().encode('SQLite format 3\0corrupt-body-not-valid-sqlite'),
          [`attachments/${incomingUuid}`]: new Uint8Array([0x01, 0x02, 0x03])
        })
      )
    )

    let validatedBeforeTouchingLive = false
    await expect(
      importVaultBackupZip(corruptZipPath, liveDbPath, liveAttDir, {
        validateDbBytes: async (bytes) => {
          validatedBeforeTouchingLive =
            readFileSync(liveDbPath).equals(Buffer.from(originalDbBytes)) &&
            readdirSync(liveAttDir).length === 1 &&
            !existsSync(`${liveDbPath}.import.tmp`) &&
            !existsSync(`${liveAttDir}.import.tmp`)
          const SQL = await getSqlJs()
          const db = new SQL.Database(bytes)
          try {
            db.exec('SELECT count(*) FROM notes;')
          } finally {
            db.close()
          }
        }
      })
    ).rejects.toThrow()

    expect(validatedBeforeTouchingLive).toBe(true)
    expect(readFileSync(liveDbPath)).toEqual(Buffer.from(originalDbBytes))
    expect(await readNoteBodiesFromDbFile(liveDbPath)).toEqual(['Original live note'])
    expect(readdirSync(liveAttDir)).toEqual([liveImg.storedPath])
    expect(existsSync(join(liveAttDir, incomingUuid))).toBe(false)
    expect(existsSync(`${liveDbPath}.import.tmp`)).toBe(false)
    expect(existsSync(`${liveDbPath}.bak`)).toBe(false)
    expect(existsSync(`${liveAttDir}.import.tmp`)).toBe(false)
    expect(existsSync(`${liveAttDir}.bak`)).toBe(false)
  })
})
