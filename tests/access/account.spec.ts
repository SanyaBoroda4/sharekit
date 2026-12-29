import { expect, test } from '@playwright/test'

test('browsing the public site gives no access to a private account', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('searchbox')).toBeVisible()
  const attempts: Record<string, string>[] = [{}, { cookie: 'role=admin; member=fictional' }]
  for (const headers of attempts) {
    const response = await page.request.get('/api/me?role=admin', { headers })
    expect(response.status()).toBe(401)
    expect(response.headers()['cache-control']).toContain('no-store')
    expect(await response.json()).toEqual({ error: 'Account unavailable' })
  }
})
