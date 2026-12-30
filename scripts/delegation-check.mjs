// Verifica della delega familiare in modalità demo:
// il titolare genera un codice, il delegato lo usa, opera «per conto di», poi esce.
// Uso: npm run preview, poi  CHROME_PATH=... node scripts/delegation-check.mjs
import { chromium } from 'playwright-core'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage']
})
const errors = []

async function login(page, name, path) {
  await page.goto(`${BASE}/login`)
  await page.getByRole('button', { name }).first().click()
  await page.waitForURL((url) => url.pathname === path)
}
async function logout(page, companyRe) {
  await page.getByRole('button', { name: companyRe }).click()
  await page.getByRole('menuitem', { name: 'Esci' }).click()
  await page.waitForURL((url) => url.pathname === '/login')
}
const parcelNames = (page) =>
  page.evaluate(() => [...document.querySelectorAll('main h3, main h2')].map((el) => el.textContent?.trim() ?? ''))

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'it-IT' })
  const page = await context.newPage()
  page.setDefaultTimeout(20_000)
  page.on('pageerror', (error) => errors.push(error.message))

  console.log('• titolare (Marco) genera un codice «prenota e approva»')
  await login(page, /Marco Leone/, '/c')
  await page.goto(`${BASE}/settings`)
  await page.getByRole('button', { name: /Genera codice/ }).click()
  const code = (await page.locator('p.font-mono').first().textContent())?.trim()
  if (!code || code.length < 4) throw new Error('Codice invito non generato')
  await page.goto(`${BASE}/c/parcels`)
  await page.getByText('I miei terreni in Puglia').waitFor()
  const marcoParcels = await parcelNames(page)
  await logout(page, /Tenuta Leone/)

  console.log(`• delegata (Anna) entra con il codice ${code}`)
  await login(page, /Anna De Nicol/, '/c')
  await page.goto(`${BASE}/settings`)
  await page.getByPlaceholder('CODICE').fill(code)
  await page.getByRole('button', { name: 'Unisciti' }).click()
  await page.getByRole('button', { name: 'Esci', exact: true }).waitFor()
  await page.goto(`${BASE}/c/parcels`)
  await page.getByText('I miei terreni in Puglia').waitFor()
  const annaParcels = await parcelNames(page)

  console.log('• Anna opera per Tenuta Leone: vede solo i terreni di Marco')
  const select = page.getByLabel('Operi per')
  await select.selectOption({ label: 'Tenuta Leone' })
  await page.waitForTimeout(800)
  const acting = await parcelNames(page)
  if (JSON.stringify(acting) !== JSON.stringify(marcoParcels)) {
    throw new Error(`Terreni per conto di Marco errati:\n${acting.join(' | ')}\natteso:\n${marcoParcels.join(' | ')}`)
  }
  if (JSON.stringify(acting) === JSON.stringify(annaParcels)) throw new Error('La lista non cambia con «Operi per»')

  console.log('• Anna esce dall’azienda: il selettore torna a «Me stesso»')
  await page.goto(`${BASE}/settings`)
  await page.getByRole('button', { name: 'Esci', exact: true }).click()
  await page.getByRole('button', { name: /Esci dall’azienda/ }).click()
  await page.getByText('Sei uscito dall’azienda.').waitFor()
  const stored = await page.evaluate(() => localStorage.getItem('solco-acting'))
  if (stored) throw new Error(`Delega ancora attiva dopo l'uscita: ${stored}`)
  await page.goto(`${BASE}/c/parcels`)
  await page.getByText('I miei terreni in Puglia').waitFor()
  await page.waitForTimeout(500)
  const after = await parcelNames(page)
  if (JSON.stringify(after) !== JSON.stringify(annaParcels)) throw new Error('Dopo l’uscita Anna non rivede i suoi terreni')

  if (errors.length) throw new Error(`Errori in pagina: ${errors.join(' | ')}`)
  console.log('\nDELEGA OK')
} catch (error) {
  console.error('\nDELEGA FAILED:', error.message)
  process.exitCode = 1
} finally {
  await browser.close()
}
