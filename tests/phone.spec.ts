import { expect, test, type Locator, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'See search results' })).toBeEnabled()
})

// Chromium injects a finger through the browser's input system, including scroll
// arbitration. WebKit replays DOM touch events to test our handler, not iOS itself.
async function swipe(
  page: Page,
  target: Locator,
  dx: number,
  dy: number,
  options: { edge?: number; cancel?: boolean; fromLeft?: boolean; uncancelable?: boolean } = {},
) {
  await expect(target).toBeVisible()
  await target.evaluate(async (element) => {
    const panel = element.closest('.panel')
    await Promise.allSettled((panel?.getAnimations() ?? []).map((a) => a.finished))
  })
  const box = (await target.boundingBox())!
  const x = options.edge ?? box.x + (options.fromLeft ? 6 : box.width / 2)
  const y = box.y + box.height / 2
  expect(y, 'the initial contact must be on screen').toBeGreaterThanOrEqual(0)
  expect(y, 'the initial contact must be on screen').toBeLessThan(page.viewportSize()!.height)
  const points = Array.from({ length: 9 }, (_, i) => ({ x: x + (dx * i) / 8, y: y + (dy * i) / 8 }))
  if (page.context().browser()?.browserType().name() === 'chromium') {
    const session = await page.context().newCDPSession(page)
    try {
      for (const [i, point] of points.entries()) {
        await session.send('Input.dispatchTouchEvent', {
          type: i === 0 ? 'touchStart' : 'touchMove',
          touchPoints: [point],
        })
      }
      await session.send('Input.dispatchTouchEvent', {
        type: options.cancel ? 'touchCancel' : 'touchEnd',
        touchPoints: [],
      })
    } finally {
      await session.detach()
    }
  } else {
    return page.evaluate(
      ({ points, cancel, uncancelable }) => {
        const hit = document.elementFromPoint(points[0].x, points[0].y)!
        let prevented = false
        const send = (name: string, point: { x: number; y: number }, end = false) => {
          const finger = { identifier: 1, clientX: point.x, clientY: point.y, target: hit }
          const event = new Event(name, { bubbles: true, cancelable: !uncancelable })
          Object.assign(event, { touches: end ? [] : [finger], changedTouches: [finger] })
          if (!hit.dispatchEvent(event)) prevented = true
        }
        points.forEach((p, i) => send(i ? 'touchmove' : 'touchstart', p))
        send(cancel ? 'touchcancel' : 'touchend', points.at(-1)!, true)
        return { prevented }
      },
      { points, cancel: options.cancel, uncancelable: options.uncancelable },
    )
  }
}

test('Home Screen help is visible at the top and explains Safari and the protected preview', async ({
  page,
}) => {
  const install = page.getByRole('main').getByRole('button', { name: /Add to Home Screen/ })
  await expect(install).toBeInViewport()
  await install.tap()
  const dialog = page.getByRole('dialog')
  for (const label of [
    'Open in Safari',
    'Northfield Workshop',
    'Edit Actions',
    'Open as Web App',
  ]) {
    await expect(dialog).toContainText(label)
  }
  await expect(dialog.getByRole('button', { name: 'Install ShareKit' })).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
  await dialog.getByRole('button', { name: 'Close panel' }).tap()
  await expect(install).toHaveCount(0)
})

test('swiping right from the left edge returns one panel at a time and preserves search', async ({
  page,
}) => {
  const search = page.getByRole('searchbox')
  await search.fill('Camera')
  await page.getByRole('button', { name: 'See search results' }).tap()
  const card = page.getByRole('button', { name: 'Mirrorless camera kit', exact: true })
  await card.tap()
  const modal = page.getByRole('dialog')
  await modal.getByRole('button', { name: /·/ }).tap()
  await expect(modal.getByLabel('Pickup date')).toBeVisible()
  await swipe(page, modal.locator('h2'), 135, 8, { edge: 36 })
  await expect(modal.getByRole('heading', { name: 'Mirrorless camera kit' })).toBeVisible()
  // Tapping the date can scroll the item title off screen. Use the sticky
  // header for the height of the edge gesture even in a scrolled panel.
  await modal.locator('.panel').evaluate((el) => (el.scrollTop = el.scrollHeight))
  await expect(modal.locator('.panelTop')).toBeInViewport()
  await swipe(page, modal.locator('.panelTop'), 140, 5, { edge: 36 })
  await expect(modal).toHaveCount(0)
  await expect(card).toBeFocused()
  await expect(search).toHaveValue('Camera')
  await expect(card).toBeInViewport()
  await expect.poll(() => page.evaluate(() => history.state?.sharekit?.depth ?? 0)).toBe(0)
  await swipe(page, page.getByRole('heading', { name: 'Search results' }), 142, 5, { edge: 36 })
  await expect(search).toBeInViewport()
  await expect(search).toHaveValue('Camera')
})

