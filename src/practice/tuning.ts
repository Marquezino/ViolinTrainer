import { centsBetween, midiToHz } from '../music/pitch'

/** The four open strings, low to high: G3, D4, A4, E5. */
export const OPEN_STRING_MIDI = [55, 62, 69, 76] as const

/** The tuning needle is green within this many cents of the string (spec §7.4). */
export const TUNING_GREEN_CENTS = 5

/** The open string closest to `hz` (in cents), and how far from it `hz` is. Positive is sharp. */
export function nearestOpenString(hz: number, a4Hz: number): { midi: number; cents: number } {
  let best: { midi: number; cents: number } | null = null
  for (const midi of OPEN_STRING_MIDI) {
    const cents = centsBetween(hz, midiToHz(midi, a4Hz))
    if (best === null || Math.abs(cents) < Math.abs(best.cents)) best = { midi, cents }
  }
  return best!
}

/** A string counts as tuned once it stayed in the green band this long, not for a single frame. */
export const TUNED_HOLD_MS = 300

/** After all four strings were tuned, the tuning screen is skipped for this long (per player). */
export const TUNING_VALID_MS = 6 * 60 * 60 * 1000

/** Which open strings were tuned on this visit, and the one being held in tune right now. */
export interface TunedStrings {
  /** MIDI numbers of the strings already tuned, low to high. */
  done: readonly number[]
  /** The string in the green band now, and since when. */
  holding: { midi: number; sinceMs: number } | null
}

export const NO_TUNED_STRINGS: TunedStrings = { done: [], holding: null }

/**
 * Adds one tuner reading at `nowMs`. A string is marked done after it stayed within
 * ±TUNING_GREEN_CENTS for TUNED_HOLD_MS; silence, another string or leaving the band restarts the hold.
 */
export function updateTunedStrings(
  state: TunedStrings,
  reading: { midi: number; cents: number } | null,
  nowMs: number,
): TunedStrings {
  if (!reading || Math.abs(reading.cents) > TUNING_GREEN_CENTS) {
    return state.holding ? { ...state, holding: null } : state
  }
  const holding = state.holding?.midi === reading.midi ? state.holding : { midi: reading.midi, sinceMs: nowMs }
  const done =
    nowMs - holding.sinceMs >= TUNED_HOLD_MS && !state.done.includes(reading.midi)
      ? OPEN_STRING_MIDI.filter((m) => m === reading.midi || state.done.includes(m))
      : state.done
  return holding === state.holding && done === state.done ? state : { done, holding }
}

export function allStringsTuned(state: TunedStrings): boolean {
  return OPEN_STRING_MIDI.every((m) => state.done.includes(m))
}

/** Whether to show the tuning screen before an exercise: not when skipped, nor within 6 h of a complete tuning. */
export function tuningDue(profile: { skipTuning: boolean; tunedAt?: number | null }, nowMs: number): boolean {
  if (profile.skipTuning) return false
  const at = profile.tunedAt
  if (at == null || at > nowMs) return true
  return nowMs - at >= TUNING_VALID_MS
}
