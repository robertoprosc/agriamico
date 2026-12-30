export type Role = 'committente' | 'contoterzista' | 'admin'

export type CropType =
  | 'olivo_tradizionale'
  | 'olivo_intensivo'
  | 'vite_tendone'
  | 'vite_spalliera'
  | 'seminativo'
  | 'altro'

export type SlopeClass = 'pianeggiante' | 'lieve' | 'media' | 'forte'
export type StoneClass = 'assente' | 'moderata' | 'alta'
export type BookingStatus =
  | 'draft'
  | 'open'
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'disputed'
export type PaymentStatus = 'unpaid' | 'escrow_held' | 'released' | 'refunded'
export type SurchargeStatus = 'pending' | 'accepted' | 'rejected'
export type CoeffFactor = 'slope' | 'stone' | 'crop' | 'gate'
export type ServiceCategory = 'trattamenti' | 'trinciatura' | 'potatura' | 'raccolta' | 'lavorazione'

export interface LatLng {
  lat: number
  lng: number
}

export interface Profile {
  id: string
  role: Role
  email: string
  fullName: string
  companyName: string | null
  vatNumber: string | null
  phone: string | null
  baseLocation: LatLng | null
  serviceRadiusKm: number
  createdAt: string
}

export interface Parcel {
  id: string
  ownerId: string
  name: string
  comune: string
  provincia: string
  foglio: string
  particella: string
  polygon: LatLng[]
  centroid: LatLng
  areaHa: number
  crop: CropType
  slope: SlopeClass
  stoniness: StoneClass
  gateWidthM: number | null
  notes: string
  photoPaths: string[]
  createdAt: string
}

export interface Service {
  id: string
  code: string
  name: string
  category: ServiceCategory
  baseRateHa: number
  minCharge: number
  active: boolean
}

export interface PricingCoefficient {
  factor: CoeffFactor
  value: string
  k: number
}

export interface Settings {
  feeClientPct: number
  feeOperatorPct: number
  transferEurPerKm: number
  transferFreeKm: number
  quoteValidityDays: number
  clusterDiscountSecondPct: number
  clusterDiscountThirdPct: number
  clusterDiscountCapEur: number
  operatorDailyCapacity: number
}

export type BookingDeclineReason = 'no_machine' | 'too_far' | 'not_available' | 'other'

export interface ClusterOffer {
  eligible: boolean
  applied: boolean
  rank: number
  pct: number
  discount: number
  transfer: number
  cap: number
  already: number
  total?: number
}

export interface BookingCost {
  bookingId: string
  pspFee: number
  sdiFee: number
  supportFee: number
  otherFee: number
  notes: string | null
  updatedAt: string
}

export interface RescheduleProposal {
  id: string
  bookingId: string
  proposedBy: string
  newStart: string
  newEnd: string
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled'
  createdAt: string
}

export interface AssistedRequest {
  id: string
  name: string
  phone: string
  comune: string | null
  service: string | null
  note: string | null
  status: 'new' | 'contacted' | 'done'
  createdAt: string
  createdBookingId?: string | null
}

export interface SharedBooking {
  id: string
  status: string
  payment: string
  windowStart: string
  windowEnd: string
  total: number
  service: string | null
  comune: string | null
  areaHa: number | null
  crop: string | null
  operatorName: string | null
  operatorPhone: string | null
  clientFirstName: string | null
  events: { type: string; createdAt: string }[]
}

export interface QuoteBreakdown {
  baseRateHa: number
  areaHa: number
  kSlope: number
  kStone: number
  kCrop: number
  kGate: number
  subtotal: number
  distanceKm: number
  transferCost: number
  minCharge: number
}

export interface Quote {
  id: string
  requesterId: string
  parcelId: string
  serviceId: string
  areaHa: number
  breakdown: QuoteBreakdown
  total: number
  clientFee: number
  operatorFee: number
  validUntil: string
  createdAt: string
}

export interface Booking {
  id: string
  quoteId: string
  parcelId: string
  serviceId: string
  clientId: string
  operatorId: string | null
  windowStart: string
  windowEnd: string
  status: BookingStatus
  payment: PaymentStatus
  total: number
  clientFee: number
  operatorFee: number
  clusterHint: string | null
  approvedAt: string | null
  createdAt: string
  updatedAt: string
  clusterDiscountEur?: number
  clusterDiscountPct?: number | null
  clusterConfirmedAt?: string | null
  shareToken?: string
  termsAcceptedAt?: string | null
}

export interface BookingEvent {
  id: string
  bookingId: string
  actorId: string | null
  type: string
  payload: Record<string, unknown>
  createdAt: string
}

export interface WorkProof {
  id: string
  bookingId: string
  areaDoneHa: number | null
  startedAt: string | null
  endedAt: string | null
  photoPaths: string[]
  notes: string
  voiceNote?: string | null
}

export interface SurchargeRequest {
  id: string
  bookingId: string
  amount: number
  reason: string
  photoPaths: string[]
  status: SurchargeStatus
  createdAt: string
}

