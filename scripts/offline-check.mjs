// Verifica del cantiere senza rete: arrivo, verifica, avvio e fine (con 2 foto)
// restano in coda e partono da soli al ritorno della connessione.
// Uso: npm run preview, poi  CHROME_PATH=... node scripts/offline-check.mjs
import { chromium } from 'playwright-core'
import { fileURLToPath } from 'node:url'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const photos = ['icon-512.png', 'icon-192.png'].map((name) =>
  fileURLToPath(new URL(`../public/icons/${name}`, import.meta.url))
)

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage']
})
const errors = []
const SHOTS = process.env.SHOTS_DIR
const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) : Promise.resolve())

try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'it-IT', isMobile: true, hasTouch: true })
  const page = await context.newPage()
  page.setDefaultTimeout(20_000)
  page.on('pageerror', (error) => errors.push(error.message))

  console.log('• login operatore1 e accettazione')
  await page.goto(`${BASE}/login`)
  await page.getByRole('tab', { name: 'Contoterzista' }).click()
  await page.getByRole('button', { name: /Giuseppe Rizzi/ }).first().click()
  await page.waitForURL((url) => url.pathname === '/o')
  await page.getByRole('button', { name: 'Accetta', exact: true }).first().click()
  await page.waitForURL((url) => url.pathname.startsWith('/o/jobs/'))
  await page.getByText('Scheda cantiere', { exact: true }).waitFor()

  console.log('• rete spenta: arrivo, verifica, avvio')
  await context.setOffline(true)
  await page.getByText(/Senza rete: arrivo, avvio e fine lavoro restano in coda/).waitFor()
  await page.getByRole('button', { name: /Sono arrivato/ }).click()
  await page.getByText(/1 passo salvato sul telefono/).waitFor()
  await page.getByRole('button', { name: /Come dichiarato/ }).click()
  await page.getByText(/2 passi salvati sul telefono/).waitFor()
  const start = page.getByRole('button', { name: 'Avvia lavoro' })
  if (!(await start.isEnabled())) throw new Error('Avvio non abilitato con passi in coda')
  await start.click()
  await page.getByText('Tempo di lavoro').waitFor()
  await page.getByText('avvio in coda').waitFor()
  await shot(page, 'offline-1-in-coda')

  console.log('• rete spenta: fine lavoro con 2 foto salvate sul telefono')
  await page.getByRole('button', { name: /Termina lavoro/ }).click()
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(photos)
  await page.getByText('2/4 allegate').waitFor()
  await page.getByRole('button', { name: /Completa e invia/ }).click()
  await page.getByText('Fine lavoro salvata sul telefono').waitFor()
  await shot(page, 'offline-2-fine-in-coda')
  const queued = await page.evaluate(() => JSON.parse(localStorage.getItem('solco-outbox') ?? '[]').length)
  if (queued !== 4) throw new Error(`Attese 4 azioni in coda, trovate ${queued}`)

  console.log('• rete tornata: sincronizzazione automatica')
  await context.setOffline(false)
  await page.getByText('Lavoro completato', { exact: true }).first().waitFor({ timeout: 40_000 })
  const left = await page.evaluate(() => JSON.parse(localStorage.getItem('solco-outbox') ?? '[]').length)
  if (left !== 0) throw new Error(`Coda non svuotata: ${left} azioni rimaste`)
  await shot(page, 'offline-3-sincronizzato')

  if (errors.length) throw new Error(`Errori in pagina: ${errors.join(' | ')}`)
  console.log('\nOFFLINE OK')
} catch (error) {
  console.error('\nOFFLINE FAILED:', error.message)
  process.exitCode = 1
} finally {
  await browser.close()
}
