import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { backend } from '../../lib/backend'
import { useAuth } from '../../auth/AuthProvider'
import { qk, useBooking, useOperators } from '../../lib/hooks'
import { cropLabels, dateIt, dateTimeIt, eur, ha, haversineKm, km, rangeIt, slopeLabels, stoneLabels } from '../../lib/format'
import type { BookingActionName, BookingFull, PaymentStatus } from '../../lib/types'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Progress,
  Section,
  Spinner,
  StatusPill,
  cn,
  moneyRow,
  statusLabel,
  useToast
} from '../../components/ui'
import { Icon } from '../../components/Icon'
import { BookingTimeline } from '../../components/BookingTimeline'
import { ParcelMap } from '../../components/MapViews'
import { PhotoStrip } from '../../components/Photo'
import { QuoteBreakdown } from '../../components/QuoteBreakdown'
import { printInvoice } from '../../lib/invoice'
import { printContract } from '../../lib/contract'
import { useConfirm } from '../../components/confirm'
import { WeatherNote } from '../../components/WeatherNote'
import { RescheduleCard } from '../../components/RescheduleCard'
import { ReadAloudButton } from '../../components/ReadAloudButton'

const paymentMeta: Record<PaymentStatus, { label: string; tone: 'neutral' | 'info' | 'success' }> = {
  unpaid: { label: 'Da pagare', tone: 'neutral' },
  escrow_held: { label: 'Importo bloccato', tone: 'info' },
  released: { label: 'Rilasciato', tone: 'success' },
  refunded: { label: 'Rimborsato', tone: 'neutral' }
}

function backLink(role: string) {
  if (role === 'admin') return { to: '/a/bookings', label: 'Prenotazioni' }
  if (role === 'contoterzista') return { to: '/o/jobs', label: 'I miei lavori' }
  return { to: '/c/bookings', label: 'I miei interventi' }
}

