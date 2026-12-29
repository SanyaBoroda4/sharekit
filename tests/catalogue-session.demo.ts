import { expect, test } from '@playwright/test'

test('starting the catalogue and sign-in together without Web Locks keeps the same workshop', async ({
  context, page, request,
}) => {
  await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }))
  let release!: () => void
  let held!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  const started = new Promise<void>((resolve) => { held = resolve })
  const lookup = '**/api/demo?catalogue=1'
  await page.route(lookup, async (route) => {
    const response = await request.get('/api/demo?catalogue=1')
    held()
    await gate
    await route.fulfill({ response })
  }, { times: 1 })
  const other = await context.newPage()
  await page.goto('/')
  await started
  const loaded = page.waitForResponse(lookup)
  try {
    const read = other.waitForResponse('**/api/demo', { timeout: 1200 }).catch(() => null)
    await other.goto('/demo')
    await read
  } finally {
    release()
  }
  await loaded
  await other.getByRole('button', { name: 'Sign in as Member' }).click()
  await expect(other.getByRole('heading', { name: 'My equipment' })).toBeVisible()
  await other.reload()
  await expect(other.getByRole('heading', { name: 'My equipment' })).toBeVisible()
})
