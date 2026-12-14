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

  // stepping the deck moves the year to the next month's card (April)
  await deck.focus()
  await page.keyboard.press('ArrowDown')
  await expect(ruler).toHaveAttribute('aria-valuetext', 'Apr · Spring', { timeout: 3000 })
  const card = deck.locator('[data-pos="cur"]')
  await expect(card.getByRole('heading', { name: 'April: Chinook take over' })).toBeVisible()

  // the card opens on the orcas tab; See it draws the month chart
  await expect(card.getByRole('tab', { name: 'The orcas' })).toHaveAttribute('aria-selected', 'true')
  await card.getByRole('tab', { name: 'See it' }).click()
  await expect(card.locator('.chart svg')).toBeVisible()
  // screen readers get the chart's numbers as a table
  await expect(card.getByRole('table', { name: 'SRKW whale days by month' }).getByRole('row')).toHaveCount(12)
  await expect(card.locator('.credit')).toContainText('Based on peer-reviewed research')
  await page.keyboard.press('ArrowDown')
  await expect(ruler).toHaveAttribute('aria-valuetext', 'May · Spring', { timeout: 3000 })

  // the presentation toggles sit over the ruler's area: a real click must reach them, not the ruler
  const presentation = page.getByRole('group', { name: 'Presentation' })
  await presentation.getByRole('button', { name: 'Heat map' }).click()
  await expect(presentation.getByRole('button', { name: 'Heat map' })).toHaveAttribute('aria-pressed', 'true')
  await expect(ruler).toHaveAttribute('aria-valuetext', 'May · Spring')

  // the year chip opens Filter by year; typing the first year narrows the chip to it
  const chip = page.getByTestId('year-chip')
  const first = (await chip.innerText()).trim().slice(0, 4)
  await chip.click()
  const years = page.getByRole('dialog', { name: 'Filter by year' })
  await expect(years).toBeVisible()
  await years.getByLabel('Selected years').fill(first)
  await years.getByLabel('Selected years').press('Enter')
  await expect(chip).toHaveText(first)
  await page.keyboard.press('Escape')
  await expect(years).toBeHidden()

  // the page itself no longer scrolls
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1)).toBe(true)
  expect(errors).toEqual([])
})

test('See graph: the month graph above the ruler moves with it, and moves it', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const ruler = page.getByRole('slider', { name: 'Month of the year' })
  await expect(ruler).toHaveAttribute('aria-valuetext', 'Jan · Winter')
  const graph = page.getByRole('region', { name: 'Month graph' })
  await expect(graph).toHaveCount(0)

  const toggle = page.getByRole('button', { name: 'See graph' })
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect(graph).toBeVisible()
  const lit = () => graph.locator('.mtl-bar').evaluateAll((bars) => bars.findIndex((b) => b.classList.contains('on')))
  // the graph loads on first use: wait for its bars
  await expect(graph.locator('.mtl-bar')).toHaveCount(12)
  expect(await lit()).toBe(0)

  // scrolling over the graph moves the ruler: one ruler month (140 px) a month
  await graph.locator('svg').hover()
  await page.mouse.wheel(0, 280)
  await expect(ruler).toHaveAttribute('aria-valuetext', 'Mar · Spring', { timeout: 3000 })
  await expect.poll(lit).toBe(2)

  // scrolling over the ruler moves the graph
  await ruler.hover({ position: { x: 200, y: 120 } })
  await page.mouse.wheel(0, 140)
  await expect(ruler).toHaveAttribute('aria-valuetext', 'Apr · Spring', { timeout: 3000 })
  await expect.poll(lit).toBe(3)

  // clicking a month on the graph goes there
  await graph.locator('.mtl-hit').nth(8).click()
  await expect(ruler).toHaveAttribute('aria-valuetext', 'Sep · Fall', { timeout: 3000 })

  // and the toggle puts it away again
  await toggle.click()
  await expect(graph).toHaveCount(0)
  expect(errors).toEqual([])
})
