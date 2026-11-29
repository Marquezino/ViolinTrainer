import type { BuildInfo } from './about/build-info'

declare global {
  /** Replaced at build time by `vite.config.ts`. */
  const __BUILD_INFO__: BuildInfo
}
