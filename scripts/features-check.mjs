// Verifica delle funzioni «uso quotidiano» in modalità demo:
// agenda operatore + proposta via link, home in 3 tocchi, calendario campi,
// quaderno di campagna, storico, catasto (servizio reale dell'Agenzia delle Entrate).
// Uso: npm run preview, poi  CHROME_PATH=... node scripts/features-check.mjs
import { chromium } from 'playwright-core'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const SHOTS = process.env.SHOTS_DIR
const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) : Promise.resolve())

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage']
})
const errors = []
const step = (text) => console.log(`• ${text}`)

async function login(page, name, path, operator = false) {
  await page.goto(`${BASE}/login`)
  if (operator) await page.getByRole('tab', { name: 'Contoterzista' }).click()
  await page.getByRole('button', { name }).first().click()
  await page.waitForURL((url) => url.pathname === path)
}
async function logout(page, companyRe) {
  await page.getByRole('button', { name: companyRe }).click()
  await page.getByRole('menuitem', { name: 'Esci' }).click()
  await page.waitForURL((url) => url.pathname === '/login')
}

try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'it-IT', isMobile: true, hasTouch: true })
  const page = await context.newPage()
  page.setDefaultTimeout(20_000)
  page.on('pageerror', (error) => errors.push(error.message))

  // ---------------- OPERATORE: agenda e proposta ----------------
  step('operatore: agenda con lavori di Solco e lavori propri')
  await login(page, /Giuseppe Rizzi/, '/o', true)
  await page.getByRole('link', { name: 'Agenda', exact: true }).click()
  await page.waitForURL((url) => url.pathname === '/o/agenda')
  await page.getByText('Zio Peppe Lorusso').first().waitFor()
  await shot(page, 'f-01-agenda')

  step('operatore: nuovo lavoro con nuovo cliente in pochi tocchi')
  await page.getByRole('button', { name: 'Nuovo lavoro' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('select').selectOption('__new')
  await dialog.getByPlaceholder('Zio Peppe Lorusso').fill('Nicola Test')
  await dialog.getByPlaceholder('340 112 7788').fill('3331234567')
  await dialog.getByRole('button', { name: 'Potatura meccanica' }).click()
  await dialog.getByRole('button', { name: 'Dopodomani' }).click()
  await dialog.getByPlaceholder('350').fill('280')
  await shot(page, 'f-02-nuovo-lavoro')
  await dialog.getByRole('button', { name: 'Salva in agenda' }).click()
  await page.getByText('Lavoro in agenda', { exact: true }).waitFor()
  const proposal = await page.getByRole('dialog').locator('p.whitespace-pre-line').textContent()
  const token = /\/p\/([\w-]+)/.exec(proposal ?? '')?.[1]
  if (!token) throw new Error(`Link proposta non trovato nel messaggio: ${proposal}`)
  await page.getByRole('button', { name: 'Non ora' }).click()

  step('cliente (senza account) apre il link e conferma')
  const guest = await context.newPage()
  guest.on('pageerror', (error) => errors.push(error.message))
  await guest.goto(`${BASE}/p/${token}`)
  await guest.getByText('Potatura meccanica').waitFor()
  await guest.getByText('280,00').waitFor()
  await shot(guest, 'f-03-proposta')
  await guest.getByRole('button', { name: 'Confermo' }).click()
  await guest.getByText('Confermato.').waitFor()
  await shot(guest, 'f-04-proposta-confermata')
  await guest.close()

  step('operatore: vede la conferma, segna fatto e poi incassato')
  await page.reload()
  const card = page.locator('div', { hasText: 'Nicola Test' }).filter({ has: page.getByRole('button', { name: 'Segna fatto' }) }).last()
  await card.getByRole('button', { name: 'Segna fatto' }).click()
  await page.getByRole('tab', { name: /Da incassare/ }).click()
  await page.getByText('Nicola Test').waitFor()
  await shot(page, 'f-05-da-incassare')
  await page.locator('div', { hasText: 'Nicola Test' }).getByRole('button', { name: 'Incassato' }).last().click()
  await page.getByText('Segnato come incassato.').waitFor()
  await page.getByRole('tab', { name: /Clienti/ }).click()
  await page.getByText('Nicola Test').waitFor()
  await page.goto(`${BASE}/notifications`)
  await page.getByText(/Nicola Test ha confermato/).waitFor()
  await logout(page, /Agromec Bitonto/)

  // ---------------- COMMITTENTE: home, calendario, quaderno ----------------
  step('committente: «Cosa ti serve?» in tre tocchi fino al preventivo')
  await login(page, /Marco Leone/, '/c')
  await page.getByText('Cosa ti serve?').waitFor()
  await shot(page, 'f-06-home')
  await page.getByRole('button', { name: 'Trinciatura', exact: true }).click()
  await page.getByText('Su quale campo?').waitFor()
  await page.locator('button', { hasText: 'ha' }).first().click()
  await page.getByText('Quando?', { exact: true }).waitFor()
  await page.getByRole('button', { name: /Prima possibile/ }).click()
  await page.waitForURL((url) => url.pathname.startsWith('/c/quote/') && url.searchParams.has('service'))
  await page.getByRole('button', { name: /Calcola il preventivo/ }).click()
  await page.getByText('Totale da bloccare in garanzia').waitFor()

  step('committente: calendario dei campi presente in home')
  await page.goto(`${BASE}/c`)
  await page.getByText('Il calendario dei tuoi campi').waitFor()

  step('committente: quaderno di campagna, nuova registrazione')
  await page.getByRole('link', { name: 'Quaderno', exact: true }).click()
  await page.waitForURL((url) => url.pathname === '/c/quaderno')
  await page.getByRole('button', { name: /Aggiungi|Prima registrazione/ }).first().click()
  await page.getByRole('dialog').getByPlaceholder('Es. poltiglia bordolese').fill('Poltiglia bordolese')
  await page.getByRole('dialog').getByPlaceholder('Es. 3 kg/ha').fill('3 kg/ha')
  await page.getByRole('dialog').getByRole('button', { name: 'Salva' }).click()
  await page.getByText('Registrato nel quaderno.').waitFor()
  await page.getByText(/Poltiglia bordolese/).waitFor()
  await shot(page, 'f-07-quaderno')

  step('committente: storico del campo nell’editor')
  await page.goto(`${BASE}/c/parcels`)
  await page.getByText('I miei terreni in Puglia').waitFor()
  await page.locator('a[href^="/c/parcels/p"], a[aria-label^="Modifica"]').first().click()
  await page.getByText('Storico del campo').waitFor()

  step('catasto reale: tocco sul campo → foglio e particella compilati')
  await page.goto(`${BASE}/c/parcels/new`)
  const probe = await page.evaluate(async () => {
    const r = await fetch('/catasto-wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetCapabilities')
    return r.status
  })
  if (probe !== 200) throw new Error(`Proxy catasto non raggiungibile (HTTP ${probe})`)
  const zoomIn = page.locator('.leaflet-control-zoom-in')
  for (let i = 0; i < 3; i += 1) {
    await zoomIn.click()
    await page.waitForTimeout(400)
  }
  await page.waitForTimeout(1500)
  const map = page.locator('.leaflet-container').first()
  const box = await map.boundingBox()
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.getByText('Trovata:').waitFor({ timeout: 30_000 })
  const foglio = await page.getByLabel(/Foglio/i).inputValue().catch(() => '')
  console.log(`  catasto: ${(await page.getByRole('status').filter({ hasText: 'Trovata' }).textContent())?.slice(0, 80)} · foglio campo: ${foglio}`)
  await page.waitForTimeout(1500)
  await shot(page, 'f-08-catasto')

  if (errors.length) throw new Error(`Errori in pagina: ${errors.join(' | ')}`)
  console.log('\nFUNZIONI OK')
} catch (error) {
  console.error('\nFUNZIONI FAILED:', error.message)
  process.exitCode = 1
} finally {
  await browser.close()
}
