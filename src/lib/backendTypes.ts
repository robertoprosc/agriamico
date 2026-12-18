import type {
  AdminKpis,
  AppNotification,
  AssistedRequest,
  Booking,
  BookingActionName,
  BookingCost,
  BookingDeclineReason,
  BookingFull,
  ClusterOffer,
  CoeffFactor,
  Invoice,
  Machine,
  NewParcelInput,
  OperatorListing,
  Parcel,
  PricingCoefficient,
  Profile,
  Quote,
  RescheduleProposal,
  Review,
  Service,
  Settings,
  SharedBooking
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
  }
  photos: {
    sign(path: string): Promise<string>
    upload(file: File, folder: string): Promise<string>
  }
  demo?: {
    reset(): Promise<void>
  }
}