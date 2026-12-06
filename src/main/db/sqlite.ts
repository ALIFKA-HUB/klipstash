import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js'

const require = createRequire(import.meta.url)

const SQLITE_MAGIC_HEADER = 'SQLite format 3\0'
const REQUIRED_TABLES = [
  'notes',
  'note_links',
  'note_attachments',
  'note_tags',
  'drafts',
  'settings'
] as const

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'inbox',
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS note_links (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL,
  url TEXT NOT NULL,
  normalized_url TEXT NOT NULL,
  domain TEXT NOT NULL,
  source TEXT NOT NULL,
  title TEXT,
  description TEXT,
  image_url TEXT,
  meta_json TEXT NOT NULL DEFAULT '{"kind":"web"}',
  fetch_status TEXT NOT NULL DEFAULT 'pending',
  FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS note_attachments (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  original_name TEXT NOT NULL,
  stored_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  width INTEGER,
  height INTEGER,
  FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS note_tags (
  note_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  PRIMARY KEY (note_id, tag),
  FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS drafts (
  id TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  attachments_json TEXT NOT NULL,
  tags_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notes_status_pin_created ON notes(status, pinned DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_note_links_note_id ON note_links(note_id);
CREATE INDEX IF NOT EXISTS idx_note_links_normalized_url ON note_links(normalized_url);
CREATE INDEX IF NOT EXISTS idx_note_links_source ON note_links(source);
CREATE INDEX IF NOT EXISTS idx_note_attachments_note_id ON note_attachments(note_id);
CREATE INDEX IF NOT EXISTS idx_note_tags_tag ON note_tags(tag);
`

function readWasmArrayBuffer(): ArrayBuffer {
  const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm')
  const raw = readFileSync(wasmPath)
  const copy = new Uint8Array(raw.byteLength)
  copy.set(raw)
  return copy.buffer
}

async function initSqliteEngine(): Promise<SqlJsStatic> {
  return initSqlJs({ wasmBinary: readWasmArrayBuffer() })
}

export class SqliteStore {
  public readonly db: Database
  public readonly dbFilePath: string
  private closed = false

  private constructor(db: Database, dbFilePath: string) {
    this.db = db
    this.dbFilePath = dbFilePath
  }

  public static async open(dbFilePath: string): Promise<SqliteStore> {
    mkdirSync(dirname(dbFilePath), { recursive: true })
    const SQL = await initSqliteEngine()

    const db = existsSync(dbFilePath)
      ? new SQL.Database(readFileSync(dbFilePath))
      : new SQL.Database()

    db.run(SCHEMA_SQL)
    const store = new SqliteStore(db, dbFilePath)
    store.flush()
    return store
  }

  /**
   * Validates raw SQLite database bytes before swapping them into a live vault:
   * checks the SQLite magic header, runs `PRAGMA integrity_check`, and verifies
   * all required KlipStash tables exist in `sqlite_master`.
   */
  public static async validateDatabaseBytes(bytes: Uint8Array): Promise<void> {
    if (bytes.byteLength < SQLITE_MAGIC_HEADER.length) {
      throw new Error('Invalid SQLite database: file is smaller than the 16-byte SQLite header')
    }
    const header = Buffer.from(bytes.subarray(0, SQLITE_MAGIC_HEADER.length)).toString('ascii')
    if (header !== SQLITE_MAGIC_HEADER) {
      throw new Error('Invalid SQLite database: invalid SQLite magic header')
    }

    const SQL = await initSqliteEngine()
    const tempDb = new SQL.Database(bytes)
    try {
      const integrity = tempDb.exec('PRAGMA integrity_check')
      const integrityValue = integrity[0]?.values[0]?.[0]
      if (integrity.length !== 1 || integrity[0].values.length !== 1 || integrityValue !== 'ok') {
        throw new Error(`SQLite integrity check failed: ${String(integrityValue ?? 'unknown')}`)
      }

      const tablesResult = tempDb.exec("SELECT name FROM sqlite_master WHERE type = 'table'")
      const foundTables = new Set<string>(
        (tablesResult[0]?.values ?? []).map((row) => String(row[0]))
      )
      const missingTables = REQUIRED_TABLES.filter((table) => !foundTables.has(table))
      if (missingTables.length > 0) {
        throw new Error(
          `Invalid KlipStash database: missing required tables (${missingTables.join(', ')})`
        )
      }
    } finally {
      tempDb.close()
    }
  }

  public flush(): void {
    if (this.closed) return
    const data = this.db.export()
    const tempPath = `${this.dbFilePath}.tmp`
    writeFileSync(tempPath, Buffer.from(data))
    renameSync(tempPath, this.dbFilePath)
  }

  public close(): void {
    if (this.closed) return
    this.flush()
    this.db.close()
    this.closed = true
  }
}
