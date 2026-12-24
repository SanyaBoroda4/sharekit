import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('searchbox')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
})
test('search and Ask AI have one rounded focus ring and keep keyboard focus visible', async ({
  page,
}) => {
  for (const field of ['search', 'adviser']) {
    if (field === 'adviser') await page.getByRole('button', { name: 'Ask AI' }).click()
    const form = field === 'search' ? page.getByRole('search') : page.locator('form.prompt')
    const input = form.locator('input')
    await input.click()
    await expect(input).toBeFocused()
    await expect(input).toHaveCSS('outline-style', 'none', { timeout: 1000 })
    await expect(form).toHaveCSS('outline-style', 'solid')
    await input.fill('camera')
    await page.keyboard.press('Tab')
    const button = form.locator('button:focus')
    await expect(button).toHaveCSS('outline-style', 'solid')
    await expect(form).toHaveCSS('outline-style', 'none')
    await page.keyboard.press('Shift+Tab')
    await expect(input).toBeFocused()
    await expect(form).toHaveCSS('outline-style', 'solid')
  }
})

test('Camera search works by tapping the arrow or using the keyboard search key', async ({
  page,
  isMobile,
}) => {
  const input = page.getByRole('searchbox')
  const arrow = page.getByRole('button', { name: 'See search results' })
  const clear = page.getByRole('button', { name: 'Clear search' })
  const catalogue = page.getByRole('region', { name: 'Equipment catalogue' })
  await expect(arrow).toBeEnabled()
  await input.fill('Camera')
  if (isMobile) {
    for (const button of [arrow, clear]) {
      const box = await button.boundingBox()
      expect(box?.width).toBeGreaterThanOrEqual(44)
      expect(box?.height).toBeGreaterThanOrEqual(44)
    }
    await arrow.tap()
  } else {
    await arrow.click()
  }
  await expect(catalogue).toBeFocused()
  await expect(catalogue.getByRole('heading', { name: 'Search results' })).toBeInViewport()
  await expect(
    catalogue.getByRole('button', { name: 'Mirrorless camera kit', exact: true }),
  ).toBeVisible()
  await expect(input).toHaveValue('Camera')

  if (isMobile) await clear.tap()
  else await clear.click()
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('')
  await expect(input).toHaveAttribute('enterkeyhint', 'search')
  await input.fill('CAM-001')
  await input.press('Enter')
  await expect(catalogue).toBeFocused()
  await expect(catalogue.getByRole('heading', { name: 'Search results' })).toBeInViewport()
  await expect(catalogue.getByRole('article')).toHaveCount(1)
})

test('the skip link visibly focuses the catalogue heading', async ({ page }) => {
  await page.getByRole('link', { name: 'Skip to equipment' }).press('Enter')
  const catalogue = page.getByRole('region', { name: 'Equipment catalogue' })
  await expect(catalogue).toBeFocused()
  await expect(catalogue.getByRole('heading', { level: 2 })).toHaveCSS('outline-style', 'solid')
})

