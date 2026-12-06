import { describe, expect, it } from 'vitest'
import {
  fetchLinkMetadata,
  isPrivateOrLoopbackIp,
  parseHtmlMetadata
} from '../src/main/metadata/linkFetcher'

describe('isPrivateOrLoopbackIp', () => {
  it('blocks loopback, private RFC1918, link-local, CGNAT, and IPv6 local addresses', () => {
    expect(isPrivateOrLoopbackIp('127.0.0.1')).toBe(true)
    expect(isPrivateOrLoopbackIp('127.255.255.254')).toBe(true)
    expect(isPrivateOrLoopbackIp('10.1.2.3')).toBe(true)
    expect(isPrivateOrLoopbackIp('172.16.0.1')).toBe(true)
    expect(isPrivateOrLoopbackIp('172.31.255.255')).toBe(true)
    expect(isPrivateOrLoopbackIp('192.168.1.5')).toBe(true)
    expect(isPrivateOrLoopbackIp('169.254.169.254')).toBe(true)
    expect(isPrivateOrLoopbackIp('100.64.0.1')).toBe(true)
    expect(isPrivateOrLoopbackIp('100.127.255.254')).toBe(true)
    expect(isPrivateOrLoopbackIp('0.0.0.0')).toBe(true)
    expect(isPrivateOrLoopbackIp('::1')).toBe(true)
    expect(isPrivateOrLoopbackIp('::')).toBe(true)
    expect(isPrivateOrLoopbackIp('fc00::1')).toBe(true)
    expect(isPrivateOrLoopbackIp('fd12:3456::1')).toBe(true)
    expect(isPrivateOrLoopbackIp('fe80::1')).toBe(true)
    expect(isPrivateOrLoopbackIp('::ffff:127.0.0.1')).toBe(true)
    expect(isPrivateOrLoopbackIp('::ffff:7f00:1')).toBe(true)
    expect(isPrivateOrLoopbackIp('not-an-ip')).toBe(true)
  })

  it('allows public IPv4 and IPv6 addresses including boundaries outside private ranges', () => {
    expect(isPrivateOrLoopbackIp('140.82.121.4')).toBe(false)
    expect(isPrivateOrLoopbackIp('8.8.8.8')).toBe(false)
    expect(isPrivateOrLoopbackIp('172.15.255.255')).toBe(false)
    expect(isPrivateOrLoopbackIp('172.32.0.1')).toBe(false)
    expect(isPrivateOrLoopbackIp('100.63.255.254')).toBe(false)
    expect(isPrivateOrLoopbackIp('100.128.0.1')).toBe(false)
    expect(isPrivateOrLoopbackIp('2606:4700:4700::1111')).toBe(false)
  })
})

describe('parseHtmlMetadata', () => {
  it('parses OG tags, decodes HTML entities, and resolves relative og:image URLs', () => {
    const html = `<html><head>
      <title>Fallback</title>
      <meta property="og:title" content="KlipStash &amp; Notes" />
      <meta content="Catch fast &mdash; Alifka&#39;s vault." property="og:description" />
      <meta property="og:image" content="/cover.png" />
    </head></html>`

    expect(parseHtmlMetadata(html, 'https://example.com/post')).toEqual({
      title: 'KlipStash & Notes',
      description: "Catch fast — Alifka's vault.",
      imageUrl: 'https://example.com/cover.png'
    })
  })

  it('rejects non-http(s) og:image URLs such as javascript or data URIs', () => {
    const html = `<html><head>
      <meta property="og:title" content="Safe Title" />
      <meta property="og:image" content="javascript:alert(1)" />
    </head></html>`

    expect(parseHtmlMetadata(html, 'https://example.com/post')).toEqual({
      title: 'Safe Title',
      description: null,
      imageUrl: null
    })

    const dataHtml = `<html><head>
      <meta property="og:title" content="Data Image" />
      <meta property="og:image" content="data:image/svg+xml,<svg></svg>" />
    </head></html>`

    expect(parseHtmlMetadata(dataHtml, 'https://example.com/post')).toEqual({
      title: 'Data Image',
      description: null,
      imageUrl: null
    })
  })
})

