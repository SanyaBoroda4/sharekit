import { expect, test, type Locator, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const field = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true })

async function member(page: Page) {
  await page.goto('/demo')
  await button(page, 'Sign in as Member').click()
  await expect(button(page, 'Book equipment')).toBeVisible()
}

async function openMenu(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'My bookings' })).toBeVisible()
  await pressInView(button(page, 'Menu'))
  return page.getByRole('dialog')
}

// Playwright's normal click can silently scroll a missing control into view.
async function pressInView(control: Locator) {
  await expect(control).toBeInViewport({ ratio: 0.99 })
  await expect(control).toBeEnabled()
  if (test.info().project.use.hasTouch) await control.tap()
  else await control.click()
}

async function tapHour(page: Page, label: string) {
  const slot = button(page, label + ' · Free')
  if (test.info().project.use.hasTouch) await slot.tap()
  else await slot.click()
}

test('a member can see their role in Menu and switch to the desk and back', async ({ page }) => {
  await member(page)
  const menu = await openMenu(page)
  await expect(menu).toContainText('Signed in as Member')
  const change = menu.getByRole('button', { name: 'Switch account' })
  await expect.poll(async () => (await change.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await pressInView(change)
  await pressInView(button(page, 'Sign in as Admin'))
  await expect(page.getByRole('heading', { name: 'Pickup desk' })).toBeVisible()
  await expect(button(page, 'Book equipment')).toHaveCount(0)
  await pressInView(button(page, 'Switch account'))
  await pressInView(button(page, 'Sign in as Member'))
  await expect(button(page, 'Book equipment')).toBeVisible()
  await expect(button(page, 'Schedule & training')).toHaveCount(0)
})

test('a small phone can reach both accounts from a fresh homepage without scrolling', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await pressInView(button(page, 'Menu'))
  const menu = page.getByRole('dialog')
  await pressInView(menu.getByRole('link', { name: /Choose account/ }))
  await expect(button(page, 'Sign in as Member')).toBeInViewport({ ratio: 0.99 })
  await pressInView(button(page, 'Sign in as Admin'))
  await pressInView(button(page, 'Switch account'))
  await pressInView(button(page, 'Sign in as Member'))
  const signedIn = await openMenu(page)
  await pressInView(signedIn.getByRole('button', { name: 'Switch account' }))
  await pressInView(button(page, 'Sign in as Admin'))
  await expect(button(page, 'Schedule & training')).toBeVisible()
})

test('a failed switch stays in the menu and can be retried', async ({ page }) => {
  await member(page)
  const menu = await openMenu(page)
  const change = menu.getByRole('button', { name: 'Switch account' })
  await page.route('**/api/demo', (route) =>
    route.request().method() === 'POST' ? route.abort() : route.continue(),
  )
  await pressInView(change)
  await expect(menu.getByRole('alert')).toContainText('Couldn’t switch accounts')
  await expect(button(page, 'Sign in as Admin')).toHaveCount(0)
  await page.unroute('**/api/demo')
  await pressInView(change)
  await expect(button(page, 'Sign in as Admin')).toBeVisible()
})

test('on Move booking, 10 then 3 selects five hours and waits for confirmation', async ({ page }) => {
  await member(page)
  await button(page, 'Book equipment').click()
  await field(page, 'Unit').selectOption('CAM-003')
  await field(page, 'Until').selectOption('16')
  await button(page, 'Confirm booking').click()
  const saved = page.getByRole('article').filter({ hasText: 'CAM-003' })
  await expect(saved).toContainText('10 am – 4 pm')
  await expect(saved).toContainText('Confirmed')
  await expect(button(page, 'Book equipment')).toHaveCount(0)
  await expect(button(page, 'Confirm booking')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Browse equipment' })).toBeVisible()
  await button(page, 'Move booking').click()
  await tapHour(page, '10 am')
  await tapHour(page, '3 pm')
  await expect(field(page, 'From')).toHaveValue('10')
  await expect(field(page, 'Until')).toHaveValue('15')
  await expect(page.locator('.planTimeline [aria-pressed="true"]')).toHaveCount(5)
  await expect(saved).toContainText('10 am – 4 pm')
  await button(page, 'Confirm move').click()
  await expect(page.getByRole('status')).toContainText('Booking moved')
  await expect(saved).toContainText('10 am – 3 pm')
  await button(page, 'My bookings').click()
  await expect(saved).toContainText('10 am – 3 pm')
})

test('an earlier tap restarts the range and manual edits clear an unfinished selection', async ({
  page,
}) => {
  await member(page)
  await button(page, 'Book equipment').click()
  await field(page, 'Unit').selectOption('CAM-003')
  await tapHour(page, '2 pm')
  await tapHour(page, '10 am')
  await tapHour(page, '3 pm')
  await expect(field(page, 'From')).toHaveValue('10')
  await expect(field(page, 'Until')).toHaveValue('15')
  await tapHour(page, '11 am')
  await field(page, 'Until').selectOption('12')
  await tapHour(page, '2 pm')
  await expect(field(page, 'From')).toHaveValue('14')
  await button(page, '6 pm · Closing time').click()
  await expect(field(page, 'Until')).toHaveValue('18')
  await expect(page.getByRole('article')).toHaveCount(0)
})

test('a range with free endpoints cannot bridge a maintenance block', async ({ page }) => {
  await member(page)
  await button(page, 'Book equipment').click()
  await field(page, 'Unit').selectOption('CAM-002')
  await expect(button(page, '10 am · Maintenance')).toBeVisible()
  await tapHour(page, '9 am')
  await tapHour(page, '1 pm')
  await expect(field(page, 'From')).toHaveValue('9')
  await expect(field(page, 'Until')).toHaveValue('13')
  await expect(page.getByText('Under maintenance', { exact: true })).toBeVisible()
  await expect(button(page, 'Confirm booking')).toBeDisabled()
  await tapHour(page, '12 pm')
  await tapHour(page, '1 pm')
  await expect(button(page, 'Confirm booking')).toBeEnabled()
})

test('equipment hours and the one-hour induction stay separate for new and pending requests', async ({
  page,
}) => {
  await member(page)
  await button(page, 'Book equipment').click()
  await field(page, 'Equipment').selectOption('LSR')
  await field(page, 'Workshop date').selectOption({ index: 2 })
  await field(page, 'From').selectOption('10')
  await field(page, 'Until').selectOption('17')
  await expect(page.getByRole('heading', { name: 'Equipment time' })).toBeVisible()
  await expect(page.locator('.planWhen')).toContainText('1-hour induction')
  await expect(page.locator('.planWhen')).toContainText('before pickup')
  await expect(button(page, 'Confirm booking')).toBeDisabled()
  await button(page, 'Request induction').click()
  const request = page.getByRole('region', { name: 'Induction updates' })
  await expect(request).toContainText('Preferred equipment use')
  await expect(request).toContainText('10 am – 5 pm')
  await expect(request).toContainText('1-hour induction')
  await button(page, 'My equipment').click()
  await button(page, 'Book equipment').click()
  await field(page, 'Equipment').selectOption('LSR')
  await field(page, 'Workshop date').selectOption({ index: 1 })
  await field(page, 'From').selectOption('12')
  await field(page, 'Until').selectOption('15')
  await expect(page.locator('.planWhen')).toContainText('1-hour induction')
  await expect(page.locator('.indAsk')).toContainText('10 am – 5 pm')
  await expect(button(page, 'Request induction')).toHaveCount(0)
  await button(page, 'View training request').click()
  await expect(request).toContainText('10 am – 5 pm')
  await expect(request).not.toContainText('12 pm – 3 pm')
  await expect(request).toContainText('No equipment has been booked')
})
