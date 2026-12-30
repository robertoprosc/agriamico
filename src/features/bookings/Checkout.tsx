import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { backend } from '../../lib/backend'
import { useBooking } from '../../lib/hooks'
import { qk } from '../../lib/hooks'
import { dateIt, eur, ha, rangeIt } from '../../lib/format'
import { Badge, Button, Card, EmptyState, PageHeader, Section, Spinner, cn, useToast } from '../../components/ui'
import { Icon, type IconName } from '../../components/Icon'
import { QuoteBreakdown } from '../../components/QuoteBreakdown'
import { useConfirm } from '../../components/confirm'

const escrowSteps: { icon: IconName; title: string; body: string }[] = [
  { icon: 'lock', title: 'Blocchi l’importo', body: 'La cifra non viene incassata: resta bloccata in garanzia.' },
  { icon: 'tractor', title: 'L’operatore esegue', body: 'Foto e ettari vengono registrati a fine intervento.' },
  { icon: 'check-circle', title: 'Tu approvi', body: 'Solo dopo la tua verifica l’importo viene rilasciato.' }
]

export default function Checkout() {
  const { bookingId } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const confirm = useConfirm()
  const bookingQuery = useBooking(bookingId)
  const booking = bookingQuery.data
  const quoteQuery = useQuery({
    queryKey: ['quote', booking?.quoteId],
    queryFn: () => backend.quotes.get(booking!.quoteId),
    enabled: Boolean(booking?.quoteId)
  })
  const [accepted, setAccepted] = useState(false)
  const [paying, setPaying] = useState(false)

  if (bookingQuery.isLoading) return <Spinner label="Preparo il checkout" />
  if (!booking) {
    return (
      <EmptyState
        icon="file"
        title="Prenotazione non trovata"
        description="Potrebbe essere stata annullata o non appartenere al tuo account."
        action={
          <Link to="/c/bookings">
            <Button variant="outline">Torna agli interventi</Button>
          </Link>
        }
      />
    )
  }
  if (booking.status !== 'draft') {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Checkout" title="Pagamento già completato" />
        <Card className="flex flex-col items-start gap-3 p-5">
          <Badge tone="success" icon="check-circle">
            Importo in garanzia
          </Badge>
          <p className="text-sm text-muted">
            La prenotazione è nello stato “{booking.status}”. Puoi seguirla dalla pagina dell’intervento.
          </p>
          <Link to={`/c/bookings/${booking.id}`}>
            <Button iconRight="arrow-right">Apri l’intervento</Button>
          </Link>
        </Card>
      </div>
    )
  }

  const quote = quoteQuery.data
  const totalToBlock = booking.total + booking.clientFee

  async function pay() {
    setPaying(true)
    try {
      await backend.bookings.action(booking!.id, 'pay')
      await backend.bookings.acceptTerms(booking!.id).catch(() => undefined)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.booking(booking!.id) }),
        queryClient.invalidateQueries({ queryKey: qk.clientBookings }),
        queryClient.invalidateQueries({ queryKey: ['bookings', 'open'] })
      ])
      toast('Importo bloccato in garanzia. Cerchiamo un operatore.', 'success')
      navigate(`/c/bookings/${booking!.id}`)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Pagamento non riuscito.', 'error')
    } finally {
      setPaying(false)
    }
  }

  async function cancel() {
    if (
      !(await confirm({
        title: 'Annullare la prenotazione?',
        body: 'Il preventivo resta valido fino alla scadenza e l’importo bloccato viene rimborsato.',
        confirmLabel: 'Annulla prenotazione',
        cancelLabel: 'Torna indietro',
        tone: 'danger'
      }))
    )
      return
    try {
      await backend.bookings.action(booking!.id, 'cancel')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.booking(booking!.id) }),
        queryClient.invalidateQueries({ queryKey: qk.clientBookings })
      ])
      toast('Prenotazione annullata.', 'success')
      navigate('/c/bookings')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Annullamento non riuscito.', 'error')
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        back={
          <Link to={`/c/quote/${booking.parcelId}`} className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary">
            <Icon name="arrow-left" size={14} /> Torna al preventivo
          </Link>
        }
        eyebrow="Checkout · importo in garanzia"
        title="Conferma contratto d’opera e blocca l’importo"
        subtitle="Pagamento simulato nell’MVP: nessun addebito reale, ma stesso flusso di stati della garanzia."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Card className="p-4">
            <Section title="Inquadramento legale" icon="scale" description="Art. 2222 c.c. · D.Lgs. 99/2004">
              <div className="rounded-sm bg-surface-low p-3 text-[12px] leading-relaxed text-muted">
                <p>
                  Stai acquistando un <strong className="text-ink">servizio chiavi in mano con mezzo e operatore</strong>,
                  non manodopera a chiamata. Il contoterzista opera con la propria organizzazione e i propri mezzi; la
                  piattaforma facilita incontro, tracciamento e pagamento.
                </p>
                <p className="mt-2">
                  La finestra è indicativa. Eventuali difformità del terreno vanno segnalate dall’operatore con foto e
                  importo, e richiedono la tua accettazione prima dell’avvio.
                </p>
              </div>
            </Section>
          </Card>

          <Card className="p-4">
            <Section title="Finestra di esecuzione" icon="calendar">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-hairline bg-surface-lowest px-3 py-2.5">
                <div>
                  <p className="text-[13px] font-bold text-ink">{rangeIt(booking.windowStart, booking.windowEnd)}</p>
                  <p className="text-[11px] text-muted">
                    {dateIt(booking.windowStart)} → {dateIt(booking.windowEnd)} · {ha(booking.parcel?.areaHa)}
                  </p>
                </div>
                <Badge tone="info" icon="clock">
                  conferma operatore
                </Badge>
              </div>
            </Section>
          </Card>

          <Card className="p-4">
            <Section title="Metodo di pagamento" icon="credit-card" description="Simulazione tecnica">
              <div className="flex items-center justify-between gap-3 rounded-md border-2 border-primary bg-surface-lowest p-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-variant text-primary">
                    <Icon name="credit-card" size={18} />
                  </span>
                  <div>
                    <p className="text-[13px] font-bold text-ink">Pre-autorizzazione carta</p>
                    <p className="text-[11px] text-muted">•••• 4242 · scadenza 12/28</p>
                  </div>
                </div>
                <Badge tone="warning">TEST</Badge>
              </div>
              <label className="mt-3 flex items-start gap-2.5 rounded-sm bg-surface-low p-3 text-[12px] text-muted">
                <input
                  type="checkbox"
                  checked={accepted}
                  onChange={(e) => setAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary"
                />
                <span>
                  Confermo di aver letto il{' '}
                  <a className="font-semibold text-primary underline-offset-4 hover:underline" href="/termini" target="_blank" rel="noreferrer">
                    contratto e i termini
                  </a>{' '}
                  e l’
                  <a className="font-semibold text-primary underline-offset-4 hover:underline" href="/privacy" target="_blank" rel="noreferrer">
                    informativa privacy
                  </a>
                  . Acconsento al blocco simulato di <strong className="text-ink">{eur(totalToBlock)}</strong>.
                </span>
              </label>
            </Section>
          </Card>
        </div>

        <aside className="space-y-4 lg:col-span-5">
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-body text-[14px] font-bold text-ink">Riepilogo intervento</h2>
              <Badge tone="primary">{booking.service?.name}</Badge>
            </div>
            <div className="mt-3 space-y-2">
              <div className="flex items-start justify-between gap-3 text-[12px]">
                <span className="text-muted">Particella</span>
                <span className="text-right font-semibold text-ink">
                  {booking.parcel?.name}
                  <br />
                  <span className="font-mono text-[10px] font-normal text-muted">
                    {booking.parcel?.comune} · Fg. {booking.parcel?.foglio}/{booking.parcel?.particella}
                  </span>
                </span>
              </div>
              <div className="flex items-start justify-between gap-3 text-[12px]">
                <span className="text-muted">Superficie</span>
                <span className="font-mono text-ink">{ha(booking.parcel?.areaHa)}</span>
              </div>
              <div className="flex items-start justify-between gap-3 text-[12px]">
                <span className="text-muted">Finestra</span>
                <span className="text-right font-semibold text-ink">{rangeIt(booking.windowStart, booking.windowEnd)}</span>
              </div>
            </div>

            {quote && (
              <div className="mt-3">
                <QuoteBreakdown
                  breakdown={quote.breakdown}
                  total={booking.total}
                  clientFee={booking.clientFee}
                  operatorFee={booking.operatorFee}
                />
              </div>
            )}

            <div className="mt-3 flex items-end justify-between border-t border-outline-variant pt-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Da bloccare ora</p>
                <p className="font-display text-[30px] font-semibold leading-none text-primary tabular-nums">
                  {eur(totalToBlock)}
                </p>
              </div>
              <span className="text-[10px] text-muted">IVA esclusa</span>
            </div>

            <Button
              block
              size="lg"
              icon="lock"
              className="mt-4"
              disabled={!accepted}
              loading={paying}
              onClick={() => void pay()}
            >
              Simula pagamento e blocca
            </Button>
            <button
              type="button"
              onClick={() => void cancel()}
              className="mt-2 w-full text-center text-[11px] font-semibold text-error hover:underline"
            >
              Annulla prenotazione
            </button>
          </Card>

          <Card className="p-4">
            <h3 className="text-[12px] font-bold text-ink">Come funziona la garanzia</h3>
            <ol className="mt-2.5 space-y-2.5">
              {escrowSteps.map((step, index) => (
                <li key={step.title} className="flex gap-2.5">
                  <span
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                      index === 0 ? 'bg-primary text-on-primary' : 'bg-surface-variant text-primary'
                    )}
                  >
                    <Icon name={step.icon} size={14} />
                  </span>
                  <div>
                    <p className="text-[12px] font-semibold text-ink">{step.title}</p>
                    <p className="text-[11px] leading-snug text-muted">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <div className="rounded-md border border-warning/30 bg-warning/10 px-4 py-3 text-[11px] leading-relaxed text-muted">
            <p className="flex items-center gap-1.5 font-bold text-warning">
              <Icon name="alert-triangle" size={14} />
              Nessun pagamento reale
            </p>
            <p className="mt-1">
              Questa schermata simula il PSP (Stripe Connect / Mangopay in fase 2). Nessun dato di carta viene inviato o
              conservato.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}