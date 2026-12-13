#!/usr/bin/env node
// ============================================================
// Solco · simulatore multi-utente
//
// Agisce come i 5 account demo (@solco.test): entra con la password,
// chiama le stesse RPC dell'app e passa da RLS/trigger reali.
// Non usa la service-role key.
//
// Uso:
//   npm run simulate -- --dry-run
//   npm run simulate -- --seed=42 --scenarios=happy,cluster
//   npm run simulate -- --scenarios=surcharge --cleanup-days=0
//   npm run simulate -- --cleanup-only
//   npm run simulate -- --help
//
// Prerequisiti: migrazioni 001→007 e seed_demo_users.sql eseguiti.
// ============================================================

import { createClient } from '@supabase/supabase-js'

// ------------------------------------------------------------
// Argomenti
// ------------------------------------------------------------
const argv = process.argv.slice(2)

function valueOf(name, fallback) {
  const prefix = `--${name}=`
  const hit = argv.find((arg) => arg.startsWith(prefix))
  return hit ? hit.slice(prefix.length) : fallback
}

const HELP = `
Solco · simulatore multi-utente

  --dry-run              mostra il piano senza scrivere nulla
  --seed=N               rende gli scenari riproducibili (default: casuale)
  --actions=N            tetto di azioni per run (default 60)
  --scenarios=a,b,c      scenari da eseguire (default: tutti)
  --cleanup-days=N       a fine run cancella i simulati più vecchi di N giorni (default 7)
  --cleanup-only         esegue solo la pulizia admin
  --help                 questo messaggio

Scenari: happy, surcharge, cluster, dispute, cancel, draft, admin_assign

Variabili d'ambiente (anche da .env):
  VITE_SUPABASE_URL / SUPABASE_URL
  VITE_SUPABASE_ANON_KEY / SUPABASE_ANON_KEY
  SIM_DEMO_PASSWORD (default solco2026)
`

if (argv.includes('--help')) {
  console.log(HELP.trim())
  process.exit(0)
}

const opts = {
  dryRun: argv.includes('--dry-run'),
  cleanupOnly: argv.includes('--cleanup-only'),
  seed: Number(valueOf('seed', String(Math.floor(Math.random() * 1_000_000)))),
  actions: Number(valueOf('actions', '60')),
  cleanupDays: Number(valueOf('cleanup-days', '7')),
  scenarios: valueOf('scenarios', 'happy,surcharge,cluster,dispute,cancel,draft,admin_assign')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

if (!Number.isFinite(opts.actions) || opts.actions <= 0) opts.actions = 60
if (!Number.isFinite(opts.seed)) opts.seed = Math.floor(Math.random() * 1_000_000)
if (!Number.isFinite(opts.cleanupDays)) opts.cleanupDays = 7

const SCENARIOS = {
  happy: {
    steps: 9,
    describe: 'particella → preventivo → prenotazione → pagamento → accept → avvio → fine → approvazione'
  },
  surcharge: {
    steps: 10,
    describe: 'come happy, con integrazione 45 € richiesta in campo e accettata dal committente'
  },
  cluster: {
    steps: 8,
    describe: 'due richieste Trinciatura nella stessa finestra a ~1,2 km, entrambe aperte'
  },
  dispute: {
    steps: 9,
    describe: 'lavoro completato, contestazione del committente, risoluzione admin'
  },
  cancel: {
    steps: 5,
    describe: 'prenotazione pagata e annullata prima dell’avvio, con rimborso'
  },
  draft: {
    steps: 3,
    describe: 'bozza non pagata che resta nel flusso del committente'
  },
  admin_assign: {
    steps: 5,
    describe: 'richiesta aperta assegnata a mano dall’admin al secondo operatore'
  }
}

const unknown = opts.scenarios.filter((name) => !SCENARIOS[name])
if (unknown.length) {
  console.error(`Scenari sconosciuti: ${unknown.join(', ')}`)
  console.error(`Disponibili: ${Object.keys(SCENARIOS).join(', ')}`)
  process.exit(1)
}

if (opts.dryRun) {
  console.log(`Piano simulazione · seed ${opts.seed} · tetto ${opts.actions} azioni`)
  for (const name of opts.scenarios) {
    const s = SCENARIOS[name]
    console.log(`  • ${name.padEnd(13)} ${String(s.steps).padStart(2)} passi  ${s.describe}`)
  }
  console.log('Nessuna scrittura eseguita (--dry-run).')
  process.exit(0)
}

// ------------------------------------------------------------
// Ambiente e sessioni
// ------------------------------------------------------------
const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY
const password = process.env.SIM_DEMO_PASSWORD ?? 'solco2026'

if (!url || !anonKey) {
  console.error('Mancano VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (anche da .env).')
  process.exit(1)
}

const PERSONAS = {
  c1: { email: 'committente1@solco.test', label: 'committente1' },
  c2: { email: 'committente2@solco.test', label: 'committente2' },
  o1: { email: 'operatore1@solco.test', label: 'operatore1' },
  o2: { email: 'operatore2@solco.test', label: 'operatore2' },
  admin: { email: 'admin@solco.test', label: 'admin' }
}

async function connect(persona) {
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  })
  const { data, error } = await client.auth.signInWithPassword({
    email: persona.email,
    password
  })
  if (error) throw new Error(`Login ${persona.email}: ${error.message}`)
  return { client, uid: data.user.id, label: persona.label }
}

