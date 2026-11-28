import type { TimedFrame } from '../analysis/frame-analyzer'
import { NOISE_CHECK_MS, isTooNoisy, noiseFloorDb } from '../analysis/level'
import {
  DEFAULT_TRACKER_CONFIG,
  NoteTracker,
  isVoiced,
  type NoteEvent,
  type TrackerConfig,
} from '../analysis/note-tracker'
import { PitchSmoother } from '../analysis/pitch-smoother'
import { centsBetween, hzToMidiFloat, judge, midiToHz, type Judgement } from '../music/pitch'
import { ActiveTimer } from './active-time'
import { scoreRun, type RunResult } from './scoring'
import { onNote, onTick, startSession, type SessionConfig, type WaitSessionState } from './wait-session'

export type EnginePhase = 'measuringNoise' | 'tooNoisy' | 'practicing' | 'finished'

/** Why practice was blocked: a loud room, or someone playing during the room check. */
export type NoiseProblem = 'loud' | 'playing'

export interface NeedleReading {
  /** Deviation of the current sound from the current target. */
  cents: number
  /** Name of the note being played when it is more than 50 cents away from the target. */
  playedMidi: number | null
}

export interface Rejection {
  index: number
  kind: Judgement['kind']
  playedMidi: number
}

export interface EngineSnapshot {
  phase: EnginePhase
  /** Fraction of the microphone check done, 0..1. */
  noiseCheckProgress: number
  noiseFloorDb: number | null
  noiseProblem: NoiseProblem | null
  session: WaitSessionState
  needle: NeedleReading | null
  lastRejection: Rejection | null
  result: RunResult | null
  /** Time spent playing since practice began, leaving out long pauses. 0 during the room check. */
  activeMs: number
}

/** What the previous note event did, to tell a new note from an adjustment of the one still sounding. */
interface LastJudged {
  index: number
  accepted: boolean
}

/** Everything between analyzed microphone frames and what the practice screen shows. No audio, no DOM. */
export class PracticeEngine {
  private readonly sessionConfig: SessionConfig
  private readonly smoother = new PitchSmoother(100)
  private readonly levels: number[] = []
  /**
   * Listens for playing during the room check: someone is playing when it confirms a note, however
   * soft. Talking glides in pitch and gives no note, so it does not block practice.
   */
  private readonly checkTracker = new NoteTracker({
    ...DEFAULT_TRACKER_CONFIG,
    noiseFloorDb: -Infinity,
    minLevelDb: -Infinity,
  })
  private heardNote = false
  private firstFrameMs: number | null = null
  private tracker: NoteTracker | null = null
  private trackerConfig: TrackerConfig | null = null
  private lastJudged: LastJudged | null = null
  /** The equal-tempered note last accepted, until the next re-attack. */
  private acceptedMidi: number | null = null
  private timer: ActiveTimer | null = null
  private current: EngineSnapshot

  constructor(session: WaitSessionState) {
    this.sessionConfig = session.config
    this.current = {
      phase: 'measuringNoise',
      noiseCheckProgress: 0,
      noiseFloorDb: null,
      noiseProblem: null,
      session,
      needle: null,
      lastRejection: null,
      result: null,
      activeMs: 0,
    }
  }

  snapshot(): EngineSnapshot {
    return this.current
  }

  handleFrame(frame: TimedFrame): void {
    const phase = this.current.phase
    if (phase === 'measuringNoise') this.measureNoise(frame)
    else if (phase === 'practicing') this.practice(frame)
  }

