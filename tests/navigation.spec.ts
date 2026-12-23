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
