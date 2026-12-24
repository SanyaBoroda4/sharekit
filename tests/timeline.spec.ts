import { expect, test, type Page } from '@playwright/test'

async function openItem(page: Page, tag: string, start: number, end: number) {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'See search results' })).toBeEnabled()
  const search = page.getByRole('searchbox')
  await search.fill(tag)
  await search.press('ArrowDown')
  await search.press('Enter')
  const detail = page.getByRole('dialog')
  await expect(detail.getByText(tag, { exact: true })).toBeVisible()
  await detail.getByRole('button', { name: /·/ }).click()
  await detail.getByLabel('Pickup date').selectOption('1')
  await detail.getByLabel('From').selectOption(String(start))
  await detail.getByLabel('Until').selectOption(String(end))
  await detail.getByRole('button', { name: 'Check availability' }).click()
  const from = detail.getByRole('slider', { name: 'Start time' })
  const until = detail.getByRole('slider', { name: 'End time' })
  await expect(until).toHaveValue(String(end), { timeout: 2000 })
  return { detail, from, until }
}

test('drag both ends of a printer visit and keep the interval in the date picker', async ({
  page,
}) => {
  const { detail, from, until } = await openItem(page, 'FDM-001', 14, 15)
  const track = detail.locator('.timeTicks')
  await track.scrollIntoViewIfNeeded()
  await detail.locator('.panel').evaluate(async (el) => {
    await Promise.allSettled(el.getAnimations().map((a) => a.finished))
  })
  const { x, y, width, height } = (await track.boundingBox())!
  const at = (h: number) => x + ((h - 9) * width) / 9
  async function drag(a: number, b: number) {
    await page.mouse.move(at(a), y + height / 2)
    await page.mouse.down()
    await page.mouse.move(at(b), y + height / 2, { steps: 8 })
    await page.mouse.up()
  }
  await drag(15, 17)
  await expect(from).toHaveValue('14')
  await expect(until).toHaveValue('17')
  await drag(14, 13)
  await expect(from).toHaveValue('13')
  await expect(until).toHaveValue('17')
  await expect(detail.locator('.timeline')).toContainText('4 hours')
  await detail.getByRole('button', { name: /1 pm.*5 pm/ }).click()
  await expect(detail.getByLabel('From')).toHaveValue('13')
  await expect(detail.getByLabel('Until')).toHaveValue('17')
})

test('a booked hour anywhere in the interval prevents the exact camera and kit being offered', async ({
  page,
}) => {
  const { detail, from, until } = await openItem(page, 'CAM-001', 9, 10)
  const timeline = detail.locator('.timeline')
  await expect(timeline).toContainText('1 available')
  await until.press('ArrowRight')
  await expect(timeline).toContainText('Unavailable')
  await expect(detail.getByText('Booked', { exact: true })).toBeVisible()
  await expect(detail.getByRole('button', { name: 'Save kit' })).toHaveCount(0)
  await until.press('End')
  await expect(until).toHaveValue('18')
  await expect(timeline).toContainText('9 hours')
  await expect(timeline).toContainText('Unavailable')
  await timeline.getByLabel('From').selectOption('12')
  await expect(from).toHaveValue('12')
  await expect(timeline).toContainText('1 available')
  await until.press('Home')
  await expect(until).toHaveValue('13')
  await expect(detail.getByRole('button', { name: 'Save kit' })).toBeVisible()
  await timeline.getByLabel('Until').selectOption('16')
  await expect(until).toHaveValue('16')
  await expect(from).toHaveValue('12')
  await from.press('End')
  await expect(from).toHaveValue('17')
  await expect(until).toHaveValue('18')
})
