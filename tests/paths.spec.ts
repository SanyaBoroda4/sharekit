import { expect, test, type Page, type Locator } from '@playwright/test'
import { gear, keys, labels, groups } from '../lib/catalogue'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'See search results' })).toBeEnabled()
})

async function closePanels(page: Page) {
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Close panel' }).click()
  await expect(dialog).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => history.state?.sharekit?.depth ?? 0)).toBe(0)
}

for (const destination of ['Workshop info', 'How it works', 'Add to Home Screen']) {
  test('Menu → ' + destination + ' closes directly to the page', async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 820 })
    const menu = page.getByRole('button', { name: 'Menu', exact: true })
    await menu.click()
    const panel = page.getByRole('dialog')
    await panel.getByRole('button', { name: destination, exact: true }).click()
    await expect(panel.getByRole('heading', { name: destination, exact: true })).toBeVisible()
    await closePanels(page)
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport()
    await expect(menu).toBeFocused()
    // Back remains a one-step action, including after navigating Forward.
    await page.goForward()
    await expect(panel.getByRole('heading', { name: 'ShareKit', exact: true })).toBeVisible()
    await page.goForward()
    await expect(panel.getByRole('heading', { name: destination, exact: true })).toBeVisible()
    await page.goBack()
    await expect(panel.getByRole('heading', { name: 'ShareKit', exact: true })).toBeVisible()
    await closePanels(page)
  })
}

test('Close from a date picker discards the draft and restores the search and focus', async ({
  page,
}) => {
  const search = page.getByRole('searchbox')
  await search.fill('Camera')
  await search.press('Enter')
  const item = page.getByRole('button', { name: 'Mirrorless camera kit', exact: true })
  const time = page.locator('.controls').getByRole('button', { name: /·/ })
  const before = await time.innerText()
  await item.click()
  const panel = page.getByRole('dialog')
  await panel.getByRole('button', { name: /·/ }).click()
  await panel.getByLabel('Pickup date').selectOption('2')
  await closePanels(page)
  await expect(search).toHaveValue('Camera')
  await expect(time).toHaveText(before)
  await expect(item).toBeFocused()
})

test('Close from an assistant suggestion or its picker returns to the page', async ({ page }) => {
  const ask = page.getByRole('button', { name: 'Ask AI' })
  const dialog = page.getByRole('dialog')
  await ask.click()
  const input = dialog.getByRole('textbox', { name: 'Describe your project' })
  await input.fill('CAM-001')
  await input.press('Enter')
  for (const picker of [false, true]) {
    await dialog.locator('.suggest').first().click()
    await expect(dialog.getByRole('heading', { name: 'Mirrorless camera kit' })).toBeVisible()
    if (picker) {
      await dialog.getByRole('button', { name: /·/ }).click()
      await expect(dialog.getByLabel('Pickup date')).toBeVisible()
    }
    await closePanels(page)
    await expect(ask).toBeFocused()
    if (!picker) await ask.click()
  }
})

for (const [index, label] of labels.entries()) {
  test('Browse every equipment card in ' + label, async ({ page }) => {
    const categories = page.getByRole('group', { name: 'Categories' })
    const category = categories.getByRole('button', { name: label, exact: true })
    await category.click()
    await expect(category).toHaveAttribute('aria-pressed', 'true')
    const items = keys.map((key) => gear[key]).filter((item) => item.category === groups[index])
    expect(items.length).toBeGreaterThan(0)
    const cards = page.getByRole('article')
    await expect(cards).toHaveCount(items.length)
    for (const item of items) {
      await test.step(item.name, async () => {
        const open = cards.getByRole('button', { name: item.name, exact: true })
        const card = cards.filter({
          has: page.getByRole('button', { name: item.name, exact: true }),
        })
        await expect(card).toContainText(item.description)
        await expect(card).toContainText(item.area + ' · ' + item.storage)
        await expect(
          card.getByRole('group', { name: item.name + ' by tag' }).getByRole('button'),
        ).toHaveText(item.codes)
        await open.click()
        const panel = page.getByRole('dialog')
        await expect(panel.getByRole('heading', { name: item.name, exact: true })).toBeVisible()
        await expect(panel.locator('.stock strong')).toHaveText(item.codes)
        await expect(panel.getByRole('button', { name: 'Save item', exact: true })).toBeEnabled()
        await closePanels(page)
        await expect(open).toBeFocused()
        await expect(category).toHaveAttribute('aria-pressed', 'true')
      })
    }
    const all = categories.getByRole('button', { name: 'All', exact: true })
    await all.click()
    await expect(all).toHaveAttribute('aria-pressed', 'true')
    await expect(cards).toHaveCount(12)
  })
}

