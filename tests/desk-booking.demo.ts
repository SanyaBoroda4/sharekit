import { test, expect, type Page } from '@playwright/test'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const picker = (p: Page) => p.getByRole('combobox', { name: 'Equipment', exact: true })

test('a safety hold stops release, but a cargo bike never asks for a van driver licence', async ({
  page,
}) => {
  await page.goto('/demo')
  await button(page, 'Sign in as Member').click()
  await button(page, 'Book equipment').click()
  await picker(page).selectOption('BIK')
  await button(page, 'Confirm booking').click()
  await expect(page.getByRole('article')).toContainText('BIK-001')
  await button(page, 'My equipment').click()
  await button(page, 'Switch account').click()
  await button(page, 'Sign in as Admin').click()
  await button(page, 'Schedule & training').click()
  await picker(page).selectOption('BIK')
  await expect(page.getByText(/Original licence/)).toHaveCount(0)
  await expect(button(page, 'Check pickup clearance')).toBeEnabled()
  await button(page, 'Place safety hold').click()
  await expect(page.getByRole('status')).toContainText('1 booking affected.')
  await expect(page.getByRole('article').filter({ hasText: 'BIK-001' })).toContainText(
    'Safety hold',
  )
  await button(page, 'Check pickup clearance').click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Safety hold')
  await button(page, 'Lift safety hold').click()
  await button(page, 'Check pickup clearance').click()
  await expect(page.getByRole('status')).toContainText('Clearance checked')
})

test('an interrupted availability check blocks confirmation until reconnection', async ({
  page,
}) => {
  await page.goto('/demo')
  await button(page, 'Sign in as Member').click()
  await button(page, 'Book equipment').click()
  await expect(button(page, 'Confirm booking')).toBeEnabled()
  await page.route('**/api/demo', (route) => route.abort())
  await page.getByRole('combobox', { name: 'Until', exact: true }).selectOption('13')
  await expect(page.getByText(/Connection interrupted/)).toBeVisible()
  await expect(button(page, 'Confirm booking')).toBeDisabled()
  await page.unroute('**/api/demo')
  await button(page, 'Refresh now').click()
  await expect(button(page, 'Confirm booking')).toBeEnabled()
  await expect(page.getByText('3 hr available')).toBeVisible()
})
