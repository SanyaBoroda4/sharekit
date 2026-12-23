import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('searchbox')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
})
test('search a tag, change time, return to that unit and recover from empty results', async ({
  page,
}) => {
  const search = page.getByRole('searchbox')
  await search.fill('CAM-001')
  await search.press('Enter')
  await expect(page.getByRole('article')).toHaveCount(1)
  await page.getByRole('button', { name: 'Mirrorless camera kit', exact: true }).click()
  const modal = page.getByRole('dialog')
  await expect(modal.getByText('CAM-001')).toBeVisible()
  await expect(modal.getByText('CAM-002')).toHaveCount(0)
  await modal.getByRole('button', { name: /·/ }).click()
  await modal.getByLabel('Pickup date').selectOption('1')
  await modal.getByLabel('From').selectOption('10')
  await modal.getByLabel('Until').selectOption('11')
  await modal.getByRole('button', { name: 'Check availability' }).click()
  await expect(modal.getByText('Booked')).toBeVisible()
  await expect(modal.getByRole('button', { name: /Next opening.+12 pm/ })).toBeVisible()
  await modal.getByRole('button', { name: /·/ }).click()
  await modal.getByLabel('From').selectOption('12')
  await modal.getByRole('button', { name: 'Check availability' }).click()
  await expect(modal.getByText('Available', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await search.fill('unknown-qzz')
  await expect(page.getByText('No matching equipment')).toBeVisible()
  await page.getByText('Show all equipment').click()
  await expect(page.getByRole('article')).toHaveCount(12)
})
test('categories, filters, favorites on reload and no horizontal page overflow', async ({
  page,
}) => {
  expect(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth)).toBeTruthy()
  await page.getByRole('button', { name: 'Photography', exact: true }).click()
  await page.getByRole('button', { name: 'Save Mirrorless camera kit' }).click()
  await page.getByRole('button', { name: 'Filters' }).click()
  await page.getByRole('checkbox').check()
  await page.getByLabel('Sort by').selectOption('az')
  await page.getByRole('button', { name: 'Apply filters' }).click()
  await expect(page.locator('.stage .busy')).toHaveCount(0)
  await page.reload()
  await page.getByRole('button', { name: 'Saved equipment, 1' }).click()
  await expect(page.getByRole('article')).toHaveCount(1)
  await page.getByRole('button', { name: 'Unsave Mirrorless camera kit' }).click()
  await expect(page.getByText('Your saved list is empty')).toBeVisible()
})
test('a visitor can get a kit without knowing its name, see details and return', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Ask AI' }).click()
  const modal = page.getByRole('dialog')
  await modal.getByText('Take photos of shiny rings').click()
  await expect(modal.getByText(/with a phone or a camera/)).toBeVisible({ timeout: 12000 })
  await modal.getByRole('button', { name: 'My phone' }).click()
  await expect(modal.getByText('Adjustable phone stand')).toBeVisible()
  await modal.getByText('Tabletop light tent').click()
  await expect(modal.getByText('TNT-001')).toBeVisible()
  await modal.getByRole('button', { name: 'Suggestions' }).click()
  await modal.getByText('Start over').click()
  await expect(modal.getByText('Take photos of shiny rings')).toBeVisible()
  expect(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy()
})
test('when the adviser endpoint fails, use guided matching and keep search usable', async ({
  page,
}) => {
  await page.route('**/api/adviser', (r) => r.abort())
  await page.getByRole('button', { name: 'Describe your project' }).click()
  await page.getByText('Hang a shelf').click()
  await expect(page.getByText('Guided search · AI unavailable')).toBeVisible()
  await expect(page.locator('.suggest')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await page.getByRole('searchbox').fill('tripod')
  await expect(page.getByRole('button', { name: 'Camera tripod', exact: true })).toBeVisible()
})
test('browse all 39 types, load their photos and open highlighted equipment', async ({ page }) => {
  const more = page.getByRole('button', { name: 'Show more equipment' })
  for (let i = 0; i < 3; i++) await more.click()
  await expect(page.getByRole('article')).toHaveCount(39)
  const photos = page.locator('.stage img')
  await photos.evaluateAll((imgs) =>
    Promise.all(
      imgs.map((i) => {
        const img = i as HTMLImageElement
        img.loading = 'eager'
        return img.decode()
      }),
    ),
  )
  await page.getByRole('button', { name: 'Explore Cordless drill kit' }).click()
  await expect(page.getByRole('dialog').getByText('DRL-001')).toBeVisible()
})
