import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import initSqlJs from 'sql.js'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SqliteStore } from '../src/main/db/sqlite'
import { NotesRepository } from '../src/main/db/notesRepo'
import { DEFAULT_HOTKEY, type NoteAttachment } from '../src/shared/types'

const require = createRequire(import.meta.url)

let tempDir: string
let store: SqliteStore
let repo: NotesRepository

const sampleImg: NoteAttachment = {
  id: 'att-img-1',
  kind: 'image',
  originalName: 'capture.png',
  storedPath: 'att-img-1.png',
  mimeType: 'image/png',
  sizeBytes: 18400,
  width: 1200,
  height: 800
}

const samplePdf: NoteAttachment = {
  id: 'att-pdf-1',
  kind: 'file',
  originalName: 'local-first-paper.pdf',
  storedPath: 'att-pdf-1.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 51200,
  width: null,
  height: null
}

function loadTestWasmBuffer(): ArrayBuffer {
  const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm')
  const raw = readFileSync(wasmPath)
  const copy = new Uint8Array(raw.byteLength)
  copy.set(raw)
  return copy.buffer
}

beforeEach(async () => {
  tempDir = mkdtempSync(join(tmpdir(), 'klipstash-repo-'))
  store = await SqliteStore.open(join(tempDir, 'vault.db'))
  repo = new NotesRepository(store)
})

afterEach(() => {
  store.close()
  rmSync(tempDir, { recursive: true, force: true })
})

describe('NotesRepository', () => {
  it('defaults new notes to inbox, persists GitHub smart metadata, and detects duplicate URLs', async () => {
    const note = repo.createNote({
      body: 'Trending repo https://github.com/vercel/ai #ai',
      extraTags: ['research'],
      attachments: [sampleImg],
      now: 1000
    })

    expect(note.status).toBe('inbox')
    expect(note.tags).toEqual(['ai', 'research'])
    expect(note.links[0].meta).toEqual({
      kind: 'github',
      ownerRepo: 'vercel/ai',
      stars: null,
      language: null
    })

    repo.updateLinkMetadata(note.links[0].id, {
      title: 'vercel/ai',
      description: 'TypeScript AI Toolkit',
      imageUrl: null,
      meta: { kind: 'github', ownerRepo: 'vercel/ai', stars: 14200, language: 'TypeScript' },
      fetchStatus: 'ok'
    })

    const dupes = repo.findDuplicateLinks(['https://www.github.com/vercel/ai/?utm_source=threads'])
    expect(dupes).toHaveLength(1)
    expect(dupes[0].noteId).toBe(note.id)
    expect(dupes[0].snippet).toBe('vercel/ai')

    store.close()
    const reopened = await SqliteStore.open(join(tempDir, 'vault.db'))
    const reloaded = new NotesRepository(reopened).getNoteById(note.id)
    expect(reloaded?.links[0].meta).toEqual({
      kind: 'github',
      ownerRepo: 'vercel/ai',
      stars: 14200,
      language: 'TypeScript'
    })
    store = reopened
  })

  it('supports inbox/done triage, facets counts, multi-field search, filters, and pin sorting', () => {
    expect(repo.listFacets()).toEqual({
      counts: { inbox: 0, all: 0, done: 0, pinned: 0 },
      sources: [],
      tags: []
    })

    const n1 = repo.createNote({
      body: 'Hot take https://www.threads.net/@dev/post/99 #webdev',
      attachments: [],
      now: 1000
    })
    const n2 = repo.createNote({
      body: 'Read later SQLite paper',
      attachments: [samplePdf],
      now: 2000
    })
    const n3 = repo.createNote({
      body: 'Screenshot note',
      attachments: [sampleImg],
      now: 3000
    })

    repo.setNoteStatus(n1.id, 'done', 3500)
    repo.togglePin(n1.id, 4000)

    expect(repo.listNotes({ view: 'inbox' }).map((n) => n.id)).toEqual([n3.id, n2.id])
    expect(repo.listNotes({ view: 'done' }).map((n) => n.id)).toEqual([n1.id])
    expect(repo.listNotes({ view: 'all' }).map((n) => n.id)).toEqual([n1.id, n3.id, n2.id])
    expect(repo.listNotes({ view: 'pinned' }).map((n) => n.id)).toEqual([n1.id])
    expect(repo.listNotes({ kind: 'link' }).map((n) => n.id)).toEqual([n1.id])
    expect(repo.listNotes({ kind: 'file' }).map((n) => n.id)).toEqual([n2.id])
    expect(repo.listNotes({ kind: 'image' }).map((n) => n.id)).toEqual([n3.id])
    expect(repo.listNotes({ source: 'Threads' }).map((n) => n.id)).toEqual([n1.id])
    expect(repo.listNotes({ tag: 'webdev' }).map((n) => n.id)).toEqual([n1.id])
    expect(repo.listNotes({ view: 'all', query: '@dev' }).map((n) => n.id)).toEqual([n1.id])
    expect(repo.listNotes({ view: 'all', query: 'local-first-paper' }).map((n) => n.id)).toEqual([
      n2.id
    ])

    const facets = repo.listFacets()
    expect(facets.counts).toEqual({ inbox: 2, all: 3, done: 1, pinned: 1 })
    expect(facets.sources).toEqual([{ source: 'Threads', count: 1 }])
    expect(facets.tags).toEqual([{ tag: 'webdev', count: 1 }])
  })

  it('preserves enriched metadata on unchanged links during updateNote and updates tags', () => {
    const note = repo.createNote({
      body: 'Check https://github.com/vercel/ai #ai',
      attachments: [],
      now: 1000
    })

    repo.updateLinkMetadata(note.links[0].id, {
      title: 'vercel/ai',
      description: 'AI SDK',
      imageUrl: 'https://opengraph.githubassets.com/1/vercel/ai',
      meta: { kind: 'github', ownerRepo: 'vercel/ai', stars: 15000, language: 'TypeScript' },
      fetchStatus: 'ok'
    })

    const updated = repo.updateNote(note.id, {
      body: 'Check https://www.github.com/vercel/ai/?utm_source=x and https://youtu.be/dQw4w9WgXcQ #sdk',
      extraTags: ['pinned-ref'],
      now: 2000
    })

    expect(updated.tags).toEqual(['pinned-ref', 'sdk'])
    expect(updated.links).toHaveLength(2)
    expect(updated.links[0]).toMatchObject({
      id: note.links[0].id,
      title: 'vercel/ai',
      fetchStatus: 'ok',
      meta: { kind: 'github', ownerRepo: 'vercel/ai', stars: 15000, language: 'TypeScript' }
    })
    expect(updated.links[1]).toMatchObject({
      source: 'YouTube',
      fetchStatus: 'pending',
      meta: { kind: 'youtube', videoId: 'dQw4w9WgXcQ', channel: null }
    })
  })

  it('rolls back multi-statement mutations when createNote fails mid-transaction', () => {
    expect(() =>
      repo.createNote({
        body: 'Broken note https://github.com/vercel/ai #fail',
        attachments: [sampleImg, sampleImg],
        now: 1000
      })
    ).toThrow()

    expect(repo.listNotes({ view: 'all' })).toHaveLength(0)
    expect(repo.findDuplicateLinks(['https://github.com/vercel/ai'])).toHaveLength(0)
    expect(repo.listFacets().counts.all).toBe(0)
  })

  it('persists drafts, settings, and cascades deletes while returning deleted attachments', () => {
    expect(repo.getDraft()).toEqual({ body: '', extraTags: [], attachments: [], updatedAt: 0 })
    repo.saveDraft({ body: 'Work in progress', extraTags: ['draft'], attachments: [sampleImg] })
    const savedDraft = repo.getDraft()
    expect(savedDraft.body).toBe('Work in progress')
    expect(savedDraft.extraTags).toEqual(['draft'])
    expect(savedDraft.attachments).toEqual([sampleImg])
    expect(repo.clearDraft()).toEqual([sampleImg])
    expect(repo.getDraft().body).toBe('')

    const note = repo.createNote({
      body: 'Temp https://github.com/vercel/ai #temp',
      attachments: [sampleImg],
      now: 500
    })
    expect(repo.deleteNote(note.id)).toEqual([sampleImg])
    expect(repo.getNoteById(note.id)).toBeNull()
    expect(repo.findDuplicateLinks(['https://github.com/vercel/ai'])).toHaveLength(0)
    expect(repo.listFacets().tags).toEqual([])
    expect(repo.deleteNote('non-existent')).toEqual([])

    expect(repo.getSettings()).toEqual({
      hotkey: DEFAULT_HOTKEY,
      theme: 'system',
      autoStart: false
    })
    expect(repo.updateSettings({ theme: 'dark', autoStart: true })).toEqual({
      hotkey: DEFAULT_HOTKEY,
      theme: 'dark',
      autoStart: true
    })
  })
})

