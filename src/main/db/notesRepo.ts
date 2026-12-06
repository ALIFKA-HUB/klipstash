import { randomUUID } from 'node:crypto'
import type { SqlValue } from 'sql.js'
import { extractUrls, mergeTags, normalizeUrlForDedup } from '../../shared/parsers'
import {
  DEFAULT_HOTKEY,
  type AppSettings,
  type AttachmentKind,
  type DraftState,
  type DuplicateLinkMatch,
  type LinkFetchStatus,
  type LinkSmartMeta,
  type LinkSource,
  type NoteAttachment,
  type NoteLink,
  type NoteRecord,
  type NoteSearchFilter,
  type NoteStatus,
  type SaveDraftInput,
  type ThemeMode,
  type VaultFacets
} from '../../shared/types'
import type { SqliteStore } from './sqlite'

interface NoteRow extends Record<string, SqlValue> {
  id: string
  body: string
  status: string
  pinned: number
  created_at: number
  updated_at: number
}

function safeParseMeta(raw: string): LinkSmartMeta {
  try {
    const parsed = JSON.parse(raw) as LinkSmartMeta
    if (parsed && typeof parsed === 'object' && 'kind' in parsed) return parsed
  } catch {
    // Fallback to web
  }
  return { kind: 'web' }
}

