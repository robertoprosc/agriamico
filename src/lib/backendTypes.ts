import type {
  AdminKpis,
  AppNotification,
  AssistedRequest,
  AuditEntry,
  Booking,
  BookingActionName,
  BookingCost,
  BookingDeclineReason,
  BookingFull,
  ClusterOffer,
  CoeffFactor,
  CompanyInfo,
  DocumentKind,
  Invoice,
  Machine,
  NewParcelInput,
  OperatorDocument,
  OperatorListing,
  Parcel,
  PricingCoefficient,
  Profile,
  PublicOperator,
  Quote,
  RescheduleProposal,
  Review,
  Service,
  Settings,
  SharedBooking,
  WaitlistEntry,
  OwnClient,
  DirectJob,
  DirectJobInput,
  DirectJobStatus,
  PublicProposal,
  FieldLogEntry,
  FieldLogInput
} from './types'

export interface Backend {
  kind: 'demo' | 'supabase'
  auth: {
    getProfile(): Promise<Profile | null>
    signIn(email: string, password: string): Promise<{ error: string | null }>
    signOut(): Promise<void>
  }
  parcels: {
    list(): Promise<Parcel[]>
    get(id: string): Promise<Parcel | null>
    save(input: NewParcelInput, id?: string): Promise<Parcel>
    remove(id: string): Promise<void>
  }
  catalog: {
    services(): Promise<Service[]>
    coefficients(): Promise<PricingCoefficient[]>
    settings(): Promise<Settings>
  }
  quotes: {
    create(parcelId: string, serviceId: string): Promise<Quote>
    get(id: string): Promise<Quote | null>
  }
  bookings: {
    create(quoteId: string, start: string, end: string): Promise<Booking>
    get(id: string): Promise<BookingFull | null>
    forClient(): Promise<BookingFull[]>
    forOperator(): Promise<BookingFull[]>
    openForOperator(): Promise<OperatorListing[]>
    all(): Promise<BookingFull[]>
    action(id: string, action: BookingActionName, payload?: Record<string, unknown>): Promise<void>
    approve(id: string): Promise<void>
    clusterOffer(id: string): Promise<ClusterOffer>
    confirmCluster(id: string): Promise<ClusterOffer>
    decline(id: string, reason: BookingDeclineReason, note?: string): Promise<void>
    logEvent(id: string, type: string, payload?: Record<string, unknown>): Promise<void>
    requestSurcharge(id: string, amount: number, reason: string, photoPaths: string[]): Promise<void>
    decideSurcharge(surchargeId: string, accept: boolean): Promise<void>
    pendingReschedule(id: string): Promise<RescheduleProposal | null>
    proposeReschedule(id: string, start: string, end: string): Promise<void>
    respondReschedule(proposalId: string, accept: boolean): Promise<void>
    repeat(id: string): Promise<string>
    arrivedHere(id: string, lat: number, lng: number): Promise<{ distanceM: number }>
    saveVoiceNote(id: string, voiceNote: string): Promise<void>
    acceptTerms(id: string): Promise<void>
  }
  invoices: {
    forMe(): Promise<Invoice[]>
  }
  notifications: {
    list(): Promise<AppNotification[]>
    unreadCount(): Promise<number>
    markRead(id: string): Promise<void>
    markAllRead(): Promise<void>
  }
  reviews: {
    forBooking(bookingId: string): Promise<Review | null>
    forOperator(operatorId: string): Promise<Review[]>
    create(bookingId: string, rating: number, comment: string): Promise<void>
  }
  machines: {
    list(): Promise<Machine[]>
    save(input: Omit<Machine, 'id' | 'operatorId'>, id?: string): Promise<void>
    toggle(id: string, available: boolean): Promise<void>
    remove(id: string): Promise<void>
  }
  assisted: {
    request(input: { name: string; phone: string; comune: string; service: string; note?: string }): Promise<void>
    list(): Promise<AssistedRequest[]>
    markContacted(id: string): Promise<void>
    convert(input: {
      assistedId: string
      clientId: string
      parcelId: string
      serviceId: string
      start: string
      end: string
    }): Promise<string>
  }
  sharedBooking(token: string): Promise<SharedBooking | null>
  profile: {
    update(
      patch: Partial<
        Pick<
          Profile,
          'fullName' | 'companyName' | 'vatNumber' | 'phone' | 'baseLocation' | 'serviceRadiusKm'
        >
      >
    ): Promise<void>
    operators(): Promise<Profile[]>
    users(): Promise<Profile[]>
  }
  admin: {
    kpis(): Promise<AdminKpis>
    updateService(id: string, patch: Partial<Pick<Service, 'baseRateHa' | 'minCharge' | 'active'>>): Promise<void>
    updateCoefficient(factor: CoeffFactor, value: string, k: number): Promise<void>
    updateSettings(patch: Partial<Settings>): Promise<void>
    bookingCosts(bookingId: string): Promise<BookingCost | null>
    saveBookingCosts(bookingId: string, patch: Omit<BookingCost, 'bookingId' | 'updatedAt'>): Promise<void>
    costsSummary(): Promise<{ total: number; jobs: number }>
    noMachineRequests(): Promise<number>
    metrics(): Promise<Record<string, number>>
    auditList(): Promise<AuditEntry[]>
    log(action: string, entity: string, entityId?: string, payload?: Record<string, unknown>): Promise<void>
  }
  company: {
    people(): Promise<CompanyInfo>
    invite(role: 'admin' | 'field'): Promise<string>
    accept(code: string): Promise<string>
    /** Il titolare revoca un delegato; il delegato esce da un'azienda passando `ownerId`. */
    remove(memberId: string, ownerId?: string): Promise<void>
  }
  documents: {
    list(operatorId: string): Promise<OperatorDocument[]>
    upload(input: {
      operatorId: string
      kind: DocumentKind
      fileName: string
      expiresAt: string | null
      file?: File | null
      dataUrl?: string | null
    }): Promise<void>
    review(id: string, status: 'verified' | 'rejected', note?: string): Promise<void>
    url(document: OperatorDocument): Promise<string | null>
    verified(operatorId: string): Promise<boolean>
  }
  capacity: {
    daysOff(): Promise<string[]>
    toggleDayOff(day: string, off: boolean): Promise<void>
  }
  waitlist: {
    join(bookingId: string, note?: string): Promise<void>
    count(bookingId: string): Promise<number>
    list(): Promise<WaitlistEntry[]>
  }
  /** Gestionale del contoterzista (clienti e lavori propri, anche fuori piattaforma). */
  direct: {
    clients(): Promise<OwnClient[]>
    saveClient(input: Pick<OwnClient, 'name' | 'phone' | 'comune' | 'notes'>, id?: string): Promise<OwnClient>
    removeClient(id: string): Promise<void>
    jobs(): Promise<DirectJob[]>
    saveJob(input: DirectJobInput, id?: string): Promise<DirectJob>
    setStatus(id: string, status: DirectJobStatus): Promise<void>
    removeJob(id: string): Promise<void>
  }
  /** Proposta aperta dal link WhatsApp, senza account. */
  proposal(token: string): Promise<PublicProposal | null>
  respondProposal(token: string, response: 'accepted' | 'declined' | 'other_date', note?: string): Promise<void>
  /** Quaderno di campagna del committente. */
  fieldLog: {
    list(): Promise<FieldLogEntry[]>
    save(input: FieldLogInput, id?: string): Promise<FieldLogEntry>
    remove(id: string): Promise<void>
  }
  track(type: string, payload?: Record<string, unknown>): Promise<void>
  publicOperators(): Promise<PublicOperator[]>
  photos: {
    sign(path: string): Promise<string>
    upload(file: File, folder: string): Promise<string>
  }
  demo?: {
    reset(): Promise<void>
  }
}