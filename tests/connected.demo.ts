import { expect, test, type Page } from '@playwright/test'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const field = (p: Page, name: string) => p.getByRole('combobox', { name, exact: true })

test('when the schedule cannot load, the catalogue does not report every hour as booked', async ({
  page,
}) => {
  await page.route('**/api/demo?catalogue=1', (route) => route.abort())
  const dialog = await details(page, 'CAM-003')
  await expect(dialog.getByText(/Could not check availability/)).toBeVisible()
  await expect(dialog.getByRole('slider')).toHaveCount(0)
  await expect(dialog.getByText('Unavailable', { exact: true })).toHaveCount(0)
  const cameras = dialog.getByRole('group', { name: 'Choose camera' })
  await expect(cameras.getByRole('button', { name: /Unknown/ })).toHaveCount(5)
  await expect(cameras).not.toContainText('Checking')
  await expect(cameras).not.toContainText('0 available')
  await expect(page.locator('.unitChoices button[title="Unknown"]').first()).toBeVisible()
  await page.unroute('**/api/demo?catalogue=1')
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(dialog.getByRole('link', { name: 'Book CAM-003' })).toBeVisible()
  await expect(cameras).not.toContainText('Unknown')
})
test('single-unit availability also recovers after a failed lookup', async ({ page }) => {
  const route = '**/api/demo?catalogue=1'
  await page.route(route, (request) => request.abort())
  const dialog = await details(page, 'LSR-001')
  await expect(dialog.getByText(/Could not check availability/)).toBeVisible()
  await expect(dialog.getByText('Unknown', { exact: true })).toBeVisible()
  await expect(dialog.getByText('Checking', { exact: true })).toHaveCount(0)
  await page.unroute(route)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(dialog.getByRole('link', { name: 'Book LSR-001' })).toBeVisible()
  await expect(dialog.getByText('Unknown', { exact: true })).toHaveCount(0)
})

async function details(page: Page, tag: string) {
  await page.goto('/')
  const search = page.getByRole('searchbox')
  await search.fill(tag)
  await search.press('Enter')
  await page
    .getByRole('article')
    .getByRole('button', { name: new RegExp(tag) })
    .click()
  return page.getByRole('dialog')
}

test('a camera selection survives sign-in and the confirmed visit reaches the catalogue and desk', async ({
  page,
}) => {
  const dialog = await details(page, 'CAM-003')
  const book = dialog.getByRole('link', { name: /Book CAM-003/ })
  await expect(book).toBeVisible({ timeout: 7000 })
  await dialog.getByRole('button', { name: /·/ }).click()
  await dialog.getByLabel('Pickup date').selectOption('1')
  await dialog.getByLabel('From').selectOption('11')
  await dialog.getByLabel('Until').selectOption('14')
  await button(page, 'Check availability').click()
  const date = new URL((await book.getAttribute('href')) || '', page.url()).searchParams.get(
    'date',
  )!
  await book.click()
  await expect(page.getByText(/CAM-003.*11 am.*2 pm/)).toBeVisible()
  await button(page, 'Sign in as Member').click()
  await expect(page.getByRole('region', { name: 'Selected equipment' })).toBeVisible()
  await expect(field(page, 'Unit')).toHaveCount(0)
  await button(page, 'Edit time').click()
  await expect(page.getByRole('heading', { name: /CAM-003/ })).toBeVisible()
  await expect(field(page, 'Workshop date')).toHaveValue(date)
  await expect(field(page, 'From')).toHaveValue('11')
  await expect(field(page, 'Until')).toHaveValue('14')
  await button(page, 'Done').click()
  await expect(page.getByRole('article')).toHaveCount(0)
  await button(page, 'Confirm booking').click()
  await expect(page.getByRole('article')).toContainText('CAM-003')
  const snapshot = await (await page.request.get('/api/demo?catalogue=1')).json()
  expect(snapshot.units['CAM-003'].busy).toContainEqual({
    date,
    until: date,
    start: 11,
    end: 14,
    state: 'reserved',
  })
  expect(JSON.stringify(snapshot)).not.toMatch(/Ada Baker|example\.org|owner|revision|member_id/)
  await page.getByRole('link', { name: 'Browse equipment' }).click()
  const again = await details(page, 'CAM-003')
  await again.getByRole('button', { name: /·/ }).click()
  await again.getByLabel('Pickup date').selectOption('1')
  await again.getByLabel('From').selectOption('11')
  await button(page, 'Check availability').click()
  await expect(again.getByText('Booked', { exact: true })).toBeVisible()
  await again.getByRole('link', { name: /CAM-003/ }).click()
  await button(page, 'My equipment').click()
  await button(page, 'Switch account').click()
  await button(page, 'Sign in as Admin').click()
  await button(page, 'Schedule & training').click()
  await expect(page.getByRole('article').filter({ hasText: 'CAM-003' })).toContainText(
    'Ada Baker',
  )
})

