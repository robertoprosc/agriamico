import type { Backend } from './backendTypes'
import { computeQuote, nearestOperatorDistanceKm, polygonAreaHa, polygonCentroid } from './pricing'
import { haversineKm } from './format'
import type {
  AdminKpis,
  AppNotification,
  AssistedRequest,
  AuditEntry,
  Booking,
  BookingActionName,
  BookingCost,
  BookingDeclineReason,
  BookingEvent,
  BookingFull,
  BookingStatus,
  ClusterOffer,
  CoeffFactor,
  CompanyInfo,
  CropType,
  DocumentKind,
  Invoice,
  LatLng,
  Machine,
  NewParcelInput,
  OperatorDocument,
  OperatorListing,
  Parcel,
  PaymentStatus,
  PricingCoefficient,
  Profile,
  PublicOperator,
  Quote,
  RescheduleProposal,
  Review,
  Service,
  Settings,
  SharedBooking,
  SurchargeRequest,
  WaitlistEntry,
  OwnClient,
  DirectJob,
  FieldLogEntry,
  WorkProof
} from './types'
import { getActingAs, setActingAs } from './actingAs'

const DB_KEY = 'solco-demo-db-v1'
const SESSION_KEY = 'solco-demo-session'
export const DEMO_PASSWORD = 'demo1234'

interface DemoDb {
  profiles: Profile[]
  services: Service[]
  coefficients: PricingCoefficient[]
  settings: Settings
  parcels: Parcel[]
  quotes: Quote[]
  bookings: Booking[]
  events: BookingEvent[]
  proofs: WorkProof[]
  surcharges: SurchargeRequest[]
  invoices: Invoice[]
  machines: Machine[]
  notifications: AppNotification[]
  reviews: Review[]
  declines: { bookingId: string; operatorId: string; reason: BookingDeclineReason; note?: string | null; createdAt: string }[]
  costs: Record<string, BookingCost>
  reschedules: RescheduleProposal[]
  assisted: AssistedRequest[]
  documents: OperatorDocument[]
  dayOff: { operatorId: string; day: string }[]
  waitlist: WaitlistEntry[]
  audit: AuditEntry[]
  analytics: { id: number; profileId: string | null; type: string; payload: Record<string, unknown>; createdAt: string }[]
  members: { ownerId: string; memberId: string; role: 'admin' | 'field'; createdAt: string }[]
  invites: { code: string; ownerId: string; role: 'admin' | 'field'; createdAt: string; usedAt: string | null; usedBy: string | null }[]
  ownClients: OwnClient[]
  directJobs: DirectJob[]
  fieldLog: FieldLogEntry[]
}

const uid = () => crypto.randomUUID()

function day(offset: number) {
  const d = new Date()
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() + offset)
  return d.toISOString().slice(0, 10)
}

function ts(offset: number, hour = 9) {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  d.setHours(hour, 0, 0, 0)
  return d.toISOString()
}

function rect(lat: number, lng: number, dLat = 0.0011, dLng = 0.0018): LatLng[] {
  return [
    { lat: lat + dLat, lng: lng - dLng },
    { lat: lat + dLat, lng: lng + dLng },
    { lat: lat - dLat, lng: lng + dLng * 0.9 },
    { lat: lat - dLat, lng: lng - dLng * 0.8 }
  ]
}

const ZONE_RADIUS_M = 1500

