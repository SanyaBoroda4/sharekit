import { expect, test, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'See search results' })).toBeEnabled()
})

test('live matches have photos, reflect the query and open by touch or keyboard', async ({
  page,
  isMobile,
}) => {
  const input = page.getByRole('searchbox')
  await input.fill('Camera')
  const options = page.getByRole('option')
  await expect(options).toHaveCount(3)
  await expect(options.first()).toContainText('Mirrorless camera kit')
  await expect(options.first()).toContainText(/available|unavailable/i)
  await expect(options.first().locator('img')).toBeVisible()
  await input.press('Escape')
  await expect(input).toHaveValue('Camera')
  await expect(options).toHaveCount(0)
  await input.fill('CAM-001')
  await expect(options).toHaveCount(1)
  await input.press('ArrowDown')
  await expect(options.first()).toHaveAttribute('aria-selected', 'true')
  await input.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('CAM-001', { exact: true })).toBeVisible()
  await expect(dialog.getByText('CAM-002')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('CAM-001')
  await input.fill('tripod')
  if (isMobile) await options.first().tap()
  else await options.first().click()
  await expect(dialog.getByRole('heading', { name: 'Camera tripod' })).toBeVisible()
})

test('a panel opened during startup still works with Back and Forward', async ({ page }) => {
  // Click as the catalogue reads the initial search value, before passive effects.
  // A click before React attaches the controls has no effect, so retry on the next read.
  await page.addInitScript(() => {
    const input = HTMLInputElement.prototype
    const value = Object.getOwnPropertyDescriptor(input, 'value')!
    Object.defineProperty(input, 'value', {
      ...value,
      get() {
        const initial = value.get!.call(this)
        if (this.type === 'search' && this.isConnected && !sessionStorage.earlyPanelOpened) {
          const button = document.querySelector<HTMLButtonElement>(
            'button[aria-label="Explore Mirrorless camera kit"]',
          )
          button?.click()
          if (history.state?.sharekit) {
            sessionStorage.earlyPanelOpened = 'yes'
            Object.defineProperty(input, 'value', value)
          }
        }
        return initial
      },
    })
  })
  await page.reload()
  const camera = page.getByRole('dialog').getByRole('heading', { name: 'Mirrorless camera kit' })
  await expect(camera).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.goForward()
  await expect(camera).toBeVisible()
})

test('Back walks through the picker and item, then restores the same results and scroll', async ({
  page,
}) => {
  const input = page.getByRole('searchbox')
  await input.fill('Camera')
  await input.press('Enter')
  const camera = page.getByRole('button', { name: 'Mirrorless camera kit', exact: true })
  await expect(page.getByRole('region', { name: 'Equipment catalogue' })).toBeFocused()
  const scrollY = await page.evaluate(() => window.scrollY)
  await camera.click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /·/ }).click()
  await expect(dialog.getByLabel('Pickup date')).toBeVisible()
  await page.goBack()
  await expect(dialog.getByRole('heading', { name: 'Mirrorless camera kit' })).toBeVisible()
  await page.goBack()
  await expect(dialog).toHaveCount(0)
  await expect(input).toHaveValue('Camera')
  await expect(camera).toBeFocused()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(scrollY, 0)
  await page.goForward()
  await expect(dialog.getByText('CAM-001', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Close panel' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(camera).toBeFocused()
  await page.goBack()
  await expect(input).toBeInViewport()
  await expect(input).toHaveValue('Camera')
  await page.goForward()
  await expect(camera).toBeInViewport()
  await expect(dialog).toHaveCount(0)
})

test('a slow browser Back cannot drop a quick dismissal and reopen the wrong item', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Explore Mirrorless camera kit' }).click()
  const modal = page.getByRole('dialog')
  await modal.getByRole('button', { name: /·/ }).click()
  await page.evaluate(() => {
    const go = history.go.bind(history)
    history.go = (delta) => {
      history.go = go
      window.addEventListener('resume-back', () => go(delta), { once: true })
    }
  })
  await modal.getByRole('button', { name: 'Check availability' }).click()
  await page.keyboard.press('Escape')
  await expect(modal).toHaveCount(0)
  await page.getByRole('button', { name: 'Explore Cordless drill kit' }).click()
  await expect(modal.getByText('DRL-001', { exact: true })).toBeVisible()
  await page.evaluate(() => {
    const push = history.pushState.bind(history)
    history.pushState = (...args) => {
      push(...args)
      document.body.dataset.newPanel = 'pushed'
      history.pushState = push
    }
    window.dispatchEvent(new Event('resume-back'))
  })
  await expect(page.locator('body')).toHaveAttribute('data-new-panel', 'pushed')
  await expect.poll(() => page.evaluate(() => history.state?.sharekit?.depth)).toBe(1)
  await page.goBack()
  await expect(modal).toHaveCount(0)
  await expect(page.getByRole('searchbox')).toBeVisible()
})

async function drag(page: Page, x: number, y: number, dx: number, dy: number) {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 8 })
  await page.mouse.up()
}

