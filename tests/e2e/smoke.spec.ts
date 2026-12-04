import { expect, test } from '@playwright/test'

test.skip(!process.env.E2E_BASE_URL, 'E2E_BASE_URL is not set')

test('anonymous visitors are sent to /login with a next parameter', async ({ page }) => {
  await page.goto('/stats')
  await expect(page).toHaveURL(/\/login\?next=%2Fstats$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('login shows the email form and no Google button while the flag is off (S6)', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByLabel(/correo|email/i).first()).toBeVisible()
  await expect(page.getByRole('button', { name: /google/i })).toHaveCount(0)
})
