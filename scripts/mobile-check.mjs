import { chromium } from 'playwright-core'

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox']
})
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'it-IT' })
const page = await context.newPage()
page.setDefaultTimeout(20_000)

await page.goto('http://localhost:4173/login')
await page.getByRole('button', { name: /Marco Leone/ }).first().click()
await page.waitForURL((url) => url.pathname === '/c')
await page.getByText('Buongiorno, Marco.').waitFor()

const layout = await page.evaluate(() => {
  const nav = document.querySelector('nav[aria-label="Navigazione mobile"]')
  const cards = [...document.querySelectorAll('p')].filter((el) => el.textContent?.includes('€'))
  const money = cards.find((el) => el.textContent?.includes('6.401'))
  return {
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    nav: nav ? nav.getBoundingClientRect().toJSON() : null,
    moneyText: money?.textContent ?? null,
    moneyHeight: money ? money.getBoundingClientRect().height : null,
    moneyLineHeight: money ? getComputedStyle(money).lineHeight : null
  }
})
console.log('HOME LAYOUT', JSON.stringify(layout, null, 2))
await page.screenshot({ path: 'docs/screenshots/15-mobile-home-viewport.png' })

await page.getByRole('link', { name: 'Terreni', exact: true }).click()
await page.waitForURL((url) => url.pathname === '/c/parcels')
await page.getByText('I miei terreni in Puglia').waitFor()
await page.screenshot({ path: 'docs/screenshots/16-mobile-parcels-viewport.png' })

const overlap = await page.evaluate(() => {
  const name = [...document.querySelectorAll('h2')].find((el) => el.textContent?.includes('Uliveto Bitetto Nord'))
  const nav = document.querySelector('nav[aria-label="Navigazione mobile"]')
  if (!name || !nav) return { found: false }
  const r = name.getBoundingClientRect()
  const n = nav.getBoundingClientRect()
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  return {
    found: true,
    nameRect: r.toJSON(),
    navRect: n.toJSON(),
    coveredByNav: r.bottom > n.top && r.top < n.bottom,
    topElement: top?.tagName + ' · ' + (top?.textContent ?? '').slice(0, 40)
  }
})
console.log('PARCELS OVERLAP', JSON.stringify(overlap, null, 2))

const overflow = await page.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  innerWidth: window.innerWidth
}))
console.log('PARCELS OVERFLOW', overflow)

await browser.close()