import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { BUILTIN_UNITS, builtinExerciseId, type BuiltinUnit } from '../exercises/builtin-units'
import { SAMPLE_EXERCISES, type SampleExercise } from '../exercises/samples'
import { syncBuiltinUnits } from './builtin'
import { openDatabase, type VtDatabase } from './db'
import type { Attempt } from './records'

let db: VtDatabase
beforeEach(() => {
  db = openDatabase(`test-${crypto.randomUUID()}`)
})

const NOW = new Date(2026, 5, 10, 15).getTime()

/** The code's version of a built-in unit, so tests don't hard-code it. */
const codeVersion = (unitId: string) => BUILTIN_UNITS.find((u) => u.id === unitId)!.version

test('first sync inserts both units and all eleven exercises with fixed ids', async () => {
  await syncBuiltinUnits(db, NOW)
  const units = await db.units.orderBy('order').toArray()
  expect(units.map((u) => u.id)).toEqual(['builtin-unit:first-steps', 'builtin-unit:traditional-tunes'])
  expect(units.map((u) => u.title)).toEqual(['First steps', 'Traditional tunes'])
  for (const u of units) {
    expect(u.source).toBe('builtin')
    expect(u.sourceVersion).toBe(codeVersion(u.id))
    expect(u.startsUnlocked).toBe(true)
    expect(u.deletedAt).toBeNull()
  }
  const exercises = await db.exercises.toArray()
  expect(exercises).toHaveLength(11)
  const twinkle = await db.exercises.get('builtin:twinkle')
  expect(twinkle).toMatchObject({
    unitId: 'builtin-unit:traditional-tunes',
    order: 0,
    title: 'Twinkle, Twinkle, Little Star (traditional)',
    abc: SAMPLE_EXERCISES.find((s) => s.id === 'twinkle')?.abc,
    transpose: 0,
    deletedAt: null,
  })
  const lightly = await db.exercises.get('builtin:lightly-row')
  expect(lightly).toMatchObject({ unitId: 'builtin-unit:traditional-tunes', order: 1 })
})

test('sync is idempotent', async () => {
  await syncBuiltinUnits(db, NOW)
  await syncBuiltinUnits(db, NOW + 1000)
  expect((await db.units.toArray()).every((u) => u.updatedAt === NOW)).toBe(true)
  const exercises = await db.exercises.toArray()
  expect(exercises).toHaveLength(11)
  expect(exercises.every((e) => e.updatedAt === NOW)).toBe(true)
})

test('a newer version updates in place, keeps ids, and soft-deletes removed exercises', async () => {
  await syncBuiltinUnits(db, NOW)
  const attempt: Attempt = {
    id: crypto.randomUUID(),
    profileId: 'p',
    exerciseId: builtinExerciseId('may-song'),
    startedAt: NOW,
    finishedAt: NOW + 1,
    completed: true,
    points: 1,
    maxPoints: 1,
    stars: 3,
    activeMs: 1,
    results: [],
  }
  await db.attempts.add(attempt)

  const v2: BuiltinUnit[] = BUILTIN_UNITS.map((u) =>
    u.key === 'traditional-tunes'
      ? {
          ...u,
          version: u.version + 1,
          // drops may-song, swaps the first two
          exercises: ['twinkle', 'song-of-the-wind', 'lightly-row', 'go-tell-aunt-rhody', 'o-come-little-children', 'long-long-ago'],
        }
      : u,
  )
  const later = NOW + 5000
  await syncBuiltinUnits(db, later, v2)

  const dropped = await db.exercises.get('builtin:may-song')
  expect(dropped?.deletedAt).toBe(later)
  expect((await db.exercises.get('builtin:song-of-the-wind'))).toMatchObject({ order: 1, deletedAt: null })
  expect((await db.exercises.get('builtin:lightly-row'))).toMatchObject({ order: 2, deletedAt: null })
  expect((await db.exercises.get('builtin:long-long-ago'))).toMatchObject({ order: 5, deletedAt: null })
  expect(await db.exercises.count()).toBe(11)

  const unit = await db.units.get('builtin-unit:traditional-tunes')
  expect(unit).toMatchObject({ sourceVersion: codeVersion(unit!.id) + 1, updatedAt: later, createdAt: NOW })
  expect((await db.units.get('builtin-unit:first-steps'))?.updatedAt).toBe(NOW)
  expect(await db.attempts.get(attempt.id)).toEqual(attempt)

  // Restoring the exercise in a later version brings it back.
  await syncBuiltinUnits(db, later + 1, BUILTIN_UNITS.map((u) => ({ ...u, version: u.version + 2 })))
  expect(await db.exercises.get('builtin:may-song')).toMatchObject({ deletedAt: null, order: 5 })
})

test('an older version in code never downgrades the stored unit', async () => {
  const newer = BUILTIN_UNITS.map((u) => ({ ...u, version: u.version + 1, exercises: u.exercises.slice(1) }))
  await syncBuiltinUnits(db, NOW, newer)
  await syncBuiltinUnits(db, NOW + 1000)
  const units = await db.units.toArray()
  expect(units.every((u) => u.sourceVersion === codeVersion(u.id) + 1 && u.updatedAt === NOW)).toBe(true)
  expect(await db.exercises.get('builtin:open-strings')).toBeUndefined()
  expect(await db.exercises.count()).toBe(9)
})

