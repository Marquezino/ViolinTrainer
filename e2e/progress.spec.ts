import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { addProfile, storedAttempts } from './helpers.ts'

/** Today's practice time on the path, as shown next to the goal ring ("0:07 of 10 min"). */
const todayTime = (page: Page) => page.locator('.goal-time')

async function playOpenStringsToTheEnd(page: Page) {
  await page.getByRole('button', { name: 'Open strings' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.locator('.stars')).toHaveAttribute('aria-label', '2 of 3 stars', { timeout: 30_000 })
}

async function expectOpenStringsDone(page: Page) {
  await expect(page.getByRole('button', { name: 'Open strings' })).toContainText('★★☆')
  await expect(page.getByRole('button', { name: 'A string: fingers 0 to 3' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'D major scale, one octave' })).toBeDisabled()
  await expect(todayTime(page)).not.toHaveText(/^0:00/)
}

test('first visit shows the empty picker and adding a player opens their path', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: "Who's practising?" })).toBeVisible()
  await page.getByRole('button', { name: 'Add the first player' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await page.getByRole('textbox', { name: 'New player name' }).fill('Player A')
  await page.getByRole('button', { name: 'Add player' }).click()
  await page.getByRole('button', { name: '← Players' }).click()
  await page.getByRole('button', { name: 'Player A' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Player A' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'First steps' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Open strings' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'A string: fingers 0 to 3' })).toBeDisabled()
  // Traditional tunes starts unlocked: Twinkle is open at once, the tune after it waits for its stars.
  const traditional = page.getByRole('region', { name: 'Traditional tunes' })
  await expect(traditional.getByRole('button').first()).toHaveAccessibleName(/^Twinkle, Twinkle, Little Star/)
  await expect(traditional.getByRole('button').first()).toBeEnabled()
  await expect(traditional.getByRole('button').nth(1)).toBeDisabled()
  await expect(todayTime(page)).toHaveText('0:00 of 10 min')
  expect(errors).toEqual([])
})

test('a finished run saves stars, unlocks the next exercise and survives a reload', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await addProfile(page, 'Player A')
  await playOpenStringsToTheEnd(page)
  await expect(page.getByText('New best: 2 stars!')).toBeVisible()
  await expect(page.getByText(/^Today: \d+:\d\d of 10 min$/)).toBeVisible()
  await page.getByRole('button', { name: 'Back to path' }).click()
  await expectOpenStringsDone(page)

  await page.reload()
  await page.getByRole('button', { name: 'Player A' }).click()
  await expectOpenStringsDone(page)
  expect(errors).toEqual([])
})

