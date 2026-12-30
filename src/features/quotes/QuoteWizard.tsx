import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { backend } from '../../lib/backend'
import { qk, useParcel, useServices } from '../../lib/hooks'
import type { Quote, Service } from '../../lib/types'
import {
  addDaysISO,
  cropLabels,
  dateIt,
  dateShort,
  eur,
  ha,
  rangeIt,
  slopeLabels,
  stoneLabels,
  todayISO
} from '../../lib/format'
import { Badge, Button, Card, EmptyState, Field, PageHeader, Section, Spinner, cn, useToast } from '../../components/ui'
import { Icon, type IconName } from '../../components/Icon'
import { PolygonPreview } from '../../components/PolygonPreview'
import { QuoteBreakdown } from '../../components/QuoteBreakdown'

const serviceIcons: Record<string, IconName> = {
  trattamenti: 'drone',
  trinciatura: 'scissors',
  potatura: 'scissors',
  raccolta: 'wheat',
  lavorazione: 'tractor'
}

const serviceBlurbs: Record<string, string> = {
  trattamenti: 'Precisione satellitare, tracciabilità del trattamento.',
  trinciatura: 'Obbligo antincendio e gestione Xylella.',
  potatura: 'Meno ore uomo, taglio uniforme.',
  raccolta: 'Scuotitore e squadra con mezzo.',
  lavorazione: 'Aratura, fresatura e preparazione del letto di semina.'
}

/** Finestra proposta da «quando»: questa settimana o la prossima (da lunedì). */
function presetWindow(when: string | null): [string, string] | null {
  if (when === 'week') return [addDaysISO(1), addDaysISO(5)]
  if (when === 'next') {
    const day = new Date().getDay()
    const toMonday = ((8 - day) % 7) || 7
    return [addDaysISO(toMonday), addDaysISO(toMonday + 4)]
  }
  return null
}

