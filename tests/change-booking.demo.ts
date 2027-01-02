import { test, expect, type Page } from '@playwright/test'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const field = (p: Page, name: string) => p.getByRole('combobox', { name, exact: true })
async function open(page: Page) {
  await page.goto('/demo')
  await button(page, 'Sign in as Member').click()
  await button(page, 'Book equipment').click()
  await expect(button(page, 'Confirm booking')).toBeEnabled()
}
test('member navigation arrows keep the action colour outside the planner', async ({ page }) => {
  await page.goto('/demo')
  await button(page, 'Sign in as Member').click()
  const arrow = page.getByRole('navigation', { name: 'Member tools' }).locator('svg').first()
  await expect(arrow).toHaveCSS('color', 'rgb(152, 55, 2)')
})

test('move a confirmed booking, back out of cancellation and finally release it', async ({
  page,
}) => {
  await open(page)
  await button(page, 'Confirm booking').click()
  await expect(page.getByRole('article')).toContainText('10 am – 12 pm')
  await button(page, 'Move booking').click()
  const lockedUnit = page.locator('label').filter({ hasText: /^Unit/ }).locator('select')
  await expect(lockedUnit).toBeDisabled()
  await expect(lockedUnit).toHaveValue('CAM-001')
  await expect(
    page.getByText('CAM-001 · Mirrorless camera kit', { exact: true }).first(),
  ).toBeVisible()
  await expect(button(page, 'Confirm move')).toBeDisabled()
  await expect(page.getByText('Current booking', { exact: true })).toBeVisible()
  await expect(page.getByRole('article')).toContainText('10 am – 12 pm')
  await field(page, 'From').selectOption('11')
  await expect(page.getByRole('article')).toContainText('10 am – 12 pm')
  await button(page, 'Confirm move').click()
  await expect(page.getByRole('status')).toContainText('Booking moved')
  await expect(page.getByRole('article')).toContainText('11 am – 1 pm')
  await expect(button(page, '10 am · Free')).toBeVisible()
  await button(page, 'My bookings').click()
  await button(page, 'Cancel booking').click()
  await button(page, 'Keep booking').click()
  await expect(page.getByRole('article')).toHaveCount(1)
  await button(page, 'Cancel booking').click()
  await button(page, 'Confirm cancellation').click()
  await expect(page.getByRole('article')).toHaveCount(0)
  await expect(page.getByText('3 of 3 bookings left')).toBeVisible()
  await button(page, 'My equipment').click()
  await button(page, 'Book equipment').click()
  await expect(button(page, '11 am · Free')).toBeVisible()
  await page.reload()
  await expect(button(page, 'Book equipment')).toBeVisible()
  await button(page, 'Book equipment').click()
  await expect(page.getByText('No upcoming reservations.')).toBeVisible()
})
test('a stale editor cannot replace a cancelled time and a second tab for the same person stays anonymous', async ({
  page,
  context,
}) => {
  await open(page)
  const other = await context.newPage()
  await other.goto('/demo')
  await button(other, 'Book equipment').click()
  await expect(button(other, 'Confirm booking')).toBeEnabled()
  await expect(other.getByText(/Another member is considering/)).toHaveCount(0)
  await button(page, 'Confirm booking').click()
  await button(other, 'Move booking').click()
  await expect(field(other, 'From')).toBeEnabled()
  await expect(other.getByText('Current booking', { exact: true })).toBeVisible()
  await button(page, 'Cancel booking').click()
  await button(page, 'Confirm cancellation').click()
  await expect(other.getByText(/This reservation changed/)).toBeVisible({ timeout: 7500 })
  await expect(field(other, 'From')).toBeDisabled()
  await expect(button(other, '2 pm · Free')).toBeDisabled()
  await button(other, 'My bookings').click()
  await expect(other.getByRole('article')).toHaveCount(0)
  await other.close()
})
test('three places across units, a move at the limit and one place released', async ({
  page,
}) => {
  await open(page)
  for (const code of ['CAM-001', 'CAM-003', 'CAM-004']) {
    await field(page, 'Unit').selectOption(code)
    await button(page, 'Confirm booking').click()
    await expect(page.getByRole('article').filter({ hasText: code })).toHaveCount(1)
    await button(page, 'My equipment').click()
    await button(page, 'Book equipment').click()
  }
  await field(page, 'Unit').selectOption('CAM-005')
  await expect(page.getByText('Your three places are in use')).toBeVisible()
  await expect(button(page, 'Confirm booking')).toBeDisabled()
  await button(page, 'Move booking').first().click()
  await field(page, 'From').selectOption('13')
  await button(page, 'Confirm move').click()
  await expect(page.getByText('0 of 3 bookings left')).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(3)
  await expect(page.getByRole('article').filter({ hasText: '1 pm – 3 pm' })).toHaveCount(1)
  await button(page, 'My bookings').click()
  await button(page, 'Cancel booking').first().click()
  await button(page, 'Confirm cancellation').click()
  await expect(page.getByText('1 of 3 bookings left')).toBeVisible()
})
test('the desk can grant, verify and withdraw a van check through the scheduled return', async ({
  page,
}) => {
  await open(page)
  await field(page, 'Equipment').selectOption('VAN')
  await expect(field(page, 'From')).toBeDisabled()
  await expect(field(page, 'Until')).toHaveValue('18')
  const date = await field(page, 'Workshop date').inputValue()
  await button(page, 'My equipment').click()
  await button(page, 'Switch account').click()
  await button(page, 'Sign in as Admin').click()
  await button(page, 'Schedule & training').click()
  await field(page, 'Equipment').selectOption('VAN')
  await button(page, 'Grant training').click()
  await expect(button(page, 'Revoke training')).toBeVisible()
  await page.locator('input[type="date"]').fill(date)
  await button(page, 'Verify licence').click()
  await expect(button(page, 'Withdraw verification')).toBeVisible()
  await button(page, 'Pickup desk').click()
  await button(page, 'Switch account').click()
  await button(page, 'Sign in as Member').click()
  await button(page, 'Book equipment').click()
  await field(page, 'Equipment').selectOption('VAN')
  await button(page, 'Confirm booking').click()
  await expect(page.getByRole('article')).toContainText('9 am – 6 pm')
  await button(page, 'Move booking').click()
  const days = await field(page, 'Workshop date')
    .locator('option')
    .evaluateAll((options) => options.map((o) => o.getAttribute('value')!))
  await field(page, 'Workshop date').selectOption(days.at(-1)!)
  await expect(page.getByText(/Staff must verify/)).toBeVisible()
  // The licence needs another check at handover. Save and reload the new date.
  const later = days.at(-1)!
  expect(later).not.toBe(date)
  await expect(button(page, 'Confirm move')).toBeEnabled()
  await expect(page.getByText(/Still booked for/)).toBeVisible()
  await button(page, 'Confirm move').click()
  await expect(page.getByRole('status')).toContainText('Booking moved')
  await expect(page.getByRole('article')).toContainText('VAN-001')
  await page.reload()
  await button(page, 'Move booking').click()
  await expect(field(page, 'Workshop date')).toHaveValue(later)
  await button(page, 'My bookings').click()
  await button(page, 'My equipment').click()
  await button(page, 'Switch account').click()
  await button(page, 'Sign in as Admin').click()
  await button(page, 'Schedule & training').click()
  await field(page, 'Equipment').selectOption('VAN')
  await expect(button(page, 'Check pickup clearance')).toBeDisabled()
  await page.getByRole('checkbox').check()
  await button(page, 'Check pickup clearance').click()
  await expect(page.locator('.planResult[role="alert"]')).toContainText(
    'valid through the return date',
  )
  await page.getByLabel('Licence valid through').fill(later)
  await button(page, 'Verify licence').click()
  await expect(
    page.getByText('Last licence verification through ' + later, { exact: false }),
  ).toBeVisible()
  await page.getByRole('checkbox').check()
  await button(page, 'Check pickup clearance').click()
  await expect(page.getByRole('status')).toContainText('Clearance checked')
  await button(page, 'Withdraw verification').click()
  await expect(page.getByRole('article').filter({ hasText: 'VAN-001' })).toContainText(
    'Staff must verify',
  )
})