test('leaving mid-run still counts minutes', async ({ page }) => {
  await addProfile(page, 'Player A')
  await page.getByRole('button', { name: 'Open strings' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect.poll(() => page.locator('.score .vt-green').count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2)
  await page.getByRole('button', { name: '← Path' }).click()
  await expect(todayTime(page)).not.toHaveText(/^0:00/)
  // An unfinished run earns no stars and unlocks nothing.
  await expect(page.getByRole('button', { name: 'Open strings' })).toContainText('☆☆☆')
  await expect(page.getByRole('button', { name: 'A string: fingers 0 to 3' })).toBeDisabled()
  await expect
    .poll(async () => (await storedAttempts(page)).map((a) => ({ completed: a.completed, played: a.activeMs > 0 })))
    .toEqual([{ completed: false, played: true }])
})

test('the tablet going to sleep mid-run checkpoints the run while the page stays open', async ({ page }) => {
  await addProfile(page, 'Player A')
  await page.getByRole('button', { name: 'Open strings' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect.poll(() => page.locator('.score .vt-green').count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2)
  expect(await storedAttempts(page)).toEqual([])

  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect
    .poll(async () =>
      (await storedAttempts(page)).map((a) => ({ open: a.finishedAt === null, played: a.activeMs > 0 })),
    )
    .toEqual([{ open: true, played: true }])
  // Still on the practice screen: nothing was closed by leaving.
  await expect(page.getByRole('button', { name: '← Path' })).toBeVisible()
})

test('"Play again" saves the finished run and starts a new one', async ({ page }) => {
  await addProfile(page, 'Player A')
  await playOpenStringsToTheEnd(page)
  await page.getByRole('button', { name: 'Play again' }).click()
  await expect(page.getByText('Play the highlighted note')).toBeVisible({ timeout: 10_000 })
  await expect.poll(() => page.locator('.score .vt-green').count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2)
  await page.getByRole('button', { name: '← Path' }).click()
  await expect
    .poll(async () => (await storedAttempts(page)).map((a) => a.completed).sort())
    .toEqual([false, true])
  await expect(page.getByRole('button', { name: 'Open strings' })).toContainText('★★☆')
})

test('settings: goal and tolerances are saved per profile', async ({ page }) => {
  await addProfile(page, 'Player A')
  await page.getByRole('button', { name: '← Players' }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('textbox', { name: 'New player name' }).fill('Player B')
  await page.getByRole('button', { name: 'Add player' }).click()

  const a = page.getByRole('group', { name: 'Player A' })
  await a.getByRole('combobox', { name: 'Daily goal (minutes)' }).selectOption('15')
  await a.getByRole('spinbutton', { name: 'Green (cents)' }).fill('10')
  await a.getByRole('spinbutton', { name: 'Yellow (cents)' }).fill('5')
  await a.getByRole('button', { name: 'Save' }).click()
  await expect(a.getByRole('alert')).toHaveText('The yellow tolerance must not be smaller than the green tolerance.')
  await a.getByRole('spinbutton', { name: 'Yellow (cents)' }).fill('25')
  await a.getByRole('button', { name: 'Save' }).click()
  await expect(a.getByText('Saved.')).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: 'Settings' }).click()
  const a2 = page.getByRole('group', { name: 'Player A' })
  await expect(a2.getByRole('combobox', { name: 'Daily goal (minutes)' })).toHaveValue('15')
  await expect(a2.getByRole('spinbutton', { name: 'Green (cents)' })).toHaveValue('10')
  await expect(a2.getByRole('spinbutton', { name: 'Yellow (cents)' })).toHaveValue('25')
  const b = page.getByRole('group', { name: 'Player B' })
  await expect(b.getByRole('combobox', { name: 'Daily goal (minutes)' })).toHaveValue('10')
  await expect(b.getByRole('spinbutton', { name: 'Green (cents)' })).toHaveValue('20')
  await expect(b.getByRole('spinbutton', { name: 'Yellow (cents)' })).toHaveValue('35')

  await page.getByRole('button', { name: '← Players' }).click()
  await page.getByRole('button', { name: 'Player A' }).click()
  await expect(todayTime(page)).toHaveText('0:00 of 15 min')
})

test('backup export downloads a file, and importing it back restores the data', async ({ page }) => {
  await addProfile(page, 'Player A')
  await page.getByRole('button', { name: '← Players' }).click()
  await page.getByRole('button', { name: 'Settings' }).click()

  const exported = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export backup' }).click()
  const download = await exported
  expect(download.suggestedFilename()).toMatch(/^violin-trainer-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const file = await download.path()
  expect(JSON.parse(readFileSync(file, 'utf8')).format).toBe('violin-trainer-backup')

  // A file that is not a backup is refused, and nothing changes.
  const input = page.getByLabel('Import backup')
  await input.setInputFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') })
  await expect(page.getByText('This file is not a Violin Trainer backup.')).toBeVisible()

  const a = page.getByRole('group', { name: 'Player A' })
  await a.getByRole('button', { name: 'Delete player' }).click()
  await a.getByRole('button', { name: 'Yes, delete' }).click()
  await expect(a).toHaveCount(0)

  await input.setInputFiles(file)
  await expect(page.getByText('This backup has 1 player and 0 runs.', { exact: false })).toBeVisible()
  const safetyCopy = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Replace my data' }).click()
  await safetyCopy
  await expect(page.getByText('Backup restored.')).toBeVisible()
  await page.getByRole('button', { name: '← Players' }).click()
  await expect(page.getByRole('button', { name: 'Player A' })).toBeVisible()
})

test('after importing a backup over the same player, settings show and keep the restored values', async ({ page }) => {
  await addProfile(page, 'Player A')
  await page.getByRole('button', { name: '← Players' }).click()
  await page.getByRole('button', { name: 'Settings' }).click()

  const exported = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export backup' }).click()
  const file = await (await exported).path()

  const a = page.getByRole('group', { name: 'Player A' })
  await a.getByRole('textbox', { name: 'Name' }).fill('Player Z')
  await a.getByRole('combobox', { name: 'Daily goal (minutes)' }).selectOption('30')
  await a.getByRole('button', { name: 'Save' }).click()
  // The legend follows the saved name.
  await expect(page.getByRole('group', { name: 'Player Z' }).getByText('Saved.')).toBeVisible()

  await page.getByLabel('Import backup').setInputFiles(file)
  const safetyCopy = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Replace my data' }).click()
  await safetyCopy
  await expect(page.getByText('Backup restored.')).toBeVisible()

  const restored = page.getByRole('group', { name: 'Player A' })
  await expect(restored.getByRole('textbox', { name: 'Name' })).toHaveValue('Player A')
  await expect(restored.getByRole('combobox', { name: 'Daily goal (minutes)' })).toHaveValue('10')
  await restored.getByRole('button', { name: 'Save' }).click()
  await expect(restored.getByText('Saved.')).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: 'Settings' }).click()
  const reloaded = page.getByRole('group', { name: 'Player A' })
  await expect(reloaded.getByRole('textbox', { name: 'Name' })).toHaveValue('Player A')
  await expect(reloaded.getByRole('combobox', { name: 'Daily goal (minutes)' })).toHaveValue('10')
})

test('leaderboard lists every player with goal-day dots and no stars', async ({ page }) => {
  await addProfile(page, 'Player A')
  await playOpenStringsToTheEnd(page)
  await page.getByRole('button', { name: 'Back to path' }).click()
  await page.getByRole('button', { name: '← Players' }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('textbox', { name: 'New player name' }).fill('Player B')
  await page.getByRole('button', { name: 'Add player' }).click()
  await page.getByRole('button', { name: '← Players' }).click()

  await page.getByRole('button', { name: '🏆 This week' }).click()
  await expect(page.getByRole('heading', { name: 'This week' })).toBeVisible()
  const rows = page.locator('.leaderboard-row')
  await expect(rows).toHaveCount(2)
  await expect(rows.filter({ hasText: 'Player A' })).toContainText('1 finished run')
  await expect(rows.filter({ hasText: 'Player B' })).toBeVisible()
  await expect(rows.first().locator('.week-dots')).toHaveText(/^[●○]{7}$/)
  await expect(page.locator('main')).not.toContainText('★')

  // Back returns to where it was opened from: here the picker, then the path.
  await page.getByRole('button', { name: '← Back' }).click()
  await page.getByRole('button', { name: 'Player A' }).click()
  await page.getByRole('button', { name: '🏆 This week' }).click()
  await page.getByRole('button', { name: '← Back' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Player A' })).toBeVisible()
})

test('tuning screen appears before practice and can be skipped for next time', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await addProfile(page, 'Player A', { skipTuning: false })

  await page.getByRole('button', { name: 'Open strings' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Tune your violin' })).toBeVisible()
  const strings = page.getByRole('list', { name: 'Open strings' }).getByRole('listitem')
  await expect(strings).toHaveText(['G3', 'D4', 'A4', 'E5'])
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible()

  // Tuning is offered again next time, until the player asks not to see it.
  await page.getByRole('button', { name: '← Path' }).click()
  await page.getByRole('button', { name: 'Open strings' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Tune your violin' })).toBeVisible()
  await page.getByRole('checkbox', { name: "Don't show before practice" }).check()
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: 'Player A' }).click()
  await page.getByRole('button', { name: 'Open strings' }).click()
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Tune your violin' })).toHaveCount(0)
  // Tuning is a helper only: nothing was saved as a run.
  expect(await storedAttempts(page)).toEqual([])
  expect(errors).toEqual([])
})

test('tuned strings keep their check mark, and a complete tuning skips the screen for a while', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await addProfile(page, 'Player A', { skipTuning: false })

  await page.getByRole('button', { name: 'Open strings' }).click()
  await page.getByRole('button', { name: 'Start listening' }).click()
  // The fake microphone plays G, D, A and E in tune: each one is marked and stays marked.
  await expect(page.getByRole('status').filter({ hasText: 'All strings in tune!' })).toBeVisible({ timeout: 30_000 })
  const strings = page.getByRole('list', { name: 'Open strings' }).getByRole('listitem')
  for (const string of await strings.all()) {
    await expect(string.getByRole('img', { name: 'In tune' })).toBeVisible()
  }
  await page.getByRole('button', { name: 'Continue to the exercise' }).click()
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible()

  // Within 6 hours of a complete tuning, the next exercise starts without the tuning screen.
  await page.getByRole('button', { name: '← Path' }).click()
  await page.getByRole('button', { name: 'Open strings' }).click()
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Tune your violin' })).toHaveCount(0)

  // The tuner can still be opened from the path, and returns there.
  await page.getByRole('button', { name: '← Path' }).click()
  await page.getByRole('button', { name: '🎻 Tune' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Tune your violin' })).toBeVisible()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Player A' })).toBeVisible()
  expect(errors).toEqual([])
})

test('the manifest is served and linked', async ({ page, request }) => {
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(href).toBeTruthy()
  const response = await request.get(new URL(href!, page.url()).toString())
  expect(response.status()).toBe(200)
  expect((await response.json()).display).toBe('standalone')
})

test('backup reminder appears after a run with no backup, and dismissing hides it', async ({ page }) => {
  await addProfile(page, 'Player A')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Player A' })).toBeVisible()
  await expect(page.getByText(/Last backup/)).toHaveCount(0)

  await page.getByRole('button', { name: 'Player A' }).click()
  await playOpenStringsToTheEnd(page)
  await page.reload()

  const reminder = page.getByRole('region', { name: 'Backup reminder' })
  await expect(reminder).toContainText('Last backup: never')
  await expect(reminder.getByRole('button', { name: 'Export backup' })).toBeVisible()
  // The reminder sits above the cards and never covers them.
  const box = await reminder.boundingBox()
  const card = await page.getByRole('button', { name: 'Player A' }).boundingBox()
  expect(box!.y + box!.height).toBeLessThanOrEqual(card!.y)

  await reminder.getByRole('button', { name: 'Not now' }).click()
  await expect(reminder).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Player A' })).toBeVisible()
  await expect(page.getByText(/Last backup/)).toHaveCount(0)
})