export default function QuoteWizard() {
  const { parcelId } = useParams()
  const [params] = useSearchParams()
  const presetService = params.get('service')
  const preset = presetWindow(params.get('when'))
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const parcelQuery = useParcel(parcelId)
  const servicesQuery = useServices()
  // Arrivando dalla home con il servizio già scelto si parte direttamente dalla data.
  const [step, setStep] = useState<1 | 2 | 3>(presetService ? 2 : 1)
  const [serviceId, setServiceId] = useState<string | null>(presetService)
  const [start, setStart] = useState(preset?.[0] ?? addDaysISO(2))
  const [end, setEnd] = useState(preset?.[1] ?? addDaysISO(4))
  const [quote, setQuote] = useState<Quote | null>(null)
  const [busy, setBusy] = useState<'quote' | 'booking' | null>(null)

  const parcel = parcelQuery.data
  const services = servicesQuery.data ?? []
  const selectedService = useMemo(
    () => services.find((service) => service.id === serviceId) ?? null,
    [services, serviceId]
  )

  if (parcelQuery.isLoading || servicesQuery.isLoading) return <Spinner label="Preparo il preventivatore" />
  if (!parcel) {
    return (
      <EmptyState
        icon="map"
        title="Particella non disponibile"
        description="Non esiste oppure non appartiene al tuo account."
        action={
          <Link to="/c/parcels">
            <Button variant="outline">Torna ai terreni</Button>
          </Link>
        }
      />
    )
  }

  const dateError =
    end < start ? 'La data di fine non può precedere l’inizio.' : start < todayISO() ? 'La finestra non può iniziare nel passato.' : null

  async function goToSummary() {
    if (!selectedService) {
      toast('Scegli un servizio.', 'error')
      return
    }
    if (dateError) {
      toast(dateError, 'error')
      return
    }
    setBusy('quote')
    try {
      if (quote && quote.serviceId === selectedService.id) {
        setStep(3)
        return
      }
      const created = await backend.quotes.create(parcel!.id, selectedService.id)
      setQuote(created)
      setStep(3)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Preventivo non disponibile.', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function book() {
    if (!quote) return
    setBusy('booking')
    try {
      const booking = await backend.bookings.create(quote.id, start, end)
      await queryClient.invalidateQueries({ queryKey: qk.clientBookings })
      navigate(`/c/checkout/${booking.id}`)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Prenotazione non riuscita.', 'error')
    } finally {
      setBusy(null)
    }
  }

  const steps = [
    { n: 1, label: 'Servizio' },
    { n: 2, label: 'Finestra' },
    { n: 3, label: 'Riepilogo' }
  ] as const

  return (
    <div className="space-y-4">
      <PageHeader
        back={
          <Link to="/c/parcels" className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary">
            <Icon name="arrow-left" size={14} /> I miei terreni
          </Link>
        }
        eyebrow="Preventivo parametrico"
        title={parcel.name}
        subtitle={`${parcel.comune} · ${ha(parcel.areaHa)} · ${cropLabels[parcel.crop]} · pendenza ${slopeLabels[parcel.slope].toLowerCase()}`}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7 xl:col-span-8">
          <Card className="p-4">
            <div className="mb-5 flex items-center justify-between gap-2">
              {steps.map((item, index) => {
                const active = step === item.n
                const done = step > item.n
                return (
                  <div key={item.n} className="flex flex-1 items-center gap-2">
                    <span
                      className={cn(
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                        active ? 'bg-primary text-on-primary' : done ? 'bg-success text-white' : 'bg-surface-high text-muted'
                      )}
                    >
                      {done ? <Icon name="check" size={13} /> : item.n}
                    </span>
                    <span className={cn('text-[11px] font-semibold', active ? 'text-ink' : 'text-muted')}>
                      {item.label}
                    </span>
                    {index < steps.length - 1 && <span className="h-px flex-1 bg-outline-variant" />}
                  </div>
                )
              })}
            </div>

            {step === 1 && (
              <div className="space-y-3">
                <Section title="1. Scegli il servizio" icon="wrench" description="Mezzo e operatore inclusi, mai sola manodopera">
                  <div className="grid gap-2 sm:grid-cols-2">
                    {services.map((service) => {
                      const active = service.id === serviceId
                      return (
                        <button
                          key={service.id}
                          type="button"
                          onClick={() => {
                            setServiceId(service.id)
                            setQuote(null)
                          }}
                          className={cn(
                            'flex flex-col gap-1.5 rounded-md border-2 p-3 text-left transition-colors',
                            active
                              ? 'border-primary bg-surface-lowest shadow-soft'
                              : 'border-hairline-strong bg-surface-low hover:border-primary/30'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                'flex h-9 w-9 items-center justify-center rounded-full',
                                active ? 'bg-primary text-on-primary' : 'bg-surface-variant text-primary'
                              )}
                            >
                              <Icon name={serviceIcons[service.category] ?? 'tractor'} size={18} />
                            </span>
                            <span className="font-mono text-[12px] font-semibold text-primary tabular-nums">
                              da {eur(service.baseRateHa)}/ha
                            </span>
                          </div>
                          <span className="text-[14px] font-bold text-ink">{service.name}</span>
                          <span className="text-[11px] leading-snug text-muted">
                            {serviceBlurbs[service.category] ?? 'Servizio chiavi in mano.'}
                          </span>
                          <span className="mt-0.5 font-mono text-[10px] text-outline">
                            minimo {eur(service.minCharge)}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </Section>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <Section title="2. Finestra temporale" icon="calendar" description="Indicativa: l’operatore conferma l’avvio">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Dal" required>
                      <input
                        type="date"
                        className="field-input"
                        min={todayISO()}
                        value={start}
                        onChange={(e) => {
                          setStart(e.target.value)
                          setQuote(null)
                        }}
                      />
                    </Field>
                    <Field label="Al" required>
                      <input
                        type="date"
                        className="field-input"
                        min={start || todayISO()}
                        value={end}
                        onChange={(e) => setEnd(e.target.value)}
                      />
                    </Field>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {[
                      { label: 'Domani +2 gg', s: addDaysISO(1), e: addDaysISO(2) },
                      { label: 'Prossima settimana', s: addDaysISO(7), e: addDaysISO(9) },
                      { label: 'Tra 15 giorni', s: addDaysISO(15), e: addDaysISO(17) }
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setStart(preset.s)
                          setEnd(preset.e)
                        }}
                        className={cn(
                          'rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors',
                          start === preset.s && end === preset.e
                            ? 'border-primary bg-primary text-on-primary'
                            : 'border-hairline-strong bg-surface-lowest text-ink hover:border-primary/40'
                        )}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  {dateError && (
                    <p className="mt-3 flex items-center gap-1.5 rounded-sm bg-error-container px-3 py-2 text-[12px] text-on-error-container">
                      <Icon name="alert-circle" size={14} /> {dateError}
                    </p>
                  )}
                  <p className="mt-2 text-[11px] leading-relaxed text-muted">
                    La finestra dura {Math.max(1, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86_400_000) + 1)} giorni.
                    Se la finestra si sovrappone a un cantiere vicino, l’admin può suggerire un cluster entro 3 km.
                  </p>
                </Section>
              </div>
            )}

            {step === 3 && quote && selectedService && (
              <div className="space-y-4">
                <Section title="3. Riepilogo trasparente" icon="check-circle" description="Nessun costo nascosto">
                  <div className="rounded-md bg-primary p-4 text-on-primary">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-on-primary-container">
                      Totale da bloccare in garanzia
                    </p>
                    <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
                      <p className="font-display text-[38px] font-semibold leading-none tabular-nums">
                        {eur(quote.total + quote.clientFee)}
                      </p>
                      <p className="text-[11px] text-on-primary/75">
                        servizio {eur(quote.total)} + trattenuta {eur(quote.clientFee)}
                      </p>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                      <span className="rounded-full bg-on-primary/10 px-2.5 py-1">
                        {selectedService.name}
                      </span>
                      <span className="rounded-full bg-on-primary/10 px-2.5 py-1">
                        {parcel.photoPaths.length >= 3 ? 'Prezzo confermato' : 'Stima da verificare'}
                      </span>
                      <span className="rounded-full bg-on-primary/10 px-2.5 py-1">
                        {rangeIt(start, end)}
                      </span>
                      <span className="rounded-full bg-on-primary/10 px-2.5 py-1">
                        valido fino al {dateIt(quote.validUntil)}
                      </span>
                    </div>
                    {parcel.photoPaths.length < 3 && (
                      <p className="mt-3 rounded-sm bg-warning/15 px-3 py-2 text-[11px] leading-relaxed text-ink">
                        Nessuna foto allegata: il prezzo è una stima. Aggiungi 3 foto alla particella (varco, filare,
                        suolo) per renderlo confermato.
                      </p>
                    )}
                  </div>

                  <QuoteBreakdown
                    breakdown={quote.breakdown}
                    total={quote.total}
                    clientFee={quote.clientFee}
                    operatorFee={quote.operatorFee}
                    open
                  />

                  <div className="flex flex-col gap-2 rounded-sm border border-hairline bg-surface-low p-3 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between">
                    <span className="flex items-center gap-1.5">
                      <Icon name="shield" size={14} className="text-success" />
                      L’importo resta bloccato finché non approvi il lavoro.
                    </span>
                    <span className="font-mono">{ha(quote.areaHa)}</span>
                  </div>
                </Section>
              </div>
            )}

            <div className="mt-5 flex flex-col-reverse gap-2 border-t border-outline-variant pt-4 sm:flex-row sm:justify-between">
              {step === 1 ? (
                <Link to="/c/parcels">
                  <Button variant="ghost" icon="arrow-left">
                    Annulla
                  </Button>
                </Link>
              ) : (
                <Button
                  variant="ghost"
                  icon="arrow-left"
                  onClick={() => setStep((current) => (current === 3 ? 2 : 1))}
                >
                  Indietro
                </Button>
              )}

              {step === 1 && (
                <Button
                  iconRight="arrow-right"
                  disabled={!serviceId}
                  onClick={() => setStep(2)}
                >
                  Scegli la finestra
                </Button>
              )}
              {step === 2 && (
                <Button
                  iconRight="arrow-right"
                  onClick={() => void goToSummary()}
                  loading={busy === 'quote'}
                  disabled={!serviceId || !!dateError}
                >
                  Calcola il preventivo
                </Button>
              )}
              {step === 3 && (
                <Button
                  icon="lock"
                  onClick={() => void book()}
                  loading={busy === 'booking'}
                  size="lg"
                >
                  Prenota e blocca {quote ? eur(quote.total + quote.clientFee) : ''}
                </Button>
              )}
            </div>
          </Card>
        </div>

        <aside className="space-y-4 lg:col-span-5 xl:col-span-4">
          <Card className="overflow-hidden">
            <PolygonPreview points={parcel.polygon} className="h-32 w-full" />
            <div className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-body text-[14px] font-bold text-ink">{parcel.name}</h2>
                  <p className="text-[11px] text-muted">
                    {parcel.comune} ({parcel.provincia})
                  </p>
                </div>
                <span className="font-mono text-[11px] text-outline">
                  Fg. {parcel.foglio}/{parcel.particella}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <SummaryRow label="Superficie" value={ha(parcel.areaHa)} />
                <SummaryRow label="Coltura" value={cropLabels[parcel.crop]} />
                <SummaryRow label="Pendenza" value={slopeLabels[parcel.slope]} />
                <SummaryRow label="Pietrosità" value={stoneLabels[parcel.stoniness]} />
                <SummaryRow
                  label="Varco"
                  value={parcel.gateWidthM != null ? `${parcel.gateWidthM.toLocaleString('it-IT')} m` : 'n.d.'}
                />
                <SummaryRow label="Foto" value={`${parcel.photoPaths.length} allegate`} />
              </div>
              {parcel.notes && <p className="rounded-sm bg-surface-low px-2.5 py-2 text-[11px] text-muted">{parcel.notes}</p>}
            </div>
          </Card>

          <Card className="p-4">
            <h3 className="text-[12px] font-bold text-ink">Cosa succede dopo</h3>
            <ol className="mt-2 space-y-2">
              {[
                { icon: 'lock' as IconName, text: 'Blocchi l’importo in garanzia (simulazione).' },
                { icon: 'list' as IconName, text: 'La richiesta entra nella bacheca degli operatori.' },
                { icon: 'check' as IconName, text: 'Un operatore accetta e apre il cantiere.' },
                { icon: 'camera' as IconName, text: 'A fine lavoro controlli foto ed ettari, poi approvi.' }
              ].map((item) => (
                <li key={item.text} className="flex items-start gap-2 text-[11px] text-muted">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-variant text-primary">
                    <Icon name={item.icon} size={12} />
                  </span>
                  {item.text}
                </li>
              ))}
            </ol>
          </Card>

          <div className="rounded-md border border-hairline bg-surface-low px-4 py-3 text-[11px] leading-relaxed text-muted">
            <p className="flex items-center gap-1.5 font-semibold text-ink">
              <Icon name="shield" size={14} className="text-primary" />
              Servizio chiavi in mano
            </p>
            <p className="mt-1">
              Contratto d’opera con mezzo e operatore (Art. 2222 c.c.). Il preventivo è valido{' '}
              {quote ? `fino al ${dateShort(quote.validUntil)}` : '7 giorni'} e non include IVA.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-sm bg-surface-low px-2 py-1.5">
      <p className="text-[9px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="truncate text-[11px] font-semibold text-ink">{value}</p>
    </div>
  )
}