test('Header, workshop, hero and footer routes open the right destination', async ({
  page,
  isMobile,
}) => {
  const header = page.getByRole('banner')
  const main = page.getByRole('main')
  const footer = page.getByRole('contentinfo')
  const panel = page.getByRole('dialog')
  const links: [Locator, string, string][] = [
    [main, 'Northfield Workshop', 'Workshop info'],
    [footer, 'How it works', 'How it works'],
    [footer, 'Add to Home Screen', 'Add to Home Screen'],
  ]
  if (!isMobile) {
    links.push([header, 'Workshop info', 'Workshop info'], [header, 'How it works', 'How it works'])
  }
  for (const [area, button, heading] of links) {
    await area.getByRole('button', { name: button, exact: true }).click()
    await expect(panel.getByRole('heading', { name: heading, exact: true })).toBeVisible()
    await closePanels(page)
  }
  for (const name of ['Cordless drill kit', 'Portable sewing machine', 'Mirrorless camera kit']) {
    const trigger = main.getByRole('button', { name: 'Explore ' + name })
    await trigger.click()
    await expect(panel.getByRole('heading', { name, exact: true })).toBeVisible()
    await closePanels(page)
    await expect(trigger).toBeFocused()
  }
  if (isMobile) await header.getByRole('button', { name: 'Menu', exact: true }).click()
  await (isMobile ? panel : header).getByRole('button', { name: 'Equipment', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Equipment catalogue' })).toBeFocused()
  await page.getByRole('link', { name: 'ShareKit home' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport()
})

test('Filters cancel, apply and reset without dropping the selected category', async ({ page }) => {
  const category = page.getByRole('button', { name: 'Photography', exact: true })
  const filters = page.getByRole('button', { name: /^Filters/ })
  const dialog = page.getByRole('dialog')
  const sort = dialog.getByLabel('Sort by')
  const available = dialog.getByRole('checkbox')
  await category.click()
  await filters.click()
  await available.check()
  await sort.selectOption('az')
  await closePanels(page)
  await filters.click()
  await expect(available).not.toBeChecked()
  await expect(sort).toHaveValue('featured')
  await sort.selectOption('available')
  await available.check()
  await dialog.getByRole('button', { name: 'Apply filters' }).click()
  await expect(page.getByText('Available only', { exact: true })).toBeVisible()
  const counts = await page
    .locator('article span')
    .filter({ hasText: /of \d+ available/ })
    .allTextContents()
  const units = counts.map((text) => parseInt(text, 10))
  expect(units.length).toBeGreaterThan(0)
  expect(units).toEqual([...units].sort((a, b) => b - a))
  await filters.click()
  await dialog.getByRole('button', { name: 'Reset' }).click()
  await expect(page.getByText('Available only', { exact: true })).toHaveCount(0)
  await expect(category).toHaveAttribute('aria-pressed', 'true')
  await filters.click()
  await expect(available).not.toBeChecked()
  await expect(sort).toHaveValue('featured')
  await closePanels(page)
})

test('Every assistant shortcut and follow-up can be selected and restarted', async ({ page }) => {
  const entry = page.getByRole('button', { name: 'Describe your project' })
  await entry.click()
  const dialog = page.getByRole('dialog')
  const prompt = dialog.getByRole('textbox', { name: 'Describe your project' })
  const send = dialog.getByRole('button', { name: 'Send' })
  const button = (name: string) => dialog.getByRole('button', { name, exact: true })
  for (const [question, answer, item] of [
    ['Hang a shelf', '', 'Cordless drill kit'],
    ['Host a movie night', '', 'Portable projector'],
    ['Take photos of shiny rings', 'My phone', 'Tabletop light tent'],
    ['Take photos of shiny rings', 'A camera', 'Tabletop light tent'],
    ['cut plywood', 'Straight cuts', 'Circular saw'],
    ['cut plywood', 'Curved shapes', 'Jigsaw'],
    ['Repair my bike', 'The front wheel', ''],
    ['Repair my bike', 'The brakes', ''],
  ]) {
    await test.step([question, answer].join(' '), async () => {
      await expect(send).toBeDisabled()
      if (question === 'cut plywood' || question === 'Repair my bike') {
        await prompt.fill(question)
        await send.click()
      } else await button(question).click()
      if (answer) await button(answer).click()
      if (item) await expect(dialog.locator('.suggest').first()).toContainText(item)
      else await expect(dialog.locator('.reply')).toContainText(/staff|desk/i)
      await button('Start over').click()
      await expect(button('Hang a shelf')).toBeVisible()
      await expect(prompt).toHaveValue('')
    })
  }
  await closePanels(page)
  await expect(entry).toBeFocused()
})

test('Opening a new panel straight after Close never reopens the menu', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  const panel = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await panel.getByRole('button', { name: 'Workshop info' }).click()
  await page.evaluate(() => {
    const go = history.go.bind(history)
    history.go = (delta) => {
      history.go = go
      window.addEventListener('finish-menu-close', () => go(delta), { once: true })
    }
  })
  await panel.getByRole('button', { name: 'Close panel' }).click()
  await expect(panel).toHaveCount(0)
  await page.getByRole('button', { name: 'Ask AI' }).click()
  await page.evaluate(() => window.dispatchEvent(new Event('finish-menu-close')))
  await expect.poll(() => page.evaluate(() => history.state?.sharekit?.depth)).toBe(1)
  await expect(panel.getByRole('textbox', { name: 'Describe your project' })).toBeVisible()
  await page.goBack()
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport()
})
