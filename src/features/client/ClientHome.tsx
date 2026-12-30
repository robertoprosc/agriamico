import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import { useClientBookings, useParcels, useServices } from '../../lib/hooks'
import { cropLabels, dateIt, eur, ha, rangeIt, todayISO } from '../../lib/format'
import { Badge, Button, Card, EmptyState, Section, Skeleton, StatCard, StatusPill, cn } from '../../components/ui'
import { Icon, type IconName } from '../../components/Icon'
import { PolygonPreview } from '../../components/PolygonPreview'
import { ReadAloudButton } from '../../components/ReadAloudButton'
import { WeatherForecastCard } from '../../components/WeatherForecastCard'
import type { BookingFull } from '../../lib/types'
import { QuickBook } from '../../components/QuickBook'
import { SeasonCard } from '../../components/SeasonCard'
import { WeatherAlerts } from '../../components/WeatherAlerts'

function nextDecision(bookings: BookingFull[], parcelsCount: number) {
  const pendingSurcharge = bookings.find(
    (b) => b.status === 'assigned' && b.surcharges.some((s) => s.status === 'pending')
  )
  if (pendingSurcharge) {
    return {
      id: pendingSurcharge.id,
      eyebrow: 'Serve una decisione',
      title: 'Integrazione tariffaria da confermare',
      body: `${pendingSurcharge.operator?.companyName ?? 'L’operatore'} ha segnalato una difformità su ${
        pendingSurcharge.parcel?.name ?? 'una particella'
      }. Decidi se accettare l’importo extra.`,
      cta: 'Esamina la richiesta',
      to: `/c/bookings/${pendingSurcharge.id}`,
      icon: 'alert-triangle' as IconName
    }
  }
  const draft = bookings.find((b) => b.status === 'draft')
  if (draft) {
    return {
      id: draft.id,
      eyebrow: 'Passo successivo',
      title: 'Completa il pagamento simulato',
      body: `${draft.service?.name ?? 'Intervento'} su ${draft.parcel?.name ?? 'particella'}: blocca l’importo in garanzia per aprire la ricerca operatore.`,
      cta: 'Vai al checkout',
      to: `/c/checkout/${draft.id}`,
      icon: 'lock' as IconName
    }
  }
  const toApprove = bookings.find(
    (b) => b.status === 'completed' && !b.approvedAt
  )
  if (toApprove) {
    return {
      id: toApprove.id,
      eyebrow: 'Verifica conclusa',
      title: 'Approva il lavoro completato',
      body: `${toApprove.service?.name ?? 'Intervento'} su ${toApprove.parcel?.name ?? 'particella'}: controlla foto ed ettari e conferma la chiusura.`,
      cta: 'Verifica e approva',
      to: `/c/bookings/${toApprove.id}`,
      icon: 'check-circle' as IconName
    }
  }
  const inProgress = bookings.find((b) => b.status === 'in_progress')
  if (inProgress) {
    return {
      id: inProgress.id,
      eyebrow: 'Lavoro in corso',
      title: 'Segui l’intervento in campo',
      body: `${inProgress.operator?.companyName ?? 'Operatore'} sta lavorando su ${inProgress.parcel?.name ?? 'una particella'}. Timeline aggiornata in tempo reale.`,
      cta: 'Apri il cantiere',
      to: `/c/bookings/${inProgress.id}`,
      icon: 'tractor' as IconName
    }
  }
  if (parcelsCount === 0) {
    return {
      eyebrow: 'Inizia da qui',
      title: 'Disegna la tua prima particella',
      body: 'Traccia il perimetro sulla mappa satellitare, dichiara coltura, pendenza e accesso. Il preventivo è immediato.',
      cta: 'Disegna la particella',
      to: '/c/parcels/new',
      icon: 'map' as IconName
    }
  }
  return {
    eyebrow: 'Tutto in ordine',
    title: 'Prenota il prossimo intervento',
    body: 'Scegli una particella, il servizio e la finestra temporale: il prezzo parametrico è calcolato prima di prenotare.',
    cta: 'Scegli una particella',
    to: '/c/parcels',
    icon: 'plus' as IconName
  }
}