describe('fetchLinkMetadata smart platform strategies', () => {
  it('enriches GitHub repo links via GitHub REST API with stars and language', async () => {
    const seenInits: Array<RequestInit | undefined> = []
    const res = await fetchLinkMetadata(
      'https://github.com/vercel/ai',
      { kind: 'github', ownerRepo: 'vercel/ai', stars: null, language: null },
      {
        lookupIp: async () => ['140.82.121.4'],
        fetchImpl: (async (target: string | URL, init?: RequestInit) => {
          seenInits.push(init)
          if (String(target) === 'https://api.github.com/repos/vercel/ai') {
            return new Response(
              JSON.stringify({
                full_name: 'vercel/ai',
                description: 'Build AI-powered applications with TypeScript',
                stargazers_count: 14820,
                language: 'TypeScript'
              }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            )
          }
          return new Response('', { status: 404 })
        }) as typeof fetch
      }
    )

    expect(seenInits[0]?.redirect).toBe('manual')
    expect(res.fetchStatus).toBe('ok')
    expect(res.title).toBe('vercel/ai')
    expect(res.description).toBe('Build AI-powered applications with TypeScript')
    expect(res.meta).toEqual({
      kind: 'github',
      ownerRepo: 'vercel/ai',
      stars: 14820,
      language: 'TypeScript'
    })
  })

  it('falls back to OG HTML parsing when GitHub REST API returns 403 rate limit', async () => {
    const requestedUrls: string[] = []
    const res = await fetchLinkMetadata(
      'https://github.com/vercel/ai',
      { kind: 'github', ownerRepo: 'vercel/ai', stars: null, language: null },
      {
        lookupIp: async () => ['140.82.121.4'],
        fetchImpl: (async (target: string | URL) => {
          const url = String(target)
          requestedUrls.push(url)
          if (url.startsWith('https://api.github.com/')) {
            return new Response(JSON.stringify({ message: 'API rate limit exceeded' }), {
              status: 403,
              headers: { 'content-type': 'application/json' }
            })
          }
          return new Response(
            `<html><head>
              <meta property="og:title" content="GitHub - vercel/ai" />
              <meta property="og:description" content="AI Toolkit for TypeScript" />
              <meta property="og:image" content="https://opengraph.githubassets.com/1/vercel/ai" />
            </head></html>`,
            { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }
          )
        }) as typeof fetch
      }
    )

    expect(requestedUrls).toEqual([
      'https://api.github.com/repos/vercel/ai',
      'https://github.com/vercel/ai'
    ])
    expect(res.fetchStatus).toBe('ok')
    expect(res.title).toBe('GitHub - vercel/ai')
    expect(res.description).toBe('AI Toolkit for TypeScript')
    expect(res.imageUrl).toBe('https://opengraph.githubassets.com/1/vercel/ai')
    expect(res.meta).toEqual({
      kind: 'github',
      ownerRepo: 'vercel/ai',
      stars: null,
      language: null
    })
  })

  it('preserves @handle social metadata cleanly when Threads returns 403 login wall', async () => {
    const res = await fetchLinkMetadata(
      'https://www.threads.net/@dev/post/abc',
      { kind: 'social', handle: '@dev' },
      {
        lookupIp: async () => ['157.240.22.35'],
        fetchImpl: (async () => new Response('Forbidden', { status: 403 })) as typeof fetch
      }
    )

    expect(res.fetchStatus).toBe('failed')
    expect(res.meta).toEqual({ kind: 'social', handle: '@dev' })
  })

  it('enriches YouTube links with oEmbed title, channel, and stable i.ytimg.com thumbnail', async () => {
    const res = await fetchLinkMetadata(
      'https://youtu.be/dQw4w9WgXcQ',
      { kind: 'youtube', videoId: 'dQw4w9WgXcQ', channel: null },
      {
        lookupIp: async () => ['142.250.190.46'],
        fetchImpl: (async (target: string | URL) => {
          if (String(target).startsWith('https://www.youtube.com/oembed')) {
            return new Response(
              JSON.stringify({ title: 'Local-First Architecture Talk', author_name: 'DevConf' }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            )
          }
          return new Response('', { status: 404 })
        }) as typeof fetch
      }
    )

    expect(res.fetchStatus).toBe('ok')
    expect(res.title).toBe('Local-First Architecture Talk')
    expect(res.description).toBe('YouTube · DevConf')
    expect(res.imageUrl).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg')
    expect(res.meta).toEqual({ kind: 'youtube', videoId: 'dQw4w9WgXcQ', channel: 'DevConf' })
  })
})

describe('fetchLinkMetadata SSRF and redirect hardening', () => {
  it('blocks direct private IP and localhost targets before issuing any fetchImpl call', async () => {
    let fetchCount = 0
    const noFetch = (async () => {
      fetchCount += 1
      return new Response('')
    }) as typeof fetch

    const directIp = await fetchLinkMetadata(
      'http://127.0.0.1:3000/secret',
      { kind: 'web' },
      { lookupIp: async () => ['93.184.216.34'], fetchImpl: noFetch }
    )
    const ipv6Loopback = await fetchLinkMetadata(
      'http://[::1]:8080/secret',
      { kind: 'web' },
      { lookupIp: async () => ['93.184.216.34'], fetchImpl: noFetch }
    )
    const dnsPrivate = await fetchLinkMetadata(
      'https://rebind.example/internal',
      { kind: 'web' },
      { lookupIp: async () => ['10.0.0.8'], fetchImpl: noFetch }
    )
    const decimalLoopback = await fetchLinkMetadata(
      'http://2130706433/secret',
      { kind: 'web' },
      { lookupIp: async () => ['93.184.216.34'], fetchImpl: noFetch }
    )

    expect(fetchCount).toBe(0)
    expect(directIp.fetchStatus).toBe('failed')
    expect(ipv6Loopback.fetchStatus).toBe('failed')
    expect(dnsPrivate.fetchStatus).toBe('failed')
    expect(decimalLoopback.fetchStatus).toBe('failed')
  })

  it('blocks 302 redirect SSRF bypass to loopback IP before issuing second fetch', async () => {
    const fetchedTargets: string[] = []
    const res = await fetchLinkMetadata(
      'https://public.example/go',
      { kind: 'web' },
      {
        lookupIp: async (host) => {
          if (host === 'public.example') return ['93.184.216.34']
          if (host === '127.0.0.1') return ['127.0.0.1']
          return ['93.184.216.34']
        },
        fetchImpl: (async (target: string | URL, init?: RequestInit) => {
          expect(init?.redirect).toBe('manual')
          fetchedTargets.push(String(target))
          return new Response(null, {
            status: 302,
            headers: { location: 'http://127.0.0.1:8080/admin' }
          })
        }) as typeof fetch
      }
    )

    expect(fetchedTargets).toEqual(['https://public.example/go'])
    expect(res.fetchStatus).toBe('failed')
  })

  it('blocks 302 redirects to non-http(s) protocols before second fetch', async () => {
    const fetchedTargets: string[] = []
    const res = await fetchLinkMetadata(
      'https://public.example/file',
      { kind: 'web' },
      {
        lookupIp: async () => ['93.184.216.34'],
        fetchImpl: (async (target: string | URL) => {
          fetchedTargets.push(String(target))
          return new Response(null, {
            status: 302,
            headers: { location: 'file:///etc/passwd' }
          })
        }) as typeof fetch
      }
    )

    expect(fetchedTargets).toEqual(['https://public.example/file'])
    expect(res.fetchStatus).toBe('failed')
  })

  it('rejects redirect loops and chains exceeding 3 hops', async () => {
    const loopTargets: string[] = []
    const loopRes = await fetchLinkMetadata(
      'https://public.example/a',
      { kind: 'web' },
      {
        lookupIp: async () => ['93.184.216.34'],
        fetchImpl: (async (target: string | URL) => {
          const url = String(target)
          loopTargets.push(url)
          const next = url.endsWith('/a') ? '/b' : '/a'
          return new Response(null, { status: 302, headers: { location: next } })
        }) as typeof fetch
      }
    )
    expect(loopTargets).toEqual(['https://public.example/a', 'https://public.example/b'])
    expect(loopRes.fetchStatus).toBe('failed')

    const hopTargets: string[] = []
    const tooManyRes = await fetchLinkMetadata(
      'https://public.example/0',
      { kind: 'web' },
      {
        lookupIp: async () => ['93.184.216.34'],
        fetchImpl: (async (target: string | URL) => {
          const url = String(target)
          hopTargets.push(url)
          const step = Number(url.split('/').pop())
          return new Response(null, {
            status: 302,
            headers: { location: `https://public.example/${step + 1}` }
          })
        }) as typeof fetch
      }
    )
    // Initial fetch (0) + 3 redirect hops (1, 2, 3) => 4 fetches; 4th redirect to /4 is blocked
    expect(hopTargets).toEqual([
      'https://public.example/0',
      'https://public.example/1',
      'https://public.example/2',
      'https://public.example/3'
    ])
    expect(tooManyRes.fetchStatus).toBe('failed')
  })

  it('follows up to 3 safe redirects and resolves relative og:image against the final URL', async () => {
    const res = await fetchLinkMetadata(
      'https://public.example/start',
      { kind: 'web' },
      {
        lookupIp: async () => ['93.184.216.34'],
        fetchImpl: (async (target: string | URL) => {
          const url = String(target)
          if (url === 'https://public.example/start') {
            return new Response(null, {
              status: 301,
              headers: { location: 'https://cdn.example/article/1' }
            })
          }
          return new Response(
            `<html><head>
              <meta property="og:title" content="Redirected Article" />
              <meta property="og:image" content="/assets/hero.png" />
            </head></html>`,
            { status: 200, headers: { 'content-type': 'text/html' } }
          )
        }) as typeof fetch
      }
    )

    expect(res.fetchStatus).toBe('ok')
    expect(res.title).toBe('Redirected Article')
    expect(res.imageUrl).toBe('https://cdn.example/assets/hero.png')
  })
})

describe('fetchLinkMetadata stream byte cap enforcement', () => {
  it('cancels oversized HTML streams at maxBytes and ignores metadata past the cap', async () => {
    const encoder = new TextEncoder()
    let chunksPulled = 0
    let cancelled = false

    const oversizedStream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          chunksPulled += 1
          if (chunksPulled === 1) {
            controller.enqueue(encoder.encode(' '.repeat(300)))
          } else if (chunksPulled === 2) {
            controller.enqueue(
              encoder.encode('<html><head><meta property="og:title" content="Past Cap" /></head></html>')
            )
          } else {
            controller.enqueue(encoder.encode('x'.repeat(1024)))
          }
        },
        cancel() {
          cancelled = true
        }
      },
      new CountQueuingStrategy({ highWaterMark: 0 })
    )

    const res = await fetchLinkMetadata(
      'https://public.example/huge',
      { kind: 'web' },
      {
        maxBytes: 200,
        lookupIp: async () => ['93.184.216.34'],
        fetchImpl: (async () =>
          new Response(oversizedStream, {
            status: 200,
            headers: { 'content-type': 'text/html' }
          })) as typeof fetch
      }
    )

    expect(cancelled).toBe(true)
    expect(chunksPulled).toBe(1)
    expect(res.fetchStatus).toBe('failed')
    expect(res.title).toBeNull()
  })

  it('extracts OG tags present before maxBytes and cancels remaining body chunks', async () => {
    const encoder = new TextEncoder()
    let chunksPulled = 0
    let cancelled = false

    const stream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          chunksPulled += 1
          if (chunksPulled === 1) {
            controller.enqueue(
              encoder.encode('<html><head><meta property="og:title" content="Within Cap" /></head>')
            )
          } else {
            controller.enqueue(encoder.encode('b'.repeat(512)))
          }
        },
        cancel() {
          cancelled = true
        }
      },
      new CountQueuingStrategy({ highWaterMark: 0 })
    )

    const res = await fetchLinkMetadata(
      'https://public.example/early-og',
      { kind: 'web' },
      {
        maxBytes: 180,
        lookupIp: async () => ['93.184.216.34'],
        fetchImpl: (async () =>
          new Response(stream, {
            status: 200,
            headers: { 'content-type': 'text/html' }
          })) as typeof fetch
      }
    )

    expect(cancelled).toBe(true)
    expect(chunksPulled).toBe(2)
    expect(res.fetchStatus).toBe('ok')
    expect(res.title).toBe('Within Cap')
  })

  it('enforces maxBytes on GitHub API JSON and YouTube oEmbed JSON responses', async () => {
    const oversizedGithubJson = JSON.stringify({
      full_name: 'vercel/ai',
      description: 'D'.repeat(400),
      stargazers_count: 14820,
      language: 'TypeScript'
    })

    const ghRes = await fetchLinkMetadata(
      'https://github.com/vercel/ai',
      { kind: 'github', ownerRepo: 'vercel/ai', stars: null, language: null },
      {
        maxBytes: 128,
        lookupIp: async () => ['140.82.121.4'],
        fetchImpl: (async (target: string | URL) => {
          if (String(target).startsWith('https://api.github.com/')) {
            return new Response(oversizedGithubJson, {
              status: 200,
              headers: { 'content-type': 'application/json' }
            })
          }
          return new Response('', { status: 404 })
        }) as typeof fetch
      }
    )
    expect(ghRes.fetchStatus).toBe('failed')
    expect(ghRes.meta).toEqual({
      kind: 'github',
      ownerRepo: 'vercel/ai',
      stars: null,
      language: null
    })

    const oversizedYtJson = JSON.stringify({
      title: 'T'.repeat(400),
      author_name: 'DevConf'
    })

    const ytRes = await fetchLinkMetadata(
      'https://youtu.be/dQw4w9WgXcQ',
      { kind: 'youtube', videoId: 'dQw4w9WgXcQ', channel: null },
      {
        maxBytes: 128,
        lookupIp: async () => ['142.250.190.46'],
        fetchImpl: (async () =>
          new Response(oversizedYtJson, {
            status: 200,
            headers: { 'content-type': 'application/json' }
          })) as typeof fetch
      }
    )
    expect(ytRes.fetchStatus).toBe('failed')
    expect(ytRes.imageUrl).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg')
    expect(ytRes.meta).toEqual({
      kind: 'youtube',
      videoId: 'dQw4w9WgXcQ',
      channel: null
    })
  })
})
