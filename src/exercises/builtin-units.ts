// The built-in units. Ids are fixed so a new app version can update a unit in
// place: bump `version` whenever its exercise list (or order) changes. A fix to
// a melody or title in samples.ts needs no bump: the sync updates the stored
// exercise in place whenever its ABC or title differs from the code. To move an
// exercise to another unit, bump both units: the exercise keeps its id, so its
// stars and runs stay attached.
import { SAMPLE_EXERCISES, type SampleId } from './samples'

export type BuiltinUnitId = 'first-steps' | 'traditional-tunes'

export interface BuiltinUnit {
  id: string
  key: BuiltinUnitId
  version: number
  /**
   * Whether the unit's first exercise is open from the start, or waits for the unit before it
   * (e.g. a later, harder unit). Stored with the unit, so changing it needs a version bump.
   */
  startsUnlocked: boolean
  exercises: readonly SampleId[]
}

export const BUILTIN_UNITS: readonly BuiltinUnit[] = [
  {
    id: 'builtin-unit:first-steps',
    key: 'first-steps',
    // v2: twinkle moved to the start of Traditional tunes.
    version: 2,
    startsUnlocked: true,
    exercises: ['open-strings', 'a-string-fingers', 'd-major-scale', 'repeated-notes'],
  },
  {
    id: 'builtin-unit:traditional-tunes',
    key: 'traditional-tunes',
    // v2: twinkle moved here from First steps, and the unit can be started before First steps is done.
    version: 2,
    startsUnlocked: true,
    exercises: [
      'twinkle',
      'lightly-row',
      'song-of-the-wind',
      'go-tell-aunt-rhody',
      'o-come-little-children',
      'may-song',
      'long-long-ago',
    ],
  },
]

const EXERCISE_PREFIX = 'builtin:'

export function builtinExerciseId(id: SampleId): string {
  return EXERCISE_PREFIX + id
}

/** The sample behind a built-in exercise id, or null for any other exercise. */
export function sampleIdOf(exerciseId: string): SampleId | null {
  if (!exerciseId.startsWith(EXERCISE_PREFIX)) return null
  const id = exerciseId.slice(EXERCISE_PREFIX.length)
  return SAMPLE_EXERCISES.find((s) => s.id === id)?.id ?? null
}

/** The built-in unit behind a unit id, or null for any other unit. */
export function unitKeyOf(unitId: string): BuiltinUnitId | null {
  return BUILTIN_UNITS.find((u) => u.id === unitId)?.key ?? null
}
