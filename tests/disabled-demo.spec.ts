import { expect, test } from '@playwright/test'

test('normal deployments have no demo entry point or role switching', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'See search results' })).toBeEnabled()
  await expect(page.getByRole('link', { name: 'Try demo', includeHidden: true })).toHaveCount(0)
  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  if (await menu.isVisible()) {
    await menu.click()
    await expect(page.getByRole('dialog')).toBeVisible()
  }
  await expect(page.getByText('Reset demo', { exact: true })).toHaveCount(0)
  expect((await page.request.get('/demo?reset=1')).status()).toBe(404)
  expect((await page.request.post('/api/demo', { data: { action: 'reset' } })).status()).toBe(404)
  expect((await page.request.get('/demo')).status()).toBe(404)
  expect((await page.request.get('/api/demo')).status()).toBe(404)
  const booking = { op: 'view', tag: 'CAM-001' }
  expect((await page.request.post('/api/bookings', { data: booking })).status()).toBe(401)
  const body = { action: 'booking', peer: true, request: booking }
  expect((await page.request.post('/api/demo', { data: body })).status()).toBe(404)
  expect((await page.request.post('/api/demo', { data: { action: 'admin' } })).status()).toBe(404)
  expect((await page.request.post('/api/demo', { data: { action: 'directory' } })).status()).toBe(
    404,
  )
})
