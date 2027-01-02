import { expect, type Locator } from '@playwright/test'

// WebKit rounds intersection ratios for fractional pixels. Check the entire
// rectangle directly, including whether another element covers the tap point.
export async function fullyVisible(control: Locator) {
  await expect(control).toBeVisible()
  await expect
    .poll(() =>
      control.evaluate((el) => {
        const { left, top, right, bottom, height } = el.getBoundingClientRect()
        const target = document.elementFromPoint((left + right) / 2, (top + bottom) / 2)
        return (
          left >= 0 &&
          top >= 0 &&
          right <= window.innerWidth &&
          bottom <= window.innerHeight &&
          height >= 44 &&
          el.contains(target)
        )
      }),
    )
    .toBe(true)
}
