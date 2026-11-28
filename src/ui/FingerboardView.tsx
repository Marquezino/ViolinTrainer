import { useI18n } from '../i18n/I18nProvider'
import { semitonesAboveString, stringName, type Fingering, type ViolinString } from '../music/fingering'

const STRINGS: ViolinString[] = ['G', 'D', 'A', 'E']
/** Thicker strings are lower. */
const STRING_WIDTH: Record<ViolinString, number> = { G: 2.6, D: 2.1, A: 1.7, E: 1.3 }
const WIDTH = 132
const NUT_Y = 34
const SEMITONE_PX = 28
const HEIGHT = NUT_Y + 8 * SEMITONE_PX
/** Usual beginner tape places, in semitones above the open string: 1, high 2, 3. */
const TAPES = [2, 4, 5]

const stringX = (i: number) => 24 + i * 28
const semitoneY = (s: number) => NUT_Y + s * SEMITONE_PX

/**
 * The fingerboard as the player sees it (scroll at the top, G on the left), showing where to play
 * the current note: its string highlighted and a numbered dot where the finger goes. `midi` and
 * `fingering` are null when there is no current note (shows the bare fingerboard).
 */
export function FingerboardView(props: { midi: number | null; fingering: Fingering | null; visible: boolean }) {
  const { t } = useI18n()
  const { midi, fingering, visible } = props
  const spot = visible && midi !== null && fingering !== null ? fingering : null
  const semitone = spot && midi !== null ? semitonesAboveString(midi, spot) : 0
  const name = (s: ViolinString) => stringName(s, t.noteNames)
  // The dot sits on the finger's place (on the tape for 1, high 2 and 3); an open string, at the nut.
  const dotX = spot ? stringX(STRINGS.indexOf(spot.string)) : 0
  const dotY = semitone === 0 ? NUT_Y - 1 : semitoneY(semitone)

  let caption = ''
  if (visible && midi !== null) {
    if (!fingering) caption = t.fingerboard.outsideFirstPosition
    else if (fingering.finger === 0) caption = t.fingerboard.openString(name(fingering.string))
    else caption = t.fingerboard.caption(name(fingering.string), fingering.finger, fingering.mark)
  }

  return (
    <figure className="fingerboard">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={caption || undefined}
        aria-hidden={caption ? undefined : true}
      >
        <rect className="fb-board" x={10} y={NUT_Y} width={WIDTH - 20} height={HEIGHT - NUT_Y} rx={6} />
        {TAPES.map((s) => (
          <line key={s} className="fb-tape" x1={12} x2={WIDTH - 12} y1={semitoneY(s)} y2={semitoneY(s)} />
        ))}
        <rect className="fb-nut" x={8} y={NUT_Y - 4} width={WIDTH - 16} height={6} rx={2} />
        {STRINGS.map((s, i) => (
          <g key={s} className={spot?.string === s ? 'fb-string fb-active' : 'fb-string'}>
            <text x={stringX(i)} y={18} textAnchor="middle">
              {name(s)}
            </text>
            <line
              x1={stringX(i)}
              x2={stringX(i)}
              y1={NUT_Y - 4}
              y2={HEIGHT}
              strokeWidth={spot?.string === s ? STRING_WIDTH[s] + 2 : STRING_WIDTH[s]}
            />
          </g>
        ))}
        {spot && (
          <g className={semitone === 0 ? 'fb-dot fb-open' : 'fb-dot'}>
            <circle cx={dotX} cy={dotY} r={11} />
            <text x={dotX} y={dotY + 5} textAnchor="middle">
              {spot.finger}
            </text>
          </g>
        )}
      </svg>
      <figcaption>{caption}</figcaption>
    </figure>
  )
}