test('a tag typed before the app scripts load still filters the catalogue', async ({ page }) => {
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/_next/**/*.js*', async (route) => {
    await held
    await route.continue()
  })
  const search = page.getByRole('searchbox')
  try {
    await page.reload({ waitUntil: 'commit' })
    await search.fill('CAM-001')
    await expect(page.getByRole('article')).toHaveCount(12)
    await search.press('Enter')
  } finally {
    release()
  }
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(search).toHaveValue('CAM-001')
  await search.press('Enter')
  await expect(page.getByRole('article')).toContainText('Mirrorless camera kit')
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
test('a visitor can locate a restricted item and compare a full-day van with an hourly tool', async ({
  page,
}) => {
  const search = page.getByRole('searchbox')
  const panel = page.getByRole('dialog')
  for (const [tag, name, location, requirement] of [
    ['VAN-001', 'Cargo van', 'Vehicle bay', /van training.*licence/i],
    ['LSR-001', 'Enclosed laser cutter', 'Fabrication lab', /laser induction/i],
    ['CIR-002', 'Circular saw', 'Tool room', /saw induction/i],
  ] as const) {
    await search.fill(tag)
    await page.getByRole('button', { name, exact: true }).click()
    await expect(panel.getByText(location, { exact: false })).toBeVisible()
    await expect(panel.getByText(requirement)).toBeVisible()
    await expect(panel.getByText(tag, { exact: true })).toBeVisible()
    expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy()
    if (tag === 'VAN-001') {
      await panel.getByRole('button', { name: /Next opening.*9 am.*6 pm/ }).click()
      await expect(panel.getByText('Available', { exact: true })).toBeVisible()
      await panel.getByRole('button', { name: /9 am.*6 pm/ }).click()
      await expect(panel.getByLabel('Pickup date')).toBeVisible()
      await expect(panel.getByLabel('From')).toHaveCount(0)
      await panel.getByRole('button', { name: 'Check availability' }).click()
    }
    await page.keyboard.press('Escape')
  }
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

test('connected photo can be dismissed mid-flight and opened again', async ({ page }) => {
  const camera = page.getByRole('button', { name: 'Mirrorless camera kit', exact: true })
  const dialog = page.getByRole('dialog')
  // Observe the real animation without relying on a screenshot at a particular frame.
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const dialog = document.querySelector('dialog')
      const motion = dialog?.querySelector('.flight')?.getAnimations()[0]
      if (!dialog || !motion) return
      observer.disconnect()
      document.body.dataset.flight = String(motion.effect?.getTiming().duration)
      requestAnimationFrame(() => dialog.requestClose())
    })
    observer.observe(document.body, { childList: true, subtree: true })
  })
  await camera.click()
  await expect(page.locator('body')).toHaveAttribute('data-flight', /[0-9]+/)
  const duration = Number(await page.locator('body').getAttribute('data-flight'))
  expect(duration).toBeGreaterThan(0)
  expect(duration).toBeLessThanOrEqual(320)
  await expect(dialog).toHaveCount(0)
  await expect(camera).toBeFocused()
  await camera.click()
  await expect(dialog.getByText('CAM-001')).toBeVisible()
  await dialog.getByRole('button', { name: 'Back to catalogue' }).click()
  await expect(camera).toBeFocused()
  await expect(page.locator('.tile .product').nth(1)).toBeVisible()
  await expect(page.locator('.tile .product').nth(1)).toHaveCSS('opacity', '1')
  await expect(page.locator('dialog')).toHaveCount(0)
})

test('reduced motion keeps search, favorites and details instant', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await page.getByRole('button', { name: 'Photography', exact: true }).click()
  const search = page.getByRole('searchbox')
  await search.fill('CAM-001')
  await page.getByRole('button', { name: 'Save Mirrorless camera kit' }).click()
  await page.getByRole('button', { name: 'Mirrorless camera kit', exact: true }).click()
  await expect(page.getByRole('dialog').getByText('CAM-001')).toBeVisible()
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(search).toHaveValue('CAM-001')
  await expect(page.getByRole('button', { name: 'Unsave Mirrorless camera kit' })).toBeVisible()
})

test('the detail save button can be found by its visible name in both states', async ({ page }) => {
  await page.getByRole('button', { name: 'Explore Mirrorless camera kit' }).click()
  const dialog = page.getByRole('dialog')
  const save = dialog.getByRole('button', { name: /^Save item/ })
  await expect(save).toBeVisible()
  await save.click()
  await dialog.getByRole('button', { name: /^Saved/ }).click()
  await expect(save).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Escape')
  await expect(page.locator('.departing, .flight, .surface')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Explore Mirrorless camera kit' })).toBeFocused()
})

test('an adviser reply from a closed session cannot replace the new conversation', async ({
  page,
  browserName,
}) => {
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  let first = true
  await page.route('**/api/adviser', async (route) => {
    const delayed = first
    first = false
    if (delayed) await held
    await route.fulfill({
      json: { message: delayed ? 'Old reply' : 'Fresh reply', items: ['CAM'], mode: 'guided' },
    })
  })
  const ask = page.getByRole('button', { name: 'Ask AI' })
  await ask.click()
  const request = page.waitForRequest('**/api/adviser')
  await page.getByText('Hang a shelf').click()
  const initial = await request
  await expect(page.getByRole('status')).toBeVisible()
  await page.keyboard.press('Escape')
  await ask.click()
  await page.getByText('Host a movie night').click()
  await expect(page.getByText('Fresh reply')).toBeVisible()
  release()
  const cancelled = browserName === 'webkit' ? 'Load request cancelled' : 'ABORTED'
  await expect.poll(() => initial.failure()?.errorText).toContain(cancelled)
  await expect(page.getByText('Old reply')).toHaveCount(0)
})
