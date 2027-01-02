import { expect, test, type Page } from '@playwright/test'
import { fullyVisible } from './visible-control'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const field = (p: Page, name: string) => p.getByRole('combobox', { name, exact: true })
const people = (p: Page) => field(p, 'Find member by name')
const equipment = (p: Page) => field(p, 'Find by asset tag or equipment name')
async function desk(p: Page) {
  await p.goto('/demo')
  await button(p, 'Sign in as Admin').click()
  await expect(people(p)).toBeVisible()
}
test('Admin can tap a member without bookings, combine an equipment tag and dismiss suggestions', async ({
  page: p,
}) => {
  await desk(p)
  await people(p).fill('bak')
  const ada = p.getByRole('option', { name: /Ada Baker/ })
  await fullyVisible(ada)
  await ada.click()
  await expect(people(p)).toHaveValue('Ada Baker')
  await expect(p.getByRole('listbox')).toHaveCount(0)
  await equipment(p).fill('cam')
  const cam = p.getByRole('option', { name: /CAM-003/ })
  await expect(cam).toBeVisible()
  await cam.click()
  await expect(equipment(p)).toHaveValue('CAM-003')
  await expect(people(p)).toHaveValue('Ada Baker')
  await expect(p.locator('.staffUnit')).toHaveCount(1)
  await expect(p.locator('.staffUnit')).toContainText('CAM-003')
  await people(p).fill('reye')
  await expect(p.getByRole('option', { name: /Jordan Reyes/ })).toBeVisible()
  await people(p).press('Escape')
  await expect(p.getByRole('listbox')).toHaveCount(0)
  await expect(people(p)).toHaveValue('reye')
  await button(p, 'Search member directory').click()
  await expect(p.locator('.personRow')).toHaveCount(1)
  await expect(p.locator('.personRow')).toContainText('Jordan Reyes')
})
test('Admin suggestions support keyboard selection, handle misses and stay out of member sessions', async ({
  page: p,
}) => {
  await desk(p)
  await equipment(p).fill('camera')
  await expect(p.getByRole('listbox')).toBeVisible()
  await equipment(p).press('ArrowDown')
  await equipment(p).press('ArrowDown')
  await equipment(p).press('Enter')
  await expect(equipment(p)).toHaveValue('CAM-002')
  await people(p).fill('Baker AD')
  await expect(p.getByRole('option', { name: /Ada Baker/ })).toBeVisible()
  await people(p).press('ArrowUp')
  await people(p).press('Enter')
  await expect(people(p)).toHaveValue('Ada Baker')
  await people(p).fill('not-a-person')
  await expect(p.getByText('No matching members')).toBeVisible()
  await people(p).fill('ada')
  await expect(p.getByRole('option', { name: /Ada Baker/ })).toBeVisible()
  await button(p, 'Switch account').click()
  await button(p, 'Sign in as Member').click()
  await expect(button(p, 'Book equipment')).toBeVisible()
  await expect(p.getByRole('listbox')).toHaveCount(0)
  await expect(people(p)).toHaveCount(0)
})
test('an unverified induction limits pickup, while prior training verification allows an earlier van move', async ({
  page: p,
}) => {
  test.slow()
  await p.goto('/demo')
  await button(p, 'Sign in as Member').click()
  await button(p, 'Book equipment').click()
  await field(p, 'Equipment').selectOption('VAN')
  const days = await field(p, 'Workshop date').locator('option:enabled').allTextContents()
  await field(p, 'Workshop date').selectOption({ label: days[7] })
  await button(p, 'Request induction').click()
  await button(p, 'Open induction calendar').click()
  const day = (i: number) =>
    p.getByRole('dialog').getByRole('button', { name: new RegExp('^' + days[i]) })
  await day(4).click()
  await button(p, '11 am').click()
  await button(p, 'Confirm induction').click()
  await button(p, 'Edit induction time').click()
  await button(p, 'Edit equipment time').click()
  await expect(day(3)).toBeDisabled()
  await expect(day(4)).toBeDisabled()
  await expect(day(5)).toBeEnabled()
  await expect(p.getByRole('dialog')).toContainText('after your induction')
  await button(p, 'Keep original time').click()
  await button(p, 'Switch account').click()
  await button(p, 'Sign in as Admin').click()
  await button(p, 'Training requests (1)').click()
  await button(p, 'Verify prior training').click()
  await p.getByRole('checkbox', { name: /verified equivalent training/i }).check()
  await button(p, 'Confirm verification').click()
  await expect(p.getByRole('status')).toContainText('Equipment booked')
  await button(p, 'Switch account').click()
  await button(p, 'Sign in as Member').click()
  await button(p, 'Edit booking').click()
  await field(p, 'Workshop date').selectOption({ label: days[3] })
  await button(p, 'Confirm move').click()
  await expect(p.getByRole('article')).toContainText(days[3])
  await p.reload()
  await expect(p.getByRole('article')).toContainText(days[3])
})

test('a short phone viewport leaves the first two matches reachable above the keyboard', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 375, height: 812 })
  await desk(p)
  await equipment(p).click()
  await p.setViewportSize({ width: 375, height: 410 })
  await equipment(p).fill('cam')
  const choices = p.getByRole('listbox').getByRole('option')
  await fullyVisible(choices.nth(1))
  await fullyVisible(p.locator('.deskSearch').filter({ has: equipment(p) }))
  await choices.nth(1).click()
  await expect(equipment(p)).toHaveValue('CAM-002')
  await people(p).fill('ada')
  await fullyVisible(choices.first())
  await fullyVisible(p.locator('.deskSearch').filter({ has: people(p) }))
  await choices.first().click()
  await expect(people(p)).toHaveValue('Ada Baker')
})
test('a delayed Admin lookup cannot follow the user to a member account', async ({
  page,
  context,
}) => {
  await desk(page)
  const other = await context.newPage()
  await other.goto('/demo')
  await expect(button(other, 'Switch account')).toBeVisible()
  let release!: () => void, ready!: () => void
  const delivered = new Promise<void>((resolve) => {
    ready = resolve
  })
  const delayed = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/demo', async (route) => {
    if (route.request().postDataJSON()?.action !== 'memberNames') return route.continue()
    const response = await route.fetch()
    ready()
    await delayed
    await route.fulfill({ response })
  })
  await people(page).fill('reye')
  await delivered
  await button(other, 'Switch account').click()
  await button(other, 'Sign in as Member').click()
  await expect(button(other, 'Book equipment')).toBeVisible()
  release()
  await expect(button(page, 'Book equipment')).toBeVisible()
  await expect(page.locator('body')).not.toContainText('Jordan Reyes')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await other.close()
})
