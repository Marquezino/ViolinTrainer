import { describe, expect, it } from 'vitest'
import { buildInfo, commitUrl } from './build-info'

describe('buildInfo', () => {
  it('names the version after the UTC build date, zero padded', () => {
    expect(buildInfo(new Date('2027-01-05T12:00:00Z'), undefined).version).toBe('2027.01.05')
  })

  it('uses the UTC day even when it is still the previous day in the Americas', () => {
    expect(buildInfo(new Date('2026-11-29T02:00:00Z'), undefined).version).toBe('2026.11.29')
  })

  it('keeps the short commit', () => {
    const info = buildInfo(new Date('2026-11-28T22:14:00Z'), '14a6ec7d0b1c2e3f4a5b6c7d8e9f0a1b2c3d4e5f')
    expect(info).toEqual({ version: '2026.11.28', commit: '14a6ec7' })
  })

  it('has no commit without a sha', () => {
    expect(buildInfo(new Date('2026-11-28T00:00:00Z'), '  ').commit).toBeNull()
  })
})

describe('commitUrl', () => {
  it('links to the commit on GitHub', () => {
    expect(commitUrl('14a6ec7')).toBe('https://github.com/Marquezino/ViolinTrainer/commit/14a6ec7')
  })
})