function hash32(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Zona approssimata e deterministica: stesso centro a ogni ricarica, punto vero dentro il cerchio. */
function zoneFor(parcel: Parcel, radiusM = ZONE_RADIUS_M) {
  const offLat = ((hash32(`${parcel.id}:la`) % 2001) / 1000 - 1) * 0.7
  const offLng = ((hash32(`${parcel.id}:ln`) % 2001) / 1000 - 1) * 0.7
  return {
    center: {
      lat: parcel.centroid.lat + (offLat * radiusM) / 111320,
      lng:
        parcel.centroid.lng +
        (offLng * radiusM) / (111320 * Math.cos((parcel.centroid.lat * Math.PI) / 180))
    },
    radiusM
  }
}

function parcel(
  id: string,
  ownerId: string,
  name: string,
  comune: string,
  foglio: string,
  particella: string,
  center: LatLng,
  crop: CropType,
  slope: Parcel['slope'],
  stoniness: Parcel['stoniness'],
  gateWidthM: number,
  notes = '',
  dLat = 0.0011,
  dLng = 0.0018
): Parcel {
  const polygon = rect(center.lat, center.lng, dLat, dLng)
  return {
    id,
    ownerId,
    name,
    comune,
    provincia: comune === 'Bitetto' ? 'BA' : 'BA',
    foglio,
    particella,
    polygon,
    centroid: polygonCentroid(polygon),
    areaHa: Math.round(polygonAreaHa(polygon) * 100) / 100,
    crop,
    slope,
    stoniness,
    gateWidthM,
    notes,
    photoPaths: [],
    createdAt: ts(-60)
  }
}

const services: Service[] = [
  { id: 'svc-drone', code: 'DRONE_TRATT', name: 'Trattamento con drone', category: 'trattamenti', baseRateHa: 115, minCharge: 80, active: true },
  { id: 'svc-trinciatura', code: 'TRINCIATURA', name: 'Trinciatura infestanti', category: 'trinciatura', baseRateHa: 145, minCharge: 120, active: true },
  { id: 'svc-potatura', code: 'POTA_MECC', name: 'Potatura meccanica', category: 'potatura', baseRateHa: 220, minCharge: 200, active: true },
  { id: 'svc-raccolta', code: 'RACCOLTA_OLI', name: 'Raccolta olive con scuotitore', category: 'raccolta', baseRateHa: 380, minCharge: 300, active: true },
  { id: 'svc-aratura', code: 'ARATURA', name: 'Aratura / fresatura', category: 'lavorazione', baseRateHa: 150, minCharge: 140, active: true }
]

const coefficients: PricingCoefficient[] = [
  { factor: 'slope', value: 'pianeggiante', k: 1 },
  { factor: 'slope', value: 'lieve', k: 1.05 },
  { factor: 'slope', value: 'media', k: 1.15 },
  { factor: 'slope', value: 'forte', k: 1.25 },
  { factor: 'stone', value: 'assente', k: 1 },
  { factor: 'stone', value: 'moderata', k: 1.1 },
  { factor: 'stone', value: 'alta', k: 1.25 },
  { factor: 'crop', value: 'olivo_tradizionale', k: 1.1 },
  { factor: 'crop', value: 'olivo_intensivo', k: 1 },
  { factor: 'crop', value: 'vite_tendone', k: 1.15 },
  { factor: 'crop', value: 'vite_spalliera', k: 1 },
  { factor: 'crop', value: 'seminativo', k: 0.9 },
  { factor: 'crop', value: 'altro', k: 1 },
  { factor: 'gate', value: 'ok', k: 1 },
  { factor: 'gate', value: 'stretto', k: 1.1 }
]

const settings: Settings = {
  feeClientPct: 3,
  feeOperatorPct: 10,
  transferEurPerKm: 1.2,
  transferFreeKm: 5,
  quoteValidityDays: 7,
  clusterDiscountSecondPct: 10,
  clusterDiscountThirdPct: 15,
  clusterDiscountCapEur: 40,
  operatorDailyCapacity: 2
}

const profiles: Profile[] = [
  {
    id: 'p-c1',
    role: 'committente',
    email: 'committente1@test.it',
    fullName: 'Marco Leone',
    companyName: 'Tenuta Leone',
    vatNumber: '07214580721',
    phone: '+39 333 118 4420',
    baseLocation: null,
    serviceRadiusKm: 0,
    createdAt: ts(-90)
  },
  {
    id: 'p-c2',
    role: 'committente',
    email: 'committente2@test.it',
    fullName: 'Anna De Nicolò',
    companyName: 'Masseria De Nicolò',
    vatNumber: '08123456789',
    phone: '+39 340 992 1187',
    baseLocation: null,
    serviceRadiusKm: 0,
    createdAt: ts(-75)
  },
  {
    id: 'p-o1',
    role: 'contoterzista',
    email: 'operatore1@test.it',
    fullName: 'Giuseppe Rizzi',
    companyName: 'Agromec Bitonto Srl',
    vatNumber: '09012345678',
    phone: '+39 335 441 2093',
    baseLocation: { lat: 41.1085, lng: 16.6906 },
    serviceRadiusKm: 35,
    createdAt: ts(-80)
  },
  {
    id: 'p-o2',
    role: 'contoterzista',
    email: 'operatore2@test.it',
    fullName: 'Teresa Lorusso',
    companyName: 'Terlizzi Servizi Agricoli',
    vatNumber: '09123456780',
    phone: '+39 347 220 5566',
    baseLocation: { lat: 41.1319, lng: 16.5498 },
    serviceRadiusKm: 30,
    createdAt: ts(-70)
  },
  {
    id: 'p-admin',
    role: 'admin',
    email: 'admin@test.it',
    fullName: 'Admin Solco',
    companyName: 'Solco',
    vatNumber: null,
    phone: null,
    baseLocation: { lat: 41.1171, lng: 16.8719 },
    serviceRadiusKm: 0,
    createdAt: ts(-100)
  }
]

const parcels: Parcel[] = [
  parcel('p1', 'p-c1', 'Uliveto Bitetto Nord', 'Bitetto', '14', '302', { lat: 41.0405, lng: 16.738 }, 'olivo_tradizionale', 'lieve', 'moderata', 3.1, 'Muretto a secco sul lato est, varco carrabile 3,10 m.'),
  parcel('p2', 'p-c1', 'Uliveto Intensivo Bitonto', 'Bitonto', '22', '118', { lat: 41.108, lng: 16.691 }, 'olivo_intensivo', 'pianeggiante', 'assente', 4.2, 'Sesto 6x3, impianto a goccia.', 0.0007, 0.0011),
  parcel('p3', 'p-c1', 'Fondo Murgia Palo del Colle', 'Palo del Colle', '7', '45', { lat: 41.055, lng: 16.7 }, 'seminativo', 'media', 'alta', 2.4, 'Affioramenti calcarei nell’angolo sud.', 0.0015, 0.0022),
  parcel('p4', 'p-c2', 'Masseria De Nicolò — Terlizzi', 'Terlizzi', '3', '77', { lat: 41.13, lng: 16.548 }, 'vite_spalliera', 'lieve', 'moderata', 3.6, '', 0.0008, 0.0013),
  parcel('p5', 'p-c2', 'Oliveto Terlizzi Sud', 'Terlizzi', '3', '81', { lat: 41.142, lng: 16.558 }, 'olivo_tradizionale', 'media', 'alta', 2.5, 'Particella confinante con il vigneto.', 0.001, 0.0016),
  parcel('p6', 'p-c2', 'Seminativo Rutigliano', 'Rutigliano', '9', '210', { lat: 41.01, lng: 17.01 }, 'seminativo', 'pianeggiante', 'assente', 4.5, '', 0.0012, 0.002)
]

function buildQuote(id: string, requesterId: string, p: Parcel, service: Service, createdAt: string, validityDays = 7): Quote {
  const distance = nearestOperatorDistanceKm(p.centroid, profiles)
  const computed = computeQuote({ parcel: p, service, coefficients, settings, distanceKm: distance })
  const validUntil = new Date(createdAt)
  validUntil.setDate(validUntil.getDate() + validityDays)
  return {
    id,
    requesterId,
    parcelId: p.id,
    serviceId: service.id,
    areaHa: p.areaHa,
    breakdown: computed.breakdown,
    total: computed.total,
    clientFee: computed.clientFee,
    operatorFee: computed.operatorFee,
    validUntil: validUntil.toISOString(),
    createdAt
  }
}

const quotes: Quote[] = [
  buildQuote('q1', 'p-c1', parcels[0], services[1], ts(-14)),
  buildQuote('q2', 'p-c2', parcels[3], services[1], ts(-2)),
  buildQuote('q3', 'p-c2', parcels[4], services[1], ts(-2)),
  buildQuote('q4', 'p-c1', parcels[1], services[2], ts(-1)),
  buildQuote('q5', 'p-c1', parcels[2], services[1], ts(0)),
  buildQuote('q6', 'p-c1', parcels[0], services[3], ts(-22)),
  buildQuote('q7', 'p-c2', parcels[5], services[4], ts(0))
]

const q = (id: string) => quotes.find((x) => x.id === id) as Quote

function bookingFromQuote(
  id: string,
  quoteId: string,
  clientId: string,
  operatorId: string | null,
  start: number,
  end: number,
  status: BookingStatus,
  payment: PaymentStatus,
  createdAt: string,
  extra: Partial<Booking> = {}
): Booking {
  const quote = q(quoteId)
  return {
    id,
    quoteId,
    parcelId: quote.parcelId,
    serviceId: quote.serviceId,
    clientId,
    operatorId,
    windowStart: day(start),
    windowEnd: day(end),
    status,
    payment,
    total: quote.total,
    clientFee: quote.clientFee,
    operatorFee: quote.operatorFee,
    clusterHint: null,
    approvedAt: null,
    createdAt,
    updatedAt: createdAt,
    ...extra
  }
}

const bookings: Booking[] = [
  bookingFromQuote('b1', 'q1', 'p-c1', 'p-o1', -12, -11, 'completed', 'released', ts(-14), {
    approvedAt: ts(-10, 18)
  }),
  bookingFromQuote('b2', 'q2', 'p-c2', null, 3, 4, 'open', 'escrow_held', ts(-2)),
  bookingFromQuote('b3', 'q3', 'p-c2', null, 3, 5, 'open', 'escrow_held', ts(-2)),
  bookingFromQuote('b4', 'q4', 'p-c1', 'p-o1', 1, 2, 'assigned', 'escrow_held', ts(-1)),
  bookingFromQuote('b5', 'q5', 'p-c1', 'p-o1', 0, 1, 'in_progress', 'escrow_held', ts(0, 7)),
  bookingFromQuote('b6', 'q6', 'p-c1', 'p-o1', -22, -21, 'disputed', 'escrow_held', ts(-22), {
    updatedAt: ts(-19, 16)
  }),
  bookingFromQuote('b7', 'q7', 'p-c2', null, 10, 12, 'draft', 'unpaid', ts(0, 11))
]

const events: BookingEvent[] = []
let eventSeq = 0
function seedEvent(bookingId: string, actorId: string | null, type: string, offset: number, hour = 9, payload: Record<string, unknown> = {}) {
  eventSeq += 1
  events.push({
    id: `ev-${eventSeq}`,
    bookingId,
    actorId,
    type,
    payload,
    createdAt: ts(offset, hour)
  })
}

seedEvent('b1', 'p-c1', 'created', -14, 9)
seedEvent('b1', 'p-c1', 'pay', -14, 9, { simulated: true })
seedEvent('b1', 'p-o1', 'accept', -13, 8)
seedEvent('b1', 'p-o1', 'start', -12, 7)
seedEvent('b1', 'p-o1', 'complete', -11, 17, { area_done_ha: 2.9 })
seedEvent('b1', 'p-c1', 'approved', -10, 18)
seedEvent('b2', 'p-c2', 'created', -2, 10)
seedEvent('b2', 'p-c2', 'pay', -2, 10, { simulated: true })
seedEvent('b3', 'p-c2', 'created', -2, 11)
seedEvent('b3', 'p-c2', 'pay', -2, 11, { simulated: true })
seedEvent('b4', 'p-c1', 'created', -1, 9)
seedEvent('b4', 'p-c1', 'pay', -1, 9, { simulated: true })
seedEvent('b4', 'p-o1', 'accept', -1, 15)
seedEvent('b5', 'p-c1', 'created', 0, 7)
seedEvent('b5', 'p-c1', 'pay', 0, 7, { simulated: true })
seedEvent('b5', 'p-o1', 'accept', 0, 7)
seedEvent('b5', 'p-o1', 'arrived', 0, 8)
seedEvent('b5', 'p-o1', 'start', 0, 8)
seedEvent('b6', 'p-c1', 'created', -22, 9)
seedEvent('b6', 'p-c1', 'pay', -22, 9, { simulated: true })
seedEvent('b6', 'p-o1', 'accept', -22, 12)
seedEvent('b6', 'p-o1', 'start', -22, 13)
seedEvent('b6', 'p-o1', 'complete', -21, 16, { area_done_ha: 3.1 })
seedEvent('b6', 'p-c1', 'dispute', -19, 16, { reason: 'Affioramenti rocciosi non segnalati sul lato est' })
seedEvent('b7', 'p-c2', 'created', 0, 11)

const proofs: WorkProof[] = [
  { id: 'w1', bookingId: 'b1', areaDoneHa: 2.9, startedAt: ts(-12, 7), endedAt: ts(-11, 17), photoPaths: [], notes: 'Trinciatura completata, residui raccolti.' },
  { id: 'w5', bookingId: 'b5', areaDoneHa: null, startedAt: ts(0, 8), endedAt: null, photoPaths: [], notes: '' },
  { id: 'w6', bookingId: 'b6', areaDoneHa: 3.1, startedAt: ts(-22, 13), endedAt: ts(-21, 16), photoPaths: [], notes: 'Presenza di roccia affiorante.' }
]

const surcharges: SurchargeRequest[] = [
  {
    id: 's1',
    bookingId: 'b4',
    amount: 45,
    reason: 'Accesso ostruito da rami e varco più stretto del dichiarato: necessario mezzo più piccolo.',
    photoPaths: [],
    status: 'pending',
    createdAt: ts(0, 8)
  }
]

const invoices: Invoice[] = [
  {
    id: 'inv1',
    bookingId: 'b1',
    number: `${new Date().getFullYear()}-00001`,
    issuedBy: 'p-o1',
    issuedTo: 'p-c1',
    netAmount: Math.round((bookings[0].total - bookings[0].operatorFee) * 100) / 100,
    platformFee: bookings[0].operatorFee + bookings[0].clientFee,
    issuedAt: ts(-11, 17)
  }
]

const machines: Machine[] = [
  { id: 'm1', operatorId: 'p-o1', serviceId: 'svc-trinciatura', name: 'Trincia Berti TFB 260', widthM: 2.6, tracked: false, available: true },
  { id: 'm2', operatorId: 'p-o1', serviceId: 'svc-drone', name: 'DJI Agras T40', widthM: null, tracked: false, available: true },
  { id: 'm3', operatorId: 'p-o1', serviceId: 'svc-potatura', name: 'Potatrice meccanica Pellenc', widthM: 2.2, tracked: true, available: false },
  { id: 'm4', operatorId: 'p-o2', serviceId: 'svc-raccolta', name: 'Scuotitore Monchiero', widthM: 2.4, tracked: true, available: true }
]

function makeSeed(): DemoDb {
  return {
    profiles: structuredClone(profiles),
    services: structuredClone(services),
    coefficients: structuredClone(coefficients),
    settings: { ...settings },
    parcels: structuredClone(parcels),
    quotes: structuredClone(quotes),
    bookings: structuredClone(bookings),
    events: structuredClone(events),
    proofs: structuredClone(proofs),
    surcharges: structuredClone(surcharges),
    invoices: structuredClone(invoices),
    machines: structuredClone(machines),
    notifications: [],
    reviews: [],
    declines: [],
    costs: {},
    reschedules: [],
    assisted: [],
    documents: [],
    dayOff: [],
    waitlist: [],
    audit: [],
    analytics: [],
    members: [],
    invites: [],
    ...seedDirect()
  }
}

/** Qualche cliente e lavoro «di WhatsApp» per l'operatore 1, così il gestionale non parte vuoto. */
function seedDirect(): Pick<DemoDb, 'ownClients' | 'directJobs' | 'fieldLog'> {
  const now = new Date().toISOString()
  const iso = (offset: number) => {
    const d = new Date()
    d.setDate(d.getDate() + offset)
    return d.toISOString().slice(0, 10)
  }
  const clients: OwnClient[] = [
    { id: 'oc-1', operatorId: 'p-o1', name: 'Zio Peppe Lorusso', phone: '+39 340 112 7788', comune: 'Bitetto', notes: 'Uliveto dietro la masseria, cancello verde', createdAt: now },
    { id: 'oc-2', operatorId: 'p-o1', name: 'Vito Di Bari', phone: '+39 347 556 1020', comune: 'Bitonto', notes: null, createdAt: now }
  ]
  const job = (j: Partial<DirectJob> & Pick<DirectJob, 'id' | 'serviceName' | 'date' | 'status'>): DirectJob => ({
    operatorId: 'p-o1',
    clientId: null,
    place: null,
    areaHa: null,
    price: null,
    hours: null,
    fuelEur: null,
    notes: null,
    token: `demo-${j.id}`,
    clientResponse: null,
    clientNote: null,
    respondedAt: null,
    doneAt: null,
    paidAt: null,
    createdAt: now,
    ...j
  })
  return {
    ownClients: clients,
    directJobs: [
      job({ id: 'dj-1', clientId: 'oc-1', serviceName: 'Trinciatura infestanti', place: 'Contrada Lama, Bitetto', areaHa: 3, date: iso(2), price: 420, status: 'confirmed', clientResponse: 'accepted', respondedAt: now }),
      job({ id: 'dj-2', clientId: 'oc-2', serviceName: 'Potatura meccanica', place: 'Via vecchia Palo', areaHa: 1.5, date: iso(5), price: 330, status: 'proposed' }),
      job({ id: 'dj-3', clientId: 'oc-1', serviceName: 'Aratura / fresatura', place: 'Orto di casa', areaHa: 0.4, date: iso(-6), price: 140, status: 'done', hours: 2, fuelEur: 18, doneAt: now })
    ],
    fieldLog: []
  }
}

let cache: DemoDb | null = null

function load(): DemoDb {
  if (cache) return cache
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) {
      cache = JSON.parse(raw) as DemoDb
      cache.notifications ??= []
      cache.reviews ??= []
      cache.declines ??= []
      cache.costs ??= {}
      cache.reschedules ??= []
      cache.assisted ??= []
      cache.documents ??= []
      cache.dayOff ??= []
      cache.waitlist ??= []
      cache.audit ??= []
      cache.analytics ??= []
      cache.members ??= []
      cache.invites ??= []
      if (!cache.ownClients || !cache.directJobs) Object.assign(cache, seedDirect())
      cache.fieldLog ??= []
      return cache
    }
  } catch {
    /* seed */
  }
  cache = makeSeed()
  save()
  return cache
}

