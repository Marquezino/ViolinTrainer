// Turns Vitest's coverage summary into a shields.io endpoint badge for the logic folders.
// Run after `npm run coverage`: node scripts/coverage-badge.ts <summary.json> <badge.json>
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export interface EndpointBadge {
  schemaVersion: 1
  label: string
  message: string
  color: string
}

const COLORS: [number, string][] = [
  [90, 'brightgreen'],
  [80, 'green'],
  [70, 'yellowgreen'],
  [60, 'yellow'],
  [40, 'orange'],
]

interface LineCount {
  lines: { covered: number; total: number }
}

/**
 * Folders (under src/) left out of the badge: the screens and the browser audio glue are tested
 * by the Playwright end-to-end tests, which unit coverage does not see. Files directly in src/
 * (App.tsx, main.tsx) are left out for the same reason. The HTML report still shows them all.
 */
const NOT_LOGIC = ['ui', 'audio']

/** Line coverage of the logic folders, from Vitest's json-summary (keys are absolute file paths). */
export function logicLinesPct(summary: Record<string, LineCount>): number {
  let covered = 0
  let total = 0
  for (const [path, count] of Object.entries(summary)) {
    const inSrc = /\/src\/(.+)$/.exec(path.replaceAll('\\', '/'))?.[1]
    if (!inSrc || !inSrc.includes('/')) continue
    if (NOT_LOGIC.includes(inSrc.split('/')[0])) continue
    covered += count.lines.covered
    total += count.lines.total
  }
  return total === 0 ? 100 : (100 * covered) / total
}

/** The badge for a line-coverage percentage. Rounded down, so it never shows 100% with a line untested. */
export function coverageBadge(linesPct: number): EndpointBadge {
  const color = COLORS.find(([min]) => linesPct >= min)?.[1] ?? 'red'
  return { schemaVersion: 1, label: 'logic coverage', message: `${Math.floor(linesPct)}%`, color }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [summaryPath, badgePath] = process.argv.slice(2)
  if (!summaryPath || !badgePath) throw new Error('usage: node scripts/coverage-badge.ts <summary.json> <badge.json>')
  const summary = JSON.parse(readFileSync(summaryPath, 'utf8')) as Record<string, LineCount>
  const badge = coverageBadge(logicLinesPct(summary))
  writeFileSync(badgePath, `${JSON.stringify(badge)}\n`)
  console.log(`coverage badge: ${badge.message}`)
}
