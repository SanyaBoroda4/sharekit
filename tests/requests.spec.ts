import { expect, test, type Page } from '@playwright/test'
import { forDate } from '../lib/catalogue'

async function openPage(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'See search results' })).toBeEnabled()
}

test.beforeEach(async ({ page }) => openPage(page))

async function chooseTime(page: Page, day: number, start: number, end: number) {
  await page.locator('.controls').getByRole('button', { name: /·/ }).click()
  const modal = page.getByRole('dialog')
  await modal.getByLabel('Pickup date').selectOption(String(day))
  await modal.getByLabel('From').selectOption(String(start))
  await modal.getByLabel('Until').selectOption(String(end))
  await modal.getByRole('button', { name: 'Check availability' }).click()
  await expect(modal).toHaveCount(0)
}

async function ask(page: Page, message: string) {
  const prompt = page.getByRole('textbox', { name: 'Describe your project' })
  await prompt.fill(message)
  await prompt.press('Enter')
  await expect(page.locator('.exchange strong')).toHaveText(message)
  await expect(page.locator('.reply')).toBeVisible()
  return prompt
}

test('two open tabs share saved items and recent history, including removal and clearing', async ({
  page,
  context,
}) => {
  const second = await context.newPage()
  await openPage(second)
  for (const [tab, name] of [
    [page, 'Mirrorless camera kit'],
    [second, 'Cordless drill kit'],
  ] as const) {
    await tab.getByRole('button', { name: 'Save ' + name, exact: true }).click()
    await tab.getByRole('button', { name: 'Explore ' + name }).click()
    await tab.getByRole('button', { name: 'Close panel' }).click()
    await expect(tab.getByRole('dialog')).toHaveCount(0)
  }
  for (const tab of [page, second]) {
    await expect(tab.getByRole('button', { name: 'Saved equipment, 2' })).toBeVisible()
    await expect(tab.getByRole('button', { name: /^Reopen/ })).toHaveCount(2)
  }
  await page.getByRole('button', { name: 'Unsave Mirrorless camera kit' }).click()
  await second.getByRole('button', { name: 'Clear history' }).click()
  await expect(page.getByRole('button', { name: /^Reopen/ })).toHaveCount(0)
  await expect(second.getByRole('button', { name: 'Saved equipment, 1' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Unsave Cordless drill kit' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Reopen/ })).toHaveCount(0)
})

test('reopening the page preserves a valid date and replaces an expired time even in the picker', async ({
  page,
}) => {
  const date = forDate(new Date())[1].iso
  await chooseTime(page, 1, 10, 12)
  await page.clock.setFixedTime(date + 'T12:15:00Z')
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
  await expect(page.locator('.controls')).toContainText('Today · 10 am – 12 pm')
  await page.locator('.controls').getByRole('button', { name: /·/ }).click()
  await page.clock.setFixedTime(date + 'T15:30:00Z')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  const picker = page.getByRole('dialog')
  await expect(picker.getByLabel('From').locator('option[value="10"]')).toHaveCount(0)
  await expect(picker).toContainText(/passed/i)
  await picker.getByRole('button', { name: 'Check availability' }).click()
  await expect(page.locator('.controls')).not.toContainText('10 am')
})

test('an exact tag hidden by a category offers to remove the filter without losing the query', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Photography', exact: true }).click()
  await page.getByRole('searchbox').fill('DRL-001')
  const recovery = page.getByRole('button', { name: /show DRL-001/i })
  await expect(recovery.first()).toBeInViewport()
  await recovery.first().click()
  await expect(page.getByRole('searchbox')).toHaveValue('DRL-001')
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(page.getByRole('article')).toContainText('Cordless drill kit')
  await expect(page.getByRole('article')).toContainText('of 1 available')
})

test('a hidden partial tag has recovery, an ordinary name never displays a blank tag', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Photography', exact: true }).click()
  const search = page.getByRole('searchbox')
  await search.fill('drill')
  await expect(page.locator('.noMatch')).toContainText('No matches')
  await search.fill('DRL-0')
  await page
    .locator('.noMatch')
    .getByRole('button', { name: /show DRL-0/i })
    .click({ timeout: 3000 })
  await expect(page.getByRole('article')).toContainText('of 6 available')
  await expect(search).toHaveValue('DRL-0')
})

test('a saved item edit waits for another tab to finish its write', async ({ page, context }) => {
  const second = await context.newPage()
  await openPage(second)
  const key = 'sharekit.saved.v1'
  await page.evaluate(
    (key) =>
      new Promise<void>((ready, fail) => {
        navigator.locks
          .request(
            key,
            () =>
              new Promise<void>((release) => {
                window.addEventListener(
                  'finish-save',
                  () => {
                    localStorage.setItem(key, JSON.stringify(['CAM']))
                    release()
                  },
                  { once: true },
                )
                ready()
              }),
          )
          .catch(fail)
      }),
    key,
  )
  try {
    await second.getByRole('button', { name: 'Save Cordless drill kit', exact: true }).click()
    await expect
      .poll(() =>
        page.evaluate(
          async (key) => (await navigator.locks.query()).pending?.some((lock) => lock.name === key),
          key,
        ),
      )
      .toBe(true)
  } finally {
    await page.evaluate(() => window.dispatchEvent(new Event('finish-save')))
  }
  await expect(page.getByRole('button', { name: 'Saved equipment, 2' })).toBeVisible()
  await expect(second.getByRole('button', { name: 'Saved equipment, 2' })).toBeVisible()
  await second.getByRole('button', { name: 'Unsave Mirrorless camera kit' }).click()
  await expect(page.getByRole('button', { name: 'Saved equipment, 1' })).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Save Mirrorless camera kit', exact: true }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Unsave Cordless drill kit' })).toBeVisible()
})

