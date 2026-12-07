import { describe, expect, it } from 'vitest'
import {
  checkLatestGitHubRelease,
  compareSemver,
  GITHUB_LATEST_RELEASE_URL
} from '../src/main/updater/checkRelease'

describe('compareSemver', () => {
  it('compares major, minor, and patch numbers numerically including leading v prefixes', () => {
    expect(compareSemver('1.0.0', '1.1.0')).toBe(-1)
    expect(compareSemver('1.1.0', '1.0.0')).toBe(1)
    expect(compareSemver('v1.2.0', '1.10.0')).toBe(-1)
    expect(compareSemver('1.10.0', 'v1.2.0')).toBe(1)
    expect(compareSemver('v1.0.0', '1.0.0')).toBe(0)
    expect(compareSemver('2.0.0', '1.9.9')).toBe(1)
    expect(compareSemver('1.0.0+build.12', '1.0.0+build.99')).toBe(0)
  })

  it('orders prereleases below final releases and compares prerelease identifiers', () => {
    expect(compareSemver('1.1.0-beta.1', '1.1.0')).toBe(-1)
    expect(compareSemver('1.1.0', '1.1.0-beta.1')).toBe(1)
    expect(compareSemver('1.1.0-alpha.1', '1.1.0-alpha.2')).toBe(-1)
    expect(compareSemver('1.1.0-alpha.2', '1.1.0-alpha.10')).toBe(-1)
    expect(compareSemver('1.1.0-alpha.1', '1.1.0-beta.1')).toBe(-1)
    expect(compareSemver('1.1.0-rc.1', 'v1.1.0-rc.1')).toBe(0)
  })
})

describe('checkLatestGitHubRelease', () => {
  it('returns update-available when GitHub latest release is newer and sends pinned headers', async () => {
    let seenUrl = ''
    let seenInit: RequestInit | undefined

    const res = await checkLatestGitHubRelease('1.0.0', {
      fetchImpl: (async (target: string | URL, init?: RequestInit) => {
        seenUrl = String(target)
        seenInit = init
        return new Response(
          JSON.stringify({
            tag_name: 'v1.1.0',
            html_url: 'https://github.com/ALIFKA-HUB/klipstash/releases/tag/v1.1.0',
            published_at: '2026-12-07T12:00:00Z'
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      }) as typeof fetch
    })

    expect(seenUrl).toBe(GITHUB_LATEST_RELEASE_URL)
    expect(seenUrl).toBe('https://api.github.com/repos/ALIFKA-HUB/klipstash/releases/latest')
    expect(seenInit?.redirect).toBe('manual')
    expect(seenInit?.headers).toEqual({
      Accept: 'application/vnd.github+json',
      'User-Agent': 'KlipStash-Desktop'
    })
    expect(res).toEqual({
      status: 'update-available',
      currentVersion: '1.0.0',
      latestVersion: '1.1.0',
      releaseUrl: 'https://github.com/ALIFKA-HUB/klipstash/releases/tag/v1.1.0',
      publishedAt: '2026-12-07T12:00:00Z'
    })
  })

  it('returns up-to-date when current version matches or exceeds latest release', async () => {
    const mockFetch = (async () =>
      new Response(
        JSON.stringify({
          tag_name: 'v1.1.0',
          html_url: 'https://github.com/ALIFKA-HUB/klipstash/releases/tag/v1.1.0'
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )) as typeof fetch

    const exact = await checkLatestGitHubRelease('1.1.0', { fetchImpl: mockFetch })
    expect(exact).toEqual({
      status: 'up-to-date',
      currentVersion: '1.1.0',
      latestVersion: '1.1.0',
      releaseUrl: 'https://github.com/ALIFKA-HUB/klipstash/releases/tag/v1.1.0'
    })

    const ahead = await checkLatestGitHubRelease('1.2.0', { fetchImpl: mockFetch })
    expect(ahead.status).toBe('up-to-date')
    expect(ahead.currentVersion).toBe('1.2.0')
    expect(ahead.latestVersion).toBe('1.1.0')
  })

  it('handles 404 (no releases) and 403 (rate limit) responses gracefully', async () => {
    const notFound = await checkLatestGitHubRelease('1.0.0', {
      fetchImpl: (async () => new Response('Not Found', { status: 404 })) as typeof fetch
    })
    expect(notFound.status).toBe('error')
    expect(notFound.error).toMatch(/no published releases/i)

    const rateLimited = await checkLatestGitHubRelease('1.0.0', {
      fetchImpl: (async () =>
        new Response(JSON.stringify({ message: 'API rate limit exceeded' }), {
          status: 403
        })) as typeof fetch
    })
    expect(rateLimited.status).toBe('error')
    expect(rateLimited.error).toMatch(/rate limit/i)
  })

  it('handles network errors and AbortController timeouts cleanly', async () => {
    const networkErr = await checkLatestGitHubRelease('1.0.0', {
      fetchImpl: (async () => {
        throw new TypeError('fetch failed')
      }) as typeof fetch
    })
    expect(networkErr.status).toBe('error')
    expect(networkErr.error).toBeTruthy()

    const timedOut = await checkLatestGitHubRelease('1.0.0', {
      timeoutMs: 25,
      fetchImpl: ((_target: string | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const abortErr = new Error('The operation was aborted')
            abortErr.name = 'AbortError'
            reject(abortErr)
          })
        })) as typeof fetch
    })
    expect(timedOut.status).toBe('error')
    expect(timedOut.error).toMatch(/timed out/i)
  })

  it('cancels and rejects oversized GitHub release payloads exceeding byte cap', async () => {
    const encoder = new TextEncoder()
    let chunksPulled = 0
    let cancelled = false

    const oversizedStream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          chunksPulled += 1
          if (chunksPulled === 1) {
            controller.enqueue(encoder.encode('{"tag_name":"v1.1.0","body":"' + 'A'.repeat(200)))
          } else {
            controller.enqueue(encoder.encode('B'.repeat(200)))
          }
        },
        cancel() {
          cancelled = true
        }
      },
      new CountQueuingStrategy({ highWaterMark: 0 })
    )

    const res = await checkLatestGitHubRelease('1.0.0', {
      maxBytes: 128,
      fetchImpl: (async () =>
        new Response(oversizedStream, {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })) as typeof fetch
    })

    expect(cancelled).toBe(true)
    expect(chunksPulled).toBe(1)
    expect(res.status).toBe('error')
    expect(res.error).toMatch(/size limit/i)
  })

  it('rejects spoofed html_url outside https://github.com/ALIFKA-HUB/klipstash/releases/', async () => {
    const spoofedUrls = [
      'https://evil.example/ALIFKA-HUB/klipstash/releases/tag/v1.1.0',
      'http://github.com/ALIFKA-HUB/klipstash/releases/tag/v1.1.0',
      'https://github.com/OTHER-ORG/klipstash/releases/tag/v1.1.0',
      'https://github.com/ALIFKA-HUB/klipstash/releases/../../evil/repo',
      'javascript:alert(1)'
    ]

    for (const htmlUrl of spoofedUrls) {
      const res = await checkLatestGitHubRelease('1.0.0', {
        fetchImpl: (async () =>
          new Response(
            JSON.stringify({
              tag_name: 'v1.1.0',
              html_url: htmlUrl
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          )) as typeof fetch
      })
      expect(res.status).toBe('error')
      expect(res.releaseUrl).toBeUndefined()
      expect(res.error).toMatch(/release url/i)
    }
  })
})
