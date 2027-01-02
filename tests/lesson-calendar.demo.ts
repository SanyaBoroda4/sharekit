import { expect, test, type Page } from '@playwright/test'
import { fullyVisible } from './visible-control'
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const field = (p: Page, name: string) => p.getByRole('combobox', { name, exact: true })
const dialog = (p: Page) => p.getByRole('dialog')
const choose = (p: Page, name: string) => dialog(p).getByRole('button', { name, exact: true })
async function requestVan(p: Page) {
  await p.goto('/demo')
  await btn(p, 'Sign in as Member').click()
  await btn(p, 'Book equipment').click()
  await field(p, 'Equipment').selectOption({ label: 'Cargo van' })
  const days = await field(p, 'Workshop date').locator('option:enabled').allTextContents()
  await field(p, 'Workshop date').selectOption({ label: days.at(-2)! })
  await btn(p, 'Request induction').click()
  await expect(p.getByText('Awaiting training', { exact: true })).toBeVisible()
  return days
}
test('an early induction is editable, a draft can be discarded and only the saved hour reaches the trainer', async ({
  page: p,
}) => {
  test.slow()
  const days = await requestVan(p)
  await btn(p, 'Open induction calendar').click()
  await expect(dialog(p).getByRole('heading', { name: 'Choose induction time' })).toBeVisible()
  await expect(
    dialog(p).getByRole('group', { name: 'Workshop dates' }).getByRole('button'),
  ).toHaveCount(15)
  await expect(
    dialog(p).getByRole('button', { name: new RegExp('^' + days.at(-2)) }),
  ).toBeDisabled()
  await expect(dialog(p).getByRole('button', { name: /^Sun,/ }).first()).toBeDisabled()
  await dialog(p)
    .getByRole('button', { name: new RegExp('^' + days[1]) })
    .click()
  await choose(p, '10 am').click()
  await fullyVisible(choose(p, 'Confirm induction'))
  await choose(p, 'Confirm induction').click()
  const scheduled = p.getByText(/Training desk ·/)
  await expect(scheduled).toContainText(days[1] + ' · 10 am – 11 am')
  await btn(p, 'Edit induction time').click()
  await dialog(p)
    .getByRole('button', { name: new RegExp('^' + days[2]) })
    .click()
  await choose(p, '2 pm').click()
  await choose(p, 'Keep original time').click()
  await expect(scheduled).toContainText(days[1] + ' · 10 am – 11 am')
  await btn(p, 'Edit induction time').click()
  await dialog(p)
    .getByRole('button', { name: new RegExp('^' + days[2]) })
    .click()
  await choose(p, '2 pm').click()
  await choose(p, 'Confirm new time').click()
  await expect(scheduled).toContainText(days[2] + ' · 2 pm – 3 pm')
  await p.reload()
  await expect(scheduled).toContainText(days[2] + ' · 2 pm – 3 pm')
  await expect(p.locator('.indPreference')).toContainText(days.at(-2)!)
  await btn(p, 'Switch account').click()
  await btn(p, 'Sign in as Admin').click()
  await expect(
    p
      .getByRole('region', { name: 'Workshop calendar' })
      .getByRole('button', { name: /1 induction/ }),
  ).toHaveCount(1)
  await expect(p.getByRole('article')).toContainText(days[2] + ' · 2 pm – 3 pm')
  await expect(p.getByText('0 reservations', { exact: true })).toBeVisible()
})
test('changing the preferred pickup extends the calendar without granting training or reserving equipment', async ({
  page: p,
}) => {
  const days = await requestVan(p)
  await btn(p, 'Open induction calendar').click()
  await choose(p, 'Edit equipment time').click()
  await dialog(p)
    .getByRole('button', { name: new RegExp('^' + days.at(-1)) })
    .click()
  await choose(p, 'Save equipment time').click()
  await expect(p.locator('.indPreference')).toContainText(days.at(-1)!)
  await expect(p.getByText(/No equipment has been booked/)).toBeVisible()
  await btn(p, 'Open induction calendar').click()
  await expect(
    dialog(p).getByRole('button', { name: new RegExp('^' + days.at(-2)) }),
  ).toBeEnabled()
  await p.keyboard.press('Escape')
  await expect(dialog(p)).toHaveCount(0)
})
test('independent equipment and member searches combine, clear separately and open the matching directory', async ({
  page: p,
}) => {
  await p.goto('/demo')
  await btn(p, 'Sign in as Member').click()
  await btn(p, 'Reserve demo camera').click()
  await expect(p.getByText('Reserved', { exact: true })).toBeVisible()
  await btn(p, 'Switch account').click()
  await btn(p, 'Sign in as Admin').click()
  const member = p.getByRole('searchbox', { name: 'Find member by name' })
  const gear = p.getByRole('searchbox', {
    name: 'Find by asset tag or equipment name',
    exact: true,
  })
  await expect(member).toBeVisible()
  await member.fill('BAKER Ada')
  await expect(btn(p, 'Open CAM-001')).toBeVisible()
  await gear.fill('laser')
  await expect(btn(p, 'Open CAM-001')).toHaveCount(0)
  await btn(p, 'Clear equipment search').click()
  await expect(member).toHaveValue('BAKER Ada')
  await expect(btn(p, 'Open CAM-001')).toBeVisible()
  await member.fill('Reyes')
  await expect(btn(p, 'Open CAM-001')).toHaveCount(0)
  await btn(p, 'Search member directory').click()
  await expect(p.getByRole('searchbox', { name: 'Search by name or email' })).toHaveValue('Reyes')
  await expect(p.locator('.personRow')).toHaveCount(1)
  await expect(p.locator('.personRow')).toContainText('Jordan Reyes')
  await btn(p, 'Switch account').click()
  await btn(p, 'Sign in as Member').click()
  await expect(member).toHaveCount(0)
})
test('a second member takes an hour while the calendar is open, then releases it by moving', async ({
  page: p,
}) => {
  test.slow()
  const days = await requestVan(p)
  const other = await p.context().newPage()
  await other.goto('/demo?peer=1')
  await field(other, 'Equipment').selectOption('LSR')
  await field(other, 'Workshop date').selectOption({ label: days.at(-2)! })
  await btn(other, 'Request induction').click()
  for (const page of [p, other]) {
    await btn(page, 'Open induction calendar').click()
    await dialog(page)
      .getByRole('button', { name: new RegExp('^' + days[1]) })
      .click()
    await choose(page, '11 am').click()
  }
  await choose(other, 'Confirm induction').click()
  await expect(other.getByText(/Training desk · .*11 am/)).toBeVisible()
  await p.bringToFront()
  await expect(choose(p, '11 am')).toBeDisabled({ timeout: 9500 })
  await expect(choose(p, 'Confirm induction')).toBeDisabled()
  await expect(dialog(p).getByRole('alert')).toContainText('unavailable')
  await choose(p, '10 am').click()
  await btn(other, 'Edit induction time').click()
  await choose(other, '1 pm').click()
  await choose(other, 'Confirm new time').click()
  await expect(other.getByText(/Training desk · .*1 pm/)).toBeVisible()
  await p.bringToFront()
  await expect(choose(p, '11 am')).toBeEnabled({ timeout: 9500 })
  await expect(choose(p, '10 am')).toHaveAttribute('aria-pressed', 'true')
  await choose(p, 'Confirm induction').click()
  await expect(p.getByText(/Training desk · .*10 am/)).toBeVisible()
})
test('same-day hours stop at pickup and a saved change unlocks precisely the new interval', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 320, height: 618 })
  await p.goto('/demo')
  await btn(p, 'Sign in as Member').click()
  await btn(p, 'Book equipment').click()
  await field(p, 'Equipment').selectOption('LSR')
  const days = await field(p, 'Workshop date').locator('option:enabled').allTextContents()
  await field(p, 'Workshop date').selectOption({ label: days[2] })
  await field(p, 'From').selectOption('12')
  await field(p, 'Until').selectOption('15')
  await btn(p, 'Request induction').click()
  await btn(p, 'Open induction calendar').click()
  const pickupDay = dialog(p).getByRole('button', { name: new RegExp('^' + days[2]) })
  await pickupDay.click()
  await expect(choose(p, '11 am')).toBeEnabled()
  await expect(choose(p, '12 pm')).toBeDisabled()
  await choose(p, 'Edit equipment time').click()
  await dialog(p).getByRole('combobox', { name: 'From' }).selectOption('14')
  await choose(p, 'Save equipment time').click()
  await expect(p.locator('.indPreference')).toContainText('2 pm – 3 pm')
  await btn(p, 'Open induction calendar').click()
  await pickupDay.click()
  await choose(p, '1 pm').click()
  await expect(choose(p, '2 pm')).toBeDisabled()
  await fullyVisible(choose(p, 'Confirm induction'))
  await choose(p, 'Confirm induction').click()
  await expect(p.getByText(/Training desk · .*1 pm – 2 pm/)).toBeVisible()
})
test('screen changes animate once and respect reduced motion', async ({ page: p }) => {
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  await p.goto('/demo')
  await btn(p, 'Sign in as Member').click()
  await expect(btn(p, 'Book equipment')).toBeVisible()
  await p.evaluate(() => {
    document.addEventListener('animationstart', (e) => {
      if (e.animationName === 'screenArrive') document.body.dataset.entered = 'yes'
    })
  })
  await btn(p, 'Book equipment').click()
  await expect(field(p, 'Equipment')).toBeVisible()
  await expect(p.locator('body')).toHaveAttribute('data-entered', 'yes')
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.evaluate(() => {
    delete document.body.dataset.entered
  })
  await btn(p, 'My equipment').click()
  await expect(btn(p, 'Book equipment')).toBeEnabled()
  await expect(p.locator('body')).not.toHaveAttribute('data-entered', 'yes')
})