test('member shortcut opens the actual bookings from home and keeps the latest time on reload', async ({
  page,
}) => {
  await open(page)
  await field(page, 'Unit').selectOption('CAM-003')
  await button(page, 'Confirm booking').click()
  await expect(page.getByRole('article')).toContainText('CAM-003')
  await page.getByRole('link', { name: 'Browse equipment' }).click()
  const shortcut = page.getByRole('banner').getByRole('link', { name: 'My bookings' })
  await expect(shortcut).toBeInViewport({ ratio: 0.99 })
  expect((await shortcut.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await shortcut.click()
  await expect(button(page, 'Move booking')).toBeInViewport()
  await expect(page.getByRole('article')).toContainText('CAM-003')
  await expect(field(page, 'From')).not.toBeVisible()
  await button(page, 'Move booking').click()
  await button(page, '2 pm · Free').click()
  await expect(page.getByRole('article')).toContainText('10 am – 12 pm')
  await button(page, 'Confirm move').click()
  await expect(page.getByRole('status')).toContainText('Booking moved')
  await page.reload()
  const card = page.getByRole('article')
  await expect(card).toHaveCount(1)
  await expect(card).toContainText('CAM-003')
  await expect(card).toContainText('2 pm – 4 pm')
  await button(page, 'My equipment').click()
  await button(page, 'Switch account').click()
  await button(page, 'Sign in as Admin').click()
  await button(page, 'Schedule & training').click()
  const row = page.getByRole('article').filter({ hasText: 'CAM-003' })
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('Ada Baker')
  await expect(row).toContainText('2 pm – 4 pm')
  await page.getByRole('link', { name: 'Browse equipment' }).click()
  await expect(page.getByRole('combobox', { name: 'Find by asset tag' })).toBeVisible()
  await expect(shortcut).toHaveCount(0)
})

test('only Confirm move saves the chosen date and full interval', async ({ page }) => {
  await open(page)
  await button(page, 'Confirm booking').click()
  await button(page, 'Move booking').click()
  let moves = 0
  page.on('request', (request) => {
    if (
      request.url().endsWith('/api/demo') &&
      request.method() === 'POST' &&
      request.postDataJSON()?.request?.op === 'move'
    )
      moves++
  })
  const confirm = button(page, 'Confirm move')
  const row = page.getByRole('article')
  const date = field(page, 'Workshop date')
  const original = await date.inputValue()
  await field(page, 'From').selectOption('13')
  await field(page, 'Until').selectOption('17')
  await date.selectOption({ index: 2 })
  const changed = await date.inputValue()
  expect(changed).not.toBe(original)
  await expect(confirm).toBeEnabled()
  await expect(row).toContainText('10 am – 12 pm')
  expect(moves).toBe(0)
  await button(page, 'Discard changes').click()
  await expect(row).toContainText('10 am – 12 pm')
  await button(page, 'Move booking').click()
  await expect(date).toHaveValue(original)
  await expect(confirm).toBeDisabled()
  await date.selectOption(changed)
  await field(page, 'From').selectOption('13')
  await field(page, 'Until').selectOption('17')
  await expect(confirm).toBeEnabled()
  expect(moves).toBe(0)
  await confirm.click()
  await expect(page.getByRole('status')).toContainText('Booking moved')
  await expect(row).toContainText('1 pm – 5 pm')
  expect(moves).toBe(1)
  await button(page, 'My bookings').click()
  await page.reload()
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('1 pm – 5 pm')
  await expect(page.getByText('2 of 3 bookings left')).toBeVisible()
  await button(page, 'Move booking').click()
  await expect(date).toHaveValue(changed)
})

test('a time taken during a move keeps the original and never moves it later on its own', async ({
  page,
  context,
}) => {
  await open(page)
  await button(page, 'Confirm booking').click()
  await button(page, 'Move booking').click()
  const other = await context.newPage()
  await other.goto('/demo?peer=1')
  await field(other, 'From').selectOption('14')
  await expect(button(other, 'Confirm booking')).toBeEnabled()
  let moves = 0
  await page.route('**/api/demo', async (route) => {
    if (route.request().postDataJSON()?.request?.op === 'move') {
      moves++
      await button(other, 'Confirm booking').click()
      await expect(other.getByRole('article')).toContainText('2 pm – 4 pm')
    }
    await route.continue()
  })
  await field(page, 'From').selectOption('14')
  await button(page, 'Confirm move').click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('just taken')
  await expect(page.getByText(/Still booked for/)).toContainText('10 am – 12 pm')
  await button(other, 'Cancel booking').click()
  await button(other, 'Confirm cancellation').click()
  await expect(button(page, '2 pm · Free')).toBeVisible({ timeout: 7500 })
  await button(page, 'My bookings').click()
  await page.reload()
  await expect(page.getByRole('article')).toContainText('10 am – 12 pm')
  expect(moves).toBe(1)
  await other.close()
})

test('a lost reply retries the same move once and undo restores the saved date', async ({
  page,
}) => {
  await open(page)
  const date = await field(page, 'Workshop date').inputValue()
  await button(page, 'Confirm booking').click()
  await button(page, 'Move booking').click()
  const keys: string[] = []
  await page.route('**/api/demo', async (route) => {
    const command = route.request().postDataJSON()?.request
    if (command?.op === 'move') {
      keys.push(command.key)
      if (keys.length === 1) {
        await route.fetch()
        return route.abort()
      }
    }
    return route.continue()
  })
  const dates = field(page, 'Workshop date')
  const next = await dates.locator('option').last().getAttribute('value')
  expect(next).not.toBe(date)
  await dates.selectOption(next!)
  await button(page, 'Confirm move').click()
  await button(page, 'Retry same request').click()
  await expect(page.getByRole('status')).toContainText('Booking moved')
  await expect(dates).toHaveValue(next!)
  expect(keys).toHaveLength(2)
  expect(keys[0]).toBeTruthy()
  expect(keys[1]).toBe(keys[0])
  await button(page, 'Use previous time').click()
  await expect(button(page, 'Confirm move')).toBeEnabled()
  expect(keys).toHaveLength(2)
  await button(page, 'Confirm move').click()
  await expect(dates).toHaveValue(date)
  await expect(page.getByRole('status')).toContainText('Booking moved')
  await page.reload()
  await expect(page.getByRole('article')).toHaveCount(1)
  await button(page, 'Move booking').click()
  await expect(dates).toHaveValue(date)
})

test('a slow refresh after a saved move never shows the old time in My bookings', async ({
  page,
}) => {
  await open(page)
  await button(page, 'Confirm booking').click()
  await button(page, 'Move booking').click()
  let saving = false
  let resume!: () => void
  const pause = new Promise<void>((resolve) => {
    resume = resolve
  })
  await page.route('**/api/demo', async (route) => {
    const op = route.request().postDataJSON()?.request?.op
    if (op === 'move') saving = true
    if (saving && op === 'view') await pause
    await route.continue()
  })
  try {
    await field(page, 'From').selectOption('13')
    await button(page, 'Confirm move').click()
    await expect(page.getByRole('status')).toContainText('Booking moved')
    await button(page, 'My bookings').click()
    await expect(page.getByRole('heading', { name: /My bookings/, level: 1 })).toBeVisible()
    await expect(page.getByRole('article')).toHaveCount(1)
    await expect(page.getByRole('article')).toContainText('1 pm – 3 pm', { timeout: 1500 })
  } finally {
    resume()
  }
  await expect(page.getByRole('article')).toContainText('1 pm – 3 pm')
})

test('the second member keeps their own booking after My equipment and reload', async ({
  page,
  context,
}) => {
  await open(page)
  await button(page, 'Confirm booking').click()
  await expect(page.getByRole('article')).toContainText('CAM-001')
  const other = await context.newPage()
  await other.goto('/demo?peer=1')
  await expect(other.getByText(/Sam Ellis/)).toBeVisible()
  await field(other, 'Unit').selectOption('CAM-003')
  await button(other, 'Confirm booking').click()
  await expect(other.getByRole('article')).toContainText('CAM-003')
  await button(other, 'My equipment').click()
  await expect(other).toHaveURL(/peer=1/)
  await expect(other.getByRole('main')).not.toContainText('Ada Baker')
  await button(other, 'My bookings').click()
  await other.reload()
  await expect(other.getByText(/Sam Ellis/)).toBeVisible()
  await expect(other.getByRole('article')).toHaveCount(1)
  await expect(other.getByRole('article')).toContainText('CAM-003')
  await button(other, 'Move booking').click()
  await field(other, 'From').selectOption('14')
  await button(other, 'Confirm move').click()
  await expect(other.getByRole('article')).toContainText('2 pm – 4 pm')
  await other.reload()
  await expect(other.getByRole('article')).toContainText('2 pm – 4 pm')
  await expect(other.getByRole('article')).toContainText('CAM-003')
  await page.reload()
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(page.getByRole('article')).toContainText('CAM-001')
  await expect(page.getByRole('article')).toContainText('10 am – 12 pm')
})

test('another tab reserving and cancelling keeps the current member screen', async ({
  page,
  context,
}) => {
  await page.goto('/demo')
  await button(page, 'Sign in as Member').click()
  await expect(button(page, 'Reserve demo camera')).toBeEnabled()
  const other = await context.newPage()
  await other.goto('/demo?peer=1')
  await field(other, 'Unit').selectOption('CAM-003')
  await button(other, 'Confirm booking').click()
  const list = other.getByRole('heading', { level: 1, name: 'My bookings' })
  await expect(list).toBeVisible()
  await expect(other.getByRole('article')).toContainText('CAM-003')

  // The quick camera actions refresh the shared workshop in both tabs.
  const beforeReserve = await list.elementHandle()
  await button(page, 'Reserve demo camera').click()
  await expect(button(page, 'Cancel reservation')).toBeEnabled()
  await beforeReserve.waitForElementState('hidden', { timeout: 5000 })
  await expect(other).toHaveURL(/peer=1&bookings=1/)
  await expect(list).toBeVisible()
  await expect(other.getByText(/Sam Ellis/)).toBeVisible()
  await expect(other.getByRole('article')).toContainText('CAM-003')

  await other.reload()
  await button(other, 'Book equipment').click()
  const beforeCancel = await field(other, 'Unit').elementHandle()
  await button(page, 'Cancel reservation').click()
  await button(page, 'Confirm cancellation').click()
  await expect(button(page, 'Reserve demo camera')).toBeEnabled()
  await beforeCancel.waitForElementState('hidden', { timeout: 5000 })
  await expect(other).toHaveURL(/\/demo\?peer=1$/)
  await expect(field(other, 'Unit')).toBeVisible()
  await expect(other.getByText(/Sam Ellis/)).toBeVisible()
})

test('a member can finish a move and change accounts directly from My bookings', async ({
  page,
}) => {
  await open(page)
  await button(page, 'Confirm booking').click()
  await button(page, 'Move booking').click()
  await field(page, 'From').selectOption('14')
  await button(page, 'Confirm move').click()
  await expect(page.getByRole('status')).toContainText('Booking moved')
  await expect(button(page, 'Done')).toBeVisible()
  await button(page, 'Done').click()
  await expect(page.getByRole('heading', { level: 1, name: /My bookings/ })).toBeVisible()
  await expect(page.getByRole('article')).toContainText('2 pm – 4 pm')
  await button(page, 'Switch account').click()
  await button(page, 'Sign in as Admin').click()
  await expect(page.getByRole('region', { name: 'Workshop equipment' })).toBeVisible()
  await button(page, 'Import members').click()
  await button(page, 'Preview list').click()
  await expect(button(page, 'Import 180 members')).toBeVisible()
  await button(page, 'Switch account').click()
  await button(page, 'Sign in as Member').click()
  await expect(button(page, 'My bookings (1)')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Import members' })).toHaveCount(0)
})

test('checked-out equipment tells the member how to get help instead of offering changes', async ({
  page,
}) => {
  await open(page)
  await button(page, 'Confirm booking').click()
  await expect(button(page, 'Move booking')).toBeVisible()
  // Simulate the next read after a staff checkout. No loan is created in the demo.
  await page.route('**/api/demo', async (route) => {
    if (route.request().postDataJSON()?.request?.op !== 'view') return route.continue()
    const response = await route.fetch()
    const schedule = await response.json()
    Object.assign(schedule.entries[0], { state: 'out', future: false })
    return route.fulfill({ response, json: schedule })
  })
  const visit = page.getByRole('article').filter({ hasText: 'CAM-001' })
  await expect(visit.getByText('Checked out', { exact: true })).toBeVisible({ timeout: 7500 })
  await expect(visit).toContainText('Ask the workshop desk')
  await expect(button(page, 'Move booking')).toHaveCount(0)
  await expect(button(page, 'Cancel booking')).toHaveCount(0)
})
