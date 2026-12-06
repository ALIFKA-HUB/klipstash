import { existsSync, readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { protocol } from 'electron'
import { AttachmentStore, getMimeType } from './attachments'

export const MEDIA_SCHEME = 'klip-media'

/** Registers the custom klip-media:// Electron protocol backed by AttachmentStore. */
export function registerMediaProtocol(store: AttachmentStore): void {
  protocol.handle(MEDIA_SCHEME, (request) => {
    let parsed: URL
    try {
      parsed = new URL(request.url)
    } catch {
      return new Response('Bad Request', { status: 400 })
    }

    if (
      parsed.protocol !== `${MEDIA_SCHEME}:` ||
      parsed.username ||
      parsed.password ||
      parsed.port ||
      parsed.search ||
      (parsed.hostname && parsed.pathname && parsed.pathname !== '/')
    ) {
      return new Response('Bad Request', { status: 400 })
    }

    const filename = parsed.hostname || parsed.pathname.replace(/^\/+/, '')
    const safePath = store.resolveSafePath(filename)
    if (!safePath || !existsSync(safePath)) {
      return new Response('Not Found', { status: 404 })
    }

    const data = readFileSync(safePath)
    return new Response(new Uint8Array(data), {
      status: 200,
      headers: {
        'Content-Type': getMimeType(extname(safePath)),
        'Cache-Control': 'private, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff'
      }
    })
  })
}