describe('SqliteStore.validateDatabaseBytes', () => {
  it('accepts valid exported KlipStash vault database bytes', async () => {
    repo.createNote({ body: 'Valid backup check #ok', attachments: [sampleImg], now: 1000 })
    const validBytes = store.db.export()
    await expect(SqliteStore.validateDatabaseBytes(validBytes)).resolves.toBeUndefined()
  })

  it('rejects empty or non-SQLite byte buffers', async () => {
    await expect(SqliteStore.validateDatabaseBytes(new Uint8Array(0))).rejects.toThrow()
    await expect(
      SqliteStore.validateDatabaseBytes(new TextEncoder().encode('not-a-sqlite-database'))
    ).rejects.toThrow()
  })

  it('rejects valid SQLite databases missing required KlipStash tables', async () => {
    const SQL = await initSqlJs({ wasmBinary: loadTestWasmBuffer() })
    const foreignDb = new SQL.Database()
    foreignDb.run('CREATE TABLE other_app (id TEXT PRIMARY KEY);')
    const foreignBytes = foreignDb.export()
    foreignDb.close()

    await expect(SqliteStore.validateDatabaseBytes(foreignBytes)).rejects.toThrow(/missing/i)
  })

  it('rejects corrupted SQLite bytes failing integrity check', async () => {
    repo.createNote({ body: 'Corrupt backup check', attachments: [samplePdf], now: 1000 })
    const corrupted = new Uint8Array(store.db.export())
    for (let i = 100; i < Math.min(corrupted.length, 4096); i += 17) {
      corrupted[i] = corrupted[i] ^ 0xff
    }

    await expect(SqliteStore.validateDatabaseBytes(corrupted)).rejects.toThrow()
  })
})
