import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useI18n } from './i18n/I18nProvider'
import { DEFAULT_A4_HZ, DEFAULT_TOLERANCES } from './music/pitch'
import { tuningDue } from './practice/tuning'
import { DEFAULT_HINT_DELAY_MS, type SessionConfig } from './practice/wait-session'
import { hintCounts, hintModes, initialHintFor } from './progress/hints'
import { parseExercise } from './score/abc'
import type { HintState } from './store/records'
import { useDb, useStorageAvailable } from './ui/DbProvider'
import { AboutScreen } from './ui/AboutScreen'
import { LeaderboardScreen } from './ui/LeaderboardScreen'
import { exerciseTitle, PathScreen } from './ui/PathScreen'
import { PracticeScreen } from './ui/PracticeScreen'
import { ProfilePicker } from './ui/ProfilePicker'
import { SettingsScreen } from './ui/SettingsScreen'
import { TryAbcScreen } from './ui/TryAbcScreen'
import { TuningScreen } from './ui/TuningScreen'
import { useUpdateAvailable } from './ui/useUpdateAvailable'

type Screen =
  | { name: 'picker' }
  | { name: 'path'; profileId: string }
  /** Without `exerciseId` the tuner was opened from the path and returns there. */
  | { name: 'tuning'; profileId: string; exerciseId?: string }
  | { name: 'practice'; profileId: string; exerciseId: string }
  | { name: 'leaderboard'; from: Screen }
  | { name: 'settings' }
  | { name: 'tryAbc' }
  | { name: 'about' }

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'picker' })
  const { t } = useI18n()
  const storageAvailable = useStorageAvailable()
  const updateAvailable = useUpdateAvailable()
  // Never offered while the microphone is in use: a reload there would cut a run short.
  const listening = screen.name === 'practice' || screen.name === 'tuning' || screen.name === 'tryAbc'

  return (
    <>
      {!storageAvailable && (
        <p className="storage-banner" role="alert">
          {t.storage.notSaved}
        </p>
      )}
      {updateAvailable && !listening && (
        <div className="update-banner" role="status">
          <span>{t.update.available}</span>
          <button type="button" onClick={() => window.location.reload()}>
            {t.update.reload}
          </button>
        </div>
      )}
      <CurrentScreen screen={screen} go={setScreen} />
    </>
  )
}

function CurrentScreen({ screen, go }: { screen: Screen; go: (s: Screen) => void }) {
  const { setLocale } = useI18n()
  switch (screen.name) {
    case 'path':
      return (
        <PathRoute
          profileId={screen.profileId}
          onBack={() => go({ name: 'picker' })}
          onLeaderboard={() => go({ name: 'leaderboard', from: screen })}
          onPlay={(exerciseId, showTuning) =>
            go({ name: showTuning ? 'tuning' : 'practice', profileId: screen.profileId, exerciseId })
          }
          onTune={() => go({ name: 'tuning', profileId: screen.profileId })}
        />
      )
    case 'tuning': {
      const { profileId, exerciseId } = screen
      return (
        <TuningRoute
          profileId={profileId}
          beforeExercise={exerciseId !== undefined}
          onBack={() => go({ name: 'path', profileId })}
          onDone={() =>
            go(exerciseId === undefined ? { name: 'path', profileId } : { name: 'practice', profileId, exerciseId })
          }
        />
      )
    }
    case 'practice':
      return (
        <PracticeRoute
          profileId={screen.profileId}
          exerciseId={screen.exerciseId}
          onExit={() => go({ name: 'path', profileId: screen.profileId })}
        />
      )
    case 'settings':
      return <SettingsScreen onBack={() => go({ name: 'picker' })} onTryAbc={() => go({ name: 'tryAbc' })} />
    case 'tryAbc':
      return <TryAbcRoute onBack={() => go({ name: 'settings' })} />
    case 'leaderboard':
      return <LeaderboardScreen onBack={() => go(screen.from)} />
    case 'about':
      return <AboutScreen onBack={() => go({ name: 'picker' })} />
    case 'picker':
      return (
        <ProfilePicker
          onChoose={(profile) => {
            // The picker keeps showing the last player's language (§9).
            setLocale(profile.locale)
            go({ name: 'path', profileId: profile.id })
          }}
          onSettings={() => go({ name: 'settings' })}
          onAbout={() => go({ name: 'about' })}
          onLeaderboard={() => go({ name: 'leaderboard', from: screen })}
        />
      )
  }
}