// ------------------------------------------------------------
// Utilità
// ------------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const rng = mulberry32(opts.seed)
const pick = (list) => list[Math.floor(rng() * list.length)]

function isoDate(offsetDays) {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  return d.toISOString().slice(0, 10)
}

const ZONES = [
  { comune: 'Bitonto', lat: 41.108, lng: 16.691 },
  { comune: 'Terlizzi', lat: 41.13, lng: 16.548 },
  { comune: 'Bitetto', lat: 41.0405, lng: 16.738 },
  { comune: 'Palo del Colle', lat: 41.055, lng: 16.7 },
  { comune: 'Rutigliano', lat: 41.01, lng: 17.01 },
  { comune: 'Molfetta', lat: 41.2, lng: 16.598 }
]

const CROPS = ['olivo_tradizionale', 'olivo_intensivo', 'seminativo', 'vite_spalliera']
const SLOPES = ['pianeggiante', 'lieve', 'media']
const STONES = ['assente', 'moderata', 'alta']

/** Rettangolo di ~1,5–3 ha; area con la stessa formula del resto del progetto. */
function makeParcelShape(zone, rngValue) {
  const widthM = 140 + Math.floor(rngValue * 90)
  const heightM = 130 + Math.floor(rngValue * 80)
  const lat0 = zone.lat
  const dLat = heightM / 2 / 111320
  const dLng = widthM / 2 / (111320 * Math.cos((lat0 * Math.PI) / 180))
  const points = [
    { lat: lat0 + dLat, lng: zone.lng - dLng },
    { lat: lat0 + dLat, lng: zone.lng + dLng },
    { lat: lat0 - dLat, lng: zone.lng + dLng * 0.9 },
    { lat: lat0 - dLat, lng: zone.lng - dLng * 0.8 }
  ]

  const kx = Math.cos((lat0 * Math.PI) / 180) * 111320
  const ky = 110540
  let sum = 0
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    sum += a.lng * kx * (b.lat * ky) - b.lng * kx * (a.lat * ky)
  }
  const areaHa = Math.round((Math.abs(sum) / 2 / 10000) * 100) / 100

  const ring = [...points, points[0]]
    .map((p) => `${p.lng.toFixed(7)} ${p.lat.toFixed(7)}`)
    .join(',')
  return { points, areaHa, wkt: `SRID=4326;POLYGON((${ring}))` }
}

// ------------------------------------------------------------
// Esecuzione con budget e log
// ------------------------------------------------------------
const log = []
let remaining = opts.actions

class BudgetReached extends Error {}

function report(who, label, startedAt) {
  const ms = Math.round(performance.now() - startedAt)
  log.push({ persona: who, azione: label, ms, esito: 'ok' })
  console.log(`  ✓ ${who.padEnd(13)} ${label} (${ms} ms)`)
}