export default function BookingDetail() {
  const { id } = useParams()
  const { profile } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const confirm = useConfirm()
  const bookingQuery = useBooking(id)
  const operatorsQuery = useOperators(profile?.role === 'admin')
  const [busy, setBusy] = useState<string | null>(null)
  const [assignOpen, setAssignOpen] = useState(false)
  const [resolveOpen, setResolveOpen] = useState(false)
  const [disputeOpen, setDisputeOpen] = useState(false)
  const [selectedOperator, setSelectedOperator] = useState<string | null>(null)
  const [resolveOutcome, setResolveOutcome] = useState<'completed' | 'cancelled'>('completed')
  const [disputeReason, setDisputeReason] = useState('')

  const booking = bookingQuery.data
  const quoteQuery = useQuery({
    queryKey: ['quote', booking?.quoteId],
    queryFn: () => backend.quotes.get(booking!.quoteId),
    enabled: Boolean(booking?.quoteId)
  })

  const rankedOperators = useMemo(() => {
    if (!booking?.parcel) return []
    return (operatorsQuery.data ?? [])
      .map((operator) => ({
        ...operator,
        distanceKm:
          operator.baseLocation && booking.parcel
            ? Math.round(haversineKm(operator.baseLocation, booking.parcel.centroid) * 10) / 10
            : null
      }))
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999))
  }, [operatorsQuery.data, booking])

  if (bookingQuery.isLoading) return <Spinner label="Carico l’intervento" />
  if (!profile) return null
  if (!booking) {
    return (
      <EmptyState
        icon="file"
        title="Intervento non trovato"
        description="Non esiste oppure non hai i permessi per consultarlo."
        action={
          <Link to={backLink(profile.role).to}>
            <Button variant="outline">Torna indietro</Button>
          </Link>
        }
      />
    )
  }

  const isClient = profile.role === 'committente' && booking.clientId === profile.id
  const isOperator = profile.role === 'contoterzista' && booking.operatorId === profile.id
  const isAdmin = profile.role === 'admin'
  const pendingSurcharge = booking.surcharges.find((s) => s.status === 'pending')
  const proof = booking.proof
  const payment = paymentMeta[booking.payment]
  const totalClient = booking.total + booking.clientFee
  const back = backLink(profile.role)

  async function run(action: BookingActionName, payload: Record<string, unknown> = {}, message = 'Stato aggiornato.') {
    setBusy(action)
    try {
      await backend.bookings.action(booking!.id, action, payload)
      if (action === 'resolve' || action === 'assign') {
        // Azioni sensibili dell'assistenza: restano nel registro per i contenziosi.
        void backend.admin
          .log(action === 'resolve' ? 'dispute_resolve' : 'assign', 'booking', booking!.id, payload)
          .catch(() => undefined)
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.booking(booking!.id) }),
        queryClient.invalidateQueries({ queryKey: qk.clientBookings }),
        queryClient.invalidateQueries({ queryKey: qk.operatorJobs }),
        queryClient.invalidateQueries({ queryKey: qk.openBoard }),
        queryClient.invalidateQueries({ queryKey: ['admin'] }),
        queryClient.invalidateQueries({ queryKey: qk.invoices })
      ])
      toast(message, 'success')
      setAssignOpen(false)
      setResolveOpen(false)
      setDisputeOpen(false)
      return true
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Azione non riuscita.', 'error')
      return false
    } finally {
      setBusy(null)
    }
  }

  async function cancelBooking() {
    if (
      !(await confirm({
        title: 'Annullare la prenotazione?',
        body: 'Se l’importo è bloccato in garanzia viene rimborsato.',
        confirmLabel: 'Annulla prenotazione',
        cancelLabel: 'Torna indietro',
        tone: 'danger'
      }))
    )
      return
    await run('cancel', {}, 'Prenotazione annullata.')
  }

  async function shareBooking() {
    const current = booking
    if (!current) return
    const link = current.shareToken ? `${window.location.origin}/s/${current.shareToken}` : ''
    const text = `Solco · ${current.service?.name ?? 'Intervento'} a ${current.parcel?.comune ?? ''} · ${rangeIt(current.windowStart, current.windowEnd)} · ${eur(current.total)}`
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Solco · stato intervento', text, url: link || undefined })
      } else {
        window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${link}`.trim())}`, '_blank')
      }
      void backend.track('booking_shared', { bookingId: current.id })
    } catch {
      // condivisione annullata dall'utente
    }
  }

  async function repeatWork() {
    if (!booking) return
    setBusy('repeat')
    try {
      const newId = await backend.bookings.repeat(booking.id)
      toast('Nuova richiesta creata: controlla data e importo.', 'success')
      navigate(`/c/checkout/${newId}`)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Ripetizione non riuscita.', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function decide(surchargeId: string, accept: boolean) {
    setBusy(accept ? 'surcharge-accept' : 'surcharge-reject')
    try {
      await backend.bookings.decideSurcharge(surchargeId, accept)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.booking(booking!.id) }),
        queryClient.invalidateQueries({ queryKey: qk.clientBookings })
      ])
      toast(accept ? 'Integrazione accettata: importo aggiornato.' : 'Integrazione rifiutata.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Azione non riuscita.', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function approve() {
    setBusy('approve')
    try {
      await backend.bookings.approve(booking!.id)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.booking(booking!.id) }),
        queryClient.invalidateQueries({ queryKey: qk.clientBookings })
      ])
      toast('Intervento approvato. Nessuna contestazione aperta.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Approvazione non riuscita.', 'error')
    } finally {
      setBusy(null)
    }
  }

  const acceptedSurcharges = booking.surcharges.filter((s) => s.status === 'accepted')
  const disputeEvent = [...booking.events].reverse().find((e) => e.type === 'dispute')

  return (
    <div className="space-y-4">
      <PageHeader
        back={
          <Link to={back.to} className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary">
            <Icon name="arrow-left" size={14} /> {back.label}
          </Link>
        }
        eyebrow={`${booking.parcel?.comune ?? ''} · ${rangeIt(booking.windowStart, booking.windowEnd)}`}
        title={`${booking.service?.name ?? 'Intervento'} · ${booking.parcel?.name ?? ''}`}
        subtitle={`${ha(booking.parcel?.areaHa)} · ${cropLabels[booking.parcel?.crop ?? 'altro']} · richiesta del ${dateIt(booking.createdAt)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status={booking.status} />
            <ReadAloudButton
              text={`${booking.service?.name ?? 'Intervento'} a ${booking.parcel?.name ?? ''}. Stato: ${statusLabel(booking.status)}. Importo ${eur(booking.total)}. ${booking.windowStart === booking.windowEnd ? dateIt(booking.windowStart) : `dal ${dateIt(booking.windowStart)} al ${dateIt(booking.windowEnd)}`}.`}
            />
            <Button
              size="sm"
              variant="ghost"
              icon="refresh"
              onClick={() => void shareBooking()}
            >
              Condividi
            </Button>
            <Button size="sm" variant="ghost" icon="file" onClick={() => printContract(booking)}>
              Contratto
            </Button>
            {isClient && ['completed', 'disputed', 'cancelled'].includes(booking.status) && (
              <Button size="sm" variant="outline" icon="refresh" loading={busy === 'repeat'} onClick={() => void repeatWork()}>
                Ripeti
              </Button>
            )}
            <Badge tone={payment.tone} icon="lock">
              {payment.label}
            </Badge>
            {isClient && booking.status === 'draft' && (
              <>
                <Button icon="lock" onClick={() => navigate(`/c/checkout/${booking.id}`)}>
                  Paga e blocca
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void cancelBooking()}
                  loading={busy === 'cancel'}
                >
                  Annulla
                </Button>
              </>
            )}
            {isClient && ['open', 'assigned'].includes(booking.status) && (
              <Button
                variant="outline"
                icon="close"
                onClick={() => void cancelBooking()}
                loading={busy === 'cancel'}
              >
                Annulla richiesta
              </Button>
            )}
            {isAdmin && booking.status === 'open' && (
              <Button icon="user" onClick={() => setAssignOpen(true)}>
                Assegna operatore
              </Button>
            )}
            {isAdmin && booking.status === 'disputed' && (
              <Button icon="scale" onClick={() => setResolveOpen(true)}>
                Risolvi disputa
              </Button>
            )}
            {isOperator && booking.status === 'open' && (
              <Button
                icon="check"
                loading={busy === 'accept'}
                onClick={async () => {
                  const ok = await run('accept', {}, 'Richiesta accettata.')
                  if (ok) navigate(`/o/jobs/${booking.id}`)
                }}
              >
                Accetta intervento
              </Button>
            )}
            {isOperator && ['assigned', 'in_progress'].includes(booking.status) && (
              <Button icon="tractor" onClick={() => navigate(`/o/jobs/${booking.id}`)}>
                Apri scheda cantiere
              </Button>
            )}
          </div>
        }
      />

      {booking.status === 'disputed' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#F3B5AC] bg-error-container px-4 py-3 text-[13px] text-on-error-container">
          <span className="flex items-start gap-2">
            <Icon name="alert-triangle" size={18} className="mt-0.5 shrink-0" />
            <span>
              <strong>Disputa aperta.</strong> {String(disputeEvent?.payload.reason ?? 'Il committente ha segnalato un problema.')}
              {isAdmin ? ' Decidi se rilasciare o rimborsare.' : ' L’amministratore sta verificando le prove.'}
            </span>
          </span>
          {isAdmin && (
            <Button size="sm" variant="danger" icon="scale" onClick={() => setResolveOpen(true)}>
              Risolvi
            </Button>
          )}
        </div>
      )}

      {pendingSurcharge && isClient && (
        <Card className="border border-warning/30 bg-warning/10 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container">
                <Icon name="euro" size={19} />
              </span>
              <div>
                <p className="text-[14px] font-bold text-ink">Integrazione tariffaria di {eur(pendingSurcharge.amount)}</p>
                <p className="mt-0.5 max-w-xl text-[12px] leading-relaxed text-muted">{pendingSurcharge.reason}</p>
                <PhotoStrip paths={pendingSurcharge.photoPaths} empty="Nessuna foto allegata alla richiesta" />
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                icon="check"
                loading={busy === 'surcharge-accept'}
                onClick={() => void decide(pendingSurcharge.id, true)}
              >
                Accetta {eur(pendingSurcharge.amount)}
              </Button>
              <Button
                size="sm"
                variant="outline"
                icon="close"
                loading={busy === 'surcharge-reject'}
                onClick={() => void decide(pendingSurcharge.id, false)}
              >
                Rifiuta
              </Button>
            </div>
          </div>
          <p className="mt-2 text-[11px] text-muted">
            Accettando, l’importo viene sommato al totale della prenotazione e le trattenute vengono ricalcolate. Il lavoro resta
            bloccato finché non decidi.
          </p>
        </Card>
      )}

      {booking.status === 'completed' && (
        <Card className={cn('p-4', booking.approvedAt ? 'border border-success/30 bg-success/10' : 'border border-warning/30 bg-warning/10')}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2">
              <Icon
                name={booking.approvedAt ? 'check-circle' : 'alert-triangle'}
                size={20}
                className={booking.approvedAt ? 'mt-0.5 text-success' : 'mt-0.5 text-warning'}
              />
              <div>
                <p className="text-[13px] font-bold text-ink">
                  {booking.approvedAt
                    ? 'Intervento approvato'
                    : isClient
                      ? 'Intervento completato: tocca a te'
                      : 'Intervento completato'}
                </p>
                <p className="text-[11px] text-muted">
                  {booking.approvedAt
                    ? `Approvato il ${dateTimeIt(booking.approvedAt)}. Importo rilasciato al contoterzista.`
                    : isClient
                      ? 'Controlla ettari eseguiti, foto e note. L’importo resta bloccato in garanzia finché non approvi; approvando confermi la chiusura.'
                      : 'Importo ancora bloccato in garanzia in attesa della conferma del committente. Timeline e prove restano consultabili.'}
                </p>
              </div>
            </div>
            {isClient && !booking.approvedAt ? (
              <div className="flex flex-wrap gap-2">
                <Button icon="check" loading={busy === 'approve'} onClick={() => void approve()}>
                  Tutto ok, approva
                </Button>
                <Button variant="outline" icon="alert-triangle" onClick={() => setDisputeOpen(true)}>
                  Segnala problema
                </Button>
              </div>
            ) : (
              <Badge tone={booking.approvedAt ? 'success' : 'warning'}>
                {booking.approvedAt ? 'approvato' : 'in attesa del committente'}
              </Badge>
            )}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          {booking.status === 'completed' && (
            <ReviewCard bookingId={booking.id} operatorName={booking.operator?.companyName ?? booking.operator?.fullName ?? 'il contoterzista'} canWrite={isClient} />
          )}
          <WeatherNote
            centroid={booking.parcel?.centroid}
            start={booking.windowStart}
            end={booking.windowEnd}
          />
          <RescheduleCard bookingId={booking.id} status={booking.status} />
          <Card className="p-4">
            <Section title="Stato dell’intervento" icon="route" description="Timeline alimentata dagli eventi della prenotazione">
              <BookingTimeline booking={booking} />
            </Section>
          </Card>

          {booking.status === 'open' && (
            <Card className="p-4">
              <Section title="Cosa succede ora" icon="clock" description="La richiesta è nella bacheca degli operatori">
                <div className="grid gap-2 sm:grid-cols-3">
                  {[
                    { icon: 'list' as const, title: 'In bacheca', body: 'Gli operatori entro il raggio vedono particella, foto e guadagno netto.' },
                    { icon: 'check' as const, title: 'Un operatore accetta', body: 'Ricevi l’assegnazione e puoi contattarlo dalla scheda.' },
                    { icon: 'camera' as const, title: 'Fine lavoro', body: 'Controlli ettari e foto, poi approvi o apri una contestazione.' }
                  ].map((step, index) => (
                    <div key={step.title} className="rounded-sm bg-surface-low p-3">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-surface-variant text-[10px] font-bold text-primary">
                          {index + 1}
                        </span>
                        <p className="text-[12px] font-bold text-ink">{step.title}</p>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-muted">{step.body}</p>
                    </div>
                  ))}
                </div>
                <p className="flex items-start gap-1.5 text-[11px] text-muted">
                  <Icon name="info" size={13} className="mt-0.5 shrink-0" />
                  Se nessuno accetta entro 24 ore, l’amministratore può assegnare manualmente l’intervento.
                </p>
              </Section>
            </Card>
          )}

          {quoteQuery.data && acceptedSurcharges.length === 0 && (
            <Card className="p-4">
              <Section title="Trasparenza del prezzo" icon="euro" description="Preventivo parametrico iniziale">
                <QuoteBreakdown
                  breakdown={quoteQuery.data.breakdown}
                  total={quoteQuery.data.total}
                  clientFee={quoteQuery.data.clientFee}
                  operatorFee={quoteQuery.data.operatorFee}
                />
              </Section>
            </Card>
          )}

          {(proof || booking.surcharges.length > 0) && (
            <Card className="p-4">
              <Section title="Prova di lavoro e integrazioni" icon="clipboard">
                {proof && (
                  <div className="space-y-3 rounded-sm bg-surface-low p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[12px] font-bold text-ink">Ettari eseguiti</p>
                        <p className="font-mono text-[11px] text-muted">
                          {proof.areaDoneHa != null ? ha(proof.areaDoneHa) : 'in corso'} su {ha(booking.parcel?.areaHa)} richiesti
                        </p>
                      </div>
                      <div className="text-right text-[10px] text-muted">
                        <p>Avvio {dateTimeIt(proof.startedAt)}</p>
                        <p>Fine {dateTimeIt(proof.endedAt)}</p>
                      </div>
                    </div>
                    <Progress
                      value={proof.areaDoneHa ? Math.min(100, (proof.areaDoneHa / (booking.parcel?.areaHa || 1)) * 100) : 35}
                      tone={proof.endedAt ? 'success' : 'warning'}
                    />
                    {proof.notes && <p className="text-[11px] text-muted">{proof.notes}</p>}
                    <PhotoStrip paths={proof.photoPaths} empty="L’operatore non ha ancora allegato foto" />
                    {proof.voiceNote && (
                      <div className="mt-2">
                        <p className="mb-1 text-[10px] uppercase tracking-[0.08em] text-muted">Nota vocale dell’operatore</p>
                        <audio controls src={proof.voiceNote} className="w-full" />
                      </div>
                    )}
                  </div>
                )}

                {booking.surcharges.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {booking.surcharges.map((surcharge) => (
                      <div
                        key={surcharge.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-hairline bg-surface-lowest px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="text-[12px] font-semibold text-ink">{eur(surcharge.amount)} · {surcharge.reason}</p>
                          <p className="text-[10px] text-muted">Richiesta del {dateIt(surcharge.createdAt)}</p>
                        </div>
                        <Badge
                          tone={surcharge.status === 'accepted' ? 'success' : surcharge.status === 'rejected' ? 'error' : 'warning'}
                        >
                          {surcharge.status === 'accepted' ? 'accettata' : surcharge.status === 'rejected' ? 'rifiutata' : 'in attesa'}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </Section>
            </Card>
          )}

          {isAdmin && ['open', 'disputed', 'draft', 'assigned', 'in_progress'].includes(booking.status) && (
            <Card className="p-4">
              <Section title="Azioni amministratore" icon="settings" description="Solo back-office">
                <div className="flex flex-wrap gap-2">
                  {booking.status === 'open' && (
                    <Button icon="user" onClick={() => setAssignOpen(true)}>
                      Assegna operatore
                    </Button>
                  )}
                  {booking.status === 'disputed' && (
                    <Button variant="danger" icon="scale" onClick={() => setResolveOpen(true)}>
                      Risolvi disputa
                    </Button>
                  )}
                  {['draft', 'open', 'assigned'].includes(booking.status) && (
                    <Button
                      variant="outline"
                      icon="close"
                      loading={busy === 'cancel'}
                      onClick={async () => {
                        const ok = await confirm({
                          title: 'Annullare la prenotazione?',
                          body: 'Se l’importo è bloccato in garanzia viene rimborsato.',
                          confirmLabel: 'Annulla prenotazione',
                          cancelLabel: 'Torna indietro',
                          tone: 'danger'
                        })
                        if (ok) void run('cancel', {}, 'Prenotazione annullata e rimborsata.')
                      }}
                    >
                      Annulla prenotazione
                    </Button>
                  )}
                  {booking.status === 'in_progress' && (
                    <Badge tone="warning" icon="info">
                      Il lavoro è in corso: usa la scheda operatore per seguirlo
                    </Badge>
                  )}
                </div>
              </Section>
            </Card>
          )}

          {isOperator && ['assigned', 'in_progress'].includes(booking.status) && (
            <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="text-[13px] font-bold text-ink">Scheda cantiere</p>
                <p className="text-[11px] text-muted">Naviga, segnala difformità, avvia e termina il lavoro con foto.</p>
              </div>
              <Link to={`/o/jobs/${booking.id}`}>
                <Button icon="navigation" iconRight="arrow-right">
                  Apri cantiere
                </Button>
              </Link>
            </Card>
          )}
        </div>

        <aside className="space-y-4 lg:col-span-4">
          <Card className="p-4">
            <h2 className="text-[12px] font-bold text-ink">Riepilogo economico</h2>
            <div className="mt-2 space-y-2">
              {moneyRow('Servizio', eur(booking.total))}
              {Number(booking.clusterDiscountEur ?? 0) > 0 &&
                moneyRow('Sconto raggruppamento (già incluso)', `− ${eur(booking.clusterDiscountEur ?? 0)}`)}
              {acceptedSurcharges.length > 0 &&
                moneyRow(`Integrazioni accettate (${acceptedSurcharges.length})`, eur(acceptedSurcharges.reduce((s, x) => s + x.amount, 0)))}
              {moneyRow('Commissione committente', eur(booking.clientFee))}
              {moneyRow('Totale committente', eur(totalClient), true)}
              <div className="border-t border-dashed border-outline-variant pt-2">
                {moneyRow('Trattenuta contoterzista', eur(booking.operatorFee))}
                {moneyRow('Netto contoterzista', eur(booking.total - booking.operatorFee), true, 'success')}
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between rounded-sm bg-surface-low px-2.5 py-2 text-[11px]">
              <span className="text-muted">Stato del pagamento</span>
              <Badge tone={payment.tone}>{payment.label}</Badge>
            </div>
            {booking.invoice && (
              <Button
                variant="outline"
                block
                className="mt-3"
                icon="printer"
                onClick={() =>
                  printInvoice({
                    invoice: booking.invoice!,
                    booking,
                    issuer: booking.operator,
                    recipient: booking.client
                  })
                }
              >
                Stampa fattura {booking.invoice.number}
              </Button>
            )}
          </Card>

          <AdminCostsCard booking={booking} />

          {booking.parcel && (
            <Card className="overflow-hidden">
              <ParcelMap parcel={booking.parcel} className="h-40" />
              <div className="space-y-2 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-bold text-ink">{booking.parcel.name}</p>
                    <p className="text-[11px] text-muted">{booking.parcel.comune} ({booking.parcel.provincia})</p>
                  </div>
                  <span className="font-mono text-[10px] text-outline">
                    Fg. {booking.parcel.foglio}/{booking.parcel.particella}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <Badge tone="neutral">{ha(booking.parcel.areaHa)}</Badge>
                  <Badge tone="neutral">{cropLabels[booking.parcel.crop]}</Badge>
                  <Badge tone="neutral">Pend. {slopeLabels[booking.parcel.slope]}</Badge>
                  <Badge tone="neutral">Pietre {stoneLabels[booking.parcel.stoniness]}</Badge>
                </div>
                {booking.parcel.notes && <p className="text-[11px] text-muted">{booking.parcel.notes}</p>}
              </div>
            </Card>
          )}

          <Card className="p-4">
            <h2 className="text-[12px] font-bold text-ink">Controparte</h2>
            {booking.operator ? (
              <div className="mt-2 flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-container text-[11px] font-bold text-on-primary-container">
                  {booking.operator.companyName?.slice(0, 2).toUpperCase() ?? 'OP'}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-bold text-ink">{booking.operator.companyName}</p>
                  <p className="text-[11px] text-muted">{booking.operator.fullName}</p>
                  {booking.operator.phone && (
                    <a href={`tel:${booking.operator.phone}`} className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                      <Icon name="phone" size={12} /> {booking.operator.phone}
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-2 flex items-center gap-2 rounded-sm bg-surface-low px-3 py-2">
                <Icon name="clock" size={16} className="text-warning" />
                <p className="text-[12px] text-muted">
                  {booking.status === 'open' ? 'In attesa che un contoterzista accetti.' : 'Operatore non ancora assegnato.'}
                </p>
              </div>
            )}
            {isAdmin && (
              <div className="mt-3 border-t border-dashed border-outline-variant pt-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Committente</p>
                <p className="text-[12px] font-bold text-ink">{booking.client?.companyName ?? booking.client?.fullName}</p>
                <p className="text-[11px] text-muted">{booking.client?.email}</p>
                {booking.client?.phone && (
                  <a href={`tel:${booking.client.phone}`} className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                    <Icon name="phone" size={12} /> {booking.client.phone}
                  </a>
                )}
              </div>
            )}
          </Card>

          <div className="rounded-md border border-hairline bg-surface-low px-3 py-2.5 text-[10px] leading-relaxed text-muted">
            <p className="flex items-center gap-1.5 font-semibold text-ink">
              <Icon name="shield" size={13} className="text-primary" /> Stato attuale
            </p>
            <p className="mt-0.5">{statusLabel(booking.status)} · aggiornato {dateTimeIt(booking.updatedAt)}</p>
          </div>
        </aside>
      </div>

      <Modal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        title="Assegna a un operatore"
        description="Suggerimento per distanza dalla particella. L’operatore riceve l’incarico assegnato."
        footer={
          <>
            <Button variant="outline" onClick={() => setAssignOpen(false)}>
              Annulla
            </Button>
            <Button
              icon="user"
              disabled={!selectedOperator}
              loading={busy === 'assign'}
              onClick={() => void run('assign', { operatorId: selectedOperator }, 'Operatore assegnato.')}
            >
              Assegna
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          {rankedOperators.map((operator) => (
            <label
              key={operator.id}
              className={cn(
                'flex cursor-pointer items-center justify-between gap-3 rounded-sm border px-3 py-2.5 transition-colors',
                selectedOperator === operator.id
                  ? 'border-primary bg-surface-low'
                  : 'border-hairline-strong hover:bg-surface-low'
              )}
            >
              <div className="flex items-center gap-2.5">
                <input
                  type="radio"
                  name="operator"
                  checked={selectedOperator === operator.id}
                  onChange={() => setSelectedOperator(operator.id)}
                  className="h-4 w-4 text-primary focus:ring-primary"
                />
                <div>
                  <p className="text-[12px] font-bold text-ink">{operator.companyName ?? operator.fullName}</p>
                  <p className="text-[10px] text-muted">
                    {operator.fullName} · raggio {operator.serviceRadiusKm} km
                  </p>
                </div>
              </div>
              {operator.distanceKm != null && (
                <Badge tone={operator.distanceKm < 15 ? 'success' : 'neutral'}>{km(operator.distanceKm)}</Badge>
              )}
            </label>
          ))}
          {rankedOperators.length === 0 && <p className="text-[12px] text-muted">Nessun contoterzista disponibile.</p>}
        </div>
      </Modal>

      <Modal
        open={resolveOpen}
        onClose={() => setResolveOpen(false)}
        title="Risolvi la disputa"
        description="Scegli l’esito: rilascio all’operatore o rimborso al committente."
        footer={
          <>
            <Button variant="outline" onClick={() => setResolveOpen(false)}>
              Annulla
            </Button>
            <Button
              variant={resolveOutcome === 'cancelled' ? 'danger' : 'primary'}
              icon={resolveOutcome === 'cancelled' ? 'refresh' : 'check'}
              loading={busy === 'resolve'}
              onClick={() => void run('resolve', { outcome: resolveOutcome }, 'Disputa risolta.')}
            >
              Conferma {resolveOutcome === 'cancelled' ? 'rimborso' : 'rilascio'}
            </Button>
          </>
        }
      >
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setResolveOutcome('completed')}
            className={cn(
              'rounded-md border-2 p-3 text-left',
              resolveOutcome === 'completed' ? 'border-primary bg-surface-low' : 'border-hairline-strong'
            )}
          >
            <p className="text-[13px] font-bold text-ink">Rilascia all’operatore</p>
            <p className="text-[11px] text-muted">Lavoro considerato valido. Importo rilasciato, stato completato.</p>
          </button>
          <button
            type="button"
            onClick={() => setResolveOutcome('cancelled')}
            className={cn(
              'rounded-md border-2 p-3 text-left',
              resolveOutcome === 'cancelled' ? 'border-error bg-error-container/30' : 'border-hairline-strong'
            )}
          >
            <p className="text-[13px] font-bold text-ink">Rimborsa il committente</p>
            <p className="text-[11px] text-muted">Importo rimborsato, prenotazione annullata.</p>
          </button>
        </div>
        <div className="mt-3 rounded-sm bg-surface-low p-3 text-[11px] text-muted">
          L’azione è registrata nella timeline e non è reversibile.
        </div>
      </Modal>

      <Modal
        open={disputeOpen}
        onClose={() => setDisputeOpen(false)}
        title="Segnala un problema"
        description="La prenotazione passa in verifica. L’importo resta bloccato."
        footer={
          <>
            <Button variant="outline" onClick={() => setDisputeOpen(false)}>
              Annulla
            </Button>
            <Button
              variant="danger"
              icon="alert-triangle"
              disabled={disputeReason.trim().length < 10}
              loading={busy === 'dispute'}
              onClick={() => void run('dispute', { reason: disputeReason.trim() }, 'Segnalazione inviata all’amministratore.')}
            >
              Apri contestazione
            </Button>
          </>
        }
      >
        <Field label="Cosa non torna?" hint="Minimo 10 caratteri. Allega eventualmente le foto nella scheda dell’operatore.">
          <textarea
            className="field-input min-h-[110px]"
            value={disputeReason}
            onChange={(e) => setDisputeReason(e.target.value)}
            placeholder="Es. ettari eseguiti inferiori al richiesto, danni a un muretto, zone non lavorate…"
          />
        </Field>
      </Modal>
    </div>
  )
}
function ReviewCard({
  bookingId,
  operatorName,
  canWrite
}: {
  bookingId: string
  operatorName: string
  canWrite: boolean
}) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const review = useQuery({
    queryKey: ['review', bookingId],
    queryFn: () => backend.reviews.forBooking(bookingId)
  })
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)

  if (review.isLoading || review.isError) return null

  const stars = (value: number) =>
    [1, 2, 3, 4, 5].map((n) => (
      <span key={n} aria-hidden="true" className={n <= value ? 'text-warning' : 'text-outline-variant'}>
        ★
      </span>
    ))

  if (review.data) {
    return (
      <Card className="p-4">
        <Section title="Recensione" icon="scale" description={`Lasciata dal committente per ${operatorName}`}>
          <p className="flex items-center gap-1 text-[18px] leading-none">{stars(review.data.rating)}</p>
          {review.data.comment && <p className="mt-2 text-[12px] leading-relaxed text-muted">“{review.data.comment}”</p>}
        </Section>
      </Card>
    )
  }

  if (!canWrite) return null

  const submit = async () => {
    if (!rating) {
      toast('Scegli da 1 a 5 stelle.', 'error')
      return
    }
    setBusy(true)
    try {
      await backend.reviews.create(bookingId, rating, comment)
      await queryClient.invalidateQueries({ queryKey: ['review', bookingId] })
      toast('Grazie: la recensione è stata salvata.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Recensione non salvata.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-4">
      <Section title="Com’è andato il lavoro?" icon="scale" description="La recensione aiuta gli altri committenti a scegliere.">
        <div role="radiogroup" aria-label="Valutazione da 1 a 5 stelle" className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} stelle`}
              onClick={() => setRating(n)}
              className={`text-[28px] leading-none transition-colors ${n <= rating ? 'text-warning' : 'text-outline-variant'} hover:text-warning`}
            >
              ★
            </button>
          ))}
        </div>
        <textarea
          className="field-input mt-2 min-h-[72px]"
          placeholder="Due parole sul lavoro (facoltativo)"
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          maxLength={400}
        />
        <Button size="sm" variant="outline" loading={busy} onClick={() => void submit()}>
          Invia recensione
        </Button>
      </Section>
    </Card>
  )
}

