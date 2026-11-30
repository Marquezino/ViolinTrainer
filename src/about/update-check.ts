import type { BuildInfo } from './build-info'

/** How often an app left open and visible asks again; starting it and coming back to it also check. */
export const UPDATE_CHECK_MS = 2 * 60 * 60 * 1000

/** `version.json` is written next to index.html by the build (vite.config.ts), with the same data as __BUILD_INFO__. */
export function versionUrl(baseUrl: string): string {
  return `${baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`}version.json`
}

function isBuildInfo(value: unknown): value is BuildInfo {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return typeof v.version === 'string' && (typeof v.commit === 'string' || v.commit === null)
}

/**
 * Whether the deployed build differs from the running one. The commit decides when both have one
 * (a rebuild of the same commit is not new); otherwise the build date. Anything else is ignored.
 */
export function isDifferentBuild(running: BuildInfo, deployed: unknown): boolean {
  if (!isBuildInfo(deployed)) return false
  if (running.commit !== null && deployed.commit !== null) return running.commit !== deployed.commit
  return running.version !== deployed.version
}

/** Asks the server for the deployed build. Offline, an error page or broken JSON count as "no update". */
export async function checkForUpdate(
  running: BuildInfo,
  baseUrl: string,
  fetcher: (url: string, init?: RequestInit) => Promise<Response> = (url, init) => fetch(url, init),
): Promise<boolean> {
  try {
    const response = await fetcher(versionUrl(baseUrl), { cache: 'no-store' })
    if (!response.ok) return false
    return isDifferentBuild(running, await response.json())
  } catch {
    return false
  }
}