function fail(who, label, err) {
  log.push({ persona: who, azione: label, ms: null, esito: 'errore' })
  throw new Error(`${who} · ${label} → ${err.message ?? err}`)
}

async function step(who, label, fn) {
  if (remaining <= 0) throw new BudgetReached('tetto azioni raggiunto')
  const startedAt = performance.now()
  try {
    const result = await fn()
    remaining -= 1
    report(who, label, startedAt)
    return result
  } catch (error) {
    fail(who, label, error)
  }
}

async function rpc(session, fnName, args) {
  const { data, error } = await session.client.rpc(fnName, args)
  if (error) throw new Error(`${fnName}: ${error.message}`)
  return data
}

async function insert(session, table, row) {
  const { data, error } = await session.client.from(table).insert(row).select('id').single()
  if (error) throw new Error(`${table}: ${error.message}`)
  return data
}

async function update(session, table, values, id) {
  const { error } = await session.client.from(table).update(values).eq('id', id)
  if (error) throw new Error(`${table}: ${error.message}`)
}

// ------------------------------------------------------------
// Passi condivisi
// ------------------------------------------------------------
async function newParcel(ctx, client, zone, nameSuffix, serviceCode = 'TRINCIATURA') {
  const shape = makeParcelShape(zone, rng())
  const crop = pick(CROPS)
  const slope = pick(SLOPES)
  const stoniness = pick(STONES)
  const gate = Math.round((2.2 + rng() * 2) * 10) / 10
  const areaHa = shape.areaHa

  const parcel = await step(client.label, `particella ${zone.comune} · ${areaHa} ha`, () =>
    insert(client, 'parcels', {
      owner_id: client.uid,
      name: `${zone.comune} · ${nameSuffix}`,
      comune: zone.comune,
      provincia: 'BA',
      foglio: String(1 + Math.floor(rng() * 30)),
      particella: String(1 + Math.floor(rng() * 400)),
      geom: shape.wkt,
      area_ha: areaHa,
      crop,
      slope,
      stoniness,
      gate_width_m: gate,
      notes: 'Particella creata dal simulatore multi-utente.',
      photo_paths: [],
      simulated: true
    })
  )

  const quote = await step(client.label, `preventivo ${serviceCode} su ${zone.comune}`, async () => {
    const result = await rpc(client, 'calc_quote', {
      p_parcel: parcel.id,
      p_service: ctx.services[serviceCode]
    })
    await rpc(client, 'simulation_mark', { p_quote: result.quote_id })
    return result
  })

  return { parcelId: parcel.id, quote, areaHa }
}

async function newBooking(ctx, client, parcelId, quoteId, startOffset, endOffset) {
  const start = isoDate(startOffset)
  const end = isoDate(endOffset)
  const bookingId = await step(client.label, `prenotazione ${start} → ${end}`, async () => {
    const id = await rpc(client, 'create_booking', {
      p_quote: quoteId,
      p_start: start,
      p_end: end
    })
    await rpc(client, 'simulation_mark', { p_booking: id })
    return id
  })
  return bookingId
}

async function act(session, bookingId, action, payload) {
  return step(session.label, `azione ${action}`, () =>
    rpc(session, 'booking_action', {
      p_booking: bookingId,
      p_action: action,
      ...(payload ? { p_payload: payload } : {})
    })
  )
}

// ------------------------------------------------------------
// Scenari
// ------------------------------------------------------------
async function scenarioHappy(ctx) {
  const zone = pick(ZONES)
  const { parcelId, quote, areaHa } = await newParcel(ctx, ctx.c1, zone, 'simulazione felice', 'TRINCIATURA')
  const bookingId = await newBooking(ctx, ctx.c1, parcelId, quote.quote_id, 2, 3)
  await act(ctx.c1, bookingId, 'pay')
  await act(ctx.o1, bookingId, 'accept')
  await step(ctx.o1.label, 'evento arrived', () =>
    rpc(ctx.o1, 'log_booking_event', { p_booking: bookingId, p_type: 'arrived' })
  )
  await act(ctx.o1, bookingId, 'start')
  await act(ctx.o1, bookingId, 'complete', {
    area_done_ha: areaHa,
    notes: 'Lavoro completato dal simulatore.'
  })
  await step(ctx.c1.label, 'approvazione e rilascio escrow', () =>
    rpc(ctx.c1, 'approve_booking', { p_booking: bookingId })
  )
}