function AdminCostsCard({ booking }: { booking: BookingFull }) {
  const { profile } = useAuth()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const isAdmin = profile?.role === 'admin'
  const costsQuery = useQuery({
    queryKey: ['booking-costs', booking.id],
    queryFn: () => backend.admin.bookingCosts(booking.id),
    enabled: isAdmin
  })
  const [form, setForm] = useState({ pspFee: '', sdiFee: '', supportFee: '', otherFee: '', notes: '' })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const data = costsQuery.data
    if (!data) return
    setForm({
      pspFee: String(data.pspFee),
      sdiFee: String(data.sdiFee),
      supportFee: String(data.supportFee),
      otherFee: String(data.otherFee),
      notes: data.notes ?? ''
    })
  }, [costsQuery.data])

  if (!isAdmin) return null

  const toNumber = (value: string) => Number(value.replace(',', '.')) || 0
  const totalCosts =
    toNumber(form.pspFee) + toNumber(form.sdiFee) + toNumber(form.supportFee) + toNumber(form.otherFee)
  const revenue = booking.clientFee + booking.operatorFee
  const margin = Math.round((revenue - totalCosts) * 100) / 100

  const save = async () => {
    setBusy(true)
    try {
      await backend.admin.saveBookingCosts(booking.id, {
        pspFee: toNumber(form.pspFee),
        sdiFee: toNumber(form.sdiFee),
        supportFee: toNumber(form.supportFee),
        otherFee: toNumber(form.otherFee),
        notes: form.notes.trim() || null
      })
      await queryClient.invalidateQueries({ queryKey: ['booking-costs', booking.id] })
      await queryClient.invalidateQueries({ queryKey: ['costs-summary'] })
      toast('Costi del lavoro salvati.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Costi non salvati.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-4">
      <h2 className="text-[12px] font-bold text-ink">Costi reali e margine</h2>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {[
          { key: 'pspFee', label: 'Pagamento' },
          { key: 'sdiFee', label: 'Fattura SDI' },
          { key: 'supportFee', label: 'Assistenza' },
          { key: 'otherFee', label: 'Altro' }
        ].map((field) => (
          <label key={field.key} className="text-[11px] text-muted">
            {field.label}
            <input
              className="field-input mt-1"
              inputMode="decimal"
              value={form[field.key as keyof typeof form]}
              onChange={(event) => setForm((prev) => ({ ...prev, [field.key]: event.target.value }))}
            />
          </label>
        ))}
      </div>
      <input
        className="field-input mt-2"
        placeholder="Note sui costi (facoltative)"
        value={form.notes}
        onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
      />
      <div className="mt-3 space-y-1">
        {moneyRow('Ricavo commissioni', eur(revenue))}
        {moneyRow('Costi registrati', `− ${eur(totalCosts)}`)}
        {moneyRow('Margine', eur(margin), true, margin >= 0 ? 'success' : undefined)}
      </div>
      <Button size="sm" variant="outline" className="mt-3" loading={busy} onClick={() => void save()}>
        Salva costi
      </Button>
    </Card>
  )
}