function save() {
  if (!cache) return
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(cache))
  } catch {
    /* quota */
  }
}

function currentId() {
  return localStorage.getItem(SESSION_KEY)
}

function currentProfile(): Profile | null {
  const id = currentId()
  if (!id) return null
  return load().profiles.find((p) => p.id === id) ?? null
}

function requireProfile(): Profile {
  const profile = currentProfile()
  if (!profile) throw new Error('Sessione scaduta: accedi di nuovo.')
  return profile
}

function requireOperator(): Profile {
  const profile = requireProfile()
  if (profile.role !== 'contoterzista') throw new Error('Area riservata ai contoterzisti.')
  return profile
}

function requireAdmin() {
  const p = requireProfile()
  if (p.role !== 'admin') throw new Error('Azione riservata all’amministratore.')
  return p
}

function profileById(id: string | null | undefined) {
  if (!id) return null
  return load().profiles.find((p) => p.id === id) ?? null
}

function serviceById(id: string) {
  return load().services.find((s) => s.id === id) ?? null
}

function parcelById(id: string) {
  return load().parcels.find((p) => p.id === id) ?? null
}

function hydrate(booking: Booking): BookingFull {
  const db = load()
  return {
    ...booking,
    shareToken: booking.shareToken ?? booking.id,
    parcel: db.parcels.find((p) => p.id === booking.parcelId) ?? null,
    service: db.services.find((s) => s.id === booking.serviceId) ?? null,
    client: profileById(booking.clientId),
    operator: profileById(booking.operatorId),
    events: db.events
      .filter((e) => e.bookingId === booking.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    proof: db.proofs.find((p) => p.bookingId === booking.id) ?? null,
    surcharges: db.surcharges.filter((s) => s.bookingId === booking.id),
    invoice: db.invoices.find((i) => i.bookingId === booking.id) ?? null
  }
}

function visibleTo(booking: Booking, profile: Profile) {
  if (profile.role === 'admin') return true
  const db = load()
  const memberOf = (owner: string | null) =>
    owner !== null && db.members.some((m) => m.ownerId === owner && m.memberId === profile.id)
  if (profile.role === 'committente') return booking.clientId === profile.id || memberOf(booking.clientId)
  return (
    booking.operatorId === profile.id ||
    memberOf(booking.operatorId) ||
    (booking.operatorId === null && booking.status === 'open')
  )
}

function overlaps(a: Booking, b: Booking) {
  return a.windowStart <= b.windowEnd && b.windowStart <= a.windowEnd
}

function clusterCount(booking: Booking, all: BookingFull[]) {
  const db = load()
  const mine = parcelById(booking.parcelId)
  if (!mine) return 0
  return all.filter((other) => {
    if (other.id === booking.id || other.status !== 'open') return false
    if (other.serviceId !== booking.serviceId || !overlaps(booking, other)) return false
    const p = parcelById(other.parcelId)
    return p ? haversineKm(mine.centroid, p.centroid) <= 3 : false
  }).length
}

function addEvent(booking: Booking, actorId: string | null, type: string, payload: Record<string, unknown> = {}) {
  const db = load()
  db.events.push({ id: uid(), bookingId: booking.id, actorId, type, payload, createdAt: new Date().toISOString() })
}

function recalcFees(booking: Booking) {
  const db = load()
  booking.clientFee = Math.round(booking.total * db.settings.feeClientPct) / 100
  booking.operatorFee = Math.round(booking.total * db.settings.feeOperatorPct) / 100
}

function notify(db: DemoDb, profileId: string | null, booking: Booking | null, type: string, title: string, body: string) {
  if (!profileId) return
  db.notifications.push({
    id: uid(),
    profileId,
    type,
    title,
    body,
    bookingId: booking?.id ?? null,
    readAt: null,
    createdAt: new Date().toISOString()
  })
}

function bookingLabels(db: DemoDb, booking: Booking) {
  const service = db.services.find((s) => s.id === booking.serviceId)?.name ?? 'Servizio'
  const parcel = db.parcels.find((p) => p.id === booking.parcelId)?.name ?? 'particella'
  const [y, m, d] = booking.windowStart.split('-')
  return { service, parcel, when: `${d}/${m}` }
}

/**
 * Azienda per cui si opera (delega). Le azioni che impegnano soldi o dati
 * richiedono il ruolo «admin» del delegato; il ruolo «field» è solo consultazione.
 */
function companyOwner(): string | null {
  const owner = getActingAs()
  if (!owner) return null
  const me = requireProfile()
  const db = load()
  const member = db.members.find((m) => m.ownerId === owner && m.memberId === me.id)
  if (!member) throw new Error('Non operi più per questa azienda: torna a «Me stesso».')
  if (member.role !== 'admin') throw new Error('Il tuo accesso è «solo campo e foto»: chiedi al titolare di farlo.')
  return owner
}

/** Come companyOwner ma per le sole letture: vale anche per il ruolo «field». */
function readingOwner(profile: Profile): string {
  const owner = getActingAs()
  if (!owner) return profile.id
  const db = load()
  return db.members.some((m) => m.ownerId === owner && m.memberId === profile.id) ? owner : profile.id
}

function assertCapacity(db: DemoDb, booking: Booking, operatorId: string) {
  if (db.dayOff.some((d) => d.operatorId === operatorId && d.day >= booking.windowStart && d.day <= booking.windowEnd)) {
    throw new Error('Operatore non disponibile in questa data.')
  }
  const capacity = db.settings.operatorDailyCapacity
  const start = new Date(booking.windowStart)
  const end = new Date(booking.windowEnd)
  for (let day = new Date(start); day <= end; day.setDate(day.getDate() + 1)) {
    const iso = day.toISOString().slice(0, 10)
    const busy = db.bookings.filter(
      (b) =>
        b.id !== booking.id &&
        b.operatorId === operatorId &&
        ['assigned', 'in_progress', 'disputed'].includes(b.status) &&
        b.windowStart <= iso &&
        iso <= b.windowEnd
    ).length
    if (busy >= capacity) {
      throw new Error(`Capacità giornaliera dell'operatore raggiunta per il ${iso.slice(8, 10)}/${iso.slice(5, 7)}.`)
    }
  }
}

function assertNoOverlap(db: DemoDb, booking: Booking, operatorId: string) {
  const overlapping = db.bookings.filter(
    (b) =>
      b.id !== booking.id &&
      b.operatorId === operatorId &&
      ['assigned', 'in_progress', 'disputed'].includes(b.status) &&
      b.windowStart < booking.windowEnd &&
      booking.windowStart < b.windowEnd
  )
  const parcel = db.parcels.find((p) => p.id === booking.parcelId)
  const far = overlapping.some((b) => {
    const other = db.parcels.find((p) => p.id === b.parcelId)
    return !parcel || !other || haversineKm(parcel.centroid, other.centroid) > 3
  })
  if (far) throw new Error('Hai già un intervento in questa finestra: scegli un’altra data.')
}

function operatorTransfer(db: DemoDb, booking: Booking) {
  const operator = db.profiles.find((p) => p.id === booking.operatorId)
  const parcel = db.parcels.find((p) => p.id === booking.parcelId)
  if (!operator?.baseLocation || !parcel) return 0
  const km = haversineKm(operator.baseLocation, parcel.centroid)
  return Math.max(0, km - db.settings.transferFreeKm) * db.settings.transferEurPerKm
}

function acceptedAt(db: DemoDb, booking: Booking) {
  const stamp = db.events
    .filter((event) => event.bookingId === booking.id && event.type === 'accept')
    .map((event) => event.createdAt)
    .sort()[0]
  return stamp ?? booking.createdAt
}

function computeClusterOffer(db: DemoDb, booking: Booking): ClusterOffer {
  const transfer = operatorTransfer(db, booking)
  const parcel = db.parcels.find((p) => p.id === booking.parcelId)
  const mine = acceptedAt(db, booking)
  const earlier = db.bookings.filter((b) => {
    if (b.id === booking.id || b.operatorId !== booking.operatorId) return false
    if (!['assigned', 'in_progress'].includes(b.status)) return false
    if (!(b.windowStart < booking.windowEnd && booking.windowStart < b.windowEnd)) return false
    const other = db.parcels.find((p) => p.id === b.parcelId)
    if (!parcel || !other) return false
    if (haversineKm(parcel.centroid, other.centroid) > 3) return false
    const theirs = acceptedAt(db, b)
    return theirs < mine || (theirs === mine && b.id < booking.id)
  })
  const rank = earlier.length + 1
  const pct =
    rank >= 3 ? db.settings.clusterDiscountThirdPct : rank === 2 ? db.settings.clusterDiscountSecondPct : 0
  const discount =
    pct > 0 && transfer > 0
      ? Math.round(
          Math.min((booking.total - transfer) * (pct / 100), transfer, db.settings.clusterDiscountCapEur) * 100
        ) / 100
      : 0
  const applied = Boolean(booking.clusterConfirmedAt)
  return {
    eligible: discount > 0 && !applied,
    applied,
    rank,
    pct,
    discount: applied ? booking.clusterDiscountEur ?? 0 : discount,
    transfer,
    cap: db.settings.clusterDiscountCapEur,
    already: booking.clusterDiscountEur ?? 0
  }
}

function invoiceNumber() {
  const db = load()
  return `${new Date().getFullYear()}-${String(db.invoices.length + 1).padStart(5, '0')}`
}

export const demoBackend: Backend = {
  kind: 'demo',

  auth: {
    async getProfile() {
      return currentProfile()
    },
    async signIn(email, password) {
      const db = load()
      const profile = db.profiles.find((p) => p.email.toLowerCase() === email.trim().toLowerCase())
      if (!profile || password !== DEMO_PASSWORD) {
        return { error: 'Credenziali non valide. In demo usa uno degli account proposti e la password demo1234.' }
      }
      localStorage.setItem(SESSION_KEY, profile.id)
      return { error: null }
    },
    async signOut() {
      localStorage.removeItem(SESSION_KEY)
    }
  },

  parcels: {
    async list() {
      const profile = requireProfile()
      const db = load()
      const owner = readingOwner(profile)
      const mine = profile.role === 'admin' ? db.parcels : db.parcels.filter((p) => p.ownerId === owner)
      return [...mine].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    },
    async get(id) {
      const profile = requireProfile()
      const p = parcelById(id)
      if (!p) return null
      if (p.ownerId === profile.id || profile.role === 'admin' || p.ownerId === readingOwner(profile)) return p
      if (profile.role === 'contoterzista') {
        const db = load()
        const related = db.bookings.some(
          (b) =>
            b.parcelId === id &&
            (b.operatorId === profile.id || (b.operatorId === null && b.status === 'open'))
        )
        if (related) return p
      }
      return null
    },
    async save(input: NewParcelInput, id?: string) {
      const profile = requireProfile()
      if (profile.role !== 'committente' && profile.role !== 'admin') {
        throw new Error('Solo il committente può salvare particelle.')
      }
      if (input.areaHa < 0.05 || input.areaHa > 50) {
        throw new Error('La superficie deve essere compresa tra 0,05 e 50 ha.')
      }
      const db = load()
      const centroid = polygonCentroid(input.polygon)
      if (id) {
        const existing = db.parcels.find((p) => p.id === id)
        if (!existing) throw new Error('Particella non trovata.')
        const editor = profile.role === 'admin' ? existing.ownerId : (companyOwner() ?? profile.id)
        if (existing.ownerId !== editor) throw new Error('Non puoi modificare questa particella.')
        // Il proprietario non cambia mai: chi modifica per conto dell'azienda non se la intesta.
        Object.assign(existing, input, { centroid, ownerId: existing.ownerId })
        save()
        return existing
      }
      const created: Parcel = {
        ...input,
        id: uid(),
        ownerId: companyOwner() ?? profile.id,
        centroid,
        createdAt: new Date().toISOString()
      }
      db.parcels.push(created)
      save()
      return created
    },
    async remove(id) {
      const profile = requireProfile()
      const db = load()
      const p = db.parcels.find((x) => x.id === id)
      if (!p) return
      if (p.ownerId !== profile.id && profile.role !== 'admin') throw new Error('Non puoi eliminare questa particella.')
      if (db.bookings.some((b) => b.parcelId === id && !['completed', 'cancelled'].includes(b.status))) {
        throw new Error('La particella ha interventi attivi: annullali prima di eliminarla.')
      }
      db.parcels = db.parcels.filter((x) => x.id !== id)
      save()
    }
  },

  catalog: {
    async services() {
      return load().services.filter((s) => s.active)
    },
    async coefficients() {
      return load().coefficients
    },
    async settings() {
      return { ...load().settings }
    }
  },

  quotes: {
    async create(parcelId, serviceId) {
      const profile = requireProfile()
      const owner = companyOwner()
      const requester = owner ?? profile.id
      if (!owner && profile.role !== 'committente') throw new Error('Solo il committente può richiedere un preventivo.')
      const db = load()
      const p = db.parcels.find((x) => x.id === parcelId && x.ownerId === requester)
      if (!p) throw new Error('Particella non trovata o non tua.')
      const service = db.services.find((s) => s.id === serviceId && s.active)
      if (!service) throw new Error('Servizio non disponibile.')
      const distance = nearestOperatorDistanceKm(p.centroid, db.profiles)
      const computed = computeQuote({
        parcel: p,
        service,
        coefficients: db.coefficients,
        settings: db.settings,
        distanceKm: distance
      })
      const now = new Date()
      const validUntil = new Date(now)
      validUntil.setDate(validUntil.getDate() + db.settings.quoteValidityDays)
      const quote: Quote = {
        id: uid(),
        requesterId: requester,
        parcelId,
        serviceId,
        areaHa: p.areaHa,
        breakdown: computed.breakdown,
        total: computed.total,
        clientFee: computed.clientFee,
        operatorFee: computed.operatorFee,
        validUntil: validUntil.toISOString(),
        createdAt: now.toISOString()
      }
      db.quotes.push(quote)
      save()
      return quote
    },
    async get(id) {
      const profile = requireProfile()
      const db = load()
      const quote = db.quotes.find((x) => x.id === id)
      if (!quote) return null
      if (quote.requesterId === profile.id || profile.role === 'admin') return quote
      return null
    }
  },

  bookings: {
    async create(quoteId, start, end) {
      const profile = requireProfile()
      const db = load()
      const requester = companyOwner() ?? profile.id
      const quote = db.quotes.find((x) => x.id === quoteId && x.requesterId === requester)
      if (!quote) throw new Error('Preventivo non trovato.')
      if (new Date(quote.validUntil) < new Date()) throw new Error('Preventivo scaduto: richiedine uno nuovo.')
      if (!start || !end) throw new Error('Indica la finestra temporale.')
      if (end < start) throw new Error('La fine non può precedere l’inizio.')
      if (start < day(0)) throw new Error('La finestra non può iniziare nel passato.')
      const created: Booking = {
        id: uid(),
        quoteId: quote.id,
        parcelId: quote.parcelId,
        serviceId: quote.serviceId,
        clientId: requester,
        operatorId: null,
        windowStart: start,
        windowEnd: end,
        status: 'draft',
        payment: 'unpaid',
        total: quote.total,
        clientFee: quote.clientFee,
        operatorFee: quote.operatorFee,
        clusterHint: null,
        approvedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
      db.bookings.push(created)
      addEvent(created, profile.id, 'created', { window_start: start, window_end: end })
      save()
      return created
    },
    async get(id) {
      const profile = requireProfile()
      const booking = load().bookings.find((b) => b.id === id)
      if (!booking || !visibleTo(booking, profile)) return null
      return hydrate(booking)
    },
    async forClient() {
      const profile = requireProfile()
      const db = load()
      return db.bookings
        .filter((b) => b.clientId === readingOwner(profile))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(hydrate)
    },
    async forOperator() {
      const profile = requireProfile()
      if (profile.role !== 'contoterzista') throw new Error('Area riservata ai contoterzisti.')
      const db = load()
      return db.bookings
        .filter((b) => b.operatorId === profile.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(hydrate)
    },
    async openForOperator() {
      const profile = requireProfile()
      if (profile.role !== 'contoterzista') throw new Error('Area riservata ai contoterzisti.')
      const db = load()
      const open = db.bookings.filter(
        (b) =>
          b.status === 'open' &&
          b.operatorId === null &&
          !db.declines.some((d) => d.bookingId === b.id && d.operatorId === profile.id)
      )
      const all = open.map(hydrate)
      return open
        .map((b): OperatorListing => {
          const full = hydrate(b)
          const zone = full.parcel ? zoneFor(full.parcel) : null
          const maskedParcel: Parcel | null = full.parcel
            ? {
                ...full.parcel,
                name: `Zona ${full.parcel.comune}`,
                foglio: '',
                particella: '',
                polygon: [],
                centroid: zone!.center
              }
            : null
          const distance = profile.baseLocation && zone ? haversineKm(profile.baseLocation, zone.center) : 0
          return {
            ...full,
            parcel: maskedParcel,
            distanceKm: Math.round(distance * 10) / 10,
            clusterCount: clusterCount(b, all),
            zoneRadiusM: zone?.radiusM ?? null
          }
        })
        .sort((a, b) => a.distanceKm - b.distanceKm)
    },
    async all() {
      requireAdmin()
      return load().bookings
        .slice()
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(hydrate)
    },
    async action(id, action: BookingActionName, payload: Record<string, unknown> = {}) {
      const profile = requireProfile()
      const db = load()
      // «Per conto di» vale solo per le azioni del committente: accettare o lavorare resta personale.
      const actor = ['pay', 'cancel', 'dispute'].includes(action) ? (companyOwner() ?? profile.id) : profile.id
      const booking = db.bookings.find((b) => b.id === id)
      if (!booking) throw new Error('Prenotazione inesistente.')
      if (!visibleTo(booking, profile) && profile.role !== 'admin') throw new Error('Azione non consentita.')

      switch (action) {
        case 'pay': {
          if (booking.clientId !== actor || booking.status !== 'draft') throw new Error('Azione non consentita.')
          booking.status = 'open'
          booking.payment = 'escrow_held'
          break
        }
        case 'cancel': {
          if (!(booking.clientId === actor || profile.role === 'admin')) throw new Error('Azione non consentita.')
          if (!['draft', 'open', 'assigned'].includes(booking.status)) throw new Error('Non puoi annullare in questo stato.')
          booking.status = 'cancelled'
          if (booking.payment === 'escrow_held') booking.payment = 'refunded'
          const names = bookingLabels(db, booking)
          notify(db, booking.operatorId, booking, 'cancelled', 'Prenotazione annullata',
            `La prenotazione del ${names.when} è stata annullata.`)
          break
        }
        case 'accept': {
          if (profile.role !== 'contoterzista') throw new Error('Solo un contoterzista può accettare.')
          if (booking.status !== 'open' || booking.operatorId) throw new Error('Richiesta non più disponibile.')
          assertNoOverlap(db, booking, profile.id)
          assertCapacity(db, booking, profile.id)
          booking.status = 'assigned'
          booking.operatorId = profile.id
          const names = bookingLabels(db, booking)
          notify(db, booking.clientId, booking, 'accepted', 'Richiesta accettata',
            `${names.service} · ${names.parcel} · ${names.when}. Il lavoro è stato preso in carico.`)
          break
        }
        case 'assign': {
          requireAdmin()
          if (booking.status !== 'open') throw new Error('Puoi assegnare solo richieste aperte.')
          const operatorId = String(payload.operatorId ?? '')
          const operator = db.profiles.find((p) => p.id === operatorId && p.role === 'contoterzista')
          if (!operator) throw new Error('Operatore non valido.')
          assertNoOverlap(db, booking, operator.id)
          assertCapacity(db, booking, operator.id)
          booking.status = 'assigned'
          booking.operatorId = operator.id
          const names = bookingLabels(db, booking)
          notify(db, operator.id, booking, 'assigned', 'Nuovo intervento assegnato',
            `${names.service} · ${names.parcel} · ${names.when}.`)
          break
        }
        case 'start': {
          if (booking.operatorId !== profile.id || booking.status !== 'assigned') throw new Error('Azione non consentita.')
          if (db.surcharges.some((s) => s.bookingId === booking.id && s.status === 'pending')) {
            throw new Error('Integrazione tariffaria in attesa di risposta del committente.')
          }
          booking.status = 'in_progress'
          notify(db, booking.clientId, booking, 'started', 'Lavoro iniziato',
            `Il lavoro su ${bookingLabels(db, booking).parcel} è iniziato.`)
          if (!db.proofs.some((p) => p.bookingId === booking.id)) {
            db.proofs.push({
              id: uid(),
              bookingId: booking.id,
              areaDoneHa: null,
              startedAt: new Date().toISOString(),
              endedAt: null,
              photoPaths: [],
              notes: ''
            })
          } else {
            const proof = db.proofs.find((p) => p.bookingId === booking.id) as WorkProof
            proof.startedAt = new Date().toISOString()
            proof.endedAt = null
          }
          break
        }
        case 'complete': {
          if (booking.operatorId !== profile.id || booking.status !== 'in_progress') throw new Error('Azione non consentita.')
          const proof =
            db.proofs.find((p) => p.bookingId === booking.id) ??
            ({ id: uid(), bookingId: booking.id, areaDoneHa: null, startedAt: null, endedAt: null, photoPaths: [], notes: '' } as WorkProof)
          if (!db.proofs.some((p) => p.bookingId === booking.id)) db.proofs.push(proof)
          proof.endedAt = new Date().toISOString()
          if (payload.areaDoneHa != null) proof.areaDoneHa = Number(payload.areaDoneHa)
          if (payload.notes != null) proof.notes = String(payload.notes)
          if (Array.isArray(payload.photoPaths)) proof.photoPaths = payload.photoPaths as string[]
          booking.status = 'completed'
          const names = bookingLabels(db, booking)
          notify(db, booking.clientId, booking, 'completed', 'Lavoro completato',
            `Controlla foto ed ettari e approva il lavoro del ${names.when}.`)
          // L'escrow resta bloccato finché il committente non approva
          if (!db.invoices.some((i) => i.bookingId === booking.id)) {
            const number = invoiceNumber()
            db.invoices.push({
              id: uid(),
              bookingId: booking.id,
              number,
              issuedBy: booking.operatorId as string,
              issuedTo: booking.clientId,
              netAmount: Math.round((booking.total - booking.operatorFee) * 100) / 100,
              platformFee: booking.operatorFee + booking.clientFee,
              issuedAt: new Date().toISOString()
            })
            notify(db, booking.clientId, booking, 'invoice', 'Fattura emessa', `Fattura ${number} disponibile.`)
          }
          break
        }
        case 'dispute': {
          if (booking.clientId !== actor) throw new Error('Azione non consentita.')
          if (!['in_progress', 'completed'].includes(booking.status)) throw new Error('Non puoi contestare in questo stato.')
          booking.status = 'disputed'
          notify(db, booking.operatorId, booking, 'disputed', 'Contestazione aperta',
            `C’è una contestazione su ${bookingLabels(db, booking).parcel}: controlla la timeline.`)
          for (const admin of db.profiles.filter((p) => p.role === 'admin')) {
            notify(db, admin.id, booking, 'disputed', 'Contestazione da gestire', 'Una contestazione attende una decisione.')
          }
          break
        }
        case 'resolve': {
          requireAdmin()
          if (booking.status !== 'disputed') throw new Error('La prenotazione non è in discussione.')
          const outcome = String(payload.outcome ?? 'completed')
          if (!['completed', 'cancelled'].includes(outcome)) throw new Error('Esito non valido.')
          booking.status = outcome as BookingStatus
          booking.payment = outcome === 'cancelled' ? 'refunded' : 'released'
          if (outcome === 'completed') booking.approvedAt = new Date().toISOString()
          const names = bookingLabels(db, booking)
          notify(db, booking.clientId, booking, 'resolved', 'Contestazione risolta',
            `La contestazione su ${names.parcel} è stata chiusa.`)
          notify(db, booking.operatorId, booking, 'resolved', 'Contestazione risolta',
            `La contestazione su ${names.parcel} è stata chiusa.`)
          break
        }
        default:
          throw new Error(`Azione sconosciuta: ${action}`)
      }

      booking.updatedAt = new Date().toISOString()
      addEvent(booking, profile.id, action, payload)
      save()
    },
    async approve(id) {
      const profile = requireProfile()
      const db = load()
      const booking = db.bookings.find((b) => b.id === id)
      if (!booking || booking.clientId !== (companyOwner() ?? profile.id)) throw new Error('Azione non consentita.')
      if (booking.status !== 'completed') throw new Error('Puoi approvare solo un intervento completato.')
      booking.approvedAt = new Date().toISOString()
      booking.payment = 'released'
      addEvent(booking, profile.id, 'approved')
      notify(db, booking.operatorId, booking, 'approved', 'Importo approvato', 'Il committente ha approvato: l’importo sarà rilasciato.')
      save()
    },
    async clusterOffer(id) {
      const profile = requireProfile()
      const db = load()
      const booking = db.bookings.find((b) => b.id === id)
      if (!booking || booking.operatorId !== profile.id) throw new Error('Sconto riservato all’operatore assegnato.')
      return computeClusterOffer(db, booking)
    },
    async confirmCluster(id) {
      const profile = requireProfile()
      const db = load()
      const booking = db.bookings.find((b) => b.id === id)
      if (!booking || booking.operatorId !== profile.id) throw new Error('Sconto riservato all’operatore assegnato.')
      const offer = computeClusterOffer(db, booking)
      if (booking.clusterConfirmedAt) {
        return { ...offer, applied: true, discount: booking.clusterDiscountEur ?? 0 }
      }
      if (!offer.eligible || offer.discount <= 0) throw new Error('Nessun risparmio di trasferta da confermare.')
      const total = Math.round((booking.total - offer.discount) * 100) / 100
      booking.total = total
      booking.clientFee = Math.round(total * db.settings.feeClientPct) / 100
      booking.operatorFee = Math.round(total * db.settings.feeOperatorPct) / 100
      booking.clusterDiscountEur = offer.discount
      booking.clusterDiscountPct = offer.pct
      booking.clusterConfirmedAt = new Date().toISOString()
      addEvent(booking, profile.id, 'cluster_discount', { pct: offer.pct, discount: offer.discount })
      notify(db, booking.clientId, booking, 'discount', 'Sconto raggruppamento applicato',
        `Risparmio di trasferta condiviso: ${offer.discount.toFixed(2)} € in meno sul lavoro.`)
      save()
      return { ...offer, applied: true, discount: offer.discount, total }
    },
    async decline(id, reason: BookingDeclineReason, note?: string) {
      const profile = requireProfile()
      if (profile.role !== 'contoterzista') throw new Error('Solo un contoterzista può rifiutare.')
      const db = load()
      const booking = db.bookings.find((b) => b.id === id)
      if (!booking || booking.status !== 'open' || booking.operatorId) throw new Error('La richiesta non è più aperta.')
      if (!db.declines.some((d) => d.bookingId === id && d.operatorId === profile.id)) {
        db.declines.push({ bookingId: id, operatorId: profile.id, reason, note: note ?? null, createdAt: new Date().toISOString() })
      }
      addEvent(booking, profile.id, 'decline', { reason })
      save()
    },
    async logEvent(id, type, payload = {}) {
      const profile = requireProfile()
      const booking = load().bookings.find((b) => b.id === id)
      if (!booking || !visibleTo(booking, profile)) throw new Error('Prenotazione non accessibile.')
      addEvent(booking, profile.id, type, payload)
      save()
    },
    async requestSurcharge(id, amount, reason, photoPaths) {
      const profile = requireProfile()
      const db = load()
      const booking = db.bookings.find((b) => b.id === id)
      if (!booking || booking.operatorId !== profile.id) throw new Error('Azione non consentita.')
      if (booking.status !== 'assigned') throw new Error('Puoi segnalare una difformità dopo l’assegnazione.')
      if (!(amount > 0)) throw new Error('Indica un importo maggiore di zero.')
      if (reason.trim().length < 10) throw new Error('Descrivi la difformità (almeno 10 caratteri).')
      db.surcharges.push({
        id: uid(),
        bookingId: id,
        amount: Math.round(amount * 100) / 100,
        reason: reason.trim(),
        photoPaths,
        status: 'pending',
        createdAt: new Date().toISOString()
      })
      addEvent(booking, profile.id, 'surcharge_requested', { amount, reason })
      notify(db, booking.clientId, booking, 'surcharge', 'Integrazione da confermare',
        `L’operatore ha chiesto ${amount.toFixed(2)} € in più per ${bookingLabels(db, booking).parcel}.`)
      save()
    },
    async decideSurcharge(surchargeId, accept) {
      const profile = requireProfile()
      const db = load()
      const surcharge = db.surcharges.find((s) => s.id === surchargeId)
      if (!surcharge) throw new Error('Richiesta non trovata.')
      const booking = db.bookings.find((b) => b.id === surcharge.bookingId)
      if (!booking || booking.clientId !== (companyOwner() ?? profile.id)) throw new Error('Azione non consentita.')
      if (surcharge.status !== 'pending') throw new Error('Richiesta già decisa.')
      surcharge.status = accept ? 'accepted' : 'rejected'
      if (accept) {
        booking.total = Math.round((booking.total + surcharge.amount) * 100) / 100
        recalcFees(booking)
        booking.updatedAt = new Date().toISOString()
      }
      addEvent(booking, profile.id, accept ? 'surcharge_accepted' : 'surcharge_rejected', {
        amount: surcharge.amount,
        reason: surcharge.reason
      })
      notify(db, booking.operatorId, booking,
        accept ? 'surcharge_accepted' : 'surcharge_rejected',
        accept ? 'Integrazione accettata' : 'Integrazione rifiutata',
        `Il committente ha ${accept ? 'accettato' : 'rifiutato'} l’integrazione di ${surcharge.amount.toFixed(2)} €.`)
      save()
    },
    async pendingReschedule(id) {
      const profile = requireProfile()
      const db = load()
      const booking = db.bookings.find((b) => b.id === id)
      if (!booking || !visibleTo(booking, profile)) return null
      const proposal = db.reschedules.find((r) => r.bookingId === id && r.status === 'pending')
      return proposal ?? null
    },
    async proposeReschedule(id, start, end) {
      const profile = requireProfile()
      const db = load()
      const booking = db.bookings.find((b) => b.id === id)
      if (!booking || !((companyOwner() ?? profile.id) === booking.clientId || booking.operatorId === profile.id)) {
        throw new Error('Azione non consentita.')
      }
      if (!['draft', 'open', 'assigned'].includes(booking.status)) {
        throw new Error('Non puoi spostare un lavoro già avviato.')
      }
      if (end < start) throw new Error('Finestra non valida.')
      if (start < day(0)) throw new Error('La finestra non può iniziare nel passato.')
      if (db.reschedules.some((r) => r.bookingId === id && r.status === 'pending')) {
        throw new Error('C’è già una proposta in attesa di risposta.')
      }
      const proposal: RescheduleProposal = {
        id: uid(),
        bookingId: id,
        proposedBy: profile.id,
        newStart: start,
        newEnd: end,
        status: 'pending',
        createdAt: new Date().toISOString()
      }
      db.reschedules.push(proposal)
      addEvent(booking, profile.id, 'reschedule_proposed', { new_start: start, new_end: end })
      const other = profile.id === booking.clientId ? booking.operatorId : booking.clientId
      notify(db, other, booking, 'reschedule', 'Proposta di nuova data',
        `Proposta di spostare il lavoro al ${start.split('-').reverse().slice(0, 2).join('/')} – ${end.split('-').reverse().slice(0, 2).join('/')}.`)
      save()
    },
    async respondReschedule(proposalId, accept) {
      const profile = requireProfile()
      const db = load()
      const proposal = db.reschedules.find((r) => r.id === proposalId && r.status === 'pending')
      if (!proposal) throw new Error('Proposta non più valida.')
      const booking = db.bookings.find((b) => b.id === proposal.bookingId)
      if (!booking) throw new Error('Prenotazione inesistente.')
      if (
        !((companyOwner() ?? profile.id) === booking.clientId || booking.operatorId === profile.id) ||
        proposal.proposedBy === profile.id
      ) {
        throw new Error('Azione non consentita.')
      }
      if (accept) {
        if (proposal.newStart < day(0)) throw new Error('La data proposta è passata.')
        if (booking.operatorId) {
          assertNoOverlap(db, { ...booking, windowStart: proposal.newStart, windowEnd: proposal.newEnd }, booking.operatorId)
        }
        booking.windowStart = proposal.newStart
        booking.windowEnd = proposal.newEnd
        proposal.status = 'accepted'
        addEvent(booking, profile.id, 'reschedule_accepted', { new_start: proposal.newStart, new_end: proposal.newEnd })
        notify(db, proposal.proposedBy, booking, 'reschedule', 'Nuova data accettata', 'Il lavoro è stato spostato.')
      } else {
        proposal.status = 'rejected'
        addEvent(booking, profile.id, 'reschedule_rejected', {})
        notify(db, proposal.proposedBy, booking, 'reschedule', 'Proposta rifiutata', 'Resta la data originale.')
      }
      save()
    },
    async repeat(id) {
      const profile = requireProfile()
      const db = load()
      const source = db.bookings.find((b) => b.id === id)
      if (!source || source.clientId !== (companyOwner() ?? profile.id)) throw new Error('Azione non consentita.')
      if (!['completed', 'disputed', 'cancelled'].includes(source.status)) {
        throw new Error('Puoi ripetere solo un lavoro concluso.')
      }
      const parcel = db.parcels.find((p) => p.id === source.parcelId)
      const service = db.services.find((s) => s.id === source.serviceId && s.active)
      if (!parcel || !service) throw new Error('Servizio o particella non disponibili.')
      const distance = nearestOperatorDistanceKm(parcel.centroid, db.profiles)
      const computed = computeQuote({ parcel, service, coefficients: db.coefficients, settings: db.settings, distanceKm: distance })
      const now = new Date()
      const validUntil = new Date(now)
      validUntil.setDate(validUntil.getDate() + db.settings.quoteValidityDays)
      const quote: Quote = {
        id: uid(), requesterId: profile.id, parcelId: parcel.id, serviceId: service.id, areaHa: parcel.areaHa,
        breakdown: computed.breakdown, total: computed.total, clientFee: computed.clientFee, operatorFee: computed.operatorFee,
        validUntil: validUntil.toISOString(), createdAt: now.toISOString()
      }
      db.quotes.push(quote)
      const days = Math.max(1, Math.round((new Date(source.windowEnd).getTime() - new Date(source.windowStart).getTime()) / 86400000))
      const start = day(7)
      const end = day(7 + days)
      const created: Booking = {
        id: uid(), quoteId: quote.id, parcelId: quote.parcelId, serviceId: quote.serviceId, clientId: profile.id,
        operatorId: null, windowStart: start, windowEnd: end, status: 'draft', payment: 'unpaid',
        total: quote.total, clientFee: quote.clientFee, operatorFee: quote.operatorFee, clusterHint: null,
        approvedAt: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
      }
      db.bookings.push(created)
      addEvent(created, profile.id, 'created', { window_start: start, window_end: end })
      save()
      return created.id
    },
    async arrivedHere(id, lat, lng) {
      const profile = requireProfile()
      const db = load()
      const booking = db.bookings.find((b) => b.id === id)
      if (!booking || booking.operatorId !== profile.id) throw new Error('Solo l’operatore assegnato può segnare l’arrivo.')
      if (!['assigned', 'in_progress'].includes(booking.status)) throw new Error('Prenotazione non in corso.')
      const parcel = db.parcels.find((p) => p.id === booking.parcelId)
      const distanceM = parcel ? Math.round(haversineKm({ lat, lng }, parcel.centroid) * 1000) : 0
      const already = db.events.some((e) => e.bookingId === id && e.type === 'arrived')
      if (!already) {
        addEvent(booking, profile.id, 'arrived', { lat, lng, distance_m: distanceM })
        save()
      }
      return { distanceM }
    },
    async saveVoiceNote(id, voiceNote) {
      const profile = requireProfile()
      const db = load()
      const booking = db.bookings.find((b) => b.id === id)
      if (!booking || booking.operatorId !== profile.id) throw new Error('Azione non consentita.')
      const proof = db.proofs.find((p) => p.bookingId === id)
      if (!proof) throw new Error('Prova di lavoro non trovata.')
      proof.voiceNote = voiceNote
      save()
    },
    async acceptTerms(id) {
      const profile = requireProfile()
      const db = load()
      const booking = db.bookings.find((b) => b.id === id)
      if (!booking || booking.clientId !== (companyOwner() ?? profile.id)) throw new Error('Azione non consentita.')
      booking.termsAcceptedAt = new Date().toISOString()
      save()
    }
  },

  invoices: {
    async forMe() {
      const profile = requireProfile()
      const db = load()
      return db.invoices
        .filter((i) => profile.role === 'admin' || i.issuedBy === profile.id || i.issuedTo === profile.id)
        .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))
    }
  },

  notifications: {
    async list() {
      const profile = requireProfile()
      return load().notifications
        .filter((n) => profile.role === 'admin' || n.profileId === profile.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 50)
    },
    async unreadCount() {
      const profile = requireProfile()
      return load().notifications.filter(
        (n) => !n.readAt && (profile.role === 'admin' || n.profileId === profile.id)
      ).length
    },
    async markRead(id) {
      const db = load()
      const notification = db.notifications.find((n) => n.id === id)
      if (notification && !notification.readAt) {
        notification.readAt = new Date().toISOString()
        save()
      }
    },
    async markAllRead() {
      const profile = requireProfile()
      const db = load()
      const now = new Date().toISOString()
      for (const notification of db.notifications) {
        if (!notification.readAt && (profile.role === 'admin' || notification.profileId === profile.id)) {
          notification.readAt = now
        }
      }
      save()
    }
  },

  reviews: {
    async forBooking(bookingId) {
      const profile = requireProfile()
      const review = load().reviews.find((r) => r.bookingId === bookingId)
      if (!review) return null
      if (profile.role !== 'admin' && review.clientId !== profile.id && review.operatorId !== profile.id) {
        throw new Error('Recensione non accessibile.')
      }
      return review
    },
    async forOperator(operatorId) {
      requireProfile()
      return load().reviews
        .filter((r) => r.operatorId === operatorId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    },
    async create(bookingId, rating, comment) {
      const profile = requireProfile()
      const db = load()
      const booking = db.bookings.find((b) => b.id === bookingId)
      if (!booking || booking.clientId !== profile.id) throw new Error('Azione non consentita.')
      if (booking.status !== 'completed' || !booking.operatorId) throw new Error('Puoi recensire solo un lavoro completato.')
      if (db.reviews.some((r) => r.bookingId === bookingId)) throw new Error('Hai già recensito questo lavoro.')
      if (rating < 1 || rating > 5) throw new Error('Scegli da 1 a 5 stelle.')
      db.reviews.push({
        id: uid(),
        bookingId,
        clientId: profile.id,
        operatorId: booking.operatorId,
        rating,
        comment: comment.trim() || null,
        createdAt: new Date().toISOString()
      })
      save()
    }
  },

  machines: {
    async list() {
      const profile = requireProfile()
      return load().machines.filter((m) => m.operatorId === profile.id)
    },
    async save(input, id) {
      const profile = requireProfile()
      if (profile.role !== 'contoterzista') throw new Error('Area riservata ai contoterzisti.')
      const db = load()
      if (id) {
        const machine = db.machines.find((m) => m.id === id && m.operatorId === profile.id)
        if (!machine) throw new Error('Mezzo non trovato.')
        Object.assign(machine, input)
      } else {
        db.machines.push({ ...input, id: uid(), operatorId: profile.id })
      }
      save()
    },
    async toggle(id, available) {
      const profile = requireProfile()
      const machine = load().machines.find((m) => m.id === id && m.operatorId === profile.id)
      if (!machine) throw new Error('Mezzo non trovato.')
      machine.available = available
      save()
    },
    async remove(id) {
      const profile = requireProfile()
      const db = load()
      db.machines = db.machines.filter((m) => !(m.id === id && m.operatorId === profile.id))
      save()
    }
  },

  assisted: {
    async request(input) {
      const db = load()
      if (input.name.trim().length < 2) throw new Error('Scrivi il tuo nome.')
      if (input.phone.replace(/\D/g, '').length < 8) throw new Error('Numero di telefono non valido.')
      db.assisted.push({
        id: uid(),
        name: input.name.trim(),
        phone: input.phone.trim(),
        comune: input.comune.trim(),
        service: input.service.trim(),
        note: input.note?.trim() || null,
        status: 'new',
        createdAt: new Date().toISOString()
      })
      save()
    },
    async list() {
      requireAdmin()
      return load().assisted.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    },
    async markContacted(id) {
      requireAdmin()
      const db = load()
      const row = db.assisted.find((r) => r.id === id)
      if (row && row.status === 'new') row.status = 'contacted'
      save()
    },
    async convert(input) {
      const admin = requireProfile()
      if (admin.role !== 'admin') throw new Error('Azione non consentita.')
      const db = load()
      const parcel = db.parcels.find((p) => p.id === input.parcelId && p.ownerId === input.clientId)
      if (!parcel) throw new Error('La particella non appartiene al committente scelto.')
      const service = db.services.find((s) => s.id === input.serviceId && s.active)
      if (!service) throw new Error('Servizio non disponibile.')
      const distance = nearestOperatorDistanceKm(parcel.centroid, db.profiles)
      const computed = computeQuote({ parcel, service, coefficients: db.coefficients, settings: db.settings, distanceKm: distance })
      const now = new Date()
      const validUntil = new Date(now)
      validUntil.setDate(validUntil.getDate() + db.settings.quoteValidityDays)
      const quote: Quote = {
        id: uid(), requesterId: input.clientId, parcelId: parcel.id, serviceId: service.id, areaHa: parcel.areaHa,
        breakdown: computed.breakdown, total: computed.total, clientFee: computed.clientFee, operatorFee: computed.operatorFee,
        validUntil: validUntil.toISOString(), createdAt: now.toISOString()
      }
      db.quotes.push(quote)
      const booking: Booking = {
        id: uid(), quoteId: quote.id, parcelId: quote.parcelId, serviceId: quote.serviceId, clientId: input.clientId,
        operatorId: null, windowStart: input.start, windowEnd: input.end, status: 'open', payment: 'escrow_held',
        total: quote.total, clientFee: quote.clientFee, operatorFee: quote.operatorFee, clusterHint: null,
        approvedAt: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
      }
      db.bookings.push(booking)
      addEvent(booking, input.clientId, 'created', { window_start: input.start, window_end: input.end })
      addEvent(booking, input.clientId, 'pay', { simulated: true })
      const row = db.assisted.find((r) => r.id === input.assistedId)
      if (row) {
        row.status = 'done'
        row.createdBookingId = booking.id
      }
      save()
      return booking.id
    }
  },

  async sharedBooking(token) {
    const db = load()
    const booking = db.bookings.find((b) => (b.shareToken ?? b.id) === token)
    if (!booking) return null
    const service = db.services.find((s) => s.id === booking.serviceId)
    const parcel = db.parcels.find((p) => p.id === booking.parcelId)
    const operator = db.profiles.find((p) => p.id === booking.operatorId)
    const client = db.profiles.find((p) => p.id === booking.clientId)
    return {
      id: booking.id,
      status: booking.status,
      payment: booking.payment,
      windowStart: booking.windowStart,
      windowEnd: booking.windowEnd,
      total: booking.total,
      service: service?.name ?? null,
      comune: parcel?.comune ?? null,
      areaHa: parcel?.areaHa ?? null,
      crop: parcel?.crop ?? null,
      operatorName: operator ? operator.companyName ?? operator.fullName : null,
      operatorPhone: operator?.phone ?? null,
      clientFirstName: client?.fullName?.split(' ')[0] ?? null,
      events: db.events
        .filter((e) => e.bookingId === booking.id)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((e) => ({ type: e.type, createdAt: e.createdAt }))
    } as SharedBooking
  },

  profile: {
    async update(patch) {
      const profile = requireProfile()
      const target = load().profiles.find((p) => p.id === profile.id)
      if (!target) throw new Error('Profilo non trovato.')
      Object.assign(target, patch)
      save()
    },
    async operators() {
      requireAdmin()
      return load().profiles.filter((p) => p.role === 'contoterzista')
    },
    async users() {
      requireAdmin()
      return load().profiles
    }
  },

  admin: {
    async kpis(): Promise<AdminKpis> {
      requireAdmin()
      const db = load()
      const byStatus = {
        draft: 0,
        open: 0,
        assigned: 0,
        in_progress: 0,
        completed: 0,
        cancelled: 0,
        disputed: 0
      } as Record<BookingStatus, number>
      let gmv = 0
      let fees = 0
      let openWithoutOperator = 0
      const assignmentHours: number[] = []
      for (const b of db.bookings) {
        byStatus[b.status] += 1
        if (b.payment === 'escrow_held' || b.payment === 'released') {
          gmv += b.total
          fees += b.clientFee + b.operatorFee
        }
        if (b.status === 'open' && !b.operatorId) openWithoutOperator += 1
        const assign = db.events.find(
          (e) => e.bookingId === b.id && (e.type === 'accept' || e.type === 'assign')
        )
        if (assign) {
          assignmentHours.push((new Date(assign.createdAt).getTime() - new Date(b.createdAt).getTime()) / 3_600_000)
        }
      }
      return {
        total: db.bookings.length,
        byStatus,
        gmv: Math.round(gmv * 100) / 100,
        fees: Math.round(fees * 100) / 100,
        openWithoutOperator,
        avgAssignmentHours: assignmentHours.length
          ? Math.round((assignmentHours.reduce((a, b) => a + b, 0) / assignmentHours.length) * 10) / 10
          : null,
        operators: db.profiles.filter((p) => p.role === 'contoterzista').length,
        clients: db.profiles.filter((p) => p.role === 'committente').length
      }
    },
    async updateService(id, patch) {
      requireAdmin()
      const service = load().services.find((s) => s.id === id)
      if (!service) throw new Error('Servizio non trovato.')
      Object.assign(service, patch)
      save()
    },
    async updateCoefficient(factor: CoeffFactor, value: string, k: number) {
      requireAdmin()
      const coefficient = load().coefficients.find((c) => c.factor === factor && c.value === value)
      if (!coefficient) throw new Error('Coefficiente non trovato.')
      coefficient.k = k
      save()
    },
    async updateSettings(patch: Settings) {
      requireAdmin()
      Object.assign(load().settings, patch)
      save()
    },
    async bookingCosts(bookingId) {
      requireAdmin()
      return load().costs[bookingId] ?? null
    },
    async saveBookingCosts(bookingId, patch) {
      requireAdmin()
      const db = load()
      db.costs[bookingId] = {
        bookingId,
        pspFee: patch.pspFee,
        sdiFee: patch.sdiFee,
        supportFee: patch.supportFee,
        otherFee: patch.otherFee,
        notes: patch.notes,
        updatedAt: new Date().toISOString()
      }
      save()
    },
    async costsSummary() {
      requireAdmin()
      const rows = Object.values(load().costs)
      const total = rows.reduce((sum, c) => sum + c.pspFee + c.sdiFee + c.supportFee + c.otherFee, 0)
      return { total: Math.round(total * 100) / 100, jobs: rows.length }
    },
    async noMachineRequests() {
      requireAdmin()
      const db = load()
      return new Set(
        db.declines
          .filter((d) => d.reason === 'no_machine')
          .filter((d) => db.bookings.find((b) => b.id === d.bookingId)?.status === 'open')
          .map((d) => d.bookingId)
      ).size
    },
    async metrics() {
      requireAdmin()
      const counts: Record<string, number> = {}
      for (const event of load().analytics) counts[event.type] = (counts[event.type] ?? 0) + 1
      return counts
    },
    async auditList() {
      requireAdmin()
      return load().audit.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 100)
    },
    async log(action, entity, entityId, payload) {
      const profile = requireProfile()
      const db = load()
      db.audit.push({
        id: db.audit.length + 1,
        actorId: profile.id,
        action,
        entity,
        entityId: entityId ?? null,
        payload: payload ?? null,
        createdAt: new Date().toISOString()
      })
      save()
    }
  },

  photos: {
    async sign(path) {
      return path
    },
    async upload(file) {
      const { fileToDataUrl } = await import('./photos')
      return fileToDataUrl(file)
    }
  },

  company: {
    async people() {
      const profile = requireProfile()
      const db = load()
      return {
        owner: {
          id: profile.id,
          name: profile.companyName ?? profile.fullName,
          role: profile.role
        },
        companies: db.members
          .filter((m) => m.memberId === profile.id)
          .map((m) => {
            const owner = db.profiles.find((p) => p.id === m.ownerId)
            return { ownerId: m.ownerId, ownerName: owner?.companyName ?? owner?.fullName ?? '', role: m.role }
          }),
        members: db.members
          .filter((m) => m.ownerId === profile.id)
          .map((m) => {
            const member = db.profiles.find((p) => p.id === m.memberId)
            return { id: m.memberId, name: member?.companyName ?? member?.fullName ?? '', role: m.role }
          })
      } as CompanyInfo
    },
    async invite(role) {
      const profile = requireProfile()
      const db = load()
      const code = Math.random().toString(36).slice(2, 8).toUpperCase()
      db.invites.push({ code, ownerId: profile.id, role, createdAt: new Date().toISOString(), usedAt: null, usedBy: null })
      save()
      return code
    },
    async accept(code) {
      const profile = requireProfile()
      const db = load()
      const invite = db.invites.find((i) => i.code === code.trim().toUpperCase())
      if (!invite) throw new Error('Codice invito non valido.')
      if (invite.usedAt) throw new Error('Codice già utilizzato.')
      if (invite.ownerId === profile.id) throw new Error('Non puoi unirti alla tua stessa azienda.')
      if (db.members.some((m) => m.ownerId === invite.ownerId && m.memberId === profile.id)) {
        throw new Error('Sei già collegato a questa azienda.')
      }
      db.members.push({ ownerId: invite.ownerId, memberId: profile.id, role: invite.role, createdAt: new Date().toISOString() })
      invite.usedAt = new Date().toISOString()
      invite.usedBy = profile.id
      save()
      return invite.ownerId
    },
    async remove(memberId, ownerId) {
      const profile = requireProfile()
      const db = load()
      const owner = ownerId ?? profile.id
      // Titolare che revoca un delegato, oppure delegato che esce da quella sola azienda.
      if (owner !== profile.id && memberId !== profile.id) throw new Error('Azione non consentita.')
      db.members = db.members.filter((m) => !(m.memberId === memberId && m.ownerId === owner))
      save()
      if (memberId === profile.id && getActingAs() === owner) setActingAs(null)
    }
  },

  documents: {
    async list(operatorId) {
      requireProfile()
      return load()
        .documents.filter((d) => d.operatorId === operatorId)
        .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
    },
    async upload(input) {
      const profile = requireProfile()
      if (profile.id !== input.operatorId && profile.role !== 'admin') throw new Error('Azione non consentita.')
      const db = load()
      db.documents.push({
        id: uid(),
        operatorId: input.operatorId,
        kind: input.kind,
        fileName: input.fileName,
        storagePath: null,
        dataUrl: input.dataUrl ?? null,
        expiresAt: input.expiresAt,
        status: 'pending',
        note: null,
        uploadedAt: new Date().toISOString(),
        reviewedAt: null
      })
      save()
    },
    async review(id, status, note) {
      requireAdmin()
      const db = load()
      const doc = db.documents.find((d) => d.id === id)
      if (!doc) throw new Error('Documento non trovato.')
      doc.status = status
      doc.note = note ?? null
      doc.reviewedAt = new Date().toISOString()
      db.audit.push({
        id: db.audit.length + 1,
        actorId: requireProfile().id,
        action: 'document_review',
        entity: 'operator_documents',
        entityId: id,
        payload: { status },
        createdAt: new Date().toISOString()
      })
      save()
    },
    async url(document) {
      return document.dataUrl ?? null
    },
    async verified(operatorId) {
      return load().documents.some(
        (d) =>
          d.operatorId === operatorId &&
          ['visura', 'rc'].includes(d.kind) &&
          d.status === 'verified' &&
          (!d.expiresAt || d.expiresAt > new Date().toISOString().slice(0, 10))
      )
    }
  },

  capacity: {
    async daysOff() {
      const profile = requireProfile()
      return load()
        .dayOff.filter((d) => d.operatorId === profile.id)
        .map((d) => d.day)
    },
    async toggleDayOff(day, off) {
      const profile = requireProfile()
      const db = load()
      db.dayOff = db.dayOff.filter((d) => !(d.operatorId === profile.id && d.day === day))
      if (off) db.dayOff.push({ operatorId: profile.id, day })
      save()
    }
  },

  waitlist: {
    async join(bookingId, note) {
      const profile = requireProfile()
      const db = load()
      if (!db.waitlist.some((w) => w.bookingId === bookingId && w.profileId === profile.id)) {
        db.waitlist.push({ id: uid(), bookingId, profileId: profile.id, note: note ?? null, createdAt: new Date().toISOString() })
        save()
      }
    },
    async count(bookingId) {
      requireProfile()
      return load().waitlist.filter((w) => w.bookingId === bookingId).length
    },
    async list() {
      requireAdmin()
      return load().waitlist.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    }
  },

  async track(type, payload) {
    let profileId: string | null = null
    try {
      profileId = requireProfile().id
    } catch {
      profileId = null
    }
    const db = load()
    db.analytics.push({ id: db.analytics.length + 1, profileId, type, payload: payload ?? {}, createdAt: new Date().toISOString() })
    save()
  },

  async publicOperators() {
    const db = load()
    return db.profiles
      .filter((p) => p.role === 'contoterzista')
      .map((p) => {
        const reviews = db.reviews.filter((r) => r.operatorId === p.id)
        return {
          name: p.companyName ?? p.fullName,
          verified: db.documents.some(
            (d) =>
              d.operatorId === p.id &&
              ['visura', 'rc'].includes(d.kind) &&
              d.status === 'verified' &&
              (!d.expiresAt || d.expiresAt > new Date().toISOString().slice(0, 10))
          ),
          jobsDone: db.bookings.filter((b) => b.operatorId === p.id && b.status === 'completed').length,
          rating: reviews.length ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10 : null,
          reviews: reviews.length,
          services: [...new Set(db.machines.filter((m) => m.operatorId === p.id).map((m) => db.services.find((s) => s.id === m.serviceId)?.name ?? ''))].filter(Boolean)
        } as PublicOperator
      })
      .sort((a, b) => b.jobsDone - a.jobsDone)
  },

  direct: {
    async clients() {
      const profile = requireOperator()
      return load()
        .ownClients.filter((c) => c.operatorId === profile.id)
        .sort((a, b) => a.name.localeCompare(b.name, 'it'))
    },
    async saveClient(input, id) {
      const profile = requireOperator()
      const db = load()
      const name = input.name.trim()
      if (name.length < 2) throw new Error('Scrivi il nome del cliente.')
      if (id) {
        const existing = db.ownClients.find((c) => c.id === id && c.operatorId === profile.id)
        if (!existing) throw new Error('Cliente non trovato.')
        Object.assign(existing, { ...input, name })
        save()
        return existing
      }
      const created: OwnClient = { id: uid(), operatorId: profile.id, ...input, name, createdAt: new Date().toISOString() }
      db.ownClients.push(created)
      save()
      return created
    },
    async removeClient(id) {
      const profile = requireOperator()
      const db = load()
      db.ownClients = db.ownClients.filter((c) => !(c.id === id && c.operatorId === profile.id))
      db.directJobs.forEach((j) => {
        if (j.operatorId === profile.id && j.clientId === id) j.clientId = null
      })
      save()
    },
    async jobs() {
      const profile = requireOperator()
      return load()
        .directJobs.filter((j) => j.operatorId === profile.id)
        .sort((a, b) => a.date.localeCompare(b.date))
    },
    async saveJob(input, id) {
      const profile = requireOperator()
      const db = load()
      if (input.serviceName.trim().length < 2) throw new Error('Scrivi che lavoro è.')
      if (!input.date) throw new Error('Scegli il giorno.')
      if (input.price != null && input.price < 0) throw new Error('Il prezzo non può essere negativo.')
      if (id) {
        const existing = db.directJobs.find((j) => j.id === id && j.operatorId === profile.id)
        if (!existing) throw new Error('Lavoro non trovato.')
        const changedTerms = existing.date !== input.date || existing.price !== input.price
        Object.assign(existing, input)
        // Se cambiano data o prezzo dopo la conferma, il cliente deve riconfermare.
        if (changedTerms && existing.status === 'confirmed') {
          existing.status = 'proposed'
          existing.clientResponse = null
        }
        save()
        return existing
      }
      const created: DirectJob = {
        id: uid(),
        operatorId: profile.id,
        ...input,
        status: 'proposed',
        token: uid(),
        clientResponse: null,
        clientNote: null,
        respondedAt: null,
        doneAt: null,
        paidAt: null,
        createdAt: new Date().toISOString()
      }
      db.directJobs.push(created)
      save()
      return created
    },
    async setStatus(id, status) {
      const profile = requireOperator()
      const db = load()
      const job = db.directJobs.find((j) => j.id === id && j.operatorId === profile.id)
      if (!job) throw new Error('Lavoro non trovato.')
      const now = new Date().toISOString()
      job.status = status
      if (status === 'done') job.doneAt ??= now
      if (status === 'paid') {
        job.doneAt ??= now
        job.paidAt = now
      }
      if (status !== 'paid') job.paidAt = null
      save()
    },
    async removeJob(id) {
      const profile = requireOperator()
      const db = load()
      db.directJobs = db.directJobs.filter((j) => !(j.id === id && j.operatorId === profile.id))
      save()
    }
  },

  async proposal(token) {
    const db = load()
    const job = db.directJobs.find((j) => j.token === token)
    if (!job) return null
    const operator = db.profiles.find((p) => p.id === job.operatorId)
    const client = db.ownClients.find((c) => c.id === job.clientId)
    return {
      token: job.token,
      operatorName: operator ? operator.companyName ?? operator.fullName : 'Contoterzista',
      operatorPhone: operator?.phone ?? null,
      clientName: client ? client.name.split(' ')[0] : null,
      serviceName: job.serviceName,
      place: job.place,
      areaHa: job.areaHa,
      date: job.date,
      price: job.price,
      status: job.status,
      clientResponse: job.clientResponse,
      clientNote: job.clientNote
    }
  },

  async respondProposal(token, response, note) {
    const db = load()
    const job = db.directJobs.find((j) => j.token === token)
    if (!job) throw new Error('Link non valido o scaduto.')
    if (!['proposed', 'confirmed'].includes(job.status)) throw new Error('Questo lavoro non si può più modificare: chiama il contoterzista.')
    if (response === 'other_date' && !(note ?? '').trim()) throw new Error('Scrivi quale giorno ti va meglio.')
    job.clientResponse = response
    job.clientNote = (note ?? '').trim() || null
    job.respondedAt = new Date().toISOString()
    job.status = response === 'accepted' ? 'confirmed' : response === 'declined' ? 'cancelled' : 'proposed'
    const client = db.ownClients.find((c) => c.id === job.clientId)
    const who = client?.name ?? 'Il cliente'
    const titles = { accepted: 'ha confermato', declined: 'ha rifiutato', other_date: 'chiede un altro giorno' } as const
    notify(
      db,
      job.operatorId,
      null,
      'direct_response',
      `${who} ${titles[response]}`,
      `${job.serviceName} del ${job.date.split('-').reverse().join('/')}${job.clientNote ? ` · «${job.clientNote}»` : ''}`
    )
    save()
  },

  fieldLog: {
    async list() {
      const profile = requireProfile()
      const owner = readingOwner(profile)
      return load()
        .fieldLog.filter((e) => e.ownerId === owner)
        .sort((a, b) => b.date.localeCompare(a.date))
    },
    async save(input, id) {
      const profile = requireProfile()
      const owner = companyOwner() ?? profile.id
      const db = load()
      if (!input.date) throw new Error('Indica la data.')
      if (input.activity.trim().length < 2) throw new Error('Scrivi che lavoro è stato fatto.')
      if (id) {
        const existing = db.fieldLog.find((e) => e.id === id && e.ownerId === owner)
        if (!existing) throw new Error('Registrazione non trovata.')
        Object.assign(existing, input)
        save()
        return existing
      }
      const created: FieldLogEntry = { id: uid(), ownerId: owner, ...input, createdAt: new Date().toISOString() }
      db.fieldLog.push(created)
      save()
      return created
    },
    async remove(id) {
      const profile = requireProfile()
      const owner = companyOwner() ?? profile.id
      const db = load()
      db.fieldLog = db.fieldLog.filter((e) => !(e.id === id && e.ownerId === owner))
      save()
    }
  },

  demo: {
    async reset() {
      cache = makeSeed()
      save()
    }
  }
}

/* ------------------------------------------------------------------------- */
/* Imbuto: stessi eventi del backend Supabase, così le metriche admin hanno   */
/* senso anche in modalità demo.                                              */
/* ------------------------------------------------------------------------- */
function trackAfter<A extends unknown[], R>(
  fn: (...args: A) => Promise<R>,
  event: (args: A, result: R) => [string, Record<string, unknown>] | null
) {
  return async (...args: A) => {
    const result = await fn(...args)
    try {
      const entry = event(args, result)
      if (entry) await demoBackend.track(entry[0], entry[1])
    } catch {
      // le metriche non devono mai bloccare l'azione
    }
    return result
  }
}

{
  const b = demoBackend
  const parcelSave = b.parcels.save.bind(b.parcels)
  b.parcels.save = trackAfter(parcelSave, ([, id], row) =>
    id ? null : ['parcel_created', { parcelId: (row as { id?: string } | undefined)?.id ?? null }]
  ) as typeof b.parcels.save
  const quoteCreate = b.quotes.create.bind(b.quotes)
  b.quotes.create = trackAfter(quoteCreate, (_args, quote) => [
    'quote_created',
    { quoteId: (quote as { id?: string })?.id ?? null, total: (quote as { total?: number })?.total ?? null }
  ]) as typeof b.quotes.create
  const bookingAction = b.bookings.action.bind(b.bookings)
  const actionEvents: Partial<Record<BookingActionName, string>> = {
    pay: 'payment_simulated',
    complete: 'job_completed',
    dispute: 'dispute_opened'
  }
  b.bookings.action = trackAfter(bookingAction, ([id, name]) =>
    actionEvents[name] ? [actionEvents[name]!, { bookingId: id }] : null
  ) as typeof b.bookings.action
  const approve = b.bookings.approve.bind(b.bookings)
  b.bookings.approve = trackAfter(approve, ([id]) => ['payment_approved', { bookingId: id }]) as typeof b.bookings.approve
  const repeat = b.bookings.repeat.bind(b.bookings)
  b.bookings.repeat = trackAfter(repeat, ([id]) => ['job_repeated', { fromBooking: id }]) as typeof b.bookings.repeat
  const assist = b.assisted.request.bind(b.assisted)
  b.assisted.request = trackAfter(assist, ([input]) => [
    'assist_requested',
    { comune: (input as { comune?: string }).comune ?? null }
  ]) as typeof b.assisted.request
}
