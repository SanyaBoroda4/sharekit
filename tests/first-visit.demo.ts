import { expect, test, type Page } from '@playwright/test'

const member = (page: Page) => page.getByRole('button', { name: 'Sign in as Member' })

function barrier() {
  let open!: () => void
  const ready = new Promise<void>((resolve) => { open = resolve })
  return { open, ready }
}

test('two first visits without Web Locks start one workshop, even if an old response arrives last', async ({
  context, page, request,
}) => {
  await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }))
  const delayed = barrier()
  const waiting = barrier()
  // Keep the first Set-Cookie outside the browser until the second tab has started.
  await page.route('**/api/demo', async (route) => {
    const response = await request.get('/api/demo')
    waiting.open()
    await delayed.ready
    await route.fulfill({ response })
  }, { times: 1 })
  const other = await context.newPage()
  await page.goto('/demo')
  await waiting.ready
  try {
    await other.goto('/demo')
    // An unlocked client can receive its own new room during this interval.
    await other.waitForResponse('**/api/demo', { timeout: 1200 }).catch(() => null)
  } finally {
    delayed.open()
  }
  await expect(member(page)).toBeEnabled()
  await expect(member(other)).toBeEnabled()
  await member(other).click()
  for (const tab of [other, page]) {
    await expect(tab.getByRole('heading', { name: 'My equipment' })).toBeVisible()
  }
})

test('an account change during a pending read refreshes the older tab', async ({ context, page }) => {
  await page.goto('/demo')
  await expect(member(page)).toBeEnabled()
  const other = await context.newPage()
  await other.goto('/demo')
  await expect(member(other)).toBeEnabled()
  const delayed = barrier()
  const waiting = barrier()
  await page.route('**/api/demo', async (route) => {
    const response = await route.fetch()
    waiting.open()
    await delayed.ready
    await route.fulfill({ response })
  }, { times: 1 })
  await page.evaluate(() => {
    const events = new BroadcastChannel('sharekit.reviewer')
    events.onmessage = () => {
      document.body.dataset.receivedUpdate = 'true'
      events.close()
    }
    window.dispatchEvent(new Event('pageshow'))
  })
  await waiting.ready
  try {
    await member(other).click()
    await expect(other.getByRole('heading', { name: 'My equipment' })).toBeVisible()
    await expect(page.locator('body')).toHaveAttribute('data-received-update', 'true')
  } finally {
    delayed.open()
  }
  await expect(page.getByRole('heading', { name: 'My equipment' })).toBeVisible()
})
