# Note-name hint and violin fingering diagram

Beads: ViolinTrainer-fso (fso.1, fso.2, fso.3). Short design.

## Why

The hint above each note showed the fingering as `<string> <finger>`, e.g. "Lá 1" ("A 1") for B
played with finger 1 on the A string. A beginner read it as a note name with an octave and played
the wrong note. Precision comes first in this app, so a hint must never be mistaken for another note.

## Goals

- Above each note: the **name of the note** to play (Si, B, Fá♯), no octave number.
- Beside the sheet: a **violin fingerboard drawing** for the current note only. The string to play
  is highlighted; a dot with the finger number sits on it, placed to show low or high finger
  position; an open string shows "0" at the nut.
- Per player, each hint has its own setting: **Automatic / On / Off** (default Automatic).
- Never show the old "string finger" text anywhere.

Non-goals: positions other than first; animated fingers; changing how notes are learned.

## Approaches (for "Automatic")

- **A, chosen: both hints fade and return together.** One count per note (the existing
  `HintState`, 5 first-try greens), one visibility flag per target as today. A green cannot tell
  which hint the reader relied on, so separate counts would not measure anything real. A player who
  needs one hint longer sets it to On.
- B: same count, different thresholds per hint. More settings to explain for little gain.

## Design

- `wait-session`: the per-target `hintVisible` no longer depends on the note having a first-position
  fingering, so the note-name hint also works for notes outside first position (those stay visible
  in Automatic, since there is nothing to learn them by).
- Visibility of each hint = mode On → shown, Off → hidden, Automatic → `hintVisible`. Hints hide when
  the run is finished, as today.
- `Profile` gets optional `noteNameHint` and `fingeringHint` (`'auto' | 'on' | 'off'`), missing →
  `'auto'`. No Dexie schema version change (non-indexed fields), backups keep working both ways.
- Settings: two selects in each player's box with help tips (en, pt-BR). "Try ABC" (no player)
  uses Automatic with every hint shown.
- Note name: `noteName` without the octave, in the user's note-name language, flats when the key
  prefers them.
- Drawing: original inline SVG, vertical fingerboard seen by the player, nut at the top, strings
  G D A E left to right with their names in the current language. Faint marks at the usual beginner
  tape places (1, high 2, 3); the dot sits at the note's semitone, so low 2 sits next to 1 and high 2
  next to 3. A caption and accessible name say it in words ("A string, finger 2 low"). Notes outside
  first position: no dot, caption says so. Wide screens: beside the sheet; narrow screens: below it.
- `fingeringLabel` is removed.

## Left to the builder

Exact sizes, colours (existing CSS tokens) and caption wording.
