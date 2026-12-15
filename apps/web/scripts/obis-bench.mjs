/**
 * OBIS request benchmark: drives the map through the same moves on a built site and records what
 * goes to OBIS at each one. Run it against two builds (say main and this branch) to compare.
 *
 *   node scripts/obis-bench.mjs http://localhost:3301 [label]
 *
 * Each move waits until OBIS has been quiet for QUIET ms, then records the requests it sent, the
 * bytes they brought back, the time from the move to the last answer, and the dots on the map.
 * The moves are keyboard ones (arrows pan, + and - zoom), so every run is the same.
 */
import { chromium } from '@playwright/test'

const base = process.argv[2] ?? 'http://localhost:3301'
const label = process.argv[3] ?? base
const QUIET = 2500 // ms with no OBIS request in flight before a move counts as settled

const MOVES = [
  ['open OBIS', null],
  ['pan east', ['ArrowRight', 4]],
  ['pan east again', ['ArrowRight', 4]],
  ['pan back west', ['ArrowLeft', 4]],
  ['pan back to start', ['ArrowLeft', 4]],
  ['zoom in', ['Equal', 1]],
  ['zoom out', ['Minus', 1]],
  ['pan south', ['ArrowDown', 4]],
  ['pan back north', ['ArrowUp', 4]],
  ['zoom out wide', ['Minus', 2]],
  ['zoom back in', ['Equal', 2]],
  ['pan far east', ['ArrowRight', 30]],
  ['pan far back west', ['ArrowLeft', 30]],
  ['zoom out to the ocean', ['Minus', 3]],
  ['zoom back to the coast', ['Equal', 3]],
]

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })

let inflight = 0
let lastActivity = Date.now()
let log = []
page.on('request', (r) => {
  if (!r.url().includes('api.obis.org')) return
  inflight++
  lastActivity = Date.now()
  log.push({ url: r.url(), start: Date.now(), end: 0, bytes: 0 })
})
const done = async (r) => {
  if (!r.url().includes('api.obis.org')) return
  const e = log.find((x) => x.url === r.url() && !x.end)
  if (e) {
    e.end = Date.now()
    try {
      e.bytes = (await r.sizes()).responseBodySize
    } catch {}
  }
  inflight = Math.max(0, inflight - 1)
  lastActivity = Date.now()
}
page.on('requestfinished', done)
page.on('requestfailed', done)

const settle = async () => {
  for (;;) {
    await page.waitForTimeout(200)
    if (inflight === 0 && Date.now() - lastActivity > QUIET) return
  }
}

await page.goto(base, { waitUntil: 'networkidle' })
await page.waitForTimeout(2000)

const rows = []
for (const [name, key] of MOVES) {
  log = []
  const t0 = Date.now()
  lastActivity = t0 // the app waits 400 ms after a move before asking, so quiet counts from the move
  if (key === null) {
    // the subscription list: GBIF first, OBIS next
    const list = page.getByRole('listbox', { name: 'Active subscription' })
    await list.focus()
    await page.keyboard.press('ArrowDown') // opens the list
    await page.waitForTimeout(300)
    await page.keyboard.press('ArrowDown') // steps to OBIS
    await page.waitForTimeout(300)
    await page.keyboard.press('Escape')
  } else {
    await page.locator('.maplibregl-canvas').focus()
    for (let i = 0; i < key[1]; i++) await page.keyboard.press(key[0])
  }
  await settle()
  const last = Math.max(t0, ...log.map((e) => e.end))
  rows.push({
    move: name,
    requests: log.length,
    kB: Math.round(log.reduce((n, e) => n + e.bytes, 0) / 1024),
    ms: log.length ? last - t0 : 0,
  })
}
await browser.close()

const total = rows.reduce((a, r) => ({ requests: a.requests + r.requests, kB: a.kB + r.kB, ms: a.ms + r.ms }), { requests: 0, kB: 0, ms: 0 })
console.log(`\n${label}`)
console.table(rows)
console.log('total', total)
console.log(JSON.stringify({ label, rows, total }))