test('a swipe in the left margin of results also goes back to the field', async ({ page }) => {
  const search = page.getByRole('searchbox')
  await search.fill('Camera')
  await search.press('Enter')
  const heading = page.getByRole('heading', { name: 'Search results' })
  await expect(heading).toBeInViewport()
  await expect(search).not.toBeInViewport()
  await swipe(page, heading, 145, 4, { edge: 8 })
  await expect(search).toBeInViewport()
  await expect(search).toHaveValue('Camera')
})

test('A swipe steps back to Menu while Close returns directly to Saved', async ({ page }) => {
  const saved = page.getByRole('button', { name: 'Saved equipment, 0' })
  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  const dialog = page.getByRole('dialog')
  await saved.tap()
  await expect(page.getByRole('heading', { name: 'Saved equipment' })).toBeInViewport()
  await menu.tap()
  const info = dialog.getByRole('button', { name: 'Workshop info' })
  await info.tap()
  await swipe(page, dialog.getByRole('heading', { name: 'Workshop info' }), 155, 3, { edge: 36 })
  await expect(info).toBeVisible()
  await info.tap()
  await dialog.getByRole('button', { name: 'Close panel' }).tap()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Saved equipment' })).toBeVisible()
  await expect(menu).toBeFocused()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Explore equipment' })).toBeVisible()
  await expect(dialog).toHaveCount(0)
})

test('Saved opened from home accepts an edge swipe even with an empty list', async ({ page }) => {
  const saved = page.getByRole('button', { name: 'Saved equipment, 0' })
  await saved.tap()
  const empty = page.getByRole('heading', { name: 'Your saved list is empty' })
  await expect(empty).toBeInViewport()
  await swipe(page, empty, 155, 6, { edge: 8, cancel: true })
  await expect(empty).toBeInViewport()
  await swipe(page, empty, 28, 4, { edge: 8 })
  await expect(empty).toBeInViewport()
  await swipe(page, empty, 148, 4, { edge: 8 })
  await expect(page.getByRole('heading', { name: 'Explore equipment' })).toBeVisible()
  await expect(saved).toBeInViewport()
  await expect(saved).toBeFocused()
})

test('Saved leaves category scrolling alone and accepts a swipe at the footer', async ({
  page,
  browserName,
}) => {
  const saved = page.getByRole('button', { name: 'Saved equipment, 0' })
  await saved.tap()
  const heading = page.getByRole('heading', { name: 'Saved equipment' })
  await expect(heading).toBeInViewport()
  const categories = page.getByRole('group', { name: 'Categories' })
  const start = await categories.evaluate((row) => {
    row.scrollLeft = 240
    return row.scrollLeft
  })
  expect(start).toBeGreaterThan(0)
  const replay = await swipe(page, categories, 145, 2, { edge: 36 })
  if (browserName === 'chromium') {
    await expect.poll(() => categories.evaluate((row) => row.scrollLeft)).toBeLessThan(start)
  } else {
    // Synthetic WebKit events cannot scroll, but ShareKit must let them through.
    expect(replay?.prevented).toBe(false)
  }
  await expect(heading).toBeVisible()
  const footer = page.getByRole('contentinfo')
  await footer.scrollIntoViewIfNeeded()
  await swipe(page, footer, 130, 5, { edge: 8 })
  await expect(page.getByRole('heading', { name: 'Explore equipment' })).toBeVisible()
  await expect(saved).toBeInViewport()
})