/**
 * The path. Each play asks whether the tuning screen comes first: not when the player skips it,
 * nor within 6 hours of tuning all four strings (checked at the moment of the tap).
 */
function PathRoute(props: {
  profileId: string
  onBack: () => void
  onLeaderboard: () => void
  onTune: () => void
  onPlay: (exerciseId: string, showTuning: boolean) => void
}) {
  const { profileId, onPlay, ...rest } = props
  const db = useDb()
  const profile = useLiveQuery(() => db.profiles.get(profileId), [db, profileId])
  return (
    <PathScreen
      profileId={profileId}
      {...rest}
      onPlay={(exerciseId) => onPlay(exerciseId, profile ? tuningDue(profile, Date.now()) : true)}
    />
  )
}

/** The tuning helper with the profile's choice and the A4 setting. */
function TuningRoute(props: { profileId: string; beforeExercise: boolean; onBack: () => void; onDone: () => void }) {
  const { profileId, beforeExercise, onBack, onDone } = props
  const db = useDb()
  const data = useLiveQuery(async () => {
    const [profile, settings] = await Promise.all([db.profiles.get(profileId), db.settings.get('app')])
    return { profile, a4Hz: settings?.a4Hz ?? DEFAULT_A4_HZ }
  }, [db, profileId])
  if (!data?.profile) return null
  return (
    <TuningScreen
      profileId={profileId}
      a4Hz={data.a4Hz}
      skipTuning={data.profile.skipTuning}
      beforeExercise={beforeExercise}
      onBack={onBack}
      onDone={onDone}
    />
  )
}

function sessionConfig(
  tolerances: SessionConfig['tolerances'],
  a4Hz: number,
  hintStates: readonly HintState[] | null,
): SessionConfig {
  return {
    tolerances,
    a4Hz,
    hintDelayMs: DEFAULT_HINT_DELAY_MS,
    // Without a profile (Try ABC) every hint shows from the start.
    initialHint: hintStates ? initialHintFor(hintCounts(hintStates)) : () => true,
  }
}

/** Loads a stored exercise and the profile's settings, then practises it with saving on. */
function PracticeRoute(props: { profileId: string; exerciseId: string; onExit: () => void }) {
  const { profileId, exerciseId, onExit } = props
  const { t } = useI18n()
  const db = useDb()
  const data = useLiveQuery(async () => {
    const [profile, settings, record, hintStates] = await Promise.all([
      db.profiles.get(profileId),
      db.settings.get('app'),
      db.exercises.get(exerciseId),
      db.hintStates.where('profileId').equals(profileId).toArray(),
    ])
    return { profile, a4Hz: settings?.a4Hz ?? DEFAULT_A4_HZ, record, hintStates }
  }, [db, profileId, exerciseId])

  const abc = data?.record?.abc
  const parsed = useMemo(() => (abc === undefined ? null : parseExercise(abc)), [abc])
  const greenCents = data?.profile?.greenCents
  const yellowCents = data?.profile?.yellowCents
  const a4Hz = data?.a4Hz
  const hintStates = data?.hintStates
  const config = useMemo(
    () =>
      greenCents === undefined || yellowCents === undefined || a4Hz === undefined || hintStates === undefined
        ? null
        : sessionConfig({ greenCents, yellowCents }, a4Hz, hintStates),
    [greenCents, yellowCents, a4Hz, hintStates],
  )

  if (!data || !data.record || !parsed || !config) return null
  if (!parsed.ok) {
    return (
      <main className="practice">
        <header className="practice-header">
          <button type="button" onClick={onExit}>
            {t.practice.backToPath}
          </button>
        </header>
        <p className="panel panel-error">{t.path.brokenExercise}</p>
      </main>
    )
  }
  return (
    <PracticeScreen
      exercise={parsed.exercise}
      title={exerciseTitle(t, data.record)}
      config={config}
      hints={hintModes(data.profile ?? {})}
      progress={{ profileId, exerciseId }}
      onExit={onExit}
    />
  )
}

function TryAbcRoute({ onBack }: { onBack: () => void }) {
  const db = useDb()
  const a4Hz = useLiveQuery(async () => (await db.settings.get('app'))?.a4Hz ?? DEFAULT_A4_HZ, [db])
  const config = useMemo(() => sessionConfig(DEFAULT_TOLERANCES, a4Hz ?? DEFAULT_A4_HZ, null), [a4Hz])
  if (a4Hz === undefined) return null
  return <TryAbcScreen config={config} onBack={onBack} />
}
