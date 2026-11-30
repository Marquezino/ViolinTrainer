import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { buildInfo } from './src/about/build-info.ts'

/** The commit being built: CI gives it, a local build asks git, and without git there is none. */
function currentSha(): string | undefined {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA
  try {
    return execSync('git rev-parse HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  } catch {
    return undefined
  }
}

const BUILD_INFO = buildInfo(new Date(), currentSha())

/** Writes version.json next to index.html, so an open app can tell a newer deploy (src/about/update-check.ts). */
function versionFile(): Plugin {
  return {
    name: 'version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify(BUILD_INFO)}\n` })
    },
  }
}

export default defineConfig({
  // GitHub Pages serves the app from /ViolinTrainer/; the deploy job sets BASE_PATH for that.
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), versionFile()],
  // Every build is stamped with its date and commit, shown on the About screen.
  // version.json carries the same data.
  define: { __BUILD_INFO__: JSON.stringify(BUILD_INFO) },
  test: {
    include: ['src/**/*.test.ts'],
    // A zone with daylight saving, so day arithmetic is tested across DST changes.
    env: { TZ: 'America/New_York' },
  },
})