async function scenarioSurcharge(ctx) {
  const zone = pick(ZONES)
  const { parcelId, quote, areaHa } = await newParcel(ctx, ctx.c1, zone, 'simulazione integrazione', 'POTA_MECC')
  const bookingId = await newBooking(ctx, ctx.c1, parcelId, quote.quote_id, 4, 5)
  await act(ctx.c1, bookingId, 'pay')
  await act(ctx.o1, bookingId, 'accept')

  const surcharge = await step(ctx.o1.label, 'integrazione 45 € (pending)', () =>
    insert(ctx.o1, 'surcharge_requests', {
      booking_id: bookingId,
      amount: 45,
      reason: 'Accesso più stretto del dichiarato: serve un mezzo più piccolo.',
      photo_paths: [],
      status: 'pending'
    })
  )

  await step(ctx.c1.label, 'integrazione accettata', () =>
    update(ctx.c1, 'surcharge_requests', { status: 'accepted' }, surcharge.id)
  )

  await act(ctx.o1, bookingId, 'start')
  await act(ctx.o1, bookingId, 'complete', {
    area_done_ha: areaHa,
    notes: 'Lavoro completato dopo integrazione accettata.'
  })
  await step(ctx.c1.label, 'approvazione con totale aggiornato', () =>
    rpc(ctx.c1, 'approve_booking', { p_booking: bookingId })
  )
}

async function scenarioCluster(ctx) {
  const base = ZONES.find((z) => z.comune === 'Terlizzi')
  const near = { ...base, lat: base.lat + 0.011, lng: base.lng + 0.007 }

  const first = await newParcel(ctx, ctx.c1, base, 'simulazione cluster A')
  const firstBooking = await newBooking(ctx, ctx.c1, first.parcelId, first.quote.quote_id, 3, 4)
  await act(ctx.c1, firstBooking, 'pay')

  const second = await newParcel(ctx, ctx.c2, near, 'simulazione cluster B')
  const secondBooking = await newBooking(ctx, ctx.c2, second.parcelId, second.quote.quote_id, 3, 5)
  await act(ctx.c2, secondBooking, 'pay')
}

async function scenarioDispute(ctx) {
  const zone = pick(ZONES)
  const { parcelId, quote, areaHa } = await newParcel(ctx, ctx.c1, zone, 'simulazione contestazione', 'RACCOLTA_OLI')
  const bookingId = await newBooking(ctx, ctx.c1, parcelId, quote.quote_id, 2, 3)
  await act(ctx.c1, bookingId, 'pay')
  await act(ctx.o1, bookingId, 'accept')
  await act(ctx.o1, bookingId, 'start')
  await act(ctx.o1, bookingId, 'complete', {
    area_done_ha: areaHa,
    notes: 'Lavoro completato, con affioramenti segnalati a voce.'
  })
  await act(ctx.c1, bookingId, 'dispute', {
    reason: 'Affioramenti rocciosi non dichiarati sul lato est.'
  })
  await act(ctx.admin, bookingId, 'resolve', { outcome: 'completed' })
}

async function scenarioCancel(ctx) {
  const zone = pick(ZONES)
  const { parcelId, quote } = await newParcel(ctx, ctx.c2, zone, 'simulazione annullamento', 'ARATURA')
  const bookingId = await newBooking(ctx, ctx.c2, parcelId, quote.quote_id, 5, 6)
  await act(ctx.c2, bookingId, 'pay')
  await act(ctx.c2, bookingId, 'cancel')
}