test('a conflict at sign-in keeps the exact request until the member chooses another opening', async ({
  page,
}) => {
  const dialog = await details(page, 'CAM-002')
  const res = await page.request.get('/api/demo?catalogue=1')
  const date = (await res.json()).pickup
  await dialog.getByRole('button', { name: /·/ }).click()
  const select = dialog.getByLabel('Pickup date')
  await select.selectOption(
    await select
      .locator('option')
      .evaluateAll(
        (ops, d) => String(ops.findIndex((o) => o.getAttribute('data-date') === d)),
        date,
      ),
  )
  await dialog.getByLabel('From').selectOption('10')
  await dialog.getByLabel('Until').selectOption('12')
  await button(page, 'Check availability').click()
  await expect(dialog.getByText('Maintenance', { exact: true }).first()).toBeVisible()
  await dialog.getByRole('link', { name: /CAM-002/ }).click()
  await button(page, 'Sign in as Member').click()
  await expect(page.getByRole('region', { name: 'Selected equipment' })).toBeVisible()
  await expect(field(page, 'Unit')).toHaveCount(0)
  await button(page, 'Edit time').click()
  await expect(page.getByRole('heading', { name: /CAM-002/ })).toBeVisible()
  await expect(field(page, 'From')).toHaveValue('10')
  await expect(field(page, 'Until')).toHaveValue('12')
  await button(page, 'Done').click()
  await expect(button(page, 'Confirm booking')).toBeDisabled()
  await page.getByRole('button', { name: /Next opening/ }).click()
  await expect(page.getByRole('region', { name: 'Selected equipment' })).toContainText(
    '12 pm – 2 pm',
  )
  await button(page, 'Edit time').click()
  await expect(field(page, 'From')).toHaveValue('12')
  await button(page, 'Done').click()
  await expect(page.getByRole('article')).toHaveCount(0)
  await expect(button(page, 'Confirm booking')).toBeEnabled()
})

test('a second member can take the selected time before the planner opens', async ({
  page,
  context,
}) => {
  await page.goto('/demo')
  await button(page, 'Sign in as Member').click()
  await button(page, 'Book equipment').click()
  const date = await field(page, 'Workshop date').inputValue()
  const original = await details(page, 'CAM-001')
  await original.getByRole('button', { name: /·/ }).click()
  const options = original.getByLabel('Pickup date')
  await options.selectOption(
    await options
      .locator('option')
      .evaluateAll(
        (ops, d) => String(ops.findIndex((o) => o.getAttribute('data-date') === d)),
        date,
      ),
  )
  await original.getByLabel('From').selectOption('10')
  await original.getByLabel('Until').selectOption('12')
  await button(page, 'Check availability').click()
  const link = original.getByRole('link', { name: /Book CAM-001/ })
  await expect(link).toBeVisible()
  const other = await context.newPage()
  await other.goto('/demo?peer=1')
  await button(other, 'Confirm booking').click()
  await expect(other.getByRole('article')).toContainText('CAM-001')
  await original.getByRole('link', { name: /CAM-001/ }).click()
  await expect(page.getByText('Already booked')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Selected equipment' })).toContainText(
    '10 am – 12 pm',
  )
  await button(page, 'Edit time').click()
  await expect(field(page, 'From')).toHaveValue('10')
  await expect(field(page, 'Until')).toHaveValue('12')
  await expect(page.getByRole('button', { name: /Next opening/ })).toContainText('12 pm')
  await expect(page.getByRole('article')).toHaveCount(0)
  await expect(page.getByRole('main')).not.toContainText('Sam Ellis')
})

