import { expect, test } from '@playwright/test'

test('the assembled story', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    const text = m.text()
    if (/Failed to load resource|tile|net::ERR|ERR_/i.test(text)) return
    errors.push(text)
  })

  await page.goto('/')
  await expect(page).toHaveTitle('Fin')
  const ruler = page.getByRole('slider', { name: 'Month of the year' })
  const deck = page.getByRole('complementary', { name: 'Story' })
  await expect(ruler).toHaveAttribute('aria-valuetext', 'Jan · Winter')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('.readout')).toHaveCount(0)

  // the year loops: left from Jan is Dec, right from Dec is Jan
  await ruler.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(ruler).toHaveAttribute('aria-valuetext', 'Dec · Winter')
  await page.keyboard.press('ArrowRight')
  await expect(ruler).toHaveAttribute('aria-valuetext', 'Jan · Winter')

  // clicking a tick goes to that month, and the deck brings up its chapter
  await page.locator('.tick:not([aria-hidden])', { hasText: 'Mar' }).click()
  await expect(ruler).toHaveAttribute('aria-valuetext', 'Mar · Spring', { timeout: 3000 })

  // stepping the deck moves the year to the next chapter (June)
  await deck.focus()
  await page.keyboard.press('ArrowDown')
  await expect(ruler).toHaveAttribute('aria-valuetext', 'Jun · Summer', { timeout: 3000 })
  await expect(page.getByRole('heading', { name: 'Summer in Haro Strait' })).toBeVisible()
  await expect(deck.locator('[data-pos="cur"]').getByText('Illustrative data')).toBeVisible()

  // the page itself no longer scrolls
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1)).toBe(true)
  expect(errors).toEqual([])
})
