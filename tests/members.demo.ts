import { expect, test, type Page } from '@playwright/test'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function admin(page: Page) {
  await page.goto('/demo')
  await button(page, 'Sign in as Admin').click()
  await button(page, 'Members').click()
  await expect(page.getByRole('heading', { name: 'Members', exact: true })).toBeVisible()
}
test('directory lists the workshop and can search all imported members by name and email', async ({
  page,
}) => {
  await admin(page)
  await expect(button(page, 'All 2')).toBeVisible()
  await button(page, 'Import members').click()
  await button(page, 'Preview list').click()
  await button(page, 'Import 180 members').click()
  await button(page, 'View members').click()
  await expect(button(page, 'All 182')).toBeVisible()
  await expect(button(page, 'Active 2')).toBeVisible()
  await button(page, 'Pending 180').click()
  await expect(page.getByText('Ada Baker', { exact: true })).toHaveCount(0)
  const rows = page.getByRole('listitem')
  await expect(rows).toHaveCount(20)
  await button(page, 'Show more').click()
  await expect(rows).toHaveCount(40)
  const search = page.getByRole('searchbox', { name: 'Search by name or email' })
  await search.fill('  AMARA.PATEL@EXAMPLE.ORG ')
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Amara Patel')
  await rows.getByRole('button').click()
  await expect(rows).toContainText('Cannot sign in')
  await expect(rows).toContainText('No current booking')
  await expect(rows).toContainText('Member')
  await expect(rows).toContainText('Pending')
  await search.fill('not a person')
  await expect(page.getByText('No matching people')).toBeVisible()
  await button(page, 'Clear search').click()
  await search.fill('Eli Rivera')
  await expect(rows).toHaveCount(1)
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy()
  await button(page, 'Pickup desk').click()
  await expect(page.getByRole('combobox', { name: 'Find by asset tag' })).toBeVisible()
})
test('only the current borrower shows a booking and a role change clears the directory', async ({
  page,
  context,
}) => {
  await page.goto('/demo')
  await button(page, 'Sign in as Member').click()
  await expect(button(page, 'Members')).toHaveCount(0)
  await button(page, '2 pm – 4 pm').click()
  await button(page, 'Reserve demo camera').click()
  await expect(page.getByText('Reserved', { exact: true })).toBeVisible()
  await button(page, 'Switch account').click()
  await button(page, 'Sign in as Admin').click()
  await button(page, 'Members').click()
  const ada = page.getByRole('listitem').filter({ hasText: 'Ada Baker' })
  await ada.getByRole('button').click()
  await expect(ada).toContainText('CAM-001')
  await expect(ada).toContainText('2 pm – 4 pm')
  await expect(ada).toContainText('Eastern time')
  const jordan = page.getByRole('listitem').filter({ hasText: 'Jordan Reyes' })
  await jordan.getByRole('button').click()
  await expect(jordan).toContainText('No current booking')
  await expect(jordan).toContainText('Admin')
  const other = await context.newPage()
  await other.goto('/demo')
  await button(other, 'Switch account').click()
  await expect(button(page, 'Sign in as Member')).toBeVisible()
  await expect(page.locator('body')).not.toContainText('@example.org')
  await button(page, 'Sign in as Member').click()
  await expect(page.locator('body')).not.toContainText('@example.org')
  await other.close()
})
test('a delayed directory cannot reopen after a second tab switches to Member', async ({
  page,
  context,
}) => {
  await page.goto('/demo')
  await button(page, 'Sign in as Admin').click()
  await expect(button(page, 'Members')).toBeEnabled()
  const other = await context.newPage()
  await other.goto('/demo')
  await expect(button(other, 'Switch account')).toBeEnabled()
  let release!: () => void
  const delayed = new Promise<void>((resolve) => {
    release = resolve
  })
  let ready!: () => void
  const loaded = new Promise<void>((resolve) => {
    ready = resolve
  })
  await page.route('**/api/demo', async (route) => {
    if (route.request().postDataJSON()?.action !== 'directory') return route.continue()
    const response = await route.fetch()
    ready()
    await delayed
    await route.fulfill({ response })
  })
  await button(page, 'Members').click()
  await loaded
  await button(other, 'Switch account').click()
  await button(other, 'Sign in as Member').click()
  await expect(button(other, 'Reserve demo camera')).toBeVisible()
  release()
  await expect(button(page, 'Reserve demo camera')).toBeVisible()
  await expect(page.locator('body')).not.toContainText('@example.org')
  await other.close()
})
test('directory responses are private, read-only, scoped and unavailable after switching', async ({
  request,
  baseURL,
}) => {
  const path = '/api/demo'
  const read = async () => await (await request.get(path)).json()
  const call = (revision: string, action: string, extra = {}) =>
    request.post(path, {
      headers: { origin: baseURL!, 'x-sharekit-revision': revision },
      data: { action, ...extra },
    })
  const first = await read()
  expect((await call(first.revision, 'directory')).status()).toBe(403)
  const admin = await (await call(first.revision, 'admin')).json()
  expect(admin.people).toBeUndefined()
  expect((await call(admin.revision, 'directory', { space_id: 'another' })).status()).toBe(400)
  const response = await call(admin.revision, 'directory')
  expect(response.headers()['cache-control']).toContain('no-store')
  const names = await call(admin.revision, 'memberNames', { term: 'bak' })
  expect(names.headers()['cache-control']).toContain('no-store')
  expect(await names.json()).toEqual({ names: ['Ada Baker'] })
  expect(
    (await call(admin.revision, 'memberNames', { term: 'bak', space_id: 'other' })).status(),
  ).toBe(400)
  expect((await call(admin.revision, 'memberNames', { term: ' ' })).status()).toBe(400)
  const list = await response.json()
  expect(list.revision).toBe(admin.revision)
  expect(list.people).toHaveLength(2)
  expect(Object.keys(list.people[0]).sort()).toEqual([
    'booked',
    'email',
    'id',
    'name',
    'role',
    'status',
  ])
  expect((await read()).people).toBeUndefined()
  const choose = await (await call(admin.revision, 'leave')).json()
  const member = await (await call(choose.revision, 'member')).json()
  expect((await call(admin.revision, 'directory')).status()).toBe(409)
  expect((await call(member.revision, 'directory')).status()).toBe(403)
  expect((await call(member.revision, 'memberNames', { term: 'bak' })).status()).toBe(403)
  expect((await call(admin.revision, 'memberNames', { term: 'bak' })).ok()).toBe(false)
})
