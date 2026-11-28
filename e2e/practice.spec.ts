import { expect, test } from '@playwright/test'
import { addProfile } from './helpers.ts'

test('open strings through the fake microphone: colors, red marker, yellow, stars', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await addProfile(page, 'Player A')
  await page.getByRole('button', { name: 'Open strings' }).click()
  await expect(page.locator('.score svg')).toBeVisible()
  await expect(page.locator('.vt-hint').first()).toHaveText('G') // the preview already shows the first hint
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByText('Stay quiet')).toBeVisible()
  await expect(page.getByText('Play the highlighted note')).toBeVisible({ timeout: 10_000 })
  await expect(page.locator('.vt-next')).toHaveCount(1) // the bar before the next note to play
  await expect(page.locator('.stars')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('.vt-next')).toHaveCount(0)

  const notes = page.locator('.score .abcjs-note')
  await expect(notes).toHaveCount(8)
  const classes = await notes.evaluateAll((els) => els.map((e) => e.getAttribute('class') ?? ''))
  const color = (c: string) => (c.includes('vt-green') ? 'green' : c.includes('vt-yellow') ? 'yellow' : 'none')
  // One color per note: the note that needed a second try is red, not green with a ring.
  expect(classes.map(color)).toEqual(['green', 'green', 'green', 'green', 'green', 'none', 'green', 'yellow'])
  expect(classes.map((c) => c.includes('vt-missed'))).toEqual([false, false, false, false, false, true, false, false])
  // points: 6 greens * 2 + green-after-red 1 + yellow 1 = 14 of 16 = 87.5% -> 2 stars
  await expect(page.locator('.stars')).toHaveAttribute('aria-label', '2 of 3 stars')
  expect(errors).toEqual([])
})

test('warns when the browser keeps its audio processing on', async ({ page }) => {
  await page.addInitScript(() => {
    const getSettings = MediaStreamTrack.prototype.getSettings
    MediaStreamTrack.prototype.getSettings = function () {
      return { ...getSettings.call(this), autoGainControl: true }
    }
  })
  await addProfile(page, 'Player A')
  await page.getByRole('button', { name: 'Open strings' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByText('Play the highlighted note')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByText('automatic volume')).toBeVisible()
})

/** Records every microphone track and AudioContext the page creates, so tests can check they are released. */
async function trackAudioResources(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __tracks: MediaStreamTrack[]; __contexts: AudioContext[] }
    w.__tracks = []
    w.__contexts = []
    const getUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = await getUserMedia(constraints)
      w.__tracks.push(...stream.getTracks())
      return stream
    }
    const Original = window.AudioContext
    window.AudioContext = class extends Original {
      constructor(options?: AudioContextOptions) {
        super(options)
        w.__contexts.push(this)
      }
    }
  })
}

test('leaving mid-exercise releases the microphone, and the next exercise can start', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await trackAudioResources(page)
  await addProfile(page, 'Player A')
  await page.getByRole('button', { name: 'Open strings' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByText('Stay quiet')).toBeVisible()
  await page.getByRole('button', { name: '← Path' }).click()

  const released = () =>
    page.evaluate(() => {
      const w = window as unknown as { __tracks: MediaStreamTrack[]; __contexts: AudioContext[] }
      return {
        tracks: w.__tracks.map((t) => t.readyState),
        contexts: w.__contexts.map((c) => c.state),
      }
    })
  await expect.poll(released).toEqual({ tracks: ['ended'], contexts: ['closed'] })

  // Nothing was played, so the next exercise is still locked: start the same one again.
  await page.getByRole('button', { name: 'Open strings' }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByText('Play the highlighted note')).toBeVisible({ timeout: 10_000 })
  expect(errors).toEqual([])
})

test('hints: note name above the notes and violin drawing, each can be turned off per player', async ({ page }) => {
  await addProfile(page, 'Player A')
  await page.getByRole('button', { name: 'Open strings' }).click()
  await expect(page.locator('.vt-hint').first()).toHaveText('G')
  await expect(page.getByRole('img', { name: 'G string, open' })).toBeVisible()
  await expect(page.locator('.fingerboard figcaption')).toHaveText('G string, open')

  await page.getByRole('button', { name: '← Path' }).click()
  await page.getByRole('button', { name: '← Players' }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  const form = page.getByRole('group', { name: 'Player A' })
  await form.getByRole('combobox', { name: 'Note name above the notes' }).selectOption('off')
  await form.getByRole('combobox', { name: 'Violin drawing with string and finger' }).selectOption('off')
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(form.getByText('Saved.')).toBeVisible()

  await page.getByRole('button', { name: '← Players' }).click()
  await page.getByRole('button', { name: 'Player A' }).click()
  await page.getByRole('button', { name: 'Open strings' }).click()
  await expect(page.locator('.score svg')).toBeVisible()
  await expect(page.locator('.vt-hint')).toHaveCount(0)
  await expect(page.locator('.fingerboard')).toHaveCount(0)
})
