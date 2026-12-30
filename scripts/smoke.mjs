import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const OUT = process.env.SHOTS_DIR ?? fileURLToPath(new URL('../docs/screenshots/', import.meta.url))
mkdirSync(OUT, { recursive: true })

const errors = []
const consoleErrors = []

function log(step) {
  console.log(`• ${step}`)
}

async function newPage(browser, viewport = { width: 1440, height: 1000 }) {
  const context = await browser.newContext({ viewport, locale: 'it-IT' })
  const page = await context.newPage()
  page.setDefaultTimeout(20_000)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  return { context, page }
}

async function login(page, nameRe, expectedPath) {
  await page.goto(`${BASE}/login`)
  await page.getByText('Accedi a Solco').waitFor()
  if (!globalThis.__loginShot) {
    await page.screenshot({ path: `${OUT}/00-login.png`, fullPage: true })
    globalThis.__loginShot = true
  }
  if (/Giuseppe|Teresa/.test(String(nameRe))) {
    await page.getByRole('tab', { name: 'Contoterzista' }).click()
  }
  if (/Admin/.test(String(nameRe))) {
    await page.getByRole('button', { name: /Accedi al back-office admin/ }).click()
  } else {
    await page.getByRole('button', { name: nameRe }).first().click()
  }
  await page.waitForURL((url) => url.pathname === expectedPath, { timeout: 20_000 })
}

async function logout(page, companyRe) {
  await page.getByRole('button', { name: companyRe }).click()
  await page.getByRole('menuitem', { name: 'Esci' }).click()
  await page.waitForURL((url) => url.pathname === '/login')
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage']
})

