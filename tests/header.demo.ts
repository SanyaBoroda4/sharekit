import { expect, test } from '@playwright/test'
import { fullyVisible } from './visible-control'

test('the desk header cannot cover the training control after scrolling to it', async ({
  page,
}) => {
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Sign in as Admin' }).click()
  const requests = page.getByRole('button', { name: 'Training requests (0)', exact: true })
  await expect(requests).toBeEnabled()
  // Returning from further down the desk must keep the whole tap target
  // below both rows of account controls, even on a short phone screen.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await requests.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }))
  await fullyVisible(requests)
  const header = await page.locator('.staffBar').boundingBox()
  const control = await requests.boundingBox()
  expect(control!.y).toBeGreaterThanOrEqual(header!.y + header!.height)
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await requests.tap()
  else await requests.click()
  await expect(page.getByRole('heading', { name: /^Training requests/ })).toBeVisible()
})
