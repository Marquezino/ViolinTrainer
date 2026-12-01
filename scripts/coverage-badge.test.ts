import { describe, expect, it } from 'vitest'
import { coverageBadge, logicLinesPct } from './coverage-badge.ts'

describe('coverageBadge', () => {
  it('is a shields.io endpoint badge with the rounded line coverage', () => {
    expect(coverageBadge(83.46)).toEqual({ schemaVersion: 1, label: 'logic coverage', message: '83%', color: 'green' })
  })

  it('colours by percentage', () => {
    expect(coverageBadge(95).color).toBe('brightgreen')
    expect(coverageBadge(90).color).toBe('brightgreen')
    expect(coverageBadge(89.9).color).toBe('green')
    expect(coverageBadge(75).color).toBe('yellowgreen')
    expect(coverageBadge(60).color).toBe('yellow')
    expect(coverageBadge(40).color).toBe('orange')
    expect(coverageBadge(39.9).color).toBe('red')
  })

  it('never rounds up to 100% while a line is untested', () => {
    expect(coverageBadge(99.6).message).toBe('99%')
    expect(coverageBadge(100).message).toBe('100%')
  })
})

describe('logicLinesPct', () => {
  const file = (covered: number, total: number) => ({ lines: { covered, total, pct: total ? (100 * covered) / total : 100 } })
  const root = '/repo/src'

  it('counts only the logic folders, leaving out the screens, the audio glue and the app shell', () => {
    const summary = {
      total: file(130, 300),
      [`${root}/progress/streaks.ts`]: file(90, 100),
      [`${root}/analysis/yin.ts`]: file(40, 50),
      [`${root}/ui/PathScreen.tsx`]: file(0, 100),
      [`${root}/audio/microphone.ts`]: file(0, 40),
      [`${root}/App.tsx`]: file(0, 10),
    }
    expect(logicLinesPct(summary)).toBeCloseTo((100 * 130) / 150)
  })

  it('is 100 when there are no logic lines', () => {
    expect(logicLinesPct({ total: file(0, 0) })).toBe(100)
  })
})
