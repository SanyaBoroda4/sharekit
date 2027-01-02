import { expect, test, type Page } from '@playwright/test'
import { fullyVisible } from './visible-control'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function choose(page: Page, role: 'Member' | 'Admin') {
  await button(page, 'Sign in as ' + role).click()
  await expect(
    page.getByRole('heading', { name: role === 'Member' ? 'My equipment' : 'Pickup desk' }),
  ).toBeVisible()
}

test('the same demo booking reaches the desk by tag and creates no loan', async ({ page }) => {
  await page.goto('/')
  if (page.viewportSize()!.width <= 540) await button(page, 'Menu').click()
  await page.getByRole('link', { name: 'Try demo' }).first().click({ timeout: 3500 })
  await choose(page, 'Member')
  await expect(page.getByText('Ada Baker', { exact: true })).toBeVisible()
  await button(page, '2 pm – 4 pm').click()
  await button(page, 'Reserve demo camera').click()
  await expect(page.getByText('Reserved', { exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Demo inbox' })).toContainText('CAM-001')
  await page.reload()
  await expect(page.getByText('Reserved', { exact: true })).toBeVisible()
  await button(page, 'Switch account').click()
  await choose(page, 'Admin')
  await expect(page.getByText('Jordan Reyes', { exact: true })).toBeVisible()
  const search = page.getByRole('searchbox', { name: 'Find by asset tag' })
  await search.fill('CAM-002')
  await expect(page.getByText('No matching reservations')).toBeVisible()
  await search.fill('cam-001')
  const row = page.getByRole('article')
  for (const value of ['CAM-001', 'Ada Baker', '2 pm – 4 pm', 'Reserved'])
    await expect(row).toContainText(value)
  await expect(page.getByText('0 checked out')).toBeVisible()
  await expect(button(page, 'Cancel reservation')).toHaveCount(0)
  await button(page, 'Switch account').click()
  await choose(page, 'Member')
  await button(page, 'Cancel reservation').click()
  await button(page, 'Confirm cancellation').click()
  await expect(button(page, 'Reserve demo camera')).toBeEnabled()
  await button(page, 'Switch account').click()
  await choose(page, 'Admin')
  await expect(page.getByText('No reservations yet')).toBeVisible()
})

test('a second browser starts clean and can reset only its own demo', async ({ page, browser }) => {
  const other = await browser.newPage()
  try {
    for (const client of [page, other]) {
      await client.goto('/demo')
      await choose(client, 'Member')
      await expect(client.getByRole('region', { name: 'Demo inbox' })).toContainText('No messages')
      await button(client, 'Reserve demo camera').click()
      await expect(client.getByText('Reserved', { exact: true })).toBeVisible()
    }
    await button(other, 'Reset demo').click()
    await button(other, 'Keep demo').click()
    await expect(other.getByText('Reserved', { exact: true })).toBeVisible()
    await button(other, 'Reset demo').click()
    await button(other, 'Confirm reset').click()
    await choose(other, 'Member')
    await expect(other.getByRole('region', { name: 'Demo inbox' })).toContainText('No messages')
    await expect(button(other, 'Reserve demo camera')).toBeEnabled()
    await page.reload()
    await expect(page.getByText('Reserved', { exact: true })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Demo inbox' })).toContainText('CAM-001')
  } finally {
    await other.close()
  }
})

test('the phone menu offers a safe reset and only clears demo lists after success', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/demo')
  await fullyVisible(button(page, 'Reset demo'))
  await choose(page, 'Member')
  await fullyVisible(button(page, 'Reset demo'))
  await page.evaluate(() => {
    localStorage.setItem('sharekit.saved.v1', '["CAM"]')
    localStorage.setItem('sharekit.saved.v2.LSR', '1')
    localStorage.setItem('sharekit.recent.v1', '["CAM","LSR"]')
    localStorage.setItem('unrelated', 'stay')
  })
  const storage = () => page.evaluate(() => ({ ...localStorage }))
  const before = await storage()
  await page.goto('/')
  await button(page, 'Menu').click()
  const link = page.getByRole('link', { name: 'Reset demo' })
  await expect(link).toBeVisible()
  await link.click()
  await expect(button(page, 'Keep demo')).toBeFocused()
  await fullyVisible(button(page, 'Confirm reset'))
  await button(page, 'Keep demo').click()
  expect(await storage()).toEqual(before)
  await page.route('**/api/demo', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 409, json: { error: 'stale' } })
      : route.continue(),
  )
  await button(page, 'Reset demo').click()
  await button(page, 'Confirm reset').click()
  await expect(page.getByRole('alert')).toBeVisible()
  expect(await storage()).toEqual(before)
  await page.unroute('**/api/demo')
  await button(page, 'Reset demo').click()
  await button(page, 'Confirm reset').click()
  await expect(button(page, 'Sign in as Member')).toBeVisible()
  expect(await storage()).toEqual({ unrelated: 'stay' })
  await page.reload()
  await expect(button(page, 'Sign in as Member')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('link', { name: 'Equipment', exact: true }).click()
  await expect(button(page, 'Saved equipment, 0')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Recently viewed' })).toHaveCount(0)
})

test('another tab cannot confirm an old reset after a new booking', async ({ page, context }) => {
  await page.goto('/demo')
  await choose(page, 'Member')
  const other = await context.newPage()
  await other.goto('/demo')
  await button(other, 'Reset demo').click()
  await expect(button(other, 'Confirm reset')).toBeVisible()
  await button(page, 'Reserve demo camera').click()
  await expect(page.getByText('Reserved', { exact: true })).toBeVisible()
  await expect(other.getByRole('dialog')).toHaveCount(0)
  await expect(other.getByText('Reserved', { exact: true })).toBeVisible()
})

test('the gateway rejects foreign, forged, stale and duplicate writes', async ({
  page,
  request,
  baseURL,
}) => {
  const path = '/api/demo'
  const first = await request.get(path)
  expect(first.headers()['cache-control']).toContain('no-store')
  expect(first.headers()['set-cookie']).toContain('HttpOnly')
  const { revision } = await first.json()
  function run(token: string, data: object, origin = baseURL!) {
    return request.post(path, { data, headers: { origin, 'x-sharekit-revision': token } })
  }
  const login = { action: 'member' }
  expect((await run(revision, login, 'https://other.invalid')).status()).toBe(403)
  expect((await run(revision, { ...login, role: 'admin' })).status()).toBe(400)
  expect((await run(revision, { ...login, space: 'other' })).status()).toBe(400)
  const foreign = await page.request.post(path, {
    data: login,
    headers: {
      origin: baseURL!,
      'x-sharekit-revision': revision,
      cookie: 'sharekit_review=' + 'f'.repeat(64),
    },
  })
  expect(foreign.status()).toBe(409)
  const member = await (await run(revision, login)).json()
  expect(member.view).toBe('member')
  expect((await run(member.revision, { action: 'admin' })).status()).toBe(403)
  const writes = await Promise.all(
    [12, 14].map((hour) => run(member.revision, { action: 'reserve', hour })),
  )
  expect(writes.map((r) => r.status()).sort()).toEqual([200, 409])
  expect((await run(member.revision, { action: 'reset' })).status()).toBe(409)
  const latest = await (await request.get(path)).json()
  expect([12, 14]).toContain(latest.hour)
  expect(latest.notice).toBe('reserved')
  expect((await request.get('/api/me')).status()).toBe(401)
})

test('a missing session gives a clear recovery step and keyboard sign-in still works', async ({
  page,
  context,
}) => {
  await page.goto('/demo')
  await expect(button(page, 'Sign in as Member')).toBeEnabled()
  await context.clearCookies()
  await button(page, 'Sign in as Member').press('Enter')
  await expect(page.getByRole('main').getByRole('alert')).toContainText('cookies')
  await button(page, 'Try again').press('Enter')
  await button(page, 'Sign in as Member').press('Enter')
  await expect(button(page, 'Reserve demo camera')).toBeVisible()
  await button(page, 'Reset demo').press('Enter')
  await expect(button(page, 'Keep demo')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(button(page, 'Reset demo')).toBeFocused()
})
