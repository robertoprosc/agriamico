import type { Backend } from './backendTypes'
import { supabase } from './supabase'
import type {
  AdminKpis,
  AppNotification,
  AssistedRequest,
  AuditEntry,
  Booking,
  BookingCost,
  BookingDeclineReason,
  BookingEvent,
  BookingFull,
  BookingStatus,
  ClusterOffer,
  CoeffFactor,
  CompanyInfo,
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
import { polygonToWkt } from './format'
import { getActingAs, setActingAs } from './actingAs'
import { humanizeDb } from './errors'
import { polygonCentroid } from './pricing'

const BOOKING_SELECT =
  '*, parcel:parcels(*), service:services(*), client:profiles!bookings_client_id_fkey(*), operator:profiles!bookings_operator_id_fkey(*)'

const bucketFor = (path: string) => (path.split('/')[1] === 'b' ? 'work-photos' : 'parcel-photos')

function num(value: unknown) {
  return Number(value ?? 0)
}

function profileFromRow(row: any): Profile {
  return {
    id: row.id,
    role: row.role,
    email: row.email ?? '',
    fullName: row.full_name ?? '',
    companyName: row.company_name ?? null,
    vatNumber: row.vat_number ?? null,
    phone: row.phone ?? null,
    baseLocation:
      row.base_lat != null && row.base_lng != null
        ? { lat: num(row.base_lat), lng: num(row.base_lng) }
        : null,
    serviceRadiusKm: num(row.service_radius_km),
    createdAt: row.created_at
  }
}

function geojsonPolygon(geojson: any): LatLng[] {
  const ring = geojson?.coordinates?.[0]
  if (!Array.isArray(ring)) return []
  const points = ring.map(([lng, lat]: [number, number]) => ({ lat, lng }))
  if (points.length > 1) points.pop()
  return points
}

function parcelFromRow(row: any, polygon?: LatLng[]): Parcel {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    comune: row.comune ?? '',
    provincia: row.provincia ?? 'BA',
    foglio: row.foglio ?? '',
    particella: row.particella ?? '',
    polygon: polygon ?? geojsonPolygon(row.geojson),
    centroid: {
      lat: num(row.centroid_lat ?? row.centroid?.lat),
      lng: num(row.centroid_lng ?? row.centroid?.lng)
    },
    areaHa: num(row.area_ha),
    crop: row.crop,
    slope: row.slope,
    stoniness: row.stoniness,
    gateWidthM: row.gate_width_m != null ? num(row.gate_width_m) : null,
    notes: row.notes ?? '',
    photoPaths: row.photo_paths ?? [],
    createdAt: row.created_at
  }
}

function serviceFromRow(row: any): Service {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    category: row.category,
    baseRateHa: num(row.base_rate_ha),
    minCharge: num(row.min_charge),
    active: !!row.active
  }
}

function quoteFromRow(row: any): Quote {
  return {
    id: row.id,
    requesterId: row.requester_id,
    parcelId: row.parcel_id,
    serviceId: row.service_id,
    areaHa: num(row.area_ha),
    breakdown: row.breakdown,
    total: num(row.total),
    clientFee: num(row.client_fee),
    operatorFee: num(row.operator_fee),
    validUntil: row.valid_until,
    createdAt: row.created_at
  }
}

function bookingFromRow(row: any): Booking {
  return {
    id: row.id,
    quoteId: row.quote_id,
    parcelId: row.parcel_id,
    serviceId: row.service_id,
    clientId: row.client_id,
    operatorId: row.operator_id ?? null,
    windowStart: row.window_start,
    windowEnd: row.window_end,
    status: row.status as BookingStatus,
    payment: row.payment as PaymentStatus,
    total: num(row.total),
    clientFee: num(row.client_fee),
    operatorFee: num(row.operator_fee),
    clusterHint: row.cluster_hint ?? null,
    approvedAt: row.approved_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? row.created_at,
    clusterDiscountEur: num(row.cluster_discount_eur),
    clusterDiscountPct: row.cluster_discount_pct != null ? num(row.cluster_discount_pct) : null,
    clusterConfirmedAt: row.cluster_confirmed_at ?? null,
    shareToken: row.share_token ?? undefined,
    termsAcceptedAt: row.terms_accepted_at ?? null
  }
}

function surchargeFromRow(row: any): SurchargeRequest {
  return {
    id: row.id,
    bookingId: row.booking_id,
    amount: num(row.amount),
    reason: row.reason,
    photoPaths: row.photo_paths ?? [],
    status: row.status,
    createdAt: row.created_at
  }
}

function invoiceFromRow(row: any): Invoice {
  return {
    id: row.id,
    bookingId: row.booking_id,
    number: row.number,
    issuedBy: row.issued_by,
    issuedTo: row.issued_to,
    netAmount: num(row.net_amount),
    platformFee: num(row.platform_fee),
    issuedAt: row.issued_at
  }
}

function reviewFromRow(row: any): Review {
  return {
    id: row.id,
    bookingId: row.booking_id,
    clientId: row.client_id,
    operatorId: row.operator_id,
    rating: num(row.rating),
    comment: row.comment,
    createdAt: row.created_at
  }
}

function costFromRow(row: any): BookingCost {
  return {
    bookingId: row.booking_id,
    pspFee: num(row.psp_fee),
    sdiFee: num(row.sdi_fee),
    supportFee: num(row.support_fee),
    otherFee: num(row.other_fee),
    notes: row.notes,
    updatedAt: row.updated_at
  }
}

function ownClientFromRow(row: any): OwnClient {
  return {
    id: row.id,
    operatorId: row.operator_id,
    name: row.name,
    phone: row.phone,
    comune: row.comune,
    notes: row.notes,
    createdAt: row.created_at
  }
}

function directJobFromRow(row: any): DirectJob {
  return {
    id: row.id,
    operatorId: row.operator_id,
    clientId: row.client_id,
    serviceName: row.service_name,
    place: row.place,
    areaHa: row.area_ha != null ? num(row.area_ha) : null,
    date: row.job_date,
    price: row.price != null ? num(row.price) : null,
    status: row.status,
    hours: row.hours != null ? num(row.hours) : null,
    fuelEur: row.fuel_eur != null ? num(row.fuel_eur) : null,
    notes: row.notes,
    token: row.token,
    clientResponse: row.client_response,
    clientNote: row.client_note,
    respondedAt: row.responded_at,
    doneAt: row.done_at,
    paidAt: row.paid_at,
    createdAt: row.created_at
  }
}

