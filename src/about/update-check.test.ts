import { describe, expect, it } from 'vitest'
import { checkForUpdate, isDifferentBuild, versionUrl } from './update-check'

const running = { version: '2026.11.29', commit: 'e904cf1' }

describe('isDifferentBuild', () => {
  it('is the same build when the commit matches', () => {
    expect(isDifferentBuild(running, { version: '2026.11.29', commit: 'e904cf1' })).toBe(false)
  })

  it('a new commit is a new build, even on the same day', () => {
    expect(isDifferentBuild(running, { version: '2026.11.29', commit: 'abc1234' })).toBe(true)
  })

  it('the same commit rebuilt on another day is not a new build', () => {
    expect(isDifferentBuild(running, { version: '2026.11.30', commit: 'e904cf1' })).toBe(false)
  })

  it('without commits, compares the build date', () => {
    expect(isDifferentBuild({ version: '2026.11.29', commit: null }, { version: '2026.11.30', commit: null })).toBe(true)
    expect(isDifferentBuild({ version: '2026.11.29', commit: null }, { version: '2026.11.29', commit: null })).toBe(false)
  })

  it('ignores anything that is not build info', () => {
    for (const remote of [null, 'x', 42, {}, { version: 5, commit: 'abc1234' }, { version: '2026.11.30', commit: 7 }]) {
      expect(isDifferentBuild(running, remote)).toBe(false)
    }
  })
})

describe('checkForUpdate', () => {
  it('fetches version.json next to the app, bypassing the cache', async () => {
    const calls: [string, RequestInit | undefined][] = []
    const fetcher = async (url: string, init?: RequestInit) => {
      calls.push([url, init])
      return new Response(JSON.stringify({ version: '2026.12.01', commit: 'fedcba9' }))
    }
    expect(await checkForUpdate(running, '/ViolinTrainer/', fetcher)).toBe(true)
    expect(calls).toEqual([['/ViolinTrainer/version.json', { cache: 'no-store' }]])
  })

  it('is false when offline, on an error page, or with broken JSON', async () => {
    expect(await checkForUpdate(running, '/', async () => Promise.reject(new TypeError('offline')))).toBe(false)
    expect(await checkForUpdate(running, '/', async () => new Response('not found', { status: 404 }))).toBe(false)
    expect(await checkForUpdate(running, '/', async () => new Response('{oops'))).toBe(false)
  })

  it('builds the URL from the base path', () => {
    expect(versionUrl('/')).toBe('/version.json')
    expect(versionUrl('/ViolinTrainer/')).toBe('/ViolinTrainer/version.json')
  })
})
