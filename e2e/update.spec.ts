import { expect, test } from '@playwright/test'
import { addProfile } from './helpers.ts'

test('the build publishes version.json with the same build as the app', async ({ page, request }) => {
  const deployed = await (await request.get('/version.json')).json()
  expect(deployed).toEqual({ version: expect.stringMatching(/^\d{4}\.\d{2}\.\d{2}$/), commit: expect.any(String) })
  await page.goto('/')
  await page.getByRole('button', { name: 'About' }).click()
  await expect(page.getByRole('link', { name: deployed.commit })).toBeVisible()
  // Same build: no banner.
  await expect(page.getByText('A new version of the app is available.')).toHaveCount(0)
})

test('a newer deploy shows a Reload button, but never on the practice screen', async ({ page }) => {
  let newer = false
  await page.route('**/version.json', async (route) => {
    if (!newer) return route.continue()
    await route.fulfill({ json: { version: '2099.01.01', commit: 'fffffff' } })
  })
  await addProfile(page, 'Player A')
  await page.getByRole('button', { name: 'Open strings' }).click()
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible()

  // The app checks again when it becomes visible (e.g. a tablet tab reopened days later).
  newer = true
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.waitForTimeout(500)
  await expect(page.getByText('A new version of the app is available.')).toHaveCount(0)

  await page.getByRole('button', { name: '← Path' }).click()
  const banner = page.getByRole('status').filter({ hasText: 'A new version of the app is available.' })
  await expect(banner).toBeVisible()
  newer = false
  await banner.getByRole('button', { name: 'Reload' }).click()
  await expect(page.getByRole('heading', { name: "Who's practising?" })).toBeVisible()
  await expect(banner).toHaveCount(0)
})
