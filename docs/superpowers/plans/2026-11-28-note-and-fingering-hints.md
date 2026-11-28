# Note-name hint and fingering diagram Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the ambiguous "Lá 1" hint with a note-name hint above notes and a violin fingerboard drawing for the current note, each with a per-player Automatic / On / Off setting.

**Architecture:** Pure helpers in `src/music` and `src/progress` decide names and visibility; `wait-session` keeps one shared `hintVisible` per target (option A); React components (`ScoreView`, new `FingerboardView`) render; `Profile` gains two optional fields read with a default.

**Tech Stack:** TypeScript, React, abcjs, Dexie, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-28-note-and-fingering-hints-design.md`

## Global Constraints

- Hint mode type: `type HintMode = 'auto' | 'on' | 'off'`; missing value on a stored profile means `'auto'`.
- No Dexie schema version change.
- Note-name hint has no octave number; uses `t.noteNames` and the exercise's `preferFlats`.
- All new strings in `en.ts` and `pt-BR.ts` (the `Messages` type enforces both).
- No personal details in code, comments or commits. Original SVG only.

## Review Focus

- A note outside first position (e.g. above B5): note-name hint still shows, drawing shows no dot and says it is outside first position. → Task 1 and Task 3 tests.
- Tied notes (one target, several drawn notes): only one name label, on the first drawn note (as today). → Task 2 keeps `elements[0]`.
- Old profiles and old backups without the new fields: behave as Automatic. → Task 4 test.
- Finished run: no hints and no highlighted string. → Task 2/3 tests.
- Flat keys: name spelled with ♭ (Si♭ not Lá♯). → Task 1 test.

---

### Task 1: Pure helpers: note name without octave, hint visibility, hint visible regardless of fingering

**Files:**
- Modify: `src/music/pitch.ts` (add `pitchClassName`), `src/music/fingering.ts` (remove `fingeringLabel`), `src/practice/wait-session.ts`, `src/progress/hints.ts`
- Test: `src/music/pitch.test.ts`, `src/music/fingering.test.ts`, `src/practice/wait-session.test.ts`, `src/progress/hints.test.ts`

**Interfaces:**
- Produces: `pitchClassName(midi: number, preferFlats: boolean, names?: NoteNames): string`; `type HintMode = 'auto' | 'on' | 'off'` and `hintShown(mode: HintMode, autoVisible: boolean): boolean` in `src/progress/hints.ts`.

- [ ] Tests: `pitchClassName(71, false, SOLFEGE_NOTE_NAMES) === 'Si'`, `pitchClassName(70, true, SOLFEGE_NOTE_NAMES) === 'Si♭'`, `pitchClassName(66, false) === 'F♯'`; `hintShown('on', false) === true`, `hintShown('off', true) === false`, `hintShown('auto', x) === x`; wait-session: a target with `fingering: null` starts with `hintVisible === config.initialHint(t)` and gets `hintShown` events after a red and after the delay.
- [ ] Run, see them fail; implement; remove `fingeringLabel` and its test; run `npm test` → pass; commit.

### Task 2: ScoreView shows the note name

**Files:** Modify `src/ui/ScoreView.tsx`, `e2e/practice.spec.ts:10`, `e2e/i18n.spec.ts:16`

**Interfaces:** `ScoreView` props become `{ session: WaitSessionState; noteNameHint: HintMode }`. Label text = `pitchClassName(target.midi, exercise.preferFlats, t.noteNames)` when `hintShown(noteNameHint, state.hintVisible) && !session.finished`.

- [ ] Update e2e expectations: first hint of the built-in first exercise reads the open-G note name: `'G'` (en), `'Sol'` (pt-BR). Implement. `npm run typecheck`; commit with Task 3 if wiring needs it.

### Task 3: FingerboardView

**Files:** Create `src/ui/FingerboardView.tsx`, `src/ui/FingerboardView.test.tsx` (if the project has React component tests; otherwise a pure `fingerboardLayout(f: Fingering | null)` in `src/music/fingering.ts` tested in `fingering.test.ts`), CSS in `src/index.css`.

**Interfaces:**
- `fingerboardLayout(f: Fingering | null): { string: ViolinString; finger: Finger; semitone: number } | null` where `semitone` = offset above the open string (0..7).
- `<FingerboardView fingering={Fingering | null} visible={boolean} />`; captions from `t.fingerboard.caption(stringName, finger, mark)` and `t.fingerboard.outsideFirstPosition`.

- [ ] Tests: B4 (`{A,1,null}`) → semitone 2; C5 low 2 → semitone 3; C♯5 high 2 → semitone 4; open E → semitone 0; `null` → `null`.
- [ ] SVG: vertical neck, nut on top, strings G D A E left→right labelled with `t.noteNames`, tape marks at semitones 2, 4, 5; dot at semitone y on the highlighted string with the finger number; open string → "0" at the nut. `role="img"` with `aria-label` = caption. Hidden content (strings only, no highlight) when `visible` is false or run finished.

### Task 4: Profile settings and wiring

**Files:** Modify `src/store/records.ts` (Profile: `noteNameHint?: HintMode; fingeringHint?: HintMode`), `src/store/profiles.ts` (update pick list), `src/ui/SettingsScreen.tsx`, `src/ui/PracticeScreen.tsx`, `src/App.tsx`, `src/i18n/messages/{types,en,pt-BR}.ts`, `src/index.css`, `e2e/` settings test.

**Interfaces:** `PracticeScreen` gets `hints: { noteName: HintMode; fingering: HintMode }` (Try ABC passes both `'auto'`). Layout: `.score-row` flex with `ScoreView` and `FingerboardView`, wrapping below on narrow screens.

- [ ] Test: `updateProfile` stores both fields; a profile without them reads as `'auto'` (helper `hintModes(profile): { noteName: HintMode; fingering: HintMode }` in `src/progress/hints.ts`).
- [ ] Settings: two `<select>`s (Automatic / On / Off) with `HelpTip`s, saved with the other player fields. e2e: set fingering hint to Off → no fingerboard dot; note-name hint to Off → no `.vt-hint`.
- [ ] `npm test && npm run typecheck && npm run build && npm run e2e` → all pass; commit.