export default function ClientHome() {
  const { profile } = useAuth()
  const parcels = useParcels()
  const bookings = useClientBookings()
  const services = useServices()

  if (!profile) return null
  const today = todayISO()
  const active = (bookings.data ?? []).filter(
    (b) => !['completed', 'cancelled'].includes(b.status) || (b.status === 'completed' && !b.approvedAt)
  )
  const upcoming = (bookings.data ?? [])
    .filter((b) => b.windowEnd >= today || ['draft', 'open', 'assigned', 'in_progress'].includes(b.status))
    .sort((a, b) => a.windowStart.localeCompare(b.windowStart))
    .slice(0, 4)
  const decision = nextDecision(bookings.data ?? [], parcels.data?.length ?? 0)
  const totalHa = (parcels.data ?? []).reduce((sum, p) => sum + p.areaHa, 0)
  const pendingReview = (bookings.data ?? []).filter((b) => b.status === 'completed' && !b.approvedAt).length

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-secondary">
          {new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}
        </span>
        <h1 className="font-display text-[30px] font-semibold leading-tight tracking-[-0.4px] text-ink sm:text-[36px]">
          Buongiorno, {profile.fullName.split(' ')[0]}.
        </h1>
        <p className="text-sm text-muted">Cosa serve ai tuoi campi, in pochi tocchi.</p>
      </div>

      <WeatherAlerts parcels={parcels.data ?? []} bookings={bookings.data ?? []} />

      {/* Il riquadro scuro compare solo quando c'è una decisione vera da prendere. */}
      {'id' in decision && (
      <Card className="relative overflow-hidden border border-white/10 bg-brand text-on-brand">
        <div
          className="pointer-events-none absolute inset-0 opacity-80"
          style={{
            background:
              'radial-gradient(90% 130% at 100% 0%, rgba(169,209,162,0.22), transparent 55%), radial-gradient(70% 90% at 0% 100%, rgba(200,90,50,0.28), transparent 60%)'
          }}
        />
        <svg
          className="pointer-events-none absolute -right-6 -top-8 h-56 w-56 opacity-20"
          viewBox="0 0 200 200"
          aria-hidden="true"
        >
          <circle cx="100" cy="100" r="78" fill="none" stroke="#D3FCCA" strokeWidth="1.5" strokeDasharray="3 8" />
          <circle cx="100" cy="100" r="54" fill="none" stroke="#FFDBCF" strokeWidth="1.5" />
          <path d="M40 150 C 80 100, 120 170, 170 90" fill="none" stroke="#D3FCCA" strokeWidth="2" />
        </svg>
        <div className="relative z-10 flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="max-w-2xl space-y-1.5">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-on-primary-container">
              <Icon name={decision.icon} size={14} />
              {decision.eyebrow}
            </span>
            <h2 className="font-display text-[24px] font-semibold leading-tight sm:text-[28px]">{decision.title}</h2>
            <p className="max-w-xl text-[13px] leading-relaxed text-on-brand/80">{decision.body}</p>
          </div>
          <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:items-end">
            <Link to={decision.to} className="w-full sm:w-auto">
              <Button
                variant="cream"
                size="lg"
                iconRight="arrow-right"
                block
                className="sm:w-auto"
              >
                {decision.cta}
              </Button>
            </Link>
            <ReadAloudButton variant="cream" text={`${decision.title}. ${decision.body}`} />
          </div>
        </div>
      </Card>
      )}

      {parcels.isLoading || services.isLoading ? (
        <Skeleton className="h-48" />
      ) : (
        <QuickBook services={services.data ?? []} parcels={parcels.data ?? []} />
      )}

      <SeasonCard parcels={parcels.data ?? []} services={services.data ?? []} bookings={bookings.data ?? []} />

      <WeatherForecastCard
        points={(parcels.data ?? [])
          .filter((parcel) => parcel.centroid && parcel.centroid.lat != null)
          .map((parcel) => ({
            id: parcel.id,
            title: parcel.name,
            subtitle: parcel.comune,
            lat: parcel.centroid.lat,
            lng: parcel.centroid.lng
          }))}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Particelle" value={String(parcels.data?.length ?? 0)} hint={ha(totalHa)} icon="map" tone="primary" />
        <StatCard label="Interventi attivi" value={String(active.length)} hint={`${pendingReview} da approvare`} icon="tractor" tone="warning" />
        <StatCard
          label="Bloccati in garanzia"
          value={eur(
            (bookings.data ?? [])
              .filter((b) => b.payment === 'escrow_held')
              .reduce((sum, b) => sum + b.total + b.clientFee, 0)
          )}
          hint="Importi bloccati"
          icon="lock"
          tone="info"
        />
        <StatCard
          label="Completati"
          value={String((bookings.data ?? []).filter((b) => b.status === 'completed').length)}
          hint="Con fattura dimostrativa"
          icon="check-circle"
          tone="success"
        />
      </div>

      <Section
        title="I miei terreni"
        icon="map"
        description={`${parcels.data?.length ?? 0} particelle · ${ha(totalHa)}`}
        action={
          <Link to="/c/parcels">
            <Button variant="ghost" size="sm" iconRight="arrow-right">
              Tutti i terreni
            </Button>
          </Link>
        }
      >
        {parcels.isLoading ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
          </div>
        ) : parcels.data?.length ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {parcels.data.slice(0, 4).map((parcel) => (
              <Card key={parcel.id} className="flex items-stretch gap-3 p-3 transition-shadow hover:shadow-lift">
                <PolygonPreview points={parcel.polygon} className="h-auto w-24 shrink-0 rounded-sm" />
                <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-[14px] font-bold text-ink">{parcel.name}</p>
                      <span className="shrink-0 font-mono text-[11px] text-muted">{ha(parcel.areaHa)}</span>
                    </div>
                    <p className="truncate text-[11px] text-muted">
                      {parcel.comune} · {cropLabels[parcel.crop]}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-outline">
                      Fg. {parcel.foglio} / P.lla {parcel.particella}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="neutral">Pend. {parcel.slope}</Badge>
                    <div className="flex items-center gap-1">
                      <Link to={`/c/parcels/${parcel.id}`} aria-label={`Modifica ${parcel.name}`}>
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-low text-primary hover:bg-surface-high">
                          <Icon name="edit" size={15} />
                        </span>
                      </Link>
                      <Link to={`/c/quote/${parcel.id}`} aria-label={`Preventivo per ${parcel.name}`}>
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-on-primary hover:bg-primary-container">
                          <Icon name="euro" size={15} />
                        </span>
                      </Link>
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState
            icon="map"
            title="Nessuna particella ancora"
            description="Disegna il primo perimetro sulla mappa: bastano tre clic per ottenere un preventivo."
            action={
              <Link to="/c/parcels/new">
                <Button icon="plus">Disegna la prima particella</Button>
              </Link>
            }
          />
        )}
      </Section>

      <Section
        title="Prossimi interventi"
        icon="calendar"
        description={`${upcoming.length} in agenda`}
        action={
          <Link to="/c/bookings">
            <Button variant="ghost" size="sm" iconRight="arrow-right">
              Tutti gli interventi
            </Button>
          </Link>
        }
      >
        {bookings.isLoading ? (
          <Skeleton className="h-40" />
        ) : upcoming.length ? (
          <div className="space-y-2">
            {upcoming.map((booking) => (
              <Card key={booking.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5 sm:flex-nowrap">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-variant text-primary">
                  <Icon name="tractor" size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-bold text-ink">
                    {booking.service?.name ?? 'Intervento'} · {booking.parcel?.name ?? ''}
                  </p>
                  <p className="truncate text-[11px] text-muted">
                    {rangeIt(booking.windowStart, booking.windowEnd)} · {booking.parcel?.comune ?? ''} ·{' '}
                    {ha(booking.parcel?.areaHa)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="hidden font-mono text-[12px] font-semibold text-ink tabular-nums sm:block">
                    {eur(booking.total + booking.clientFee)}
                  </span>
                  <StatusPill status={booking.status} />
                  <Link to={`/c/bookings/${booking.id}`} aria-label="Apri intervento">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-low text-primary hover:bg-surface-high">
                      <Icon name="eye" size={15} />
                    </span>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState
            icon="calendar"
            title="Nessun intervento in agenda"
            description="Quando prenoti una finestra, la trovi qui con lo stato aggiornato."
            action={
              <Link to="/c/parcels">
                <Button variant="outline" icon="plus">
                  Prenota un intervento
                </Button>
              </Link>
            }
          />
        )}
      </Section>

      <p className="pb-2 text-center text-[10px] text-muted">
        Dati aggiornati · pagamenti e fatturazione simulati in questa fase
      </p>
    </div>
  )
}