export interface Invoice {
  id: string
  bookingId: string
  number: string
  issuedBy: string
  issuedTo: string
  netAmount: number
  platformFee: number
  issuedAt: string
}

export interface Machine {
  id: string
  operatorId: string
  serviceId: string
  name: string
  widthM: number | null
  tracked: boolean
  available: boolean
}

export interface BookingFull extends Booking {
  parcel: Parcel | null
  service: Service | null
  client: Profile | null
  operator: Profile | null
  events: BookingEvent[]
  proof: WorkProof | null
  surcharges: SurchargeRequest[]
  invoice: Invoice | null
}

export interface OperatorListing extends BookingFull {
  distanceKm: number
  clusterCount: number
  /** raggio della zona mostrata finché la posizione esatta non è rivelata */
  zoneRadiusM: number | null
}

export interface AdminKpis {
  total: number
  byStatus: Record<BookingStatus, number>
  gmv: number
  fees: number
  openWithoutOperator: number
  avgAssignmentHours: number | null
  operators: number
  clients: number
}

export interface NewParcelInput {
  name: string
  comune: string
  provincia: string
  foglio: string
  particella: string
  polygon: LatLng[]
  areaHa: number
  crop: CropType
  slope: SlopeClass
  stoniness: StoneClass
  gateWidthM: number | null
  notes: string
  photoPaths: string[]
}

export type BookingActionName =
  | 'pay'
  | 'cancel'
  | 'accept'
  | 'assign'
  | 'start'
  | 'complete'
  | 'dispute'
  | 'resolve'

export interface AppNotification {
  id: string
  profileId: string
  type: string
  title: string
  body: string | null
  bookingId: string | null
  readAt: string | null
  createdAt: string
}

export interface Review {
  id: string
  bookingId: string
  clientId: string
  operatorId: string
  rating: number
  comment: string | null
  createdAt: string
}

export interface CompanyInfo {
  owner: { id: string; name: string; role: string } | null
  companies: { ownerId: string; ownerName: string; role: string }[]
  members: { id: string; name: string; role: string }[]
}

export type DocumentKind = 'visura' | 'rc' | 'durc' | 'patentino'

export interface OperatorDocument {
  id: string
  operatorId: string
  kind: DocumentKind
  fileName: string | null
  storagePath: string | null
  dataUrl: string | null
  expiresAt: string | null
  status: 'pending' | 'verified' | 'rejected'
  note: string | null
  uploadedAt: string
  reviewedAt: string | null
}

export interface WaitlistEntry {
  id: string
  bookingId: string
  profileId: string
  note: string | null
  createdAt: string
}

export interface AuditEntry {
  id: number
  actorId: string | null
  action: string
  entity: string
  entityId: string | null
  payload: Record<string, unknown> | null
  createdAt: string
}

export interface PublicOperator {
  name: string
  verified: boolean
  jobsDone: number
  rating: number | null
  reviews: number
  services: string[]
}

/* ------------------------------------------------------------------ */
/* Gestionale del contoterzista: clienti propri e lavori diretti       */
/* (anche fuori piattaforma). In fase di test nessun incasso reale:    */
/* «incassato» è solo un segno che mette l'operatore.                  */
/* ------------------------------------------------------------------ */
export interface OwnClient {
  id: string
  operatorId: string
  name: string
  phone: string | null
  comune: string | null
  notes: string | null
  createdAt: string
}

export type DirectJobStatus = 'proposed' | 'confirmed' | 'done' | 'paid' | 'cancelled'

export interface DirectJob {
  id: string
  operatorId: string
  clientId: string | null
  serviceName: string
  place: string | null
  areaHa: number | null
  date: string
  price: number | null
  status: DirectJobStatus
  hours: number | null
  fuelEur: number | null
  notes: string | null
  token: string
  clientResponse: 'accepted' | 'declined' | 'other_date' | null
  clientNote: string | null
  respondedAt: string | null
  doneAt: string | null
  paidAt: string | null
  createdAt: string
}

export type DirectJobInput = Pick<
  DirectJob,
  'clientId' | 'serviceName' | 'place' | 'areaHa' | 'date' | 'price' | 'hours' | 'fuelEur' | 'notes'
>

/** Quello che vede chi apre il link della proposta (senza account). */
export interface PublicProposal {
  token: string
  operatorName: string
  operatorPhone: string | null
  clientName: string | null
  serviceName: string
  place: string | null
  areaHa: number | null
  date: string
  price: number | null
  status: DirectJobStatus
  clientResponse: DirectJob['clientResponse']
  clientNote: string | null
}

/* ------------------------------------------------------------------ */
/* Quaderno di campagna (registro dei trattamenti)                     */
/* ------------------------------------------------------------------ */
export interface FieldLogEntry {
  id: string
  ownerId: string
  parcelId: string | null
  bookingId: string | null
  date: string
  activity: string
  product: string | null
  dose: string | null
  adversity: string | null
  operatorName: string | null
  notes: string | null
  createdAt: string
}

export type FieldLogInput = Omit<FieldLogEntry, 'id' | 'ownerId' | 'createdAt'>
