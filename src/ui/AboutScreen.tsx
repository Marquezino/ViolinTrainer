import { commitUrl, LICENSE_URL, REPO_URL } from '../about/build-info'
import { useI18n } from '../i18n/I18nProvider'
import { LanguageMenu } from './LanguageMenu'

/** Who made the app, its license, where to contribute, how to install it, and which build this is. */
export function AboutScreen({ onBack }: { onBack: () => void }) {
  const { t } = useI18n()
  const a = t.about
  const { version, commit } = __BUILD_INFO__
  return (
    <main className="about">
      <header className="screen-header">
        <button type="button" onClick={onBack}>
          {a.back}
        </button>
        <h1>{a.heading}</h1>
        <LanguageMenu />
      </header>
      <section className="panel">
        <p className="about-version">
          {a.version} {version}
          {commit && (
            <>
              {' ('}
              <a href={commitUrl(commit)} target="_blank" rel="noreferrer">
                {commit}
              </a>
              {')'}
            </>
          )}
        </p>
        <p>{a.madeBy}</p>
        <p>
          {a.license.before}
          <a href={LICENSE_URL} target="_blank" rel="noreferrer">
            {a.license.link}
          </a>
          {a.license.after}
        </p>
        <p>
          {a.contribute.before}
          <a href={REPO_URL} target="_blank" rel="noreferrer">
            {a.contribute.link}
          </a>
          {a.contribute.after}
        </p>
        <p>{a.privacy}</p>
      </section>
      <section className="panel">
        <h2>{a.installHeading}</h2>
        <p>{a.installIntro}</p>
        <ul className="about-install">
          {a.install.map(({ where, how }) => (
            <li key={where}>
              <strong>{where}:</strong> {how}
            </li>
          ))}
        </ul>
        <p>{a.appleData}</p>
      </section>
    </main>
  )
}