function fieldLogFromRow(row: any): FieldLogEntry {
  return {
    id: row.id,
    ownerId: row.owner_id,
    parcelId: row.parcel_id,
    bookingId: row.booking_id,
    date: row.entry_date,
    activity: row.activity,
    product: row.product,
    dose: row.dose,
    adversity: row.adversity,
    operatorName: row.operator_name,
    notes: row.notes,
    createdAt: row.created_at
  }
}

function docFromRow(row: any): OperatorDocument {
  return {
    id: row.id,
    operatorId: row.operator_id,
    kind: row.kind,
    fileName: row.file_name,
    storagePath: row.storage_path,
    dataUrl: row.data_url,
    expiresAt: row.expires_at,
    status: row.status,
    note: row.note,
    uploadedAt: row.uploaded_at,
    reviewedAt: row.reviewed_at
  }
}

function machineFromRow(row: any): Machine {
  return {
    id: row.id,
    operatorId: row.operator_id,
    serviceId: row.service_id,
    name: row.name,
    widthM: row.width_m != null ? num(row.width_m) : null,
    tracked: !!row.tracked,
    available: !!row.available
  }
}

async function extrasFor(ids: string[]) {
  const empty = {
    events: [] as BookingEvent[],
    proofs: [] as WorkProof[],
    surcharges: [] as SurchargeRequest[],
    invoices: [] as Invoice[]
  }
  if (!ids.length) return empty
  const client = supabase!
  const [events, proofs, surcharges, invoices] = await Promise.all([
    client.from('booking_events').select('*').in('booking_id', ids).order('created_at'),
    client.from('work_proofs').select('*').in('booking_id', ids),
    client.from('surcharge_requests').select('*').in('booking_id', ids).order('created_at'),
    client.from('invoices_mock').select('*').in('booking_id', ids)
  ])
  return {
    events: (events.data ?? []).map((row: any) => ({
      id: String(row.id),
      bookingId: row.booking_id,
      actorId: row.actor_id,
      type: row.type,
      payload: row.payload ?? {},
      createdAt: row.created_at
    })),
    proofs: (proofs.data ?? []).map((row: any) => ({
      id: row.id,
      bookingId: row.booking_id,
      areaDoneHa: row.area_done_ha != null ? num(row.area_done_ha) : null,
      startedAt: row.started_at,
      endedAt: row.ended_at,
      photoPaths: row.photo_paths ?? [],
      notes: row.notes ?? '',
      voiceNote: row.voice_note ?? null
    })),
    surcharges: (surcharges.data ?? []).map(surchargeFromRow),
    invoices: (invoices.data ?? []).map(invoiceFromRow)
  }
}

function fullFromRow(
  row: any,
  extras: Awaited<ReturnType<typeof extrasFor>>,
  parcelPolygon?: LatLng[]
): BookingFull {
  const booking = bookingFromRow(row)
  const parcel = row.parcel ? parcelFromRow(row.parcel, parcelPolygon) : null
  const surcharges = extras.surcharges.filter((s) => s.bookingId === booking.id)
  const invoice = extras.invoices.find((i) => i.bookingId === booking.id) ?? null
  return {
    ...booking,
    parcel,
    service: row.service ? serviceFromRow(row.service) : null,
    client: row.client ? profileFromRow(row.client) : null,
    operator: row.operator ? profileFromRow(row.operator) : null,
    events: extras.events.filter((e) => e.bookingId === booking.id),
    proof: extras.proofs.find((p) => p.bookingId === booking.id) ?? null,
    surcharges,
    invoice
  }
}

async function hydrateBookings(rows: any[]): Promise<BookingFull[]> {
  const extras = await extrasFor(rows.map((r) => r.id))
  return rows.map((row) => fullFromRow(row, extras))
}

async function fetchBookingRow(id: string) {
  const { data, error } = await supabase!.from('bookings').select(BOOKING_SELECT).eq('id', id).maybeSingle()
  if (error) throw new Error(humanizeDb(error.message))
  return data
}

async function parcelView(id: string) {
  const { data } = await supabase!.from('parcels_public').select('*').eq('id', id).maybeSingle()
  return data ? parcelFromRow(data) : null
}

async function myProfileId() {
  const { data } = await supabase!.auth.getUser()
  return data.user?.id ?? null
}

let roleCache: { id: string; role: string } | null = null
/**
 * Proprietario dei dati da mostrare nelle liste del committente: l'azienda scelta in «Operi per»
 * oppure l'utente stesso. Per l'admin ritorna null (vede tutto).
 * Senza questo filtro la RLS restituirebbe insieme i dati propri e quelli di tutte le aziende collegate.
 */
async function listOwner(): Promise<string | null> {
  const uid = await myProfileId()
  if (!uid) return null
  if (roleCache?.id !== uid) {
    const { data } = await supabase!.from('profiles').select('role').eq('id', uid).maybeSingle()
    roleCache = { id: uid, role: String(data?.role ?? '') }
  }
  if (roleCache.role === 'admin') return null
  return getActingAs() ?? uid
}

// Azioni che il delegato compie «per conto» dell'azienda: accettare o lavorare un cantiere resta personale.
const ON_BEHALF_ACTIONS = new Set(['pay', 'cancel', 'dispute'])

