import { expect, test } from '@playwright/test'

test('the About screen shows the build version, the license and where to contribute', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'About' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'About Violin Trainer' })).toBeVisible()
  // The build stamps today's UTC date (the e2e build runs just before the tests).
  await expect(page.getByText(/Version \d{4}\.\d{2}\.\d{2}/)).toBeVisible()
  await expect(page.getByRole('link', { name: /^[0-9a-f]{7}$/ })).toHaveAttribute(
    'href',
    /^https:\/\/github\.com\/Marquezino\/ViolinTrainer\/commit\/[0-9a-f]{7}$/,
  )
  await expect(page.getByText('Made by Franklin Marquezino')).toBeVisible()
  await expect(page.getByRole('link', { name: 'MIT License' })).toHaveAttribute(
    'href',
    'https://github.com/Marquezino/ViolinTrainer/blob/main/LICENSE',
  )
  await expect(page.getByRole('link', { name: 'GitHub project' })).toHaveAttribute(
    'href',
    'https://github.com/Marquezino/ViolinTrainer',
  )
  await expect(page.getByRole('heading', { name: 'Install it as an app' })).toBeVisible()

  await page.getByRole('combobox', { name: 'Language' }).selectOption('pt-BR')
  await expect(page.getByRole('heading', { level: 1, name: 'Sobre o Violin Trainer' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Instale como aplicativo' })).toBeVisible()
  await page.getByRole('button', { name: '← Voltar' }).click()
  await expect(page.getByRole('heading', { name: 'Quem vai praticar?' })).toBeVisible()
})