test('a stale tab saving a drill cannot replace a camera saved elsewhere', async ({
  page,
  context,
}) => {
  const second = await context.newPage()
  await openPage(second)
  // WebKit can grant the write lock before it delivers the other tab's
  // storage update. Hold the second tab at its original empty view until reload.
  await second.evaluate(() => {
    const read = Storage.prototype.getItem
    Storage.prototype.getItem = function (key) {
      return key.startsWith('sharekit.saved.') ? null : read.call(this, key)
    }
  })
  await page.getByRole('button', { name: 'Save Mirrorless camera kit', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Unsave Mirrorless camera kit' })).toBeVisible()
  await second.getByRole('button', { name: 'Save Cordless drill kit', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Unsave Cordless drill kit' })).toBeVisible()
  await second.reload()
  for (const tab of [page, second]) {
    await expect(tab.getByRole('button', { name: 'Unsave Cordless drill kit' })).toBeVisible()
    await expect(tab.getByRole('button', { name: 'Unsave Mirrorless camera kit' })).toBeVisible()
  }
})

test('a full device cannot leave half a kit in Saved after reload', async ({ page }) => {
  // Always leave another pickup time on the slider, even near closing.
  await chooseTime(page, 1, 12, 13)
  await page.getByRole('button', { name: 'Save Mirrorless camera kit', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Saved equipment, 1' })).toBeVisible()
  await page.getByRole('button', { name: 'Explore Mirrorless camera kit' }).click()
  const dialog = page.getByRole('dialog')
  await page.evaluate(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'sharekit.saved.v2.LED') throw new DOMException('Full', 'QuotaExceededError')
      return write.call(this, key, value)
    }
  })
  await dialog.getByRole('button', { name: 'Save kit' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Couldn’t save the full kit')
  await expect(dialog.getByRole('button', { name: 'Save kit' })).toBeEnabled()
  const time = dialog.getByRole('slider', { name: 'Start time' })
  await expect(time).toHaveValue('12')
  await time.press('ArrowRight')
  await expect(time).toHaveValue('13')
  await expect(dialog.getByRole('button', { name: 'Save kit' })).toBeEnabled()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Unsave Mirrorless camera kit' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Saved equipment, 1' })).toBeVisible()
  await page.getByRole('button', { name: 'Explore Mirrorless camera kit' }).click()
  await dialog.getByRole('button', { name: 'Save kit' }).click()
  await expect(dialog.getByRole('button', { name: 'Kit saved' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Saved equipment, 3' })).toBeVisible()
})

test('clearing recent history persists before a reload can cancel a queued write', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Explore Mirrorless camera kit' }).click()
  await page.getByRole('button', { name: 'Close panel' }).click()
  const clear = page.getByRole('button', { name: 'Clear history' })
  await expect(clear).toBeVisible()
  const cleared = await clear.evaluate(async (button) => {
    const key = 'sharekit.recent.v1'
    // Hold the write queue to make a slow lock handoff deterministic.
    return navigator.locks.request(key, () => {
      const before = localStorage.getItem(key)
      const clearButton = button as HTMLButtonElement
      clearButton.click()
      return { before, after: localStorage.getItem(key) }
    })
  })
  expect(cleared.before).toContain('CAM')
  expect(cleared.after).toBeNull()
  await page.reload()
  await expect(page.getByRole('region', { name: 'Recently viewed' })).toHaveCount(0)
})

test('a long unbroken search leaves its clear icon within reach', async ({ page }) => {
  const search = page.getByRole('searchbox')
  await search.fill('ShareKitCameraTripodWithTwoLEDLightsAndWirelessMicrophone'.repeat(2))
  await search.press('Enter')
  const clear = page.locator('.summary button').first().locator('svg')
  await expect(clear).toBeInViewport({ ratio: 1 })
  await clear.click()
  await expect(search).toHaveValue('')
})

test('the keyboard stays in the adviser for follow-ups and visitors can move focus away', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Ask AI' }).click()
  const prompt = await ask(page, 'Take photos of shiny rings')
  await expect(prompt).toBeFocused()
  await page.keyboard.type('My phone')
  await page.keyboard.press('Enter')
  await expect(page.locator('.suggest')).toHaveCount(2)
  await expect(prompt).toBeFocused()
  let release!: () => void
  const waiting = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/adviser', async (route) => {
    await waiting
    await route.abort()
  })
  await prompt.fill('projector')
  await prompt.press('Enter')
  const close = page.getByRole('button', { name: 'Close panel' })
  await close.focus()
  release()
  await expect(page.locator('.suggest').first()).toContainText('Portable projector')
  await expect(close).toBeFocused()
})

test('the adviser resolves follow-ups about a bike, an unknown project and a named tool', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Ask AI' }).click()
  await ask(page, 'Repair my bike')
  await expect(page.locator('.reply')).toContainText('Which part')
  await ask(page, 'The front wheel')
  await expect(page.locator('.reply')).not.toContainText('Which part')
  await ask(page, 'I have a flat tyre')
  await expect(page.locator('.reply')).toContainText(/staff|desk/i)
  await ask(page, 'birdhouse')
  await ask(page, 'drill')
  await expect(page.locator('.suggest').first()).toContainText('Cordless drill')
})