test('Saved swipes go from an item to the saved list and then back to the original search', async ({
  page,
}) => {
  const search = page.getByRole('searchbox')
  await search.fill('Camera')
  await search.press('Enter')
  await page.getByRole('button', { name: 'Save Mirrorless camera kit', exact: true }).tap()
  await page.getByRole('button', { name: 'Saved equipment, 1' }).tap()
  const heading = page.getByRole('heading', { name: 'Saved equipment', exact: true })
  await expect(heading).toBeInViewport()
  const card = page.getByRole('button', { name: 'Mirrorless camera kit', exact: true })
  await card.tap()
  const modal = page.getByRole('dialog')
  await swipe(page, modal.locator('.panelTop'), 145, 3, { edge: 35 })
  await expect(modal).toHaveCount(0)
  await expect(heading).toBeInViewport()
  await expect(card).toBeFocused()
  await swipe(page, card, 145, 3, { edge: 36 })
  await expect(search).toHaveValue('Camera')
  await expect(page.getByRole('heading', { name: 'Search results' })).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(4)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => history.state?.sharekitResults)).toBe(true)
})

test('a pull from the item title dismisses, short or cancelled photo pulls do not', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Explore Mirrorless camera kit' }).tap()
  const modal = page.getByRole('dialog')
  await swipe(page, modal.locator('.showpiece'), 2, 24)
  await expect(modal).toBeVisible()
  await swipe(page, modal.locator('.showpiece'), 0, 135, { cancel: true })
  await expect(modal).toBeVisible()
  if (page.context().browser()?.browserType().name() === 'webkit') {
    await swipe(page, modal.locator('.showpiece'), 0, 112, { uncancelable: true })
    await expect(modal).toHaveCount(0)
    await page.getByRole('button', { name: 'Explore Mirrorless camera kit' }).tap()
  }
  await swipe(page, modal.locator('h2'), 4, 116)
  await expect(modal).toHaveCount(0)
})

test('a photo pull closes details and the grip still works after scrolling', async ({ page }) => {
  const open = page.getByRole('button', { name: 'Explore Mirrorless camera kit' })
  const modal = page.getByRole('dialog')
  await open.tap()
  await swipe(page, modal.locator('.showpiece'), 6, 85)
  await expect(modal).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => history.state?.sharekit?.depth ?? 0)).toBe(0)
  await open.tap()
  const panel = modal.locator('.panel')
  await panel.evaluate((el) => (el.scrollTop = 120))
  await swipe(page, modal.locator('h2'), 0, 95)
  await expect(modal).toBeVisible()
  await swipe(page, modal.locator('.grip'), 1, 120)
  await expect(modal).toHaveCount(0)
})

test('time controls and ordinary scrolling never dismiss an item', async ({
  page,
  browserName,
}) => {
  await page.getByRole('button', { name: 'Explore Mirrorless camera kit' }).tap()
  const modal = page.getByRole('dialog')
  await modal.getByRole('button', { name: /·/ }).tap()
  await modal.getByLabel('Pickup date').selectOption('1')
  await modal.getByLabel('From').selectOption('10')
  await modal.getByLabel('Until').selectOption('12')
  await modal.getByRole('button', { name: 'Check availability' }).tap()
  const slider = modal.getByRole('slider', { name: 'Start time' })
  await expect(slider).toHaveValue('10')
  await slider.scrollIntoViewIfNeeded()
  await swipe(page, slider, 145, 2, { fromLeft: true })
  await expect(modal).toBeVisible()
  if (browserName === 'chromium') await expect(slider).not.toHaveValue('10')
  const end = modal.getByRole('slider', { name: 'End time' })
  await end.press('Home')
  const start = Number(await slider.inputValue())
  await swipe(page, end, 60, 0, { fromLeft: true })
  if (browserName === 'chromium') expect(Number(await end.inputValue())).toBeGreaterThan(start + 1)
  await expect(slider).toHaveValue(String(start))
  await expect(modal).toBeVisible()
  await modal.locator('.panel').evaluate((el) => (el.scrollTop = 0))
  await expect(modal.locator('h2')).toBeInViewport()
  await swipe(page, modal.locator('h2'), 1, -110)
  await expect(modal).toBeVisible()
  if (browserName === 'chromium')
    await expect
      .poll(() => modal.locator('.panel').evaluate((el) => el.scrollTop))
      .toBeGreaterThan(0)
})
