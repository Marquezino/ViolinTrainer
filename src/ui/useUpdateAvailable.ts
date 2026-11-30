import { useEffect, useState } from 'react'
import { checkForUpdate, UPDATE_CHECK_MS } from '../about/update-check'

/**
 * Whether a newer build than this one is deployed. Checks at start, whenever the app becomes
 * visible again (an installed app or a tab left open for days) and every 2 hours while visible;
 * stops once one is found. Never reloads by itself. Off in the dev server, which has no version.json.
 */
export function useUpdateAvailable(): boolean {
  const [available, setAvailable] = useState(false)

  useEffect(() => {
    if (import.meta.env.DEV || available) return
    let cancelled = false
    const check = () => {
      if (document.visibilityState !== 'visible') return
      void checkForUpdate(__BUILD_INFO__, import.meta.env.BASE_URL).then((found) => {
        if (found && !cancelled) setAvailable(true)
      })
    }
    check()
    const timer = window.setInterval(check, UPDATE_CHECK_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [available])

  return available
}