try {
  const { page } = await newPage(browser)

  // ---------- COMMITTENTE ----------
  log('login committente1')
  await login(page, /Marco Leone/, '/c')
  await page.getByText('Buongiorno, Marco.').waitFor()
  await page.screenshot({ path: `${OUT}/01-client-home.png`, fullPage: true })

  log('apertura terreni')
  await page.getByRole('link', { name: 'I miei terreni' }).first().click()
  await page.waitForURL((url) => url.pathname === '/c/parcels')
  await page.getByText('I miei terreni in Puglia').waitFor()
  await page.screenshot({ path: `${OUT}/02-parcels.png`, fullPage: true })

  log('wizard preventivo')
  await page.getByRole('link', { name: /Preventivo/ }).first().click()
  await page.waitForURL((url) => url.pathname.startsWith('/c/quote/'))
  await page.getByRole('button', { name: /Trinciatura infestanti/ }).click()
  await page.getByRole('button', { name: /Scegli la finestra/ }).click()
  await page.getByRole('button', { name: 'Prossima settimana', exact: true }).click()
  await page.getByRole('button', { name: /Calcola il preventivo/ }).click()
  await page.getByText('Totale da bloccare in garanzia').waitFor()
  await page.screenshot({ path: `${OUT}/03-quote.png`, fullPage: true })
  await page.getByRole('button', { name: /Prenota e blocca/ }).click()
  await page.waitForURL((url) => url.pathname.startsWith('/c/checkout/'))

  log('checkout e pagamento simulato')
  await page.getByText('Conferma contratto d’opera').waitFor()
  await page.getByRole('checkbox').check()
  await page.screenshot({ path: `${OUT}/04-checkout.png`, fullPage: true })
  await page.getByRole('button', { name: /Simula pagamento e blocca/ }).click()
  await page.waitForURL((url) => url.pathname.startsWith('/c/bookings/'))
  await page.getByText('Cerchiamo un operatore').first().waitFor()
  await page.screenshot({ path: `${OUT}/05-booking-open.png`, fullPage: true })

  log('logout committente')
  await logout(page, /Tenuta Leone/)

  // ---------- CONTOTERZISTA ----------
  log('login operatore1')
  await login(page, /Giuseppe Rizzi/, '/o')
  await page.getByText('Cantieri disponibili vicino a te').waitFor()
  await page.screenshot({ path: `${OUT}/06-operator-board.png`, fullPage: true })

  log('accettazione richiesta')
  await page.getByRole('button', { name: 'Accetta', exact: true }).first().click()
  await page.waitForURL((url) => url.pathname.startsWith('/o/jobs/'))
  await page.getByText('Scheda cantiere', { exact: true }).waitFor()

  log('flusso di campo: arrivo, verifica, avvio, fine')
  await page.getByRole('button', { name: /Sono arrivato/ }).click()
  await page.getByRole('button', { name: /Come dichiarato/ }).click()
  const startButton = page.getByRole('button', { name: 'Avvia lavoro' })
  await startButton.waitFor()
  await page.waitForFunction(
    () => !document.querySelector('button')?.disabled,
    undefined,
    { timeout: 5000 }
  ).catch(() => {})
  for (let i = 0; i < 20; i += 1) {
    if (await startButton.isEnabled()) break
    await page.waitForTimeout(300)
  }
  await startButton.click()
  await page.getByText('Tempo di lavoro').waitFor()
  await page.waitForTimeout(1600)
  const timer = (await page.getByTestId('job-timer').textContent())?.trim()
  if (!timer || timer === '00:00:00') throw new Error('Timer di lavoro non aggiornato')
  console.log(`  timer attivo: ${timer}`)
  await page.screenshot({ path: `${OUT}/07-job-in-progress.png`, fullPage: true })
  await page.getByRole('button', { name: /Termina lavoro/ }).click()
  await page.getByText('Termina il lavoro').waitFor()
  // Servono almeno 2 foto per chiudere il lavoro.
  const proofPhotos = ['icon-512.png', 'icon-192.png'].map((name) => fileURLToPath(new URL(`../public/icons/${name}`, import.meta.url)))
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles(proofPhotos)
  await page.getByText('2/4 allegate').waitFor()
  await page.getByRole('button', { name: /Completa e invia/ }).click()
  await page.getByText('Lavoro completato', { exact: true }).first().waitFor()
  await page.screenshot({ path: `${OUT}/08-job-completed.png`, fullPage: true })

  log('logout operatore')
  await logout(page, /Agromec Bitonto/)

  // ---------- COMMITTENTE: surcharge + approvazione ----------
  log('committente: accetta integrazione e approva il lavoro')
  await login(page, /Marco Leone/, '/c')
  await page.getByText('Integrazione tariffaria da confermare').waitFor()
  await page.getByRole('link', { name: /Esamina la richiesta/ }).click()
  await page.waitForURL((url) => url.pathname.startsWith('/c/bookings/'))
  await page.getByRole('button', { name: /Accetta/ }).first().click()
  await page.getByText('Integrazione accettata: importo aggiornato.').waitFor()
  await page.getByRole('link', { name: 'Home', exact: true }).click()
  await page.getByText('Approva il lavoro completato').waitFor()
  await page.getByRole('link', { name: /Verifica e approva/ }).click()
  await page.waitForURL((url) => url.pathname.startsWith('/c/bookings/'))
  await page.getByRole('button', { name: /Tutto ok, approva/ }).click()
  await page.getByText('Intervento approvato. Nessuna contestazione aperta.').waitFor()
  await page.screenshot({ path: `${OUT}/08b-client-approved.png`, fullPage: true })
  await logout(page, /Tenuta Leone/)

  // ---------- ADMIN ----------
  log('login admin')
  await login(page, /Admin Solco/, '/a')
  await page.getByText('Overview operativa').waitFor()
  await page.screenshot({ path: `${OUT}/09-admin-overview.png`, fullPage: true })

  log('admin risolve una disputa')
  await page.getByRole('link', { name: /risolvi/i }).first().click()
  await page.waitForURL((url) => url.pathname.startsWith('/a/bookings/'))
  await page.getByRole('button', { name: /Risolvi disputa/ }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: /Conferma rilascio/ }).click()
  await page.getByText('Disputa risolta.').waitFor()
  await page.screenshot({ path: `${OUT}/09b-dispute-resolved.png`, fullPage: true })

  log('coda prenotazioni')
  await page.getByRole('link', { name: 'Prenotazioni' }).first().click()
  await page.waitForURL((url) => url.pathname === '/a/bookings')
  await page.getByText('Coda prenotazioni').waitFor()

  log('admin assegna una richiesta aperta')
  await page.getByRole('button', { name: 'Assegna', exact: true }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio').first().check()
  await dialog.getByRole('button', { name: 'Assegna', exact: true }).click()
  await page.getByText('Operatore assegnato.').waitFor()
  await page.screenshot({ path: `${OUT}/10-admin-bookings.png`, fullPage: true })

  log('pricing e simulatore')
  await page.getByRole('link', { name: 'Pricing' }).first().click()
  await page.waitForURL((url) => url.pathname === '/a/pricing')
  await page.getByText('Tariffe e coefficienti').waitFor()
  const parcelSelect = page.locator('select').filter({ hasText: 'Seleziona particella' })
  if (await parcelSelect.count()) {
    await parcelSelect.selectOption({ index: 1 })
    const serviceSelect = page.locator('select').filter({ hasText: 'Seleziona servizio' })
    if (await serviceSelect.count()) await serviceSelect.selectOption({ index: 1 })
  }
  await page.getByText('Il committente pagherebbe').waitFor()
  await page.screenshot({ path: `${OUT}/11-admin-pricing.png`, fullPage: true })

  log('utenti')
  await page.getByRole('link', { name: 'Utenti' }).first().click()
  await page.waitForURL((url) => url.pathname === '/a/users')
  await page.getByText('Utenti e ruoli').waitFor()
  await page.screenshot({ path: `${OUT}/12-admin-users.png`, fullPage: true })

  // ---------- MOBILE ----------
  log('smoke mobile committente')
  const { page: mobile } = await newPage(browser, { width: 390, height: 844 })
  await login(mobile, /Marco Leone/, '/c')
  await mobile.getByText('Buongiorno, Marco.').waitFor()
  await mobile.screenshot({ path: `${OUT}/13-mobile-home.png`, fullPage: true })
  await mobile.getByRole('link', { name: 'Terreni', exact: true }).click()
  await mobile.waitForURL((url) => url.pathname === '/c/parcels')
  await mobile.screenshot({ path: `${OUT}/14-mobile-parcels.png`, fullPage: true })

  console.log('\nSMOKE OK')
  console.log(`Screenshot: ${OUT}`)
  if (consoleErrors.length) {
    console.log(`\nConsole errors (${consoleErrors.length}):`)
    for (const message of [...new Set(consoleErrors)].slice(0, 10)) console.log(' -', message)
  }
  if (errors.length) {
    console.log(`\nPage errors (${errors.length}):`)
    for (const message of [...new Set(errors)].slice(0, 10)) console.log(' -', message)
  }
  process.exitCode = errors.length ? 1 : 0
} catch (error) {
  console.error('\nSMOKE FAILED:', error.message)
  process.exitCode = 1
} finally {
  await browser.close()
}