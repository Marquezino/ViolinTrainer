import { describe, expect, test } from 'vitest'
import {
  allStringsTuned,
  nearestOpenString,
  NO_TUNED_STRINGS,
  OPEN_STRING_MIDI,
  TUNED_HOLD_MS,
  TUNING_GREEN_CENTS,
  TUNING_VALID_MS,
  tuningDue,
  updateTunedStrings,
} from './tuning'

test('the open strings and the green zone', () => {
  expect(OPEN_STRING_MIDI).toEqual([55, 62, 69, 76])
  expect(TUNING_GREEN_CENTS).toBe(5)
})

test('440 Hz is the A string, in tune', () => {
  const r = nearestOpenString(440, 440)
  expect(r.midi).toBe(69)
  expect(r.cents).toBeCloseTo(0, 6)
})

test('a G 10 cents sharp', () => {
  const r = nearestOpenString(196 * 2 ** (10 / 1200), 440)
  expect(r.midi).toBe(55)
  // 196 Hz is itself 0.03 cents above equal-tempered G3.
  expect(r.cents).toBeCloseTo(10, 1)
})

test('300 Hz is nearest to the D string', () => {
  const r = nearestOpenString(300, 440)
  expect(r.midi).toBe(62)
  expect(r.cents).toBeCloseTo(1200 * Math.log2(300 / (440 * 2 ** (-7 / 12))), 6)
})

test('follows the A4 setting', () => {
  const r = nearestOpenString(442, 442)
  expect(r.midi).toBe(69)
  expect(r.cents).toBeCloseTo(0, 6)
})

test('far outside the strings it still picks the nearest one', () => {
  expect(nearestOpenString(100, 440).midi).toBe(55)
  expect(nearestOpenString(1500, 440).midi).toBe(76)
  // A4 to E5 is 700 cents, so the boundary is 350 cents above A4.
  expect(nearestOpenString(440 * 2 ** (340 / 1200), 440).midi).toBe(69)
  expect(nearestOpenString(440 * 2 ** (360 / 1200), 440).midi).toBe(76)
})

describe('tuned strings', () => {
  const inTune = (midi: number, cents = 0) => ({ midi, cents })
  const feed = (readings: [number, { midi: number; cents: number } | null][]) =>
    readings.reduce((state, [t, r]) => updateTunedStrings(state, r, t), NO_TUNED_STRINGS)

  test('a string held in tune for the hold time is done', () => {
    const s = feed([[0, inTune(69)], [TUNED_HOLD_MS - 1, inTune(69, 3)]])
    expect(s.done).toEqual([])
    expect(feed([[0, inTune(69)], [TUNED_HOLD_MS, inTune(69, -4)]]).done).toEqual([69])
  })

  test('a single in-tune frame is not enough', () => {
    expect(feed([[0, inTune(62)], [10, null], [TUNED_HOLD_MS + 10, inTune(62)]]).done).toEqual([])
  })

  test('leaving the green band restarts the hold', () => {
    const s = feed([[0, inTune(55)], [200, inTune(55, 8)], [250, inTune(55)], [250 + TUNED_HOLD_MS - 1, inTune(55)]])
    expect(s.done).toEqual([])
  })

  test('done strings stay done while the others are tuned, in string order', () => {
    const s = feed([
      [0, inTune(76)], [TUNED_HOLD_MS, inTune(76)],
      [1000, inTune(55)], [1000 + TUNED_HOLD_MS, inTune(55)],
      [2000, inTune(62, 20)], [2100, null],
    ])
    expect(s.done).toEqual([55, 76])
    expect(allStringsTuned(s)).toBe(false)
  })

  test('all four done', () => {
    let t = 0
    const readings: [number, { midi: number; cents: number }][] = []
    for (const midi of OPEN_STRING_MIDI) {
      readings.push([t, inTune(midi)], [t + TUNED_HOLD_MS, inTune(midi)])
      t += 1000
    }
    expect(allStringsTuned(feed(readings))).toBe(true)
  })
})

describe('tuning due', () => {
  const now = 1_000_000_000_000
  test('due without a complete tuning', () => {
    expect(tuningDue({ skipTuning: false }, now)).toBe(true)
    expect(tuningDue({ skipTuning: false, tunedAt: null }, now)).toBe(true)
  })
  test('not due for 6 hours after a complete tuning', () => {
    expect(TUNING_VALID_MS).toBe(6 * 60 * 60 * 1000)
    expect(tuningDue({ skipTuning: false, tunedAt: now - TUNING_VALID_MS + 1 }, now)).toBe(false)
    expect(tuningDue({ skipTuning: false, tunedAt: now - TUNING_VALID_MS }, now)).toBe(true)
  })
  test('a tuning in the future (clock changed) does not skip forever', () => {
    expect(tuningDue({ skipTuning: false, tunedAt: now + 60_000 }, now)).toBe(true)
  })
  test('never due when the player skips the tuning screen', () => {
    expect(tuningDue({ skipTuning: true }, now)).toBe(false)
  })
})