function safeParseJsonArray<T>(raw: string): T[] {
  try {
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

function escapeLikePattern(token: string): string {
  return token.replace(/[\\%_]/g, (ch) => `\\${ch}`)
}

export class NotesRepository {
  constructor(private readonly store: SqliteStore) {}

  private queryAll<T extends Record<string, SqlValue>>(sql: string, params: SqlValue[] = []): T[] {
    const stmt = this.store.db.prepare(sql)
    try {
      stmt.bind(params)
      const rows: T[] = []
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T)
      }
      return rows
    } finally {
      stmt.free()
    }
  }

  private runInTransaction<T>(fn: () => T): T {
    this.store.db.run('BEGIN')
    try {
      const result = fn()
      this.store.db.run('COMMIT')
      return result
    } catch (err) {
      try {
        this.store.db.run('ROLLBACK')
      } catch {
        // Ignore rollback error if transaction was already aborted
      }
      throw err
    }
  }

  public createNote(input: {
    body: string
    extraTags?: string[]
    attachments: NoteAttachment[]
    now?: number
  }): NoteRecord {
    const id = randomUUID()
    const timestamp = input.now ?? Date.now()
    const trimmedBody = input.body.trim()
    const tags = mergeTags(trimmedBody, input.extraTags)
    const extractedLinks = extractUrls(trimmedBody)

    this.runInTransaction(() => {
      this.store.db.run(
        "INSERT INTO notes (id, body, status, pinned, created_at, updated_at) VALUES (?, ?, 'inbox', 0, ?, ?)",
        [id, trimmedBody, timestamp, timestamp]
      )

      for (const link of extractedLinks) {
        this.store.db.run(
          `INSERT INTO note_links (id, note_id, url, normalized_url, domain, source, title, description, image_url, meta_json, fetch_status)
           VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, 'pending')`,
          [
            randomUUID(),
            id,
            link.url,
            link.normalizedUrl,
            link.domain,
            link.source,
            JSON.stringify(link.initialMeta)
          ]
        )
      }

      for (const att of input.attachments) {
        this.store.db.run(
          `INSERT INTO note_attachments (id, note_id, kind, original_name, stored_path, mime_type, size_bytes, width, height)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            att.id,
            id,
            att.kind,
            att.originalName,
            att.storedPath,
            att.mimeType,
            att.sizeBytes,
            att.width,
            att.height
          ]
        )
      }

      for (const tag of tags) {
        this.store.db.run('INSERT OR IGNORE INTO note_tags (note_id, tag) VALUES (?, ?)', [id, tag])
      }
    })

    this.store.flush()
    const created = this.getNoteById(id)
    if (!created) throw new Error('Failed to load newly created note')
    return created
  }

  public updateNote(
    id: string,
    input: { body: string; extraTags?: string[]; now?: number }
  ): NoteRecord {
    const existing = this.getNoteById(id)
    if (!existing) throw new Error(`Note not found: ${id}`)

    const timestamp = input.now ?? Date.now()
    const trimmedBody = input.body.trim()
    const tags = mergeTags(trimmedBody, input.extraTags)
    const extractedLinks = extractUrls(trimmedBody)
    const prevByNormalized = new Map(existing.links.map((l) => [l.normalizedUrl, l]))

    this.runInTransaction(() => {
      this.store.db.run('UPDATE notes SET body = ?, updated_at = ? WHERE id = ?', [
        trimmedBody,
        timestamp,
        id
      ])

      this.store.db.run('DELETE FROM note_tags WHERE note_id = ?', [id])
      for (const tag of tags) {
        this.store.db.run('INSERT OR IGNORE INTO note_tags (note_id, tag) VALUES (?, ?)', [id, tag])
      }

      this.store.db.run('DELETE FROM note_links WHERE note_id = ?', [id])
      for (const link of extractedLinks) {
        const prev = prevByNormalized.get(link.normalizedUrl)
        this.store.db.run(
          `INSERT INTO note_links (id, note_id, url, normalized_url, domain, source, title, description, image_url, meta_json, fetch_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            prev?.id ?? randomUUID(),
            id,
            link.url,
            link.normalizedUrl,
            link.domain,
            link.source,
            prev?.title ?? null,
            prev?.description ?? null,
            prev?.imageUrl ?? null,
            JSON.stringify(prev?.meta ?? link.initialMeta),
            prev?.fetchStatus ?? 'pending'
          ]
        )
      }
    })

    this.store.flush()
    const updated = this.getNoteById(id)
    if (!updated) throw new Error(`Note missing after update: ${id}`)
    return updated
  }

  public setNoteStatus(id: string, status: NoteStatus, now?: number): NoteRecord {
    const existing = this.getNoteById(id)
    if (!existing) throw new Error(`Note not found: ${id}`)
    this.store.db.run('UPDATE notes SET status = ?, updated_at = ? WHERE id = ?', [
      status,
      now ?? Date.now(),
      id
    ])
    this.store.flush()
    const updated = this.getNoteById(id)
    if (!updated) throw new Error(`Note missing after status update: ${id}`)
    return updated
  }

  public togglePin(id: string, now?: number): NoteRecord {
    const existing = this.getNoteById(id)
    if (!existing) throw new Error(`Note not found: ${id}`)
    const nextPinned = existing.pinned ? 0 : 1
    this.store.db.run('UPDATE notes SET pinned = ?, updated_at = ? WHERE id = ?', [
      nextPinned,
      now ?? Date.now(),
      id
    ])
    this.store.flush()
    const updated = this.getNoteById(id)
    if (!updated) throw new Error(`Note missing after pin toggle: ${id}`)
    return updated
  }

  public deleteNote(id: string): NoteAttachment[] {
    const existing = this.getNoteById(id)
    if (!existing) return []
    this.runInTransaction(() => {
      this.store.db.run('DELETE FROM notes WHERE id = ?', [id])
    })
    this.store.flush()
    return existing.attachments
  }

  public getNoteById(id: string): NoteRecord | null {
    const rows = this.queryAll<NoteRow>(
      'SELECT id, body, status, pinned, created_at, updated_at FROM notes WHERE id = ?',
      [id]
    )

    if (rows.length === 0) return null
    return this.hydrateNotes(rows)[0]
  }

  public findDuplicateLinks(urls: string[]): DuplicateLinkMatch[] {
    const normalizedList = Array.from(new Set(urls.map((u) => normalizeUrlForDedup(u)).filter(Boolean)))
    if (normalizedList.length === 0) return []
    const placeholders = normalizedList.map(() => '?').join(', ')

    const rows = this.queryAll<{
      url: string
      normalized_url: string
      note_id: string
      created_at: number
      body: string
      title: string | null
    }>(
      `SELECT l.url, l.normalized_url, l.note_id, n.created_at, n.body, l.title
       FROM note_links l
       JOIN notes n ON n.id = l.note_id
       WHERE l.normalized_url IN (${placeholders})
       ORDER BY n.created_at DESC`,
      normalizedList
    )

    const seen = new Set<string>()
    const matches: DuplicateLinkMatch[] = []
    for (const r of rows) {
      if (seen.has(r.normalized_url)) continue
      seen.add(r.normalized_url)
      matches.push({
        url: r.url,
        normalizedUrl: r.normalized_url,
        noteId: r.note_id,
        createdAt: Number(r.created_at),
        snippet: (r.title ?? r.body).slice(0, 90)
      })
    }
    return matches
  }

  public listNotes(filter: NoteSearchFilter = {}): NoteRecord[] {
    const where: string[] = []
    const params: SqlValue[] = []

    if (filter.view === 'inbox') {
      where.push("n.status = 'inbox'")
    } else if (filter.view === 'done') {
      where.push("n.status = 'done'")
    } else if (filter.view === 'pinned') {
      where.push('n.pinned = 1')
    }

    if (filter.kind === 'link') {
      where.push('EXISTS (SELECT 1 FROM note_links l WHERE l.note_id = n.id)')
    } else if (filter.kind === 'image') {
      where.push("EXISTS (SELECT 1 FROM note_attachments a WHERE a.note_id = n.id AND a.kind = 'image')")
    } else if (filter.kind === 'file') {
      where.push("EXISTS (SELECT 1 FROM note_attachments a WHERE a.note_id = n.id AND a.kind = 'file')")
    }

    if (filter.source) {
      where.push('EXISTS (SELECT 1 FROM note_links l WHERE l.note_id = n.id AND l.source = ?)')
      params.push(filter.source)
    }

    if (filter.tag) {
      where.push('EXISTS (SELECT 1 FROM note_tags t WHERE t.note_id = n.id AND t.tag = ?)')
      params.push(filter.tag.toLowerCase())
    }

    const q = filter.query?.trim().toLowerCase()
    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean)
      for (const token of tokens) {
        const like = `%${escapeLikePattern(token)}%`
        const strippedTag = token.startsWith('#') && token.length > 1 ? token.slice(1) : token
        const tagLike = `%${escapeLikePattern(strippedTag)}%`
        where.push(`(
          LOWER(n.body) LIKE ? ESCAPE '\\'
          OR EXISTS (
            SELECT 1 FROM note_links l
            WHERE l.note_id = n.id
              AND (
                LOWER(l.url) LIKE ? ESCAPE '\\'
                OR LOWER(l.domain) LIKE ? ESCAPE '\\'
                OR LOWER(COALESCE(l.title, '')) LIKE ? ESCAPE '\\'
                OR LOWER(COALESCE(l.description, '')) LIKE ? ESCAPE '\\'
                OR LOWER(l.meta_json) LIKE ? ESCAPE '\\'
              )
          )
          OR EXISTS (
            SELECT 1 FROM note_attachments a
            WHERE a.note_id = n.id AND LOWER(a.original_name) LIKE ? ESCAPE '\\'
          )
          OR EXISTS (
            SELECT 1 FROM note_tags t
            WHERE t.note_id = n.id AND LOWER(t.tag) LIKE ? ESCAPE '\\'
          )
        )`)
        params.push(like, like, like, like, like, like, like, tagLike)
      }
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''
    const rows = this.queryAll<NoteRow>(
      `SELECT n.id, n.body, n.status, n.pinned, n.created_at, n.updated_at
       FROM notes n
       ${whereClause}
       ORDER BY n.pinned DESC, n.created_at DESC`,
      params
    )

    return this.hydrateNotes(rows)
  }

  public listFacets(): VaultFacets {
    const countRows = this.queryAll<{
      total_count: number
      inbox_count: number | null
      done_count: number | null
      pinned_count: number | null
    }>(
      `SELECT
         COUNT(*) AS total_count,
         SUM(CASE WHEN status = 'inbox' THEN 1 ELSE 0 END) AS inbox_count,
         SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS done_count,
         SUM(CASE WHEN pinned = 1 THEN 1 ELSE 0 END) AS pinned_count
       FROM notes`
    )
    const c = countRows[0]

    const sourceRows = this.queryAll<{ source: string; count: number }>(
      `SELECT source, COUNT(DISTINCT note_id) AS count
       FROM note_links
       GROUP BY source
       ORDER BY count DESC, source ASC`
    )
    const tagRows = this.queryAll<{ tag: string; count: number }>(
      `SELECT tag, COUNT(*) AS count
       FROM note_tags
       GROUP BY tag
       ORDER BY count DESC, tag ASC`
    )

    return {
      counts: {
        all: Number(c?.total_count ?? 0),
        inbox: Number(c?.inbox_count ?? 0),
        done: Number(c?.done_count ?? 0),
        pinned: Number(c?.pinned_count ?? 0)
      },
      sources: sourceRows.map((r) => ({ source: r.source as LinkSource, count: Number(r.count) })),
      tags: tagRows.map((r) => ({ tag: String(r.tag), count: Number(r.count) }))
    }
  }

  public updateLinkMetadata(
    linkId: string,
    patch: {
      title: string | null
      description: string | null
      imageUrl: string | null
      meta: LinkSmartMeta
      fetchStatus: 'ok' | 'failed'
    }
  ): void {
    this.store.db.run(
      'UPDATE note_links SET title = ?, description = ?, image_url = ?, meta_json = ?, fetch_status = ? WHERE id = ?',
      [
        patch.title,
        patch.description,
        patch.imageUrl,
        JSON.stringify(patch.meta),
        patch.fetchStatus,
        linkId
      ]
    )
    this.store.flush()
  }

  public getDraft(): DraftState {
    const rows = this.queryAll<{
      body: string
      attachments_json: string
      tags_json: string
      updated_at: number
    }>("SELECT body, attachments_json, tags_json, updated_at FROM drafts WHERE id = 'quick'")

    if (rows.length === 0) {
      return { body: '', extraTags: [], attachments: [], updatedAt: 0 }
    }
    const row = rows[0]
    return {
      body: String(row.body),
      extraTags: safeParseJsonArray<string>(String(row.tags_json)),
      attachments: safeParseJsonArray<NoteAttachment>(String(row.attachments_json)),
      updatedAt: Number(row.updated_at)
    }
  }

  public saveDraft(input: SaveDraftInput): void {
    this.store.db.run(
      `INSERT INTO drafts (id, body, attachments_json, tags_json, updated_at)
       VALUES ('quick', ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         body = excluded.body,
         attachments_json = excluded.attachments_json,
         tags_json = excluded.tags_json,
         updated_at = excluded.updated_at`,
      [input.body, JSON.stringify(input.attachments), JSON.stringify(input.extraTags), Date.now()]
    )
    this.store.flush()
  }

  public clearDraft(): NoteAttachment[] {
    const prev = this.getDraft()
    this.store.db.run("DELETE FROM drafts WHERE id = 'quick'")
    this.store.flush()
    return prev.attachments
  }

  public getSettings(): AppSettings {
    const rows = this.queryAll<{ key: string; value: string }>('SELECT key, value FROM settings')
    const map = new Map(rows.map((r) => [String(r.key), String(r.value)]))
    const rawTheme = map.get('theme')
    const theme: ThemeMode =
      rawTheme === 'dark' || rawTheme === 'light' || rawTheme === 'system' ? rawTheme : 'system'

    return {
      hotkey: map.get('hotkey') ?? DEFAULT_HOTKEY,
      theme,
      autoStart: map.get('autoStart') === 'true'
    }
  }

  public updateSettings(patch: Partial<AppSettings>): AppSettings {
    const current = this.getSettings()
    const next: AppSettings = {
      hotkey: patch.hotkey ?? current.hotkey,
      theme: patch.theme ?? current.theme,
      autoStart: patch.autoStart ?? current.autoStart
    }
    this.runInTransaction(() => {
      for (const [k, v] of [
        ['hotkey', next.hotkey],
        ['theme', next.theme],
        ['autoStart', String(next.autoStart)]
      ] as [string, string][]) {
        this.store.db.run(
          'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
          [k, v]
        )
      }
    })
    this.store.flush()
    return next
  }

  private hydrateNotes(noteRows: NoteRow[]): NoteRecord[] {
    if (noteRows.length === 0) return []
    const ids = noteRows.map((n) => n.id)
    const placeholders = ids.map(() => '?').join(', ')

    const linkRows = this.queryAll<{
      id: string
      note_id: string
      url: string
      normalized_url: string
      domain: string
      source: string
      title: string | null
      description: string | null
      image_url: string | null
      meta_json: string
      fetch_status: string
    }>(`SELECT * FROM note_links WHERE note_id IN (${placeholders})`, ids)

    const attRows = this.queryAll<{
      id: string
      note_id: string
      kind: string
      original_name: string
      stored_path: string
      mime_type: string
      size_bytes: number
      width: number | null
      height: number | null
    }>(`SELECT * FROM note_attachments WHERE note_id IN (${placeholders})`, ids)

    const tagRows = this.queryAll<{ note_id: string; tag: string }>(
      `SELECT note_id, tag FROM note_tags WHERE note_id IN (${placeholders}) ORDER BY tag ASC`,
      ids
    )

    const linksByNote = new Map<string, NoteLink[]>()
    for (const r of linkRows) {
      const list = linksByNote.get(r.note_id) ?? []
      list.push({
        id: r.id,
        url: r.url,
        normalizedUrl: r.normalized_url,
        domain: r.domain,
        source: r.source as LinkSource,
        title: r.title,
        description: r.description,
        imageUrl: r.image_url,
        meta: safeParseMeta(String(r.meta_json)),
        fetchStatus: r.fetch_status as LinkFetchStatus
      })
      linksByNote.set(r.note_id, list)
    }

    const attsByNote = new Map<string, NoteAttachment[]>()
    for (const r of attRows) {
      const list = attsByNote.get(r.note_id) ?? []
      list.push({
        id: r.id,
        kind: r.kind as AttachmentKind,
        originalName: r.original_name,
        storedPath: r.stored_path,
        mimeType: r.mime_type,
        sizeBytes: Number(r.size_bytes),
        width: r.width === null ? null : Number(r.width),
        height: r.height === null ? null : Number(r.height)
      })
      attsByNote.set(r.note_id, list)
    }

    const tagsByNote = new Map<string, string[]>()
    for (const r of tagRows) {
      const list = tagsByNote.get(r.note_id) ?? []
      list.push(r.tag)
      tagsByNote.set(r.note_id, list)
    }

    return noteRows.map((n) => ({
      id: n.id,
      body: n.body,
      status: n.status === 'done' ? 'done' : 'inbox',
      pinned: Boolean(n.pinned),
      tags: tagsByNote.get(n.id) ?? [],
      links: linksByNote.get(n.id) ?? [],
      attachments: attsByNote.get(n.id) ?? [],
      createdAt: Number(n.created_at),
      updatedAt: Number(n.updated_at)
    }))
  }
}
