import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import { allStringsTuned, OPEN_STRING_MIDI, TUNING_GREEN_CENTS } from '../practice/tuning'
import { updateProfile } from '../store/profiles'
import { useDb } from './DbProvider'
import { useTuner, type TunerReading } from './useTuner'

const RANGE_CENTS = 50

/**
 * The tuning helper (§7.4): the four open strings, the nearest one highlighted, and a needle that
 * is green within ±5 cents. A string held in tune gets a check mark that stays while the others are
 * tuned. Nothing is judged; the profile stores only the "don't show" choice and when all four strings
 * were last tuned, which skips this screen for a while. Shown before an exercise, or from the path
 * on its own (`beforeExercise` false).
 */
export function TuningScreen(props: {
  profileId: string
  a4Hz: number
  skipTuning: boolean
  beforeExercise: boolean
  onBack: () => void
  onDone: () => void
}) {
  const { profileId, a4Hz, beforeExercise, onBack, onDone } = props
  const { t, format } = useI18n()
  const f = format(false)
  const db = useDb()
  const { status, error, reading, tuned, start } = useTuner(a4Hz)
  const [skipTuning, setSkipTuning] = useState(props.skipTuning)
  const allTuned = allStringsTuned(tuned)

  // Saved once per visit, when the fourth string is done.
  const saved = useRef(false)
  useEffect(() => {
    if (!allTuned || saved.current) return
    saved.current = true
    void updateProfile(db, profileId, { tunedAt: Date.now() }, Date.now())
  }, [allTuned, db, profileId])

  const changeSkip = (checked: boolean) => {
    setSkipTuning(checked)
    void updateProfile(db, profileId, { skipTuning: checked }, Date.now())
  }

  return (
    <main className="tuning">
      <header className="practice-header">
        <button type="button" onClick={onBack}>
          {t.practice.backToPath}
        </button>
        <h1>{t.tuning.heading}</h1>
      </header>
      <p>{t.tuning.intro}</p>

      <ul className="tuning-strings" aria-label={t.tuning.stringsLabel}>
        {OPEN_STRING_MIDI.map((midi) => {
          const current = reading?.midi === midi
          const inTune = current && Math.abs(reading.cents) <= TUNING_GREEN_CENTS
          const done = tuned.done.includes(midi)
          return (
            <li
              key={midi}
              className={`tuning-string${current ? ' tuning-string-current' : ''}${inTune ? ' tuning-string-green' : ''}${done ? ' tuning-string-done' : ''}`}
              aria-current={current ? 'true' : undefined}
            >
              {f.note(midi)}
              {done && (
                <span className="tuning-check" role="img" aria-label={t.tuning.tuned}>
                  ✓
                </span>
              )}
            </li>
          )
        })}
      </ul>

      {allTuned && (
        <p className="panel tuning-all-done" role="status">
          {t.tuning.allTuned}
        </p>
      )}

      {status === 'running' && <TunerNeedle reading={reading} />}

      {status === 'idle' && (
        <button type="button" className="primary" onClick={start}>
          {t.tuning.listen}
        </button>
      )}

      {status === 'error' && error && (
        <section className="panel panel-error" role="alert">
          <p>{t.microphoneErrors[error.kind]}</p>
          <button type="button" className="primary" onClick={start}>
            {t.tuning.listen}
          </button>
        </section>
      )}

      <div className="tuning-actions">
        <label className="checkbox">
          <input type="checkbox" checked={skipTuning} onChange={(e) => changeSkip(e.target.checked)} />
          {t.tuning.dontShowAgain}
        </label>
        <button type="button" className={status === 'running' || allTuned ? 'primary' : undefined} onClick={onDone}>
          {doneLabel(t.tuning, beforeExercise, status === 'running', allTuned)}
        </button>
      </div>
    </main>
  )
}

function doneLabel(
  m: { skip: string; ready: string; continue: string; done: string },
  beforeExercise: boolean,
  listening: boolean,
  allTuned: boolean,
): string {
  if (!beforeExercise) return m.done
  if (allTuned) return m.continue
  return listening ? m.ready : m.skip
}

/** Like the practice needle, but against the nearest open string with only a ±5 cent green band. */
function TunerNeedle({ reading }: { reading: TunerReading | null }) {
  const { t, format } = useI18n()
  const f = format(false)
  const greenWidth = (TUNING_GREEN_CENTS / RANGE_CENTS) * 50

  let label = t.tuning.prompt
  let zone = 'idle'
  let left: number | null = null
  if (reading) {
    const cents = Math.round(reading.cents)
    const inTune = Math.abs(reading.cents) <= TUNING_GREEN_CENTS
    zone = inTune ? 'green' : 'tuning'
    // The label agrees with the needle: the whole green band reads "In tune".
    label = inTune ? t.needle.inTune : t.needle.cents(Math.abs(cents), cents > 0 ? 'sharp' : 'flat', f)
    left = 50 + (Math.max(-RANGE_CENTS, Math.min(RANGE_CENTS, reading.cents)) / RANGE_CENTS) * 50
  }

  return (
    <div className={`needle needle-${zone}`} role="status" aria-live="polite">
      <div className="needle-scale">
        <div className="needle-band needle-band-green" style={{ left: `${50 - greenWidth}%`, width: `${2 * greenWidth}%` }} />
        <div className="needle-center" />
        {left !== null && <div className="needle-pointer" style={{ left: `${left}%` }} />}
      </div>
      <div className="needle-labels">
        <span>{t.needle.flatLabel}</span>
        <span className="needle-value">{label}</span>
        <span>{t.needle.sharpLabel}</span>
      </div>
    </div>
  )
}