async function scenarioDraft(ctx) {
  const zone = pick(ZONES)
  const { parcelId, quote } = await newParcel(ctx, ctx.c2, zone, 'simulazione bozza', 'POTA_MECC')
  await newBooking(ctx, ctx.c2, parcelId, quote.quote_id, 8, 10)
}

async function scenarioAdminAssign(ctx) {
  const zone = pick(ZONES)
  const { parcelId, quote } = await newParcel(ctx, ctx.c1, zone, 'simulazione assegnazione', 'DRONE_TRATT')
  const bookingId = await newBooking(ctx, ctx.c1, parcelId, quote.quote_id, 6, 7)
  await act(ctx.c1, bookingId, 'pay')
  await act(ctx.admin, bookingId, 'assign', { operator_id: ctx.o2.uid })
}

const RUNNERS = {
  happy: scenarioHappy,
  surcharge: scenarioSurcharge,
  cluster: scenarioCluster,
  dispute: scenarioDispute,
  cancel: scenarioCancel,
  draft: scenarioDraft,
  admin_assign: scenarioAdminAssign
}

// ------------------------------------------------------------
// Main
// ------------------------------------------------------------
async function main() {
  const admin = await connect(PERSONAS.admin)

  if (opts.cleanupOnly) {
    const result = await rpc(admin, 'simulation_cleanup', { p_days: opts.cleanupDays })
    console.log('Pulizia simulazioni:', JSON.stringify(result))
    return
  }

  const ctx = {
    c1: await connect(PERSONAS.c1),
    c2: await connect(PERSONAS.c2),
    o1: await connect(PERSONAS.o1),
    o2: await connect(PERSONAS.o2),
    admin,
    services: {}
  }

  const { data: services, error: servicesError } = await ctx.c1.client
    .from('services')
    .select('id, code')
    .eq('active', true)
  if (servicesError) throw new Error(`services: ${servicesError.message}`)
  for (const service of services ?? []) ctx.services[service.code] = service.id

  for (const code of ['TRINCIATURA', 'POTA_MECC', 'RACCOLTA_OLI', 'DRONE_TRATT', 'ARATURA']) {
    if (!ctx.services[code]) throw new Error(`Servizio mancante nel catalogo: ${code}`)
  }

  console.log(
    `Simulazione · seed ${opts.seed} · scenari ${opts.scenarios.join(', ')} · tetto ${remaining} azioni\n`
  )

  const executed = []
  for (const name of opts.scenarios) {
    console.log(`▶ ${name}: ${SCENARIOS[name].describe}`)
    try {
      await RUNNERS[name](ctx)
      executed.push(name)
      console.log('')
    } catch (error) {
      if (error instanceof BudgetReached) {
        console.log(`\nTetto di ${opts.actions} azioni raggiunto: mi fermo qui.`)
        break
      }
      throw error
    }
  }

  if (log.length) {
    console.log('\nRiepilogo azioni:')
    console.table(log.slice(-30))
  }
  console.log(
    `\nFatto: ${log.length} azioni su ${executed.length}/${opts.scenarios.length} scenari. ` +
      `Record marcati simulated=true (scenari: ${executed.join(', ') || 'nessuno'}).`
  )

  if (Number.isFinite(opts.cleanupDays) && opts.cleanupDays >= 0) {
    const cleaned = await rpc(admin, 'simulation_cleanup', { p_days: opts.cleanupDays })
    console.log(`Pulizia (oltre ${opts.cleanupDays} giorni): ${JSON.stringify(cleaned)}`)
  }
}

main().catch((error) => {
  console.error(`\nSimulazione interrotta: ${error.message}`)
  if (/simulated|simulation_/i.test(error.message ?? '')) {
    console.error('Suggerimento: incolla prima supabase/migrations/007_simulation_tag.sql nel SQL Editor.')
  }
  if (/foreign key|profiles|Login/i.test(error.message ?? '')) {
    console.error('Suggerimento: esegui supabase/seed_demo_users.sql e controlla la password demo.')
  }
  if (log.length) {
    console.log('\nUltime azioni riuscite:')
    console.table(log.slice(-10))
  }
  process.exit(1)
})