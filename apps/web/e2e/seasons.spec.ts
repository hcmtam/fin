import { expect, test, type Page } from '@playwright/test'

const month = (page: Page) => page.getByTestId('month-values').locator('.month')
const card = (page: Page) => page.locator('.s-card[data-on=true] h2')
/** Scrolls to a share of the way through the year (0 January, 1 December). */
const scrollTo = (page: Page, share: number) =>
  page.evaluate((p) => {
    const el = document.querySelector<HTMLElement>('.s-track')!
    window.scrollTo(0, p * (el.offsetHeight - window.innerHeight))
  }, share)

test('scrolling moves the year on, and back', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/seasons')
  await expect(month(page)).toHaveText('January')
  await expect(page.getByRole('link', { name: 'Fin, the main page' }).locator('.logo')).toBeVisible()
  await expect(card(page)).toHaveText('January: Winter beyond the Salish Sea')

  await scrollTo(page, 6 / 11)
  await expect(month(page)).toHaveText('July')
  await expect(card(page)).toHaveText('July: Families led by mothers')
  await expect(page.locator('.newborn.on')).toHaveCount(0)

  await scrollTo(page, 1)
  await expect(month(page)).toHaveText('December')
  await expect(card(page)).toHaveText('January: Winter beyond the Salish Sea') // back to winter
  await expect(page.locator('.newborn.on')).toHaveCount(1)
  await expect(page.locator('.hat.on')).toHaveCount(3)

  await scrollTo(page, 3 / 11)
  await expect(month(page)).toHaveText('April')
  await expect(card(page)).toHaveText('April: Chinook take over')
  await expect(page.locator('.hat.on')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('a wheel over the map scrolls the page', async ({ page }) => {
  await page.goto('/seasons')
  await expect(page.locator('.maplibregl-canvas')).toBeVisible()
  await page.mouse.move(900, 300)
  await page.mouse.wheel(0, 900)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500)
})

test('reduced motion: a plain page with every card and the whole chart', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/seasons')
  await expect(page.locator('.s-stage')).toHaveCount(0)
  const cards = page.locator('.s-card')
  await expect(cards).toHaveCount(4)
  for (const c of await cards.all()) await expect(c).toBeVisible()
  await expect(month(page)).toHaveText('December')
})

test('the way back opens the main page, which still does not scroll', async ({ page }) => {
  await page.goto('/seasons')
  await page.getByRole('link', { name: 'Explore the full map' }).click()
  await expect(page.getByRole('slider', { name: 'Month of the year' })).toBeVisible()
  expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('hidden')
  await page.mouse.wheel(0, 600)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})