  private measureNoise(frame: TimedFrame): void {
    this.firstFrameMs ??= frame.timeMs
    this.levels.push(frame.rmsDb)
    if (this.checkTracker.push(frame, frame.timeMs)) this.heardNote = true
    const elapsed = frame.timeMs - this.firstFrameMs
    if (elapsed < NOISE_CHECK_MS) {
      this.current = { ...this.current, noiseCheckProgress: elapsed / NOISE_CHECK_MS }
      return
    }
    const floor = noiseFloorDb(this.levels)
    const playing = this.heardNote
    if (playing || isTooNoisy(floor)) {
      const noiseProblem: NoiseProblem = playing ? 'playing' : 'loud'
      this.current = { ...this.current, phase: 'tooNoisy', noiseCheckProgress: 1, noiseFloorDb: floor, noiseProblem }
      return
    }
    this.trackerConfig = { ...DEFAULT_TRACKER_CONFIG, noiseFloorDb: floor }
    this.tracker = new NoteTracker(this.trackerConfig)
    this.timer = new ActiveTimer(frame.timeMs)
    const session = startSession(this.current.session.exercise, this.sessionConfig, frame.timeMs)
    this.current = { ...this.current, phase: 'practicing', noiseCheckProgress: 1, noiseFloorDb: floor, session }
  }

  private practice(frame: TimedFrame): void {
    const tracker = this.tracker as NoteTracker
    const trackerConfig = this.trackerConfig as TrackerConfig
    const timer = this.timer as ActiveTimer
    let { session, lastRejection } = this.current

    const note = tracker.push(frame, frame.timeMs)
    if (note) timer.noteAt(frame.timeMs)
    if (note?.reattacked) this.acceptedMidi = null
    if (note && !this.isAdjustmentOfAcceptedNote(note)) {
      const index = session.cursor
      const step = onNote(session, note)
      const rejected = step.events.find((e) => e.type === 'rejected')
      // Correcting the pitch within one bow stroke is the same attempt, not another red one.
      const sameAttempt = rejected && !note.reattacked && this.lastJudged?.index === index && !this.lastJudged.accepted
      if (!sameAttempt) session = step.state
      for (const e of step.events) {
        if (e.type === 'rejected') {
          lastRejection = {
            index: e.index,
            kind: e.judgement.kind,
            playedMidi: e.judgement.playedMidi,
          }
          this.lastJudged = { index, accepted: false }
        } else if (e.type === 'accepted') {
          lastRejection = null
          this.lastJudged = { index, accepted: true }
          this.acceptedMidi = e.judgement.playedMidi
        }
      }
      if (rejected) {
        const targetMidi = session.exercise.targets[index].midi
        const { tolerances, a4Hz } = this.sessionConfig
        const kind = (hz: number) => judge(hz, targetMidi, tolerances, a4Hz).kind
        tracker.setRejudging(true, (fromHz, toHz) => kind(fromHz) !== kind(toHz))
      } else {
        tracker.setRejudging(false)
      }
    }
    session = onTick(session, frame.timeMs).state

    const smoothed = this.smoother.push(isVoiced(frame, trackerConfig) ? frame.hz : null, frame.timeMs)
    const needle = session.finished ? null : this.needleFor(session, smoothed)

    if (session.finished) {
      this.current = {
        ...this.current,
        phase: 'finished',
        session,
        needle: null,
        lastRejection,
        result: scoreRun(session.targets, true),
        activeMs: timer.activeMs,
      }
      return
    }
    this.current = { ...this.current, session, needle, lastRejection, activeMs: timer.activeMs }
  }

  /**
   * After a note is accepted, coming back to it without a re-attack is an adjustment of that note,
   * even after a detour to another pitch: it neither credits a repeated target nor counts as a wrong attempt.
   */
  private isAdjustmentOfAcceptedNote(note: NoteEvent): boolean {
    if (note.reattacked || this.acceptedMidi === null) return false
    return Math.round(hzToMidiFloat(note.hz, this.sessionConfig.a4Hz)) === this.acceptedMidi
  }

  private needleFor(session: WaitSessionState, hz: number | null): NeedleReading | null {
    if (hz === null) return null
    const target = session.exercise.targets[session.cursor]
    const cents = centsBetween(hz, midiToHz(target.midi, this.sessionConfig.a4Hz))
    const playedMidi = Math.abs(cents) > 50 ? Math.round(hzToMidiFloat(hz, this.sessionConfig.a4Hz)) : null
    return { cents, playedMidi }
  }
}