test('the adviser keeps its own exact unit through the suggestion, details, kit and next opening', async ({
  page,
}) => {
  await chooseTime(page, 1, 10, 12)
  await page.getByRole('searchbox').fill('CAM-002')
  await page.getByRole('searchbox').press('Escape')
  await page.getByRole('button', { name: 'Ask AI' }).click()
  await ask(page, 'CAM-001')
  const card = page.locator('.suggest')
  await expect(card).toContainText('CAM-001')
  await expect(card).toContainText('Unavailable')
  await card.click()
  const modal = page.getByRole('dialog')
  await expect(modal.locator('.stock strong')).toHaveText(['CAM-001'])
  await expect(modal.locator('.stock')).toContainText('Booked')
  await expect(modal.getByRole('button', { name: 'Save kit' })).toHaveCount(0)
  await modal.getByRole('button', { name: /Next opening.*12 pm/ }).click()
  await expect(modal.locator('.stock')).toContainText('Available')
  await modal.getByRole('button', { name: 'Suggestions' }).click()
  await expect(card).toContainText('Available')
  await expect(card).toContainText('12 pm – 2 pm')
})

test('when only an earlier opening fits, the adviser can move the entire photo kit', async ({
  page,
}) => {
  // Advance to the next open date so the old default has actually expired.
  const first = forDate(new Date())[1].iso
  await page.clock.setFixedTime(first + 'T12:15:00Z')
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
  await expect(page.locator('.controls')).toContainText('Today')
  await chooseTime(page, 0, 14, 17)
  await page.getByRole('button', { name: 'Ask AI' }).click()
  await ask(page, 'Photos of shiny rings with my phone')
  const modal = page.getByRole('dialog')
  await modal.getByRole('button', { name: /Earlier opening.*12 pm – 3 pm/ }).click()
  await expect(modal.locator('.suggest')).toHaveCount(2)
  for (const card of await modal.locator('.suggest').all()) {
    await expect(card).toContainText('Available · Today · 12 pm – 3 pm')
  }
})

test('mixed recommendations move hourly tools while retaining daily pickup', async ({ page }) => {
  const first = forDate(new Date())[1].iso
  await page.clock.setFixedTime(first + 'T12:15:00Z')
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
  await expect(page.locator('.controls')).toContainText('Today')
  await chooseTime(page, 0, 10, 12)
  await page.route('**/api/adviser', (route) =>
    route.fulfill({
      json: { items: ['LAP', 'LSR'], mode: 'guided', message: 'Check the pair.' },
    }),
  )
  await page.getByRole('button', { name: 'Ask AI' }).click()
  await ask(page, 'Two tools')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /Use .*12 pm – 2 pm/ }).click({ timeout: 3500 })
  await expect(dialog.locator('.suggest').first()).toContainText('Available · Today · 9 am – 6 pm')
  await expect(dialog.locator('.suggest').last()).toContainText('Available · Today · 12 pm – 2 pm')
  await expect(dialog).not.toContainText('Available for the full workshop day.')
})

test('the adviser offers a full day for the van and keeps the hourly window for other items', async ({
  page,
}) => {
  const weekday = forDate(new Date())[1].long.slice(0, 3)
  const name = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].find((d) =>
    d.startsWith(weekday),
  )
  await chooseTime(page, 2, 10, 12)
  await page.getByRole('button', { name: 'Ask AI' }).click()
  await ask(page, 'Move furniture on ' + name + ' afternoon')
  const modal = page.getByRole('dialog')
  await expect(modal).toContainText(/pick up.*9 am/i)
  await modal.getByRole('button', { name: /Use .*9 am – 6 pm/ }).click()
  await expect(modal.getByRole('button', { name: /Use .*9 am – 6 pm/ })).toHaveCount(0)
  await modal.getByRole('button', { name: 'Close panel' }).click()
  await expect(page.locator('.controls')).toContainText('10 am – 12 pm')
})
