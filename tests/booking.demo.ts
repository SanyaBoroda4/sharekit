import { test, expect, type Page } from '@playwright/test'

function button(p: Page, name: string) {
  return p.getByRole('button', { name, exact: true })
}
async function member(page: Page) {
  await page.goto('/demo')
  await button(page, 'Sign in as Member').click()
  await button(page, 'Book equipment').click()
  await expect(button(page, 'Confirm booking')).toBeEnabled()
}
async function desk(page: Page) {
  await button(page, 'My equipment').click()
  await button(page, 'Switch account').click()
  await button(page, 'Sign in as Admin').click()
  await button(page, 'Schedule & training').click()
  await expect(button(page, 'Schedule maintenance')).toBeEnabled()
}
async function backToMember(page: Page) {
  await button(page, 'Pickup desk').click()
  await button(page, 'Switch account').click()
  await button(page, 'Sign in as Member').click()
  await button(page, 'Book equipment').click()
  await expect(page.getByRole('heading', { name: 'My bookings' })).toBeVisible()
}
test('a maintained unit has an alternative and a confirmation reaches the same staff calendar', async ({
  page,
}) => {
  await member(page)
  await page.getByRole('combobox', { name: 'Unit', exact: true }).selectOption('CAM-002')
  await expect(page.getByText('Under maintenance', { exact: true })).toBeVisible()
  await expect(button(page, 'Confirm booking')).toBeDisabled()
  await page.getByRole('button', { name: /Next opening/ }).click()
  await expect(page.getByRole('combobox', { name: 'From', exact: true })).toHaveValue('12')
  await button(page, 'Confirm booking').click()
  await expect(page.getByRole('status')).toContainText('Booking confirmed')
  await expect(page.getByRole('article')).toContainText('12 pm – 2 pm Eastern time')
  await expect(page.getByText('2 of 3 bookings left')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await desk(page)
  const row = page.getByRole('article').filter({ hasText: 'Ada Baker' })
  await expect(row).toContainText('CAM-002')
  await button(page, 'Release block').click()
  await expect(page.getByText('Maintenance released.')).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(1)
})
test('two fictional members see only anonymous overlapping selections, then one confirmation', async ({
  page,
  context,
}) => {
  await member(page)
  const other = await context.newPage()
  await other.goto('/demo?peer=1')
  await expect(other.getByText('Sam Ellis')).toBeVisible()
  const notice = 'Another member is considering this time.'
  for (const p of [other, page])
    await expect(p.getByText(notice, { exact: false })).toBeVisible({ timeout: 6500 })
  await other.getByRole('combobox', { name: 'From', exact: true }).selectOption('12')
  await expect(page.getByText(notice, { exact: false })).toHaveCount(0, { timeout: 6500 })
  await other.getByRole('combobox', { name: 'From', exact: true }).selectOption('11')
  await expect(page.getByText(notice, { exact: false })).toBeVisible({ timeout: 6500 })
  await button(page, 'Confirm booking').click()
  await expect(other.getByText('Already booked')).toBeVisible({ timeout: 6500 })
  await expect(other.getByRole('button', { name: /Next opening/ })).toContainText('12 pm')
  await expect(other.locator('body')).not.toContainText('Ada Baker')
  await expect(other.getByRole('article')).toHaveCount(0)
  await other.close()
})
test('revoking training flags an existing reservation and prevents clearance', async ({ page }) => {
  await member(page)
  await page.getByRole('combobox', { name: 'Equipment', exact: true }).selectOption('LSR')
  await expect(page.getByText(/Training is required/)).toBeVisible()
  await expect(button(page, 'Confirm booking')).toBeDisabled()
  await desk(page)
  await page.getByRole('combobox', { name: 'Equipment', exact: true }).selectOption('LSR')
  await button(page, 'Grant training').click()
  await expect(button(page, 'Revoke training')).toBeVisible()
  await backToMember(page)
  await page.getByRole('combobox', { name: 'Equipment', exact: true }).selectOption('LSR')
  await button(page, 'Confirm booking').click()
  await expect(page.getByRole('article')).toContainText('LSR-001')
  await desk(page)
  await page.getByRole('combobox', { name: 'Equipment', exact: true }).selectOption('LSR')
  await button(page, 'Revoke training').click()
  await expect(page.getByRole('article').filter({ hasText: 'LSR-001' })).toContainText(
    'Training is required',
  )
  await button(page, 'Check pickup clearance').click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Training is required')
  await button(page, 'Pickup desk').click()
  await button(page, 'Switch account').click()
  await button(page, 'Sign in as Member').click()
  await button(page, 'My bookings (1)').click()
  const laser = page.getByRole('article').filter({ hasText: 'LSR-001' })
  await expect(laser).toContainText('Training is required')
  await laser.getByRole('button', { name: 'Cancel booking' }).click()
  await button(page, 'Confirm cancellation').click()
  await expect(page.getByRole('status')).toContainText('Booking cancelled')
  await expect(page.getByRole('article')).toHaveCount(0)
  await expect(page.getByText('3 of 3 bookings left')).toBeVisible()
})
test('a booking that starts during cancellation explains the cutoff and keeps the reservation', async ({
  page,
}) => {
  await member(page)
  await button(page, 'Confirm booking').click()
  await button(page, 'Cancel booking').click()
  await expect(button(page, 'Confirm cancellation')).toBeVisible()

  // Simulate the workshop clock crossing the start while the prompt is open.
  await page.route('**/api/demo', async (route) => {
    if (route.request().postDataJSON()?.request?.op !== 'view') return route.continue()
    const response = await route.fetch()
    const schedule = await response.json()
    schedule.entries[0].future = false
    return route.fulfill({ response, json: schedule })
  })
  const booking = page.getByRole('article')
  await expect(booking.getByText('In progress', { exact: true })).toBeVisible({ timeout: 7500 })
  await expect(booking).toContainText('You can only move or cancel a booking before it starts.')
  await expect(booking).toContainText('CAM-001')
  await expect(page.getByRole('heading', { name: 'Upcoming', exact: true })).toHaveCount(0)
  for (const name of ['Move booking', 'Cancel booking', 'Confirm cancellation']) {
    await expect(button(page, name)).toHaveCount(0)
  }
  await expect(page.getByText('2 of 3 bookings left')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
})
test('a lost confirmation retries the same key without consuming another place', async ({
  page,
}) => {
  await member(page)
  let dropped = false
  await page.route('**/api/demo', async (route) => {
    if (!dropped && route.request().postDataJSON()?.request?.op === 'reserve') {
      dropped = true
      await route.fetch()
      return route.abort()
    }
    return route.continue()
  })
  await button(page, 'Confirm booking').click()
  await button(page, 'Retry same request').click()
  await expect(page.getByRole('status')).toContainText('Booking confirmed')
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(page.getByText('2 of 3 bookings left')).toBeVisible()
})