test('short drags cancel, a downward pull or a rightward edge drag goes back once', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 820 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const open = page.getByRole('button', { name: 'Explore Mirrorless camera kit' })
  await open.click()
  const modal = page.getByRole('dialog')
  const handle = modal.locator('.grip')
  await expect(handle).toBeVisible()
  const box = (await handle.boundingBox())!
  await drag(page, 195, box.y + 9, 0, 17)
  await expect(modal).toBeVisible()
  await drag(page, 195, box.y + 9, 0, 135)
  await expect(modal).toHaveCount(0)
  await open.click()
  await expect(modal).toBeVisible()
  await drag(page, 5, 350, 170, 5)
  await expect(modal).toHaveCount(0)
  await expect(open).toBeFocused()
})

test('the slider and kit use the exact camera, selected date and entire duration', async ({
  page,
}) => {
  const input = page.getByRole('searchbox')
  await input.fill('CAM-001')
  await input.press('Enter')
  await page.getByRole('button', { name: 'Mirrorless camera kit', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /·/ }).click()
  await dialog.getByLabel('Pickup date').selectOption('1')
  await dialog.getByLabel('From').selectOption('10')
  await dialog.getByLabel('Until').selectOption('12')
  await dialog.getByRole('button', { name: 'Check availability' }).click()
  const slider = dialog.getByRole('slider', { name: 'Start time' })
  await expect(slider).toHaveValue('10')
  await expect(dialog.getByText('Booked', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Save kit' })).toHaveCount(0)
  await slider.press('Shift+ArrowRight')
  await expect(dialog.getByRole('button', { name: /11 am.*1 pm/ })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Save kit' })).toHaveCount(0)
  await slider.press('Shift+ArrowRight')
  await expect(dialog.getByRole('button', { name: /12 pm.*2 pm/ })).toBeVisible()
  await expect(dialog.getByText('Camera tripod', { exact: true })).toBeVisible()
  await expect(dialog.getByText('LED panel pair', { exact: true })).toBeVisible()
  const save = dialog.getByRole('button', { name: 'Save kit' })
  await save.focus()
  await save.press('Enter')
  await expect(dialog.getByText('Kit saved', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Kit saved' })).toBeFocused()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Saved equipment, 3' }).click()
  await expect(page.getByRole('article')).toHaveCount(3)
  await input.fill('VAN-001')
  await input.press('Enter')
  await page.getByRole('button', { name: 'Cargo van', exact: true }).click()
  await expect(dialog.getByRole('slider')).toHaveCount(0)
})

test('recent equipment is unique, survives refresh and can be cleared independently', async ({
  page,
}) => {
  const recent = page.getByRole('region', { name: 'Recently viewed' })
  for (const item of ['Mirrorless camera kit', 'Cordless drill kit', 'Mirrorless camera kit']) {
    await page.getByRole('button', { name: 'Explore ' + item }).click()
    await page.getByRole('button', { name: 'Close panel' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await page.reload()
  const items = recent.getByRole('button', { name: /^Reopen/ })
  await expect(items).toHaveCount(2)
  await expect(items.first()).toContainText('Mirrorless camera kit')
  const search = page.getByRole('searchbox')
  await search.click()
  await expect(page.getByRole('listbox', { name: 'Recently viewed' })).toBeVisible()
  await expect(page.getByRole('option').first()).toContainText('Mirrorless camera kit')
  await search.press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await items.first().click()
  await page.getByRole('button', { name: 'Save item', exact: true }).click()
  await page.keyboard.press('Escape')
  await recent.getByRole('button', { name: 'Clear history' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Saved equipment, 1' })).toBeVisible()
  await expect(recent).toHaveCount(0)
  await search.click()
  await expect(page.getByRole('listbox')).toHaveCount(0)
})

test('the workshop menu returns from install instructions and browses without a stray panel', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 })
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await dialog.getByRole('button', { name: 'Add to Home Screen' }).click()
  await page.goBack()
  await expect(dialog.getByRole('heading', { name: 'ShareKit' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Equipment', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Equipment catalogue' })).toBeFocused()
  await expect(page.getByRole('heading', { name: 'Explore equipment' })).toBeInViewport()
})

test('the home screen entry opens ShareKit and has installable icons', async ({ page }) => {
  const link = page.locator('link[rel="manifest"]')
  await expect(link).toHaveAttribute('crossorigin', 'use-credentials')
  const manifest = await (await page.request.get((await link.getAttribute('href'))!)).json()
  expect(manifest).toMatchObject({ short_name: 'ShareKit', start_url: '/', display: 'standalone' })
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
  for (const size of [180, 192, 512]) {
    const url =
      size === 180
        ? apple
        : manifest.icons.find((icon: { sizes: string }) => icon.sizes === size + 'x' + size).src
    const icon = await page.request.get(url!)
    expect(icon.headers()['content-type']).toContain('image/png')
    const png = await icon.body()
    expect(png.readUInt32BE(16)).toBe(size)
    expect(png.readUInt32BE(20)).toBe(size)
  }
  await page.getByRole('contentinfo').getByRole('button', { name: 'Add to Home Screen' }).click()
  await expect(page.getByRole('dialog')).toContainText('Safari')
})