test('a changed melody at the same version updates the stored exercise in place', async () => {
  await syncBuiltinUnits(db, NOW)
  const attempt: Attempt = {
    id: crypto.randomUUID(),
    profileId: 'p',
    exerciseId: builtinExerciseId('twinkle'),
    startedAt: NOW,
    finishedAt: NOW + 1,
    completed: true,
    points: 1,
    maxPoints: 1,
    stars: 3,
    activeMs: 1,
    results: [],
  }
  await db.attempts.add(attempt)

  const fixedAbc = `X:1
T:Twinkle (fixed)
M:4/4
L:1/4
K:A
A A e e |]`
  const samples: SampleExercise[] = SAMPLE_EXERCISES.map((s) =>
    s.id === 'twinkle' ? { ...s, abc: fixedAbc } : s,
  )
  const later = NOW + 5000
  await syncBuiltinUnits(db, later, BUILTIN_UNITS, samples)

  const twinkle = await db.exercises.get('builtin:twinkle')
  expect(twinkle).toMatchObject({
    id: 'builtin:twinkle',
    unitId: 'builtin-unit:traditional-tunes',
    order: 0,
    abc: fixedAbc,
    title: 'Twinkle (fixed)',
    createdAt: NOW,
    updatedAt: later,
    deletedAt: null,
  })
  // Nothing else changed.
  const others = (await db.exercises.toArray()).filter((e) => e.id !== 'builtin:twinkle')
  expect(others.every((e) => e.updatedAt === NOW)).toBe(true)
  expect((await db.units.toArray()).every((u) => u.updatedAt === NOW && u.sourceVersion === codeVersion(u.id))).toBe(true)
  expect(await db.attempts.get(attempt.id)).toEqual(attempt)

  // Syncing the same content again changes nothing.
  await syncBuiltinUnits(db, later + 1000, BUILTIN_UNITS, samples)
  expect((await db.exercises.get('builtin:twinkle'))?.updatedAt).toBe(later)
})

test('a higher stored version is never touched, even when content differs', async () => {
  const newer = BUILTIN_UNITS.map((u) => ({ ...u, version: u.version + 1 }))
  await syncBuiltinUnits(db, NOW, newer)
  const samples: SampleExercise[] = SAMPLE_EXERCISES.map((s) =>
    s.id === 'twinkle' ? { ...s, abc: s.abc + ' ' } : s,
  )
  await syncBuiltinUnits(db, NOW + 1000, BUILTIN_UNITS, samples)
  expect((await db.exercises.get('builtin:twinkle'))?.abc).toBe(
    SAMPLE_EXERCISES.find((s) => s.id === 'twinkle')?.abc,
  )
})

test('an exercise moved to another unit keeps its id and attempts, and is not deleted', async () => {
  // A database synced with the old layout: twinkle at the end of First steps, both units at version 1.
  const old: BuiltinUnit[] = [
    { id: 'builtin-unit:first-steps', key: 'first-steps', version: 1, startsUnlocked: false, exercises: ['open-strings', 'a-string-fingers', 'd-major-scale', 'repeated-notes', 'twinkle'] },
    { id: 'builtin-unit:traditional-tunes', key: 'traditional-tunes', version: 1, startsUnlocked: false, exercises: ['lightly-row', 'song-of-the-wind', 'go-tell-aunt-rhody', 'o-come-little-children', 'may-song', 'long-long-ago'] },
  ]
  await syncBuiltinUnits(db, NOW, old)
  const attempt: Attempt = {
    id: crypto.randomUUID(),
    profileId: 'p',
    exerciseId: builtinExerciseId('twinkle'),
    startedAt: NOW,
    finishedAt: NOW + 1,
    completed: true,
    points: 1,
    maxPoints: 1,
    stars: 2,
    activeMs: 1,
    results: [],
  }
  await db.attempts.add(attempt)

  const later = NOW + 5000
  await syncBuiltinUnits(db, later)

  expect(await db.exercises.get('builtin:twinkle')).toMatchObject({
    unitId: 'builtin-unit:traditional-tunes',
    order: 0,
    deletedAt: null,
  })
  expect(await db.units.get('builtin-unit:traditional-tunes')).toMatchObject({ sourceVersion: 2, startsUnlocked: true })
  expect(await db.exercises.get('builtin:lightly-row')).toMatchObject({ order: 1, deletedAt: null })
  const firstSteps = await db.exercises.where('unitId').equals('builtin-unit:first-steps').toArray()
  expect(firstSteps.filter((e) => e.deletedAt === null).sort((a, b) => a.order - b.order).map((e) => e.id)).toEqual(
    ['open-strings', 'a-string-fingers', 'd-major-scale', 'repeated-notes'].map((id) => `builtin:${id}`),
  )
  expect(await db.exercises.count()).toBe(11)
  expect(await db.attempts.get(attempt.id)).toEqual(attempt)
})
