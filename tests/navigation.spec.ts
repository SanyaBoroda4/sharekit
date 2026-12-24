import { expect, test } from '@playwright/test'

for (const name of ['ShareKit home', 'Skip to equipment']) {
  test(`${name} keeps search and selected time through panel navigation`, async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'See search results' })).toBeEnabled()
    await page.getByRole('link', { name }).press('Enter')
    const search = page.getByRole('searchbox')
    await search.fill('camera')
    await search.press('Enter')
    const item = page.getByRole('button', { name: 'Mirrorless camera kit', exact: true })
    await item.click()
    const panel = page.getByRole('dialog')
    await panel.getByRole('button', { name: /·/ }).click()
    await panel.getByLabel('Pickup date').selectOption('1')
    await panel.getByLabel('From').selectOption('10')
    await panel.getByLabel('Until').selectOption('12')
    await panel.getByRole('button', { name: 'Check availability' }).click()
    await expect(panel.getByRole('button', { name: /10 am.*12 pm/ })).toBeVisible()
    await expect.poll(() => page.evaluate(() => history.state?.sharekit?.depth)).toBe(1)
    await panel.getByRole('button', { name: 'Close panel' }).click()
    await expect.poll(() => page.evaluate(() => history.state?.sharekitResults)).toBe(true)
    await expect(search).toHaveValue('camera')
    await expect(item).toBeFocused()
    const catalogue = page.getByRole('region', { name: 'Equipment catalogue' })
    await expect(catalogue.getByRole('button', { name: /10 am.*12 pm/ })).toBeVisible()
  })
}

test('Saved uses browser Back and Forward without losing the previous catalogue', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'See search results' })).toBeEnabled()
  const search = page.getByRole('searchbox')
  await search.fill('Camera')
  await search.press('Enter')
  const category = page.getByRole('button', { name: 'Photography', exact: true })
  await category.click()
  await page.getByRole('button', { name: 'Filters' }).click()
  await page.getByLabel('Sort by').selectOption('az')
  await page.getByRole('button', { name: 'Apply filters' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const first = page.getByRole('article').first()
  await expect(first).toContainText('Action camera kit')
  const saved = page.getByRole('button', { name: 'Saved equipment, 0' })
  await saved.scrollIntoViewIfNeeded()
  const top = await page.evaluate(() => window.scrollY)
  await saved.click()
  const heading = page.getByRole('heading', { name: 'Saved equipment', exact: true })
  await expect(heading).toBeInViewport()
  await page.goBack()
  await expect(search).toHaveValue('Camera')
  await expect(category).toHaveAttribute('aria-pressed', 'true')
  await expect(first).toContainText('Action camera kit')
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(top, 0)
  await page.goForward()
  await expect(heading).toBeInViewport()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(search).toHaveValue('Camera')
  await expect(first).toContainText('Action camera kit')
  await expect(saved).toBeFocused()
})

test('Saved restores expanded results and the exact offset when opened from the keyboard', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'See search results' })).toBeEnabled()
  await page.getByRole('button', { name: 'Show more equipment' }).click()
  await expect(page.getByRole('article')).toHaveCount(24)
  const saved = page.getByRole('button', { name: 'Saved equipment, 0' })
  await saved.focus()
  const position = await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight - innerHeight - 120)
    return scrollY
  })
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Saved equipment' })).toBeInViewport()
  await saved.click()
  await expect(page.getByRole('article')).toHaveCount(24)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(position, 0)
})

test('Saved can still go back after reloading with details open', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore Mirrorless camera kit' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'See search results' })).toBeEnabled()
  const saved = page.getByRole('button', { name: 'Saved equipment, 0' })
  await saved.click()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Explore equipment' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('delayed history traversal cannot undo Browse equipment from the footer', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('contentinfo').getByRole('button', { name: 'How it works' }).click()
  await page.evaluate(() => {
    const go = history.go.bind(history)
    history.go = (delta) => {
      history.go = go
      window.addEventListener('continue-history', () => go(delta), { once: true })
    }
  })
  await page.getByRole('button', { name: 'Browse equipment' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const top = await page.evaluate(async () => {
    const frame = () => new Promise((done) => requestAnimationFrame(done))
    await frame()
    await frame()
    await new Promise((done) => {
      window.addEventListener('popstate', done, { once: true })
      window.dispatchEvent(new Event('continue-history'))
    })
    await frame()
    await frame()
    return document.getElementById('equipment')!.getBoundingClientRect().top
  })
  expect(Math.abs(top)).toBeLessThanOrEqual(1)
  await expect(page.getByRole('region', { name: 'Equipment catalogue' })).toBeFocused()
})

test('double-click and a drag from text do not count as a backdrop click', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 860 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'See search results' })).toBeEnabled()
  await page.getByRole('button', { name: 'Cordless drill kit', exact: true }).dblclick()
  const modal = page.getByRole('dialog')
  await expect(modal).toBeVisible()
  const title = (await modal.getByRole('heading').boundingBox())!
  await page.mouse.move(title.x + 55, title.y + 15)
  await page.mouse.down()
  await page.mouse.move(90, title.y + 15, { steps: 10 })
  await page.mouse.up()
  await expect(modal).toBeVisible()
  await page.mouse.click(65, 160)
  await expect(modal).toHaveCount(0)
})
