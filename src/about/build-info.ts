/** What the About screen shows about this build. Stamped by `vite.config.ts` at build time. */
export interface BuildInfo {
  /** The UTC build date as YYYY.MM.DD: every deploy gets a newer one, nothing to bump by hand. */
  version: string
  /** Short commit the build was made from, or null when git was not available. */
  commit: string | null
}

export const REPO_URL = 'https://github.com/Marquezino/ViolinTrainer'
export const LICENSE_URL = `${REPO_URL}/blob/main/LICENSE`
export const ISSUES_URL = `${REPO_URL}/issues`

export function buildInfo(now: Date, sha: string | undefined): BuildInfo {
  const pad = (n: number) => String(n).padStart(2, '0')
  const version = `${now.getUTCFullYear()}.${pad(now.getUTCMonth() + 1)}.${pad(now.getUTCDate())}`
  const trimmed = sha?.trim()
  return { version, commit: trimmed ? trimmed.slice(0, 7) : null }
}

export function commitUrl(commit: string): string {
  return `${REPO_URL}/commit/${commit}`
}