export const supabaseBackend: Backend = {
  kind: 'supabase',

  auth: {
    async getProfile() {
      const { data } = await supabase!.auth.getUser()
      const user = data.user
      if (!user) return null
      const { data: profile } = await supabase!
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle()
      if (!profile) return null
      return profileFromRow({ ...profile, email: user.email })
    },
    async signIn(email, password) {
      const { error } = await supabase!.auth.signInWithPassword({ email, password })
      return { error: error?.message ?? null }
    },
    async signOut() {
      await supabase!.auth.signOut()
    }
  },

  parcels: {
    async list() {
      const owner = await listOwner()
      let query = supabase!.from('parcels_public').select('*')
      if (owner) query = query.eq('owner_id', owner)
      const { data, error } = await query.order('created_at', { ascending: false })
      if (error) throw new Error(humanizeDb(error.message))
      return (data ?? []).map((row: any) => parcelFromRow(row))
    },
    async get(id) {
      return parcelView(id)
    },
    async save(input: NewParcelInput, id?: string) {
      const ownerId = await myProfileId()
      if (!ownerId) throw new Error('Sessione scaduta.')
      const centroid = input.polygon.length ? polygonCentroid(input.polygon) : null
      const actingOwner = getActingAs() ?? ownerId
      const payload: Record<string, unknown> = {
        // In modifica il proprietario non si tocca: chi lavora per conto dell'azienda non se la intesta.
        ...(id ? {} : { owner_id: actingOwner }),
        name: input.name,
        comune: input.comune,
        provincia: input.provincia,
        foglio: input.foglio,
        particella: input.particella,
        geom: polygonToWkt(input.polygon),
        area_ha: input.areaHa,
        crop: input.crop,
        slope: input.slope,
        stoniness: input.stoniness,
        gate_width_m: input.gateWidthM,
        notes: input.notes,
        photo_paths: input.photoPaths,
        centroid_lat: centroid?.lat ?? null,
        centroid_lng: centroid?.lng ?? null
      }
      const query = id
        ? supabase!.from('parcels').update(payload).eq('id', id)
        : supabase!.from('parcels').insert(payload)
      const { error } = await query
      if (error) throw new Error(humanizeDb(error.message))
      const row = id
        ? await parcelView(id)
        : await supabase!
            .from('parcels_public')
            .select('*')
            .eq('owner_id', actingOwner)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()
            .then((r) => (r.data ? parcelFromRow(r.data) : null))
      if (!row) throw new Error('Particella salvata ma non riletta.')
      if (!id) void supabaseBackend.track('parcel_created', { parcelId: row.id })
      return row
    },
    async remove(id) {
      const { error } = await supabase!.from('parcels').delete().eq('id', id)
      if (error) throw new Error(humanizeDb(error.message))
    }
  },

  catalog: {
    async services() {
      const { data, error } = await supabase!.from('services').select('*').eq('active', true).order('name')
      if (error) throw new Error(humanizeDb(error.message))
      return (data ?? []).map(serviceFromRow)
    },
    async coefficients() {
      const { data, error } = await supabase!.from('pricing_coefficients').select('*')
      if (error) throw new Error(humanizeDb(error.message))
      return (data ?? []).map((row: any) => ({ factor: row.factor, value: row.value, k: num(row.k) }))
    },
    async settings() {
      const { data, error } = await supabase!.from('app_settings').select('*')
      if (error) throw new Error(humanizeDb(error.message))
      const map = Object.fromEntries((data ?? []).map((row: any) => [row.key, num(row.value)]))
      return {
        feeClientPct: map.fee_client_pct ?? 3,
        feeOperatorPct: map.fee_operator_pct ?? 10,
        transferEurPerKm: map.transfer_eur_per_km ?? 1.2,
        transferFreeKm: map.transfer_free_km ?? 5,
        quoteValidityDays: map.quote_validity_days ?? 7,
        clusterDiscountSecondPct: map.cluster_discount_second_pct ?? 10,
        clusterDiscountThirdPct: map.cluster_discount_third_pct ?? 15,
        clusterDiscountCapEur: map.cluster_discount_cap_eur ?? 40,
        operatorDailyCapacity: map.operator_daily_capacity ?? 2
      } as Settings
    }
  },

  quotes: {
    async create(parcelId, serviceId) {
      const owner = getActingAs()
      const { data, error } = owner
        ? await supabase!.rpc('calc_quote_as', { p_owner: owner, p_parcel: parcelId, p_service: serviceId })
        : await supabase!.rpc('calc_quote', { p_parcel: parcelId, p_service: serviceId })
      if (error) throw new Error(humanizeDb(error.message))
      const result = data as any
      const validUntil = new Date()
      validUntil.setDate(validUntil.getDate() + 7)
      void supabaseBackend.track('quote_created', { quoteId: result.quote_id, total: num(result.total) })
      return {
        id: result.quote_id,
        requesterId: (await myProfileId()) ?? '',
        parcelId,
        serviceId,
        areaHa: num(result.breakdown?.area_ha),
        breakdown: {
          baseRateHa: num(result.breakdown?.base_rate_ha),
          areaHa: num(result.breakdown?.area_ha),
          kSlope: num(result.breakdown?.k_slope),
          kStone: num(result.breakdown?.k_stone),
          kCrop: num(result.breakdown?.k_crop),
          kGate: num(result.breakdown?.k_gate),
          subtotal: num(result.breakdown?.subtotal),
          distanceKm: num(result.breakdown?.distance_km),
          transferCost: num(result.breakdown?.transfer_cost),
          minCharge: num(result.breakdown?.min_charge)
        },
        total: num(result.total),
        clientFee: num(result.client_fee),
        operatorFee: num(result.total) - num(result.operator_net),
        validUntil: validUntil.toISOString(),
        createdAt: new Date().toISOString()
      }
    },
    async get(id) {
      const { data, error } = await supabase!.from('quotes').select('*').eq('id', id).maybeSingle()
      if (error) throw new Error(humanizeDb(error.message))
      return data ? quoteFromRow(data) : null
    }
  },

  bookings: {
    async create(quoteId, start, end) {
      const owner = getActingAs()
      const { data, error } = owner
        ? await supabase!.rpc('create_booking_as', {
            p_owner: owner,
            p_quote: quoteId,
            p_start: start,
            p_end: end
          })
        : await supabase!.rpc('create_booking', {
            p_quote: quoteId,
            p_start: start,
            p_end: end
          })
      if (error) throw new Error(humanizeDb(error.message))
      const row = await fetchBookingRow(String(data))
      if (!row) throw new Error('Prenotazione creata ma non riletta.')
      const full = fullFromRow(row, await extrasFor([row.id]))
      return full
    },
    async get(id) {
      const row = await fetchBookingRow(id)
      if (!row) return null
      const extras = await extrasFor([id])
      const polygon = row.parcel_id ? (await parcelView(row.parcel_id))?.polygon : undefined
      return fullFromRow(row, extras, polygon)
    },
    async forClient() {
      const owner = await listOwner()
      let query = supabase!.from('bookings').select(BOOKING_SELECT)
      if (owner) query = query.eq('client_id', owner)
      const { data, error } = await query.order('created_at', { ascending: false })
      if (error) throw new Error(humanizeDb(error.message))
      return hydrateBookings(data ?? [])
    },
    async forOperator() {
      const uid = await myProfileId()
      const { data, error } = await supabase!
        .from('bookings')
        .select(BOOKING_SELECT)
        .eq('operator_id', uid ?? '')
        .order('created_at', { ascending: false })
      if (error) throw new Error(humanizeDb(error.message))
      return hydrateBookings(data ?? [])
    },
    async openForOperator() {
      const { data, error } = await supabase!.rpc('open_board')
      if (error) throw new Error(humanizeDb(error.message))
      return ((data ?? []) as any[])
        .map((row): OperatorListing => {
          const booking = bookingFromRow(row.booking ?? {})
          return {
            ...booking,
            parcel: row.parcel ? parcelFromRow(row.parcel) : null,
            service: row.service ? serviceFromRow(row.service) : null,
            client: null,
            operator: null,
            events: [],
            proof: null,
            surcharges: [],
            invoice: null,
            distanceKm: num(row.distance_km),
            clusterCount: num(row.cluster_count),
            zoneRadiusM: row.zone_radius_m != null ? num(row.zone_radius_m) : null
          }
        })
        .sort((a, b) => a.distanceKm - b.distanceKm)
    },
    async all() {
      const { data, error } = await supabase!
        .from('bookings')
        .select(BOOKING_SELECT)
        .order('created_at', { ascending: false })
      if (error) throw new Error(humanizeDb(error.message))
      return hydrateBookings(data ?? [])
    },
    async action(id, action, payload = {}) {
      const rpcPayload: Record<string, unknown> = { ...payload }
      if (action === 'assign') {
        rpcPayload.operator_id = payload.operatorId ?? payload.operator_id
      }
      if (action === 'complete') {
        rpcPayload.area_done_ha = payload.areaDoneHa ?? payload.area_done_ha ?? null
        rpcPayload.notes = payload.notes ?? ''
        rpcPayload.photo_paths = payload.photoPaths ?? []
      }
      const owner = ON_BEHALF_ACTIONS.has(action) ? getActingAs() : null
      const { error } = owner
        ? await supabase!.rpc('booking_action_as', {
            p_owner: owner,
            p_booking: id,
            p_action: action,
            p_payload: rpcPayload
          })
        : await supabase!.rpc('booking_action', {
            p_booking: id,
            p_action: action,
            p_payload: rpcPayload
          })
      if (error) throw new Error(humanizeDb(error.message))
      if (action === 'pay') void supabaseBackend.track('payment_simulated', { bookingId: id })
      if (action === 'complete') void supabaseBackend.track('job_completed', { bookingId: id })
      if (action === 'dispute') void supabaseBackend.track('dispute_opened', { bookingId: id })
      if (action === 'complete') {
        const { error: photoError } = await supabase!
          .from('work_proofs')
          .update({ photo_paths: rpcPayload.photo_paths })
          .eq('booking_id', id)
        if (photoError) console.warn('Foto lavoro non salvate:', photoError.message)
      }
    },
    async approve(id) {
      const owner = getActingAs()
      const { error } = owner
        ? await supabase!.rpc('approve_booking_as', { p_owner: owner, p_booking: id })
        : await supabase!.rpc('approve_booking', { p_booking: id })
      if (error) throw new Error(humanizeDb(error.message))
      void supabaseBackend.track('payment_approved', { bookingId: id })
    },
    async clusterOffer(id) {
      const { data, error } = await supabase!.rpc('cluster_offer', { p_booking: id })
      if (error) throw new Error(humanizeDb(error.message))
      return data as ClusterOffer
    },
    async confirmCluster(id) {
      const { data, error } = await supabase!.rpc('confirm_cluster_discount', { p_booking: id })
      if (error) throw new Error(humanizeDb(error.message))
      return data as ClusterOffer
    },
    async decline(id, reason: BookingDeclineReason, note?: string) {
      const { error } = await supabase!.rpc('decline_booking', {
        p_booking: id,
        p_reason: reason,
        p_note: note ?? null
      })
      if (error) throw new Error(humanizeDb(error.message))
    },
    async logEvent(id, type, payload = {}) {
      const { error } = await supabase!.rpc('log_booking_event', {
        p_booking: id,
        p_type: type,
        p_payload: payload
      })
      if (error) throw new Error(humanizeDb(error.message))
    },
    async requestSurcharge(id, amount, reason, photoPaths) {
      const { error } = await supabase!.from('surcharge_requests').insert({
        booking_id: id,
        amount,
        reason,
        photo_paths: photoPaths,
        status: 'pending'
      })
      if (error) throw new Error(humanizeDb(error.message))
    },
    async decideSurcharge(surchargeId, accept) {
      const { error } = await supabase!
        .from('surcharge_requests')
        .update({ status: accept ? 'accepted' : 'rejected' })
        .eq('id', surchargeId)
      if (error) throw new Error(humanizeDb(error.message))
    },
    async pendingReschedule(id) {
      const { data, error } = await supabase!
        .from('booking_reschedules')
        .select('*')
        .eq('booking_id', id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw new Error(humanizeDb(error.message))
      if (!data) return null
      return {
        id: data.id,
        bookingId: data.booking_id,
        proposedBy: data.proposed_by,
        newStart: data.new_start,
        newEnd: data.new_end,
        status: data.status,
        createdAt: data.created_at
      } as RescheduleProposal
    },
    async proposeReschedule(id, start, end) {
      const { error } = await supabase!.rpc('propose_reschedule', {
        p_booking: id,
        p_start: start,
        p_end: end
      })
      if (error) throw new Error(humanizeDb(error.message))
    },
    async respondReschedule(proposalId, accept) {
      const { error } = await supabase!.rpc('respond_reschedule', {
        p_id: proposalId,
        p_accept: accept
      })
      if (error) throw new Error(humanizeDb(error.message))
    },
    async repeat(id) {
      const owner = getActingAs()
      const { data, error } = owner
        ? await supabase!.rpc('repeat_booking_as', { p_owner: owner, p_booking: id })
        : await supabase!.rpc('repeat_booking', { p_booking: id })
      if (error) throw new Error(humanizeDb(error.message))
      void supabaseBackend.track('job_repeated', { fromBooking: id })
      return String(data)
    },
    async arrivedHere(id, lat, lng) {
      const { data, error } = await supabase!.rpc('arrived_here', {
        p_booking: id,
        p_lat: lat,
        p_lng: lng
      })
      if (error) throw new Error(humanizeDb(error.message))
      return { distanceM: num((data as any)?.distance_m) }
    },
    async saveVoiceNote(id, voiceNote) {
      const { error } = await supabase!
        .from('work_proofs')
        .update({ voice_note: voiceNote })
        .eq('booking_id', id)
      if (error) throw new Error(humanizeDb(error.message))
    },
    async acceptTerms(id) {
      const { error } = await supabase!.rpc('accept_terms', { p_booking: id })
      if (error) throw new Error(humanizeDb(error.message))
    }
  },

  invoices: {
    async forMe() {
      const uid = await myProfileId()
      const { data: me } = await supabase!.from('profiles').select('role').eq('id', uid ?? '').maybeSingle()
      const query = supabase!.from('invoices_mock').select('*').order('issued_at', { ascending: false })
      const { data, error } =
        me?.role === 'admin'
          ? await query
          : await query.or(`issued_by.eq.${uid},issued_to.eq.${uid}`)
      if (error) throw new Error(humanizeDb(error.message))
      return (data ?? []).map(invoiceFromRow)
    }
  },

  notifications: {
    async list() {
      const { data, error } = await supabase!
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) throw new Error(humanizeDb(error.message))
      return (data ?? []).map(
        (row: any): AppNotification => ({
          id: row.id,
          profileId: row.profile_id,
          type: row.type,
          title: row.title,
          body: row.body,
          bookingId: row.booking_id,
          readAt: row.read_at,
          createdAt: row.created_at
        })
      )
    },
    async unreadCount() {
      const { count, error } = await supabase!
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .is('read_at', null)
      if (error) throw new Error(humanizeDb(error.message))
      return count ?? 0
    },
    async markRead(id) {
      const { error } = await supabase!
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('id', id)
        .is('read_at', null)
      if (error) throw new Error(humanizeDb(error.message))
    },
    async markAllRead() {
      const { error } = await supabase!
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .is('read_at', null)
      if (error) throw new Error(humanizeDb(error.message))
    }
  },

  reviews: {
    async forBooking(bookingId) {
      const { data, error } = await supabase!
        .from('reviews')
        .select('*')
        .eq('booking_id', bookingId)
        .maybeSingle()
      if (error) throw new Error(humanizeDb(error.message))
      return data ? reviewFromRow(data) : null
    },
    async forOperator(operatorId) {
      const { data, error } = await supabase!
        .from('reviews')
        .select('*')
        .eq('operator_id', operatorId)
        .order('created_at', { ascending: false })
      if (error) throw new Error(humanizeDb(error.message))
      return (data ?? []).map(reviewFromRow)
    },
    async create(bookingId, rating, comment) {
      const uid = await myProfileId()
      if (!uid) throw new Error('Sessione scaduta.')
      const { data: booking, error: bookingError } = await supabase!
        .from('bookings')
        .select('operator_id')
        .eq('id', bookingId)
        .maybeSingle()
      if (bookingError) throw new Error(bookingError.message)
      if (!booking?.operator_id) throw new Error('Operatore non disponibile.')
      const { error } = await supabase!.from('reviews').insert({
        booking_id: bookingId,
        client_id: uid,
        operator_id: booking.operator_id,
        rating,
        comment: comment.trim() || null
      })
      if (error) throw new Error(humanizeDb(error.message))
    }
  },

  machines: {
    async list() {
      const { data, error } = await supabase!.from('machines').select('*').order('name')
      if (error) throw new Error(humanizeDb(error.message))
      return (data ?? []).map(machineFromRow)
    },
    async save(input, id) {
      const uid = await myProfileId()
      const payload = {
        operator_id: uid,
        service_id: input.serviceId,
        name: input.name,
        width_m: input.widthM,
        tracked: input.tracked,
        available: input.available
      }
      const query = id
        ? supabase!.from('machines').update(payload).eq('id', id)
        : supabase!.from('machines').insert(payload)
      const { error } = await query
      if (error) throw new Error(humanizeDb(error.message))
    },
    async toggle(id, available) {
      const { error } = await supabase!.from('machines').update({ available }).eq('id', id)
      if (error) throw new Error(humanizeDb(error.message))
    },
    async remove(id) {
      const { error } = await supabase!.from('machines').delete().eq('id', id)
      if (error) throw new Error(humanizeDb(error.message))
    }
  },

  assisted: {
    async request(input) {
      const { error } = await supabase!.rpc('assisted_request', {
        p_name: input.name,
        p_phone: input.phone,
        p_comune: input.comune,
        p_service: input.service,
        p_note: input.note ?? null
      })
      if (error) throw new Error(humanizeDb(error.message))
      void supabaseBackend.track('assist_requested', { comune: input.comune })
    },
    async list() {
      const { data, error } = await supabase!
        .from('assisted_requests')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) throw new Error(humanizeDb(error.message))
      return (data ?? []).map(
        (row: any): AssistedRequest => ({
          id: row.id,
          name: row.name,
          phone: row.phone,
          comune: row.comune,
          service: row.service,
          note: row.note,
          status: row.status,
          createdAt: row.created_at,
          createdBookingId: row.created_booking_id
        })
      )
    },
    async markContacted(id) {
      const { error } = await supabase!.rpc('assisted_contacted', { p_id: id })
      if (error) throw new Error(humanizeDb(error.message))
    },
    async convert(input) {
      const { data, error } = await supabase!.rpc('admin_create_booking_for', {
        p_assisted: input.assistedId,
        p_client: input.clientId,
        p_parcel: input.parcelId,
        p_service: input.serviceId,
        p_start: input.start,
        p_end: input.end
      })
      if (error) throw new Error(humanizeDb(error.message))
      return String(data)
    }
  },

  async sharedBooking(token) {
    const { data, error } = await supabase!.rpc('shared_booking', { p_token: token })
    if (error) throw new Error(humanizeDb(error.message))
    if (!data) return null
    const row = data as any
    return {
      id: row.id,
      status: row.status,
      payment: row.payment,
      windowStart: row.window_start,
      windowEnd: row.window_end,
      total: num(row.total),
      service: row.service,
      comune: row.comune,
      areaHa: row.area_ha != null ? num(row.area_ha) : null,
      crop: row.crop,
      operatorName: row.operator_name,
      operatorPhone: row.operator_phone,
      clientFirstName: row.client_first_name,
      events: (row.events ?? []).map((e: any) => ({ type: e.type, createdAt: e.created_at }))
    } as SharedBooking
  },

  profile: {
    async update(patch) {
      const payload: Record<string, unknown> = {}
      if (patch.fullName !== undefined) payload.full_name = patch.fullName
      if (patch.companyName !== undefined) payload.company_name = patch.companyName
      if (patch.vatNumber !== undefined) payload.vat_number = patch.vatNumber
      if (patch.phone !== undefined) payload.phone = patch.phone
      if (patch.serviceRadiusKm !== undefined) payload.service_radius_km = patch.serviceRadiusKm
      if (patch.baseLocation !== undefined) {
        payload.base_lat = patch.baseLocation?.lat ?? null
        payload.base_lng = patch.baseLocation?.lng ?? null
      }
      const uid = await myProfileId()
      const { error } = await supabase!.from('profiles').update(payload).eq('id', uid ?? '')
      if (error) throw new Error(humanizeDb(error.message))
    },
    async operators() {
      const { data, error } = await supabase!.from('profiles').select('*').eq('role', 'contoterzista')
      if (error) throw new Error(humanizeDb(error.message))
      return (data ?? []).map(profileFromRow)
    },
    async users() {
      const { data, error } = await supabase!.from('profiles').select('*')
      if (error) throw new Error(humanizeDb(error.message))
      return (data ?? []).map(profileFromRow)
    }
  },

  admin: {
    async kpis(): Promise<AdminKpis> {
      const { data: rows, error } = await supabase!.from('bookings').select('*')
      if (error) throw new Error(humanizeDb(error.message))
      const { data: events } = await supabase!.from('booking_events').select('*')
      const { data: profilesData } = await supabase!.from('profiles').select('role')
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
      for (const row of rows ?? []) {
        byStatus[row.status as BookingStatus] += 1
        if (row.payment === 'escrow_held' || row.payment === 'released') {
          gmv += num(row.total)
          fees += num(row.client_fee) + num(row.operator_fee)
        }
        if (row.status === 'open' && !row.operator_id) openWithoutOperator += 1
        const assign = (events ?? []).find(
          (e: any) => e.booking_id === row.id && (e.type === 'accept' || e.type === 'assign')
        )
        if (assign) {
          assignmentHours.push(
            (new Date(assign.created_at).getTime() - new Date(row.created_at).getTime()) / 3_600_000
          )
        }
      }
      return {
        total: rows?.length ?? 0,
        byStatus,
        gmv: Math.round(gmv * 100) / 100,
        fees: Math.round(fees * 100) / 100,
        openWithoutOperator,
        avgAssignmentHours: assignmentHours.length
          ? Math.round((assignmentHours.reduce((a, b) => a + b, 0) / assignmentHours.length) * 10) / 10
          : null,
        operators: (profilesData ?? []).filter((p: any) => p.role === 'contoterzista').length,
        clients: (profilesData ?? []).filter((p: any) => p.role === 'committente').length
      }
    },
    async updateService(id, patch) {
      const payload: Record<string, unknown> = {}
      if (patch.baseRateHa !== undefined) payload.base_rate_ha = patch.baseRateHa
      if (patch.minCharge !== undefined) payload.min_charge = patch.minCharge
      if (patch.active !== undefined) payload.active = patch.active
      const { error } = await supabase!.from('services').update(payload).eq('id', id)
      if (error) throw new Error(humanizeDb(error.message))
    },
    async updateCoefficient(factor: CoeffFactor, value: string, k: number) {
      const { error } = await supabase!
        .from('pricing_coefficients')
        .update({ k })
        .eq('factor', factor)
        .eq('value', value)
      if (error) throw new Error(humanizeDb(error.message))
    },
    async updateSettings(patch: Settings) {
      const map: Record<string, number> = {
        fee_client_pct: patch.feeClientPct,
        fee_operator_pct: patch.feeOperatorPct,
        transfer_eur_per_km: patch.transferEurPerKm,
        transfer_free_km: patch.transferFreeKm,
        quote_validity_days: patch.quoteValidityDays,
        cluster_discount_second_pct: patch.clusterDiscountSecondPct,
        cluster_discount_third_pct: patch.clusterDiscountThirdPct,
        cluster_discount_cap_eur: patch.clusterDiscountCapEur,
        operator_daily_capacity: patch.operatorDailyCapacity
      }
      for (const [key, value] of Object.entries(map)) {
        const { error } = await supabase!.from('app_settings').update({ value }).eq('key', key)
        if (error) throw new Error(humanizeDb(error.message))
      }
    },
    async bookingCosts(bookingId) {
      const { data, error } = await supabase!
        .from('booking_costs')
        .select('*')
        .eq('booking_id', bookingId)
        .maybeSingle()
      if (error) throw new Error(humanizeDb(error.message))
      return data ? costFromRow(data) : null
    },
    async saveBookingCosts(bookingId, patch) {
      const uid = await myProfileId()
      const { error } = await supabase!.from('booking_costs').upsert({
        booking_id: bookingId,
        psp_fee: patch.pspFee,
        sdi_fee: patch.sdiFee,
        support_fee: patch.supportFee,
        other_fee: patch.otherFee,
        notes: patch.notes,
        updated_at: new Date().toISOString(),
        updated_by: uid
      })
      if (error) throw new Error(humanizeDb(error.message))
    },
    async costsSummary() {
      const { data, error } = await supabase!
        .from('booking_costs')
        .select('psp_fee, sdi_fee, support_fee, other_fee')
      if (error) throw new Error(humanizeDb(error.message))
      const total = (data ?? []).reduce(
        (sum: number, row: any) =>
          sum + num(row.psp_fee) + num(row.sdi_fee) + num(row.support_fee) + num(row.other_fee),
        0
      )
      return { total: Math.round(total * 100) / 100, jobs: data?.length ?? 0 }
    },
    async noMachineRequests() {
      const { data, error } = await supabase!
        .from('booking_declines')
        .select('booking_id, bookings!inner(status)')
        .eq('reason', 'no_machine')
        .eq('bookings.status', 'open')
      if (error) throw new Error(humanizeDb(error.message))
      return new Set((data ?? []).map((row: any) => row.booking_id)).size
    },
    async metrics() {
      const { data, error } = await supabase!.from('analytics_events').select('type')
      if (error) throw new Error(humanizeDb(error.message))
      const counts: Record<string, number> = {}
      for (const row of data ?? []) counts[row.type] = (counts[row.type] ?? 0) + 1
      return counts
    },
    async auditList() {
      const { data, error } = await supabase!
        .from('audit_log')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100)
      if (error) throw new Error(humanizeDb(error.message))
      return (data ?? []).map(
        (row: any): AuditEntry => ({
          id: row.id,
          actorId: row.actor_id,
          action: row.action,
          entity: row.entity,
          entityId: row.entity_id,
          payload: row.payload,
          createdAt: row.created_at
        })
      )
    },
    async log(action, entity, entityId, payload) {
      const { error } = await supabase!.rpc('audit', {
        p_action: action,
        p_entity: entity,
        p_entity_id: entityId ?? null,
        p_payload: payload ?? {}
      })
      if (error) throw new Error(humanizeDb(error.message))
    }
  },

  company: {
    async people() {
      const { data, error } = await supabase!.rpc('company_people')
      if (error) throw new Error(humanizeDb(error.message))
      // L'RPC risponde in snake_case: senza conversione il selettore «Operi per» salverebbe il nome, non l'id.
      const row = (data ?? {}) as any
      return {
        owner: row.owner ?? null,
        companies: (row.companies ?? []).map((c: any) => ({
          ownerId: String(c.owner_id ?? c.ownerId),
          ownerName: String(c.owner_name ?? c.ownerName ?? ''),
          role: String(c.role ?? 'admin')
        })),
        members: (row.members ?? []).map((m: any) => ({ id: String(m.id), name: String(m.name ?? ''), role: String(m.role ?? 'admin') }))
      } as CompanyInfo
    },
    async invite(role) {
      const { data, error } = await supabase!.rpc('company_invite', { p_role: role })
      if (error) throw new Error(humanizeDb(error.message))
      return String(data)
    },
    async accept(code) {
      const { data, error } = await supabase!.rpc('company_accept', { p_code: code })
      if (error) throw new Error(humanizeDb(error.message))
      return String(data)
    },
    async remove(memberId, ownerId) {
      const { error } = await supabase!.rpc('company_remove', { p_member: memberId, p_owner: ownerId ?? null })
      if (error) throw new Error(humanizeDb(error.message))
      if (ownerId && getActingAs() === ownerId) setActingAs(null)
    }
  },

  documents: {
    async list(operatorId) {
      const { data, error } = await supabase!
        .from('operator_documents')
        .select('*')
        .eq('operator_id', operatorId)
        .order('uploaded_at', { ascending: false })
      if (error) throw new Error(humanizeDb(error.message))
      return (data ?? []).map(docFromRow)
    },
    async upload(input) {
      let storagePath: string | null = null
      if (input.file) {
        // Nomi con spazi, accenti o simboli non sono chiavi valide nello storage.
        const safeName =
          input.file.name
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-zA-Z0-9._-]+/g, '-')
            .replace(/-+/g, '-')
            .slice(-80) || 'documento'
        const path = `${input.operatorId}/${input.kind}-${Date.now()}-${safeName}`
        const { error: uploadError } = await supabase!.storage.from('operator-docs').upload(path, input.file, {
          upsert: false
        })
        if (uploadError) throw new Error(humanizeDb(uploadError.message))
        storagePath = path
      }
      const { error } = await supabase!.from('operator_documents').insert({
        operator_id: input.operatorId,
        kind: input.kind,
        file_name: input.fileName,
        storage_path: storagePath,
        // Con il file nello storage privato non duplichiamo il contenuto in base64 nella tabella.
        data_url: storagePath ? null : (input.dataUrl ?? null),
        expires_at: input.expiresAt
      })
      if (error) throw new Error(humanizeDb(error.message))
    },
    async review(id, status, note) {
      const { error } = await supabase!.rpc('review_document', {
        p_id: id,
        p_status: status,
        p_note: note ?? null
      })
      if (error) throw new Error(humanizeDb(error.message))
    },
    async url(document) {
      if (document.dataUrl) return document.dataUrl
      if (!document.storagePath) return null
      const { data, error } = await supabase!.storage.from('operator-docs').createSignedUrl(document.storagePath, 3600)
      if (error) throw new Error(humanizeDb(error.message))
      return data?.signedUrl ?? null
    },
    async verified(operatorId) {
      const { data, error } = await supabase!.rpc('operator_verified', { p_operator: operatorId })
      if (error) throw new Error(humanizeDb(error.message))
      return Boolean(data)
    }
  },

  capacity: {
    async daysOff() {
      const uid = await myProfileId()
      const { data, error } = await supabase!.from('operator_day_off').select('day').eq('operator_id', uid ?? '')
      if (error) throw new Error(humanizeDb(error.message))
      return (data ?? []).map((row: any) => String(row.day))
    },
    async toggleDayOff(day, off) {
      const uid = await myProfileId()
      if (!uid) throw new Error('Sessione scaduta.')
      if (off) {
        const { error } = await supabase!.from('operator_day_off').insert({ operator_id: uid, day })
        if (error) throw new Error(humanizeDb(error.message))
      } else {
        const { error } = await supabase!.from('operator_day_off').delete().eq('operator_id', uid).eq('day', day)
        if (error) throw new Error(humanizeDb(error.message))
      }
    }
  },

  waitlist: {
    async join(bookingId, note) {
      const uid = await myProfileId()
      if (!uid) throw new Error('Sessione scaduta.')
      const { error } = await supabase!.from('booking_waitlist').insert({
        booking_id: bookingId,
        profile_id: uid,
        note: note ?? null
      })
      if (error) throw new Error(humanizeDb(error.message))
    },
    async count(bookingId) {
      // La RLS mostra a ogni operatore solo la propria riga: il conteggio vero arriva dall'RPC (migrazione 012).
      const rpc = await supabase!.rpc('waitlist_count', { p_booking: bookingId })
      if (!rpc.error) return num(rpc.data)
      const { count, error } = await supabase!
        .from('booking_waitlist')
        .select('id', { count: 'exact', head: true })
        .eq('booking_id', bookingId)
      if (error) throw new Error(humanizeDb(error.message))
      return count ?? 0
    },
    async list() {
      const { data, error } = await supabase!
        .from('booking_waitlist')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100)
      if (error) throw new Error(humanizeDb(error.message))
      return (data ?? []).map(
        (row: any): WaitlistEntry => ({
          id: row.id,
          bookingId: row.booking_id,
          profileId: row.profile_id,
          note: row.note,
          createdAt: row.created_at
        })
      )
    }
  },

  async track(type, payload) {
    // Le metriche non devono mai interrompere un'azione né lasciare promesse rifiutate.
    try {
      const { error } = await supabase!.rpc('track_event', { p_type: type, p_payload: payload ?? {} })
      if (error) console.warn('Evento non tracciato:', error.message)
    } catch (error) {
      console.warn('Evento non tracciato:', error)
    }
  },

  direct: {
    async clients() {
      const uid = await myProfileId()
      const { data, error } = await supabase!.from('own_clients').select('*').eq('operator_id', uid ?? '').order('name')
      if (error) throw new Error(humanizeDb(error.message))
      return (data ?? []).map(ownClientFromRow)
    },
    async saveClient(input, id) {
      const uid = await myProfileId()
      if (!uid) throw new Error('Sessione scaduta.')
      const payload = { name: input.name.trim(), phone: input.phone, comune: input.comune, notes: input.notes }
      const { data, error } = id
        ? await supabase!.from('own_clients').update(payload).eq('id', id).select('*').single()
        : await supabase!.from('own_clients').insert({ ...payload, operator_id: uid }).select('*').single()
      if (error) throw new Error(humanizeDb(error.message))
      return ownClientFromRow(data)
    },
    async removeClient(id) {
      const { error } = await supabase!.from('own_clients').delete().eq('id', id)
      if (error) throw new Error(humanizeDb(error.message))
    },
    async jobs() {
      const uid = await myProfileId()
      const { data, error } = await supabase!.from('direct_jobs').select('*').eq('operator_id', uid ?? '').order('job_date')
      if (error) throw new Error(humanizeDb(error.message))
      return (data ?? []).map(directJobFromRow)
    },
    async saveJob(input, id) {
      const uid = await myProfileId()
      if (!uid) throw new Error('Sessione scaduta.')
      const payload = {
        client_id: input.clientId,
        service_name: input.serviceName.trim(),
        place: input.place,
        area_ha: input.areaHa,
        job_date: input.date,
        price: input.price,
        hours: input.hours,
        fuel_eur: input.fuelEur,
        notes: input.notes
      }
      const { data, error } = id
        ? await supabase!.from('direct_jobs').update(payload).eq('id', id).select('*').single()
        : await supabase!.from('direct_jobs').insert({ ...payload, operator_id: uid }).select('*').single()
      if (error) throw new Error(humanizeDb(error.message))
      return directJobFromRow(data)
    },
    async setStatus(id, status) {
      const { error } = await supabase!.rpc('direct_job_set_status', { p_id: id, p_status: status })
      if (error) throw new Error(humanizeDb(error.message))
    },
    async removeJob(id) {
      const { error } = await supabase!.from('direct_jobs').delete().eq('id', id)
      if (error) throw new Error(humanizeDb(error.message))
    }
  },

  async proposal(token) {
    const { data, error } = await supabase!.rpc('direct_proposal', { p_token: token })
    if (error) throw new Error(humanizeDb(error.message))
    if (!data) return null
    const row = data as any
    return {
      token: row.token,
      operatorName: row.operator_name,
      operatorPhone: row.operator_phone,
      clientName: row.client_name,
      serviceName: row.service_name,
      place: row.place,
      areaHa: row.area_ha != null ? num(row.area_ha) : null,
      date: row.job_date,
      price: row.price != null ? num(row.price) : null,
      status: row.status,
      clientResponse: row.client_response,
      clientNote: row.client_note
    }
  },

  async respondProposal(token, response, note) {
    const { error } = await supabase!.rpc('direct_proposal_respond', {
      p_token: token,
      p_response: response,
      p_note: note ?? null
    })
    if (error) throw new Error(humanizeDb(error.message))
  },

  fieldLog: {
    async list() {
      const owner = await listOwner()
      let query = supabase!.from('field_log').select('*')
      if (owner) query = query.eq('owner_id', owner)
      const { data, error } = await query.order('entry_date', { ascending: false })
      if (error) throw new Error(humanizeDb(error.message))
      return (data ?? []).map(fieldLogFromRow)
    },
    async save(input, id) {
      const uid = await myProfileId()
      if (!uid) throw new Error('Sessione scaduta.')
      const payload = {
        parcel_id: input.parcelId,
        booking_id: input.bookingId,
        entry_date: input.date,
        activity: input.activity.trim(),
        product: input.product,
        dose: input.dose,
        adversity: input.adversity,
        operator_name: input.operatorName,
        notes: input.notes
      }
      const { data, error } = id
        ? await supabase!.from('field_log').update(payload).eq('id', id).select('*').single()
        : await supabase!
            .from('field_log')
            .insert({ ...payload, owner_id: getActingAs() ?? uid })
            .select('*')
            .single()
      if (error) throw new Error(humanizeDb(error.message))
      return fieldLogFromRow(data)
    },
    async remove(id) {
      const { error } = await supabase!.from('field_log').delete().eq('id', id)
      if (error) throw new Error(humanizeDb(error.message))
    }
  },

  async publicOperators() {
    const { data, error } = await supabase!.rpc('public_operators')
    if (error) throw new Error(humanizeDb(error.message))
    return ((data ?? []) as any[]).map((row) => ({
      name: String(row.name ?? ''),
      verified: Boolean(row.verified),
      jobsDone: num(row.jobs_done ?? row.jobsDone),
      rating: row.rating == null ? null : num(row.rating),
      reviews: num(row.reviews),
      services: Array.isArray(row.services) ? row.services.map(String) : []
    })) as PublicOperator[]
  },

  photos: {
    async sign(path) {
      if (path.startsWith('data:') || path.startsWith('http')) return path
      const { data } = await supabase!.storage.from(bucketFor(path)).createSignedUrl(path, 3600)
      return data?.signedUrl ?? path
    },
    async upload(file, folder) {
      const { compressImage } = await import('./photos')
      const uid = (await myProfileId()) ?? 'anon'
      const blob = await compressImage(file)
      const path = `${uid}/${folder}/${crypto.randomUUID()}.jpg`
      const bucket = folder.startsWith('b/') ? 'work-photos' : 'parcel-photos'
      const { error } = await supabase!.storage
        .from(bucket)
        .upload(path, blob, { contentType: 'image/jpeg' })
      if (error) throw new Error(humanizeDb(error.message))
      return path
    }
  }
}