test('camera search offers five selectable units and carries the chosen camera to sign-in', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('searchbox').fill('camera')
  await page.getByRole('option', { name: /Mirrorless camera kit/ }).click()
  const dialog = page.getByRole('dialog')
  const cameras = dialog.getByRole('group', { name: 'Choose camera' })
  const options = cameras.getByRole('button')
  await expect(options).toHaveCount(5)
  // The last camera must be reachable without hunting below the booking action.
  await expect(options.last()).toBeInViewport({ ratio: 0.95 })
  await expect(cameras.getByRole('button', { name: /CAM-006/ })).toHaveCount(0)
  for (const option of await options.all()) {
    expect((await option.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  }
  const third = cameras.getByRole('button', { name: /CAM-003/ })
  await third.click()
  await expect(third).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByRole('button', { name: /·/ }).click()
  await dialog.getByLabel('Pickup date').selectOption('1')
  await dialog.getByLabel('From').selectOption('11')
  await dialog.getByLabel('Until').selectOption('14')
  await button(page, 'Check availability').click()
  await expect(third).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByRole('link', { name: 'Book CAM-003' }).click()
  await expect(page.getByText(/CAM-003.*11 am.*2 pm/)).toBeVisible()
  await button(page, 'Sign in as Member').click()
  await expect(page.getByRole('region', { name: 'Selected equipment' })).toBeVisible()
  await expect(field(page, 'Unit')).toHaveCount(0)
  await button(page, 'Edit time').click()
  await expect(page.getByRole('heading', { name: /CAM-003/ })).toBeVisible()
  await expect(field(page, 'From')).toHaveValue('11')
  await expect(field(page, 'Until')).toHaveValue('14')
})

test('the camera details keep a busy selection and offer its own next opening', async ({
  page,
}) => {
  await page.goto('/')
  const search = page.getByRole('searchbox')
  await search.fill('camera')
  await search.press('Enter')
  await button(page, 'Mirrorless camera kit').click()
  const dialog = page.getByRole('dialog')
  const cameras = dialog.getByRole('group', { name: 'Choose camera' })
  const second = cameras.getByRole('button', { name: /CAM-002/ })
  await expect(second).toBeVisible()
  await second.click()
  const date = (await (await page.request.get('/api/demo?catalogue=1')).json()).pickup
  await dialog.getByRole('button', { name: /·/ }).click()
  const dates = dialog.getByLabel('Pickup date')
  await dates.selectOption(
    await dates
      .locator('option')
      .evaluateAll(
        (options, iso) => String(options.findIndex((o) => o.getAttribute('data-date') === iso)),
        date,
      ),
  )
  await dialog.getByLabel('From').selectOption('10')
  await dialog.getByLabel('Until').selectOption('12')
  await button(page, 'Check availability').click()
  await expect(second).toHaveAttribute('aria-pressed', 'true')
  await expect(second).toContainText('Maintenance')
  await expect(dialog.getByRole('link', { name: 'Check CAM-002' })).toBeVisible()
  await expect(dialog.getByRole('link', { name: /Book CAM-/ })).toHaveCount(0)
  await dialog.getByRole('button', { name: /Next opening.*12 pm/ }).click()
  await expect(second).toContainText('Available')
  await expect(dialog.getByRole('link', { name: 'Book CAM-002' })).toBeVisible()
  await cameras.getByRole('button', { name: /CAM-005/ }).click()
  await expect(dialog.getByRole('link', { name: 'Book CAM-005' })).toHaveAttribute(
    'href',
    /unit=CAM-005&date=.*&from=12&until=14/,
  )
})

test('the catalogue hands off one equipment time and a separate induction, without a second picker', async ({
  page,
}) => {
  await page.goto('/demo')
  await button(page, 'Sign in as Member').click()
  await expect(button(page, 'Book equipment')).toBeVisible()
  const dialog = await details(page, 'LSR-001')
  await dialog.getByRole('button', { name: /·/ }).click()
  await dialog.getByLabel('Pickup date').selectOption('1')
  await dialog.getByLabel('From').selectOption('10')
  await dialog.getByLabel('Until').selectOption('14')
  await button(page, 'Check availability').click()
  await dialog.getByRole('link', { name: 'Book LSR-001' }).click()
  await expect(button(page, 'Request induction')).toBeVisible()
  await expect(page.getByRole('combobox')).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Schedule by hour' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'My bookings' })).toHaveCount(0)
  await expect(button(page, 'Confirm booking')).toHaveCount(0)
  await expect(page.getByText(/10 am – 2 pm/)).toHaveCount(1)
  await expect(page.getByText(/1-hour induction/)).toBeVisible()
  await expect(page.getByText(/automatically/)).toBeVisible()
  await expect(button(page, 'Request induction')).toBeInViewport({ ratio: 0.95 })
  // Editing in place must keep the same screen and its controls steady.
  const screen = await page.locator('.planScreen').elementHandle()
  await button(page, 'Edit time').click()
  await expect(field(page, 'From')).toHaveValue('10')
  await expect(field(page, 'Until')).toHaveValue('14')
  expect(await screen?.evaluate(el => el.isConnected)).toBe(true)
  const date = await field(page, 'Workshop date').boundingBox()
  const from = await field(page, 'From').boundingBox()
  const until = await field(page, 'Until').boundingBox()
  expect(date!.width).toBeGreaterThanOrEqual(270)
  expect(from!.width).toBeGreaterThanOrEqual(120)
  expect(until!.width).toBeGreaterThanOrEqual(120)
  expect(from!.y).toBeGreaterThanOrEqual(date!.y + date!.height)
  expect(until!.y).toBe(from!.y)
  await field(page, 'Until').selectOption('15')
  await button(page, 'Done').click()
  await expect(page.getByRole('combobox')).toHaveCount(0)
  await expect(page.getByText(/10 am – 3 pm/)).toHaveCount(1)
  await button(page, 'Request induction').click()
  const request = page.getByRole('region', { name: 'Induction updates' })
  await expect(request).toContainText('10 am – 3 pm')
  await expect(request).toContainText('automatically')
  await expect(request).not.toContainText('10 am – 2 pm')
})
