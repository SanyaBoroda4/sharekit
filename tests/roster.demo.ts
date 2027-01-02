import { test, expect, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function start(page: Page) {
  await page.goto('/demo')
  await button(page, 'Sign in as Admin').click()
  await button(page, 'Import members').click()
  await expect(page.getByRole('heading', { name: 'Import members' })).toBeVisible()
}
test('a conflict in the last record blocks the full file, retry and reset are safe', async ({
  page,
}) => {
  await start(page)
  const examples = page.getByLabel('Sample CSV')
  await examples.selectOption('conflict')
  await button(page, 'Preview list').click()
  await expect(page.getByText('Row 181')).toBeVisible()
  await expect(page.getByText(/already belongs to a different name/)).toBeVisible()
  await expect(page.getByText('179 ready')).toBeVisible()
  await expect(page.getByText('0 pending profiles')).toBeVisible()
  await expect(button(page, 'Import 180 members')).toHaveCount(0)
  await button(page, 'Try corrected list').click()
  await expect(page.getByText('180 ready')).toBeVisible()
  await expect(page.getByText('0 pending profiles')).toBeVisible()
  await button(page, 'Import 180 members').click()
  await expect(page.getByText('180 profiles imported')).toBeVisible()
  await expect(page.getByText('180 ready')).toHaveCount(0)
  await expect(page.getByText('180 pending profiles')).toBeVisible()
  await expect(page.getByText(/cannot sign in/)).toBeVisible()
  await page.reload()
  await button(page, 'Import members').click()
  await button(page, 'Preview list').click()
  await expect(page.getByText('180 unchanged')).toBeVisible()
  await expect(page.getByText('180 pending profiles')).toBeVisible()
  await expect(button(page, 'Import 180 members')).toHaveCount(0)
  await button(page, 'Reset demo').click()
  await button(page, 'Confirm reset').click()
  await button(page, 'Sign in as Admin').click()
  await button(page, 'Import members').click()
  await expect(page.getByText('0 pending profiles')).toBeVisible()
})
test('sample issues show the right row, with no uploads and no writes', async ({ page }) => {
  await start(page)
  await expect(page.locator('input[type=file]')).toHaveCount(0)
  for (const [sample, row] of [
    ['roles', '1'],
    ['duplicate', '23'],
    ['malformed', '8'],
  ]) {
    await page.getByLabel('Sample CSV').selectOption(sample)
    await button(page, 'Preview list').click()
    await expect(page.getByText('Row ' + row, { exact: true })).toBeVisible()
    await expect(page.getByText('0 pending profiles')).toBeVisible()
    await expect(button(page, 'Try corrected list')).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBeTruthy()
  }
  await button(page, 'Pickup desk').click()
  await expect(page.getByRole('searchbox', { name: 'Find by asset tag' })).toBeVisible()
  await button(page, 'Switch account').click()
  await button(page, 'Sign in as Member').click()
  await expect(button(page, 'Import members')).toHaveCount(0)
})
test('the demo only accepts known samples, admin and a fresh confirmation', async ({
  request,
  baseURL,
}) => {
  const path = '/api/demo'
  const current = async () => await (await request.get(path)).json()
  const send = (revision: string, body: object) =>
    request.post(path, {
      headers: { origin: baseURL!, 'x-sharekit-revision': revision },
      data: body,
    })
  const read = { action: 'preview', sample: 'clean' }
  const member = await (await send((await current()).revision, { action: 'member' })).json()
  expect((await send(member.revision, read)).status()).toBe(403)
  const choose = await (await send(member.revision, { action: 'leave' })).json()
  const admin = await (await send(choose.revision, { action: 'admin' })).json()
  expect((await send(admin.revision, { ...read, csv: 'name,email' })).status()).toBe(400)
  expect((await send(admin.revision, { ...read, sample: 'other' })).status()).toBe(400)
  expect((await send(admin.revision, { action: 'import', sample: 'clean' })).status()).toBe(400)
  const preview = await (await send(admin.revision, read)).json()
  expect(preview.pending).toBe(0)
  expect(preview.roster.ready).toBe(180)
  const confirm = { action: 'import', sample: 'clean', token: preview.roster.token }
  expect((await send(admin.revision, { ...confirm, token: '0'.repeat(64) })).status()).toBe(409)
  expect((await current()).pending).toBe(0)
  const both = await Promise.all([send(admin.revision, confirm), send(admin.revision, confirm)])
  expect(both.map((r) => r.status()).sort()).toEqual([200, 409])
  expect((await current()).pending).toBe(180)
  expect((await request.post('/api/staff/import/preview', { data: 'name,email' })).status()).toBe(
    404,
  )
})

test('a second browser cannot see or reset the imported profiles', async ({ page, browser }) => {
  await start(page)
  await button(page, 'Preview list').click()
  await button(page, 'Import 180 members').click()
  await expect(page.getByText('180 pending profiles')).toBeVisible()
  const other = await browser.newPage()
  try {
    await start(other)
    await expect(other.getByText('0 pending profiles')).toBeVisible()
    await button(other, 'Reset demo').click()
    await button(other, 'Confirm reset').click()
    await expect(button(other, 'Sign in as Admin')).toBeVisible()
    await page.reload()
    await button(page, 'Import members').click()
    await expect(page.getByText('180 pending profiles')).toBeVisible()
  } finally {
    await other.close()
  }
})
