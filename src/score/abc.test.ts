import { describe, expect, test } from 'vitest'
import { abcSyntaxProblem, parseExercise } from './abc'
import type { AbcProblem, Exercise, ParseResult } from './exercise'

const header = 'X:1\nT:Test\nM:4/4\nL:1/4\nK:D\n'

function ok(result: ParseResult): Exercise {
  if (!result.ok) throw new Error(`expected success, got: ${result.errors.map((e) => e.code).join('; ')}`)
  return result.exercise
}

describe('parseExercise', () => {
  test('reads pitches with the key signature applied', () => {
    const ex = ok(parseExercise(header + 'G, D A e | f c |]'))
    expect(ex.title).toBe('Test')
    expect(ex.targets.map((t) => t.midi)).toEqual([55, 62, 69, 76, 78, 73]) // f and c are sharp in D major
    expect(ex.targets.map((t) => t.index)).toEqual([0, 1, 2, 3, 4, 5])
  })

  test('accidentals carry through the bar and reset at the bar line', () => {
    const ex = ok(parseExercise('X:1\nL:1/4\nK:C\n^F F G F | F |]'))
    expect(ex.targets.map((t) => t.midi)).toEqual([66, 66, 67, 66, 65])
  })

  test('keeps the written spelling, so names follow the staff, not only the key signature', () => {
    // Harmonic minor: the raised 7th is written C♯ in a key with a flat.
    const dm = ok(parseExercise('X:1\nL:1/4\nK:Dm\nB ^c d |]'))
    expect(dm.preferFlats).toBe(true)
    expect(dm.targets.map((t) => t.spelling)).toEqual([
      { letter: 6, alter: -1 }, // B♭ from the key
      { letter: 0, alter: 1 }, // C♯ written
      { letter: 1, alter: 0 },
    ])
    const c = ok(parseExercise('X:1\nL:1/4\nK:C\n_B ^F F |]'))
    expect(c.targets.map((t) => t.spelling)).toEqual([
      { letter: 6, alter: -1 },
      { letter: 3, alter: 1 },
      { letter: 3, alter: 1 }, // the accidental carries through the bar
    ])
  })

  test('assigns default fingerings', () => {
    const ex = ok(parseExercise(header + 'A B c d |]'))
    expect(ex.targets.map((t) => t.fingering)).toEqual([
      { string: 'A', finger: 0, mark: null },
      { string: 'A', finger: 1, mark: null },
      { string: 'A', finger: 2, mark: 'high' },
      { string: 'A', finger: 3, mark: null },
    ])
  })

  test('a finger decoration overrides the default', () => {
    const ex = ok(parseExercise(header + '!4!A !0!A |]'))
    expect(ex.targets[0].fingering).toEqual({ string: 'D', finger: 4, mark: null })
    expect(ex.targets[1].fingering).toEqual({ string: 'A', finger: 0, mark: null })
  })

  test('an impossible finger is an error', () => {
    const result = parseExercise(header + '!3!B |]')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors[0]).toEqual({ code: 'fingerImpossible', midi: 71, finger: 3, at: expect.any(Number) })
  })

  test('skips rests and merges tied notes', () => {
    const ex = ok(parseExercise(header + 'z A2- | A2 B2 |]'))
    expect(ex.targets.map((t) => t.midi)).toEqual([69, 71])
    expect(ex.targets[0].durationWhole).toBe(1) // half tied to half
    expect(ex.targets[1].durationWhole).toBe(0.5)
  })

  test('keeps the source position of each note', () => {
    const abc = header + 'A B |]'
    const ex = ok(parseExercise(abc))
    expect(ex.targets.map((t) => t.sourceStarts.map((at) => abc[at]))).toEqual([['A'], ['B']])
  })

  test('a tied note keeps the source position of every note in the tie', () => {
    const abc = header + 'A2- | A2- A B2 |]'
    const ex = ok(parseExercise(abc))
    // abcjs starts a note after a bar line at the space before it.
    const noteAt = (at: number) => abc.slice(at).trimStart()[0]
    expect(ex.targets[0].sourceStarts).toHaveLength(3)
    expect(ex.targets[0].sourceStarts.map(noteAt)).toEqual(['A', 'A', 'A'])
    expect(ex.targets[1].sourceStarts.map(noteAt)).toEqual(['B'])
  })

  test('notes outside first position have no fingering and produce a warning', () => {
    const result = parseExercise(header + "A c' |]")
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.exercise.targets[1].fingering).toBeNull()
      expect(result.warnings[0]).toMatchObject({ code: 'outsideFirstPosition', midi: 85 })
    }
  })

  test('prefers flats in flat keys', () => {
    expect(ok(parseExercise('X:1\nL:1/4\nK:F\nB |]')).preferFlats).toBe(true)
    expect(ok(parseExercise(header + 'B |]')).preferFlats).toBe(false)
  })

  test('rejects chords', () => {
    const result = parseExercise(header + '[GB] A |]')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors[0]).toMatchObject({ code: 'chord' })
  })

  test('reports abcjs syntax errors with their position and readable detail', () => {
    const result = parseExercise('X:1\nM:4/4\nL:1/4\nK:D\nA ) B |]')
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors[0]).toMatchObject({ code: 'abcSyntax', line: 5, column: 3 })
      const p = result.errors[0] as Extract<AbcProblem, { code: 'abcSyntax' }>
      expect(p.detail).toMatch(/^Unknown character ignored/)
      expect(p.detail).not.toMatch(/<span/)
    }
  })

  test('abcSyntaxProblem strips HTML and leaves position null when there is none', () => {
    expect(abcSyntaxProblem('Something odd <b>here</b>')).toEqual({
      code: 'abcSyntax',
      detail: 'Something odd here',
      line: null,
      column: null,
    })
  })

  test.each([
    ['repeat signs', '|: A B :| c d |]'],
    ['first and second endings', '|: A B |1 c :|2 d |]'],
    ['a double repeat', 'A B :: c d |]'],
  ])('rejects %s (playing them once would teach the wrong sequence)', (_, body) => {
    const result = parseExercise(header + body)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors[0]).toMatchObject({ code: 'repeats' })
  })

  test('rejects a tie between different pitches', () => {
    const result = parseExercise(header + 'A- B |]')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors[0]).toMatchObject({ code: 'tieDifferentPitch' })
  })

  test.each([
    ['a sharpened continuation', 'A- ^A |]'],
    ['a naturalised continuation', '^A- =A |]'],
    ['a flattened continuation', 'A- _A |]'],
  ])('rejects a tie to %s, which changes the pitch', (_, body) => {
    const result = parseExercise('X:1\nL:1/4\nK:C\n' + body)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors[0]).toMatchObject({ code: 'tieDifferentPitch' })
  })

  test.each([
    ['across a bar line without an accidental', '^A- | A |]', 70],
    ['with the same accidental repeated', '^A- ^A |]', 70],
    ['to a note sharpened by the key signature', 'F- ^F |]', 66],
  ])('accepts a tie %s', (_, body, midi) => {
    const key = body.startsWith('F') ? 'K:G' : 'K:C'
    const ex = ok(parseExercise(`X:1\nL:1/4\n${key}\n` + body))
    expect(ex.targets.map((t) => t.midi)).toEqual([midi])
  })

  test('rejects notes the pitch detector cannot hear, which could never be accepted', () => {
    const result = parseExercise("X:1\nL:1/4\nK:C\nb' c'' |]")
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors).toEqual([{ code: 'tooHigh', midi: 96, highestMidi: 95, at: expect.any(Number) }])
    }
  })

  test('rejects notes below the violin range, which could never be played', () => {
    const result = parseExercise(header + 'F, A |]')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors[0]).toMatchObject({ code: 'belowViolin', midi: 54, lowestMidi: 55 })
  })

  test('rejects an exercise without notes', () => {
    expect(parseExercise(header + 'z4 |]')).toEqual({ ok: false, errors: [{ code: 'noNotes' }], preferFlats: false })
  })

  test('rejects text that is not a tune', () => {
    // abcjs returns one empty tune for any text, so this surfaces as "no notes"; noTune is a safeguard.
    expect(parseExercise('')).toEqual({ ok: false, errors: [{ code: 'noNotes' }], preferFlats: false })
  })

  test('rejects two tunes', () => {
    const result = parseExercise(header + 'A |]\n\n' + header + 'B |]')
    expect(result).toEqual({ ok: false, errors: [{ code: 'multipleTunes' }], preferFlats: false })
  })

  test('the title is null when the ABC has none', () => {
    expect(ok(parseExercise('X:1\nL:1/4\nK:C\nA |]')).title).toBeNull()
  })

  test('rejects two voices', () => {
    const result = parseExercise('X:1\nL:1/4\nK:C\nV:1\nA B |]\nV:2\nc d |]')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors[0]).toMatchObject({ code: 'multipleVoices' })
  })
})
