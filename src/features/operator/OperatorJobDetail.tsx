import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../auth/AuthProvider'
import { backend } from '../../lib/backend'
import { qk, useBooking } from '../../lib/hooks'
import {
  cropLabels,
  dateTimeIt,
  eur,
  ha,
  rangeIt,
  slopeLabels,
  stoneLabels
} from '../../lib/format'
import type { BookingActionName } from '../../lib/types'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Section,
  Spinner,
  StatusPill,
  cn,
  moneyRow,
  useToast
} from '../../components/ui'
import { Icon, type IconName } from '../../components/Icon'
import { ParcelMap } from '../../components/MapViews'
import { PhotoInput, PhotoStrip } from '../../components/Photo'
import { BookingTimeline } from '../../components/BookingTimeline'
import { printInvoice } from '../../lib/invoice'
import { flushOutbox, onOutboxChange, outboxFor, outboxPush, type OutboxItem } from '../../lib/outbox'
import { WeatherNote } from '../../components/WeatherNote'
import { RescheduleCard } from '../../components/RescheduleCard'
import { VoiceRecorder } from '../../components/VoiceRecorder'
import { whatsappUrl } from '../../lib/whatsapp'

function elapsedLabel(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function OperatorJobDetail() {
  const { id } = useParams()
  const { profile } = useAuth()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const bookingQuery = useBooking(id)
  const booking = bookingQuery.data
  const [busy, setBusy] = useState<string | null>(null)
  const [surchargeOpen, setSurchargeOpen] = useState(false)
  const [completeOpen, setCompleteOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [surchargePhotos, setSurchargePhotos] = useState<string[]>([])
  const [areaDone, setAreaDone] = useState('')
  const [notes, setNotes] = useState('')
  const [workPhotos, setWorkPhotos] = useState<string[]>([])
  const [now, setNow] = useState(Date.now())
  const [queued, setQueued] = useState<OutboxItem[]>(() => (id ? outboxFor(id) : []))

  useEffect(() => {
    if (!id) return
    setQueued(outboxFor(id))
    return onOutboxChange((items) => setQueued(items.filter((item) => item.bookingId === id)))
  }, [id])

  useEffect(() => {
    if (!booking) return
    setAreaDone(
      booking.proof?.areaDoneHa != null
        ? String(booking.proof.areaDoneHa).replace('.', ',')
        : String(booking.parcel?.areaHa ?? '').replace('.', ',')
    )
    setNotes(booking.proof?.notes ?? '')
    setWorkPhotos(booking.proof?.photoPaths ?? [])
  }, [booking?.id, booking?.proof?.id])

  const timerRunning = booking?.status === 'in_progress' || (booking?.status === 'assigned' && queued.some((item) => item.kind === 'start'))
  useEffect(() => {
    if (!timerRunning) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [timerRunning])

  const queuedEvent = (type: string) =>
    queued.some((item) => (type === 'arrived' && item.kind === 'arrived') || (item.kind === 'event' && item.payload?.type === type))
  const arrived = useMemo(
    () => (booking?.events.some((e) => e.type === 'arrived') ?? false) || queuedEvent('arrived'),
    [booking?.events, queued]
  )
  const terrainConfirmed = useMemo(
    () => (booking?.events.some((e) => e.type === 'terrain_confirmed') ?? false) || queuedEvent('terrain_confirmed'),
    [booking?.events, queued]
  )
  const startQueued = queued.some((item) => item.kind === 'start')
  const completeQueued = queued.some((item) => item.kind === 'complete')
  const pendingSurcharge = booking?.surcharges.find((s) => s.status === 'pending')

  if (bookingQuery.isLoading) return <Spinner label="Apro la scheda cantiere" />
  if (!profile) return null
  if (!booking || booking.operatorId !== profile.id) {
    return (
      <EmptyState
        icon="tractor"
        title="Cantiere non disponibile"
        description="Non è assegnato al tuo account o non esiste."
        action={
          <Link to="/o/jobs">
            <Button variant="outline">Torna ai lavori</Button>
          </Link>
        }
      />
    )
  }

  const navigateUrl = booking.parcel
    ? `https://www.google.com/maps/dir/?api=1&destination=${booking.parcel.centroid.lat},${booking.parcel.centroid.lng}`
    : 'https://maps.google.com'
  const queuedStartAt = queued.find((item) => item.kind === 'start')?.createdAt
  const startedAt = booking.proof?.startedAt ?? queuedStartAt
  const elapsed = startedAt ? elapsedLabel(now - new Date(startedAt).getTime()) : '00:00:00'
  // Stato «come lo vede l'operatore»: un avvio in coda vale già come lavoro in corso.
  const working = booking.status === 'in_progress' || (booking.status === 'assigned' && startQueued)
  const preparing = booking.status === 'assigned' && !startQueued
  const canStart = arrived && terrainConfirmed && !pendingSurcharge
  const startHint = !arrived
    ? 'Registra prima l’arrivo in campo.'
    : !terrainConfirmed
      ? 'Conferma il terreno (o segnala una difformità) prima di avviare.'
      : pendingSurcharge
        ? 'Attendi la risposta del committente sull’integrazione.'
        : ''

  async function invalidate() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.booking(booking!.id) }),
      queryClient.invalidateQueries({ queryKey: qk.operatorJobs }),
      queryClient.invalidateQueries({ queryKey: qk.clientBookings }),
      queryClient.invalidateQueries({ queryKey: qk.invoices })
    ])
  }

  async function action(name: BookingActionName, payload: Record<string, unknown> = {}, message = 'Stato aggiornato.') {
    // Se ci sono passi ancora in coda, anche questo va in coda: l'ordine arrivo → avvio → fine va rispettato.
    if ((!navigator.onLine || queued.length > 0) && (name === 'start' || name === 'complete')) {
      outboxPush({ kind: name === 'start' ? 'start' : 'complete', bookingId: booking!.id, payload })
      setCompleteOpen(false)
      if (navigator.onLine) {
        const sent = await flushOutbox()
        if (sent) await invalidate()
        toast(sent ? message : 'Azione salvata: verrà inviata appena possibile.', 'success')
      } else {
        toast('Senza rete: azione salvata sul telefono, verrà inviata al ritorno della connessione.', 'success')
      }
      return true
    }
    setBusy(name)
    try {
      await backend.bookings.action(booking!.id, name, payload)
      await invalidate()
      toast(message, 'success')
      setCompleteOpen(false)
      return true
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Azione non riuscita.', 'error')
      return false
    } finally {
      setBusy(null)
    }
  }

  async function logEvent(type: string, message: string) {
    if (!navigator.onLine || queued.length > 0) {
      outboxPush({ kind: 'event', bookingId: booking!.id, payload: { type } })
      if (navigator.onLine) {
        if (await flushOutbox()) await invalidate()
        toast(message, 'success')
        return
      }
      toast('Senza rete: passo salvato sul telefono, verrà inviato al ritorno del segnale.', 'success')
      return
    }
    setBusy(type)
    try {
      await backend.bookings.logEvent(booking!.id, type)
      await invalidate()
      toast(message, 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Registrazione non riuscita.', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function geoArrive() {
    if (!navigator.geolocation) {
      toast('Posizione non disponibile su questo dispositivo: usa il pulsante “Sono arrivato”.', 'error')
      return
    }
    setBusy('geo')
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          if (!navigator.onLine) {
            outboxPush({
              kind: 'arrived',
              bookingId: booking!.id,
              payload: { lat: position.coords.latitude, lng: position.coords.longitude }
            })
            toast('Senza rete: arrivo in coda, verrà inviato al ritorno della connessione.', 'success')
            return
          }
          const { distanceM } = await backend.bookings.arrivedHere(
            booking!.id,
            position.coords.latitude,
            position.coords.longitude
          )
          await invalidate()
          toast(`Arrivo registrato dal GPS · ${distanceM} m dal centro del campo.`, 'success')
        } catch (error) {
          toast(error instanceof Error ? error.message : 'Arrivo non registrato.', 'error')
        } finally {
          setBusy(null)
        }
      },
      () => {
        setBusy(null)
        toast('Permesso posizione negato: usa il pulsante “Sono arrivato”.', 'error')
      },
      { enableHighAccuracy: true, timeout: 10_000 }
    )
  }

  async function saveVoice(dataUrl: string) {
    if (!navigator.onLine) {
      outboxPush({ kind: 'voice', bookingId: booking!.id, payload: { voiceNote: dataUrl } })
      return
    }
    await backend.bookings.saveVoiceNote(booking!.id, dataUrl)
    await invalidate()
  }

  async function sendSurcharge() {
    const numeric = Number(amount.replace(',', '.'))
    if (!(numeric > 0)) {
      toast('Indica un importo maggiore di zero.', 'error')
      return
    }
    if (reason.trim().length < 10) {
      toast('Descrivi la difformità con almeno 10 caratteri.', 'error')
      return
    }
    setBusy('surcharge')
    try {
      await backend.bookings.requestSurcharge(booking!.id, numeric, reason.trim(), surchargePhotos)
      await invalidate()
      setSurchargeOpen(false)
      setAmount('')
      setReason('')
      setSurchargePhotos([])
      toast('Richiesta inviata al committente. L’avvio è bloccato fino alla risposta.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Richiesta non inviata.', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function completeWork() {
    const numeric = Number(areaDone.replace(',', '.'))
    if (!(numeric > 0)) {
      toast('Indica gli ettari eseguiti.', 'error')
      return
    }
    if (workPhotos.length < 2) {
      toast('Servono almeno 2 foto del lavoro: una del campo e una del risultato.', 'error')
      return
    }
    await action(
      'complete',
      { areaDoneHa: numeric, notes, photoPaths: workPhotos },
      'Lavoro completato. Fattura dimostrativa generata.'
    )
  }

  return (
    <div className="space-y-4">
      <PageHeader
        back={
          <Link to="/o/jobs" className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary">
            <Icon name="arrow-left" size={14} /> I miei cantieri
          </Link>
        }
        eyebrow={`${booking.parcel?.comune ?? ''} · ${rangeIt(booking.windowStart, booking.windowEnd)}`}
        title={`${booking.service?.name ?? 'Intervento'} · ${booking.parcel?.name ?? ''}`}
        subtitle={`${ha(booking.parcel?.areaHa)} · ${cropLabels[booking.parcel?.crop ?? 'altro']} · base ${ha(booking.parcel?.areaHa)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status={booking.status} />
            <a href={navigateUrl} target="_blank" rel="noreferrer">
              <Button icon="navigation" variant="outline">
                Naviga
              </Button>
            </a>
            {(booking.status === 'assigned' || booking.status === 'in_progress') && (
              <Button icon="locate" variant="outline" loading={busy === 'geo'} onClick={() => void geoArrive()}>
                Sono qui
              </Button>
            )}
            {booking.client?.phone && (
              <a href={`tel:${booking.client.phone}`}>
                <Button icon="phone" variant="outline">
                  Chiama
                </Button>
              </a>
            )}
            {booking.client?.phone && (
              <a
                href={whatsappUrl(
                  `Buongiorno ${booking.client.fullName.split(' ')[0]}, sono ${profile.companyName ?? profile.fullName} (Solco) per ${
                    booking.service?.name ?? 'l’intervento'
                  } su ${booking.parcel?.name ?? 'il suo campo'}, finestra ${rangeIt(booking.windowStart, booking.windowEnd)}. Le scrivo per organizzarci sull’arrivo.`,
                  booking.client.phone
                )}
                target="_blank"
                rel="noreferrer"
              >
                <Button icon="message" variant="outline">
                  WhatsApp
                </Button>
              </a>
            )}
          </div>
        }
      />

      {booking.status === 'disputed' && (
        <div className="flex items-start gap-2 rounded-md border border-[#F3B5AC] bg-error-container px-4 py-3 text-[12px] text-on-error-container">
          <Icon name="alert-triangle" size={18} className="mt-0.5 shrink-0" />
          <span>
            <strong>Disputa in corso.</strong> Il committente ha contestato il lavoro. Attendi la decisione
            dell’amministratore: l’importo resta bloccato.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <WeatherNote centroid={booking.parcel?.centroid} start={booking.windowStart} end={booking.windowEnd} />
          {queued.length > 0 && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 px-4 py-3 text-[12px] text-ink"
            >
              <Icon name="cloud-off" size={18} className="mt-0.5 shrink-0 text-warning" />
              <span>
                <strong>
                  {queued.length === 1 ? '1 passo salvato sul telefono' : `${queued.length} passi salvati sul telefono`}
                </strong>{' '}
                ({queued.map((item) => outboxLabel(item)).join(', ')}). Partono da soli appena torna la rete: puoi
                continuare a lavorare.
                {queued.find((item) => item.lastError)?.lastError && (
                  <span className="mt-1 block text-[11px] text-error">
                    Ultimo tentativo non riuscito: {queued.find((item) => item.lastError)?.lastError}
                  </span>
                )}
              </span>
            </div>
          )}
          {(booking.status === 'assigned' || booking.status === 'in_progress') && !completeQueued && (
            <Card className="p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Modalità campo · un dito</p>
              {preparing && !arrived && (
                <Button className="mt-2 h-14 w-full text-base" icon="locate" loading={busy === 'geo'} onClick={() => void geoArrive()}>
                  Localizza arrivo
                </Button>
              )}
              {preparing && arrived && (
                <>
                  <Button
                    className="mt-2 h-14 w-full text-base"
                    icon="tractor"
                    disabled={!canStart}
                    loading={busy === 'start'}
                    onClick={() => void action('start', {}, 'Lavoro avviato.')}
                  >
                    Avvia ora
                  </Button>
                  {!canStart && <p className="mt-1.5 text-center text-[11px] text-muted">{startHint}</p>}
                </>
              )}
              {working && (
                <Button className="mt-2 h-14 w-full text-base" icon="check-circle" onClick={() => setCompleteOpen(true)}>
                  Termina ora
                </Button>
              )}
            </Card>
          )}
          {completeQueued && (
            <Card className="flex items-start gap-2 border border-warning/30 bg-warning/10 p-4">
              <Icon name="check-circle" size={20} className="mt-0.5 shrink-0 text-warning" />
              <div>
                <p className="text-[13px] font-bold text-ink">Fine lavoro salvata sul telefono</p>
                <p className="text-[11px] text-muted">
                  Ettari, note e foto partono appena torna la rete; poi il committente riceve la richiesta di approvazione.
                </p>
              </div>
            </Card>
          )}
          <RescheduleCard bookingId={booking.id} status={booking.status} />
          {(booking.status === 'assigned' || booking.status === 'in_progress') && !completeQueued && (
            <Card className="overflow-hidden border border-primary-container/30">
              <div className="relative bg-primary px-4 py-3 text-on-primary">
                <div
                  className="pointer-events-none absolute inset-0 opacity-70"
                  style={{
                    background:
                      'radial-gradient(80% 160% at 100% 0%, rgba(169,209,162,0.25), transparent 60%)'
                  }}
                />
                <div className="relative flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-on-primary-container">
                      Scheda cantiere
                    </p>
                    <p className="font-display text-[20px] font-semibold">
                      {preparing ? 'Prepara l’intervento' : 'Lavoro in corso'}
                    </p>
                  </div>
                  <Badge tone="primary" className="bg-on-primary/15 text-on-primary">
                    {preparing ? 'da avviare' : startQueued ? 'avvio in coda' : 'timer attivo'}
                  </Badge>
                </div>
              </div>

              <div className="space-y-4 p-4">
                {preparing && (
                  <>
                    {pendingSurcharge && (
                      <div className="flex items-start gap-2 rounded-sm border border-warning/30 bg-warning/10 px-3 py-2 text-[12px] text-ink">
                        <Icon name="clock" size={15} className="mt-0.5 shrink-0" />
                        <span>
                          Integrazione di {eur(pendingSurcharge.amount)} in attesa. Potrai avviare solo dopo la risposta
                          del committente.
                        </span>
                      </div>
                    )}

                    <div className="space-y-3">
                      <FieldStep
                        n={1}
                        title="Raggiungi il terreno"
                        done={arrived}
                        description="Apri la navigazione e porta il mezzo sul posto."
                        action={
                          <a href={navigateUrl} target="_blank" rel="noreferrer">
                            <Button icon="navigation" variant="outline">
                              Naviga
                            </Button>
                          </a>
                        }
                      />
                      <FieldStep
                        n={2}
                        title="Conferma arrivo"
                        done={arrived}
                        description={arrived ? `Arrivo registrato alle ${dateTimeIt(booking.events.find((e) => e.type === 'arrived')?.createdAt)}.` : 'Registra l’arrivo in campo prima di procedere.'}
                        action={
                          !arrived ? (
                            <Button
                              icon="pin"
                              loading={busy === 'arrived'}
                              onClick={() => void logEvent('arrived', 'Arrivo registrato.')}
                            >
                              Sono arrivato
                            </Button>
                          ) : undefined
                        }
                      />
                      <FieldStep
                        n={3}
                        title="Verifica il terreno"
                        done={terrainConfirmed}
                        description={
                          terrainConfirmed
                            ? 'Terreno verificato come dichiarato.'
                            : 'Confronta accesso, pietrosità e coltura con la scheda.'
                        }
                        action={
                          !terrainConfirmed ? (
                            <div className="flex flex-wrap gap-2">
                              <Button
                                icon="check"
                                variant="soft"
                                loading={busy === 'terrain_confirmed'}
                                onClick={() => void logEvent('terrain_confirmed', 'Terreno confermato come dichiarato.')}
                              >
                                Come dichiarato
                              </Button>
                              <Button icon="alert-triangle" variant="outline" onClick={() => setSurchargeOpen(true)}>
                                Difformità
                              </Button>
                            </div>
                          ) : undefined
                        }
                      />
                    </div>

                    <Button
                      block
                      size="lg"
                      icon="tractor"
                      className="min-h-[56px] text-[16px]"
                      disabled={!canStart}
                      loading={busy === 'start'}
                      onClick={() => void action('start', {}, 'Lavoro avviato. Timer attivo.')}
                    >
                      Avvia lavoro
                    </Button>
                    <p className="text-center text-[10px] text-muted">
                      {canStart ? 'Il timer parte da questo momento e resta visibile al committente.' : startHint}
                    </p>
                  </>
                )}

                {working && (
                  <>
                    <div className="rounded-md bg-surface-low p-4 text-center">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Tempo di lavoro</p>
                      <p data-testid="job-timer" className="font-mono text-[42px] font-semibold leading-none text-primary tabular-nums">
                        {elapsed}
                      </p>
                      <p className="mt-1 text-[11px] text-muted">
                        Avviato {dateTimeIt(startedAt)} · {ha(booking.parcel?.areaHa)} richiesti
                      </p>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Button
                        icon="check-circle"
                        variant="secondary"
                        className="min-h-[56px] text-[16px]"
                        onClick={() => setCompleteOpen(true)}
                      >
                        Termina lavoro
                      </Button>
                      <a href={navigateUrl} target="_blank" rel="noreferrer">
                        <Button block icon="navigation" variant="outline" className="min-h-[56px]">
                          Naviga al cantiere
                        </Button>
                      </a>
                    </div>
                    <p className="text-center text-[10px] text-muted">
                      A fine lavoro registra ettari eseguiti, foto e note. Il committente dovrà approvare.
                    </p>
                  </>
                )}
              </div>
            </Card>
          )}

          {booking.status === 'completed' && (
            <Card
              className={cn(
                'flex flex-wrap items-center justify-between gap-3 border p-4',
                booking.approvedAt ? 'border-success/30 bg-success/10' : 'border-warning/30 bg-warning/10'
              )}
            >
              <div className="flex items-start gap-2">
                <Icon
                  name={booking.approvedAt ? 'check-circle' : 'alert-triangle'}
                  size={20}
                  className={cn('mt-0.5', booking.approvedAt ? 'text-success' : 'text-warning')}
                />
                <div>
                  <p className="text-[13px] font-bold text-ink">Lavoro completato</p>
                  <p className="text-[11px] text-muted">
                    {booking.proof?.areaDoneHa != null ? `${ha(booking.proof.areaDoneHa)} eseguiti` : 'Ettari non indicati'} ·{' '}
                    {booking.approvedAt ? 'approvato dal committente' : 'in attesa di approvazione'}
                  </p>
                </div>
              </div>
              <Badge tone={booking.approvedAt ? 'success' : 'warning'}>
                {booking.approvedAt ? 'approvato' : 'da approvare'}
              </Badge>
            </Card>
          )}

          {preparing && (
            <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-start gap-2">
                <Icon name="alert-triangle" size={18} className="mt-0.5 text-warning" />
                <div>
                  <p className="text-[12px] font-bold text-ink">Il terreno non è come dichiarato?</p>
                  <p className="text-[11px] text-muted">
                    Invia una richiesta di integrazione con foto e importo: il committente deve accettare prima dell’avvio.
                  </p>
                </div>
              </div>
              <Button variant="outline" icon="euro" onClick={() => setSurchargeOpen(true)}>
                Segnala difformità
              </Button>
            </Card>
          )}

          {booking.proof && (booking.proof.photoPaths.length > 0 || booking.proof.notes || booking.proof.areaDoneHa || booking.status === 'in_progress') && (
            <Card className="p-4">
              <Section title="Prova di lavoro" icon="camera">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[12px] text-muted">
                    Ettari eseguiti: <strong className="font-mono text-ink">{ha(booking.proof.areaDoneHa)}</strong>
                  </p>
                  <p className="text-[10px] text-muted">
                    {dateTimeIt(booking.proof.startedAt)} → {dateTimeIt(booking.proof.endedAt)}
                  </p>
                </div>
                {booking.proof.notes && <p className="rounded-sm bg-surface-low px-3 py-2 text-[11px] text-muted">{booking.proof.notes}</p>}
                <PhotoStrip paths={booking.proof.photoPaths} />
                {booking.status === 'in_progress' && (
                  <div className="mt-2">
                    <p className="mb-1 text-[10px] uppercase tracking-[0.08em] text-muted">Nota vocale</p>
                    <VoiceRecorder existing={booking.proof.voiceNote} onSaved={saveVoice} />
                  </div>
                )}
              </Section>
            </Card>
          )}

          <Card className="p-4">
            <Section title="Timeline dell’intervento" icon="route">
              <BookingTimeline booking={booking} />
            </Section>
          </Card>
        </div>

        <aside className="space-y-4 lg:col-span-4">
          <Card className="p-4">
            <h2 className="text-[12px] font-bold text-ink">Il tuo compenso</h2>
            <div className="mt-2 space-y-1.5">
              {moneyRow('Importo servizio', eur(booking.total))}
              {moneyRow('Trattenute Solco', `− ${eur(booking.operatorFee)}`)}
              {moneyRow('Netto previsto', eur(booking.total - booking.operatorFee), true, 'success')}
            </div>
            <div className="mt-3 flex items-center justify-between rounded-sm bg-surface-low px-2.5 py-2 text-[11px]">
              <span className="text-muted">Garanzia</span>
              <Badge tone={booking.payment === 'released' ? 'success' : booking.payment === 'escrow_held' ? 'info' : 'neutral'}>
                {booking.payment === 'escrow_held' ? 'bloccato' : booking.payment === 'released' ? 'rilasciato' : booking.payment}
              </Badge>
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
                Fattura {booking.invoice.number}
              </Button>
            )}
          </Card>

          <ClusterSavingCard bookingId={booking.id} />

          {booking.parcel && (
            <Card className="overflow-hidden">
              <ParcelMap parcel={booking.parcel} className="h-44" />
              <div className="space-y-2 p-3">
                <div>
                  <p className="text-[13px] font-bold text-ink">{booking.parcel.name}</p>
                  <p className="text-[11px] text-muted">{booking.parcel.comune} ({booking.parcel.provincia})</p>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <Badge tone="neutral">{ha(booking.parcel.areaHa)}</Badge>
                  <Badge tone="neutral">Pend. {slopeLabels[booking.parcel.slope]}</Badge>
                  <Badge tone="neutral">Pietre {stoneLabels[booking.parcel.stoniness]}</Badge>
                  <Badge tone="neutral">Varco {booking.parcel.gateWidthM ?? '—'} m</Badge>
                </div>
                {booking.parcel.notes && <p className="text-[11px] text-muted">{booking.parcel.notes}</p>}
                <PhotoStrip paths={booking.parcel.photoPaths} empty="Nessuna foto del committente" />
              </div>
            </Card>
          )}

          <Card className="p-4">
            <h2 className="text-[12px] font-bold text-ink">Committente</h2>
            <p className="mt-1 text-[13px] font-bold text-ink">{booking.client?.companyName ?? booking.client?.fullName}</p>
            <p className="text-[11px] text-muted">{booking.client?.fullName}</p>
            {booking.client?.phone && (
              <a href={`tel:${booking.client.phone}`} className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                <Icon name="phone" size={13} /> {booking.client.phone}
              </a>
            )}
          </Card>
        </aside>
      </div>

      <Modal
        open={surchargeOpen}
        onClose={() => setSurchargeOpen(false)}
        title="Segnala difformità terreno"
        description="La richiesta blocca l’avvio finché il committente non decide."
        footer={
          <>
            <Button variant="outline" onClick={() => setSurchargeOpen(false)}>
              Annulla
            </Button>
            <Button icon="euro" loading={busy === 'surcharge'} onClick={() => void sendSurcharge()}>
              Invia richiesta
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Importo integrazione (€)" required hint="Solo il maggiore onere documentato: ore o mezzo extra.">
            <input
              className="field-input"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="45,00"
            />
          </Field>
          <Field label="Motivo della variazione" required>
            <textarea
              className="field-input min-h-[100px]"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Es. accesso ostruito da rami, varco 2,20 m contro 3,10 m dichiarati, roccia affiorante non segnalata…"
            />
          </Field>
          <Field label="Foto della difformità">
            <PhotoInput paths={surchargePhotos} onChange={setSurchargePhotos} folder={`b/${booking.id}`} max={3} label="Aggiungi foto" />
          </Field>
        </div>
      </Modal>

      <Modal
        open={completeOpen}
        onClose={() => setCompleteOpen(false)}
        title="Termina il lavoro"
        description="Registra ettari eseguiti, foto e note. Il committente riceverà la richiesta di approvazione."
        footer={
          <>
            <Button variant="outline" onClick={() => setCompleteOpen(false)}>
              Annulla
            </Button>
            <Button
              icon="check-circle"
              loading={busy === 'complete'}
              disabled={workPhotos.length < 2}
              onClick={() => void completeWork()}
            >
              Completa e invia
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Ettari eseguiti" required hint={`Richiesti ${ha(booking.parcel?.areaHa)}.`}>
            <input
              className="field-input"
              inputMode="decimal"
              value={areaDone}
              onChange={(e) => setAreaDone(e.target.value)}
              placeholder="2,40"
            />
          </Field>
          <Field label="Note di fine lavoro">
            <textarea
              className="field-input min-h-[90px]"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Zone non lavorate, alberi preservati, residui…"
            />
          </Field>
          <Field label="Foto del lavoro finito">
            <PhotoInput
              paths={workPhotos}
              onChange={setWorkPhotos}
              folder={`b/${booking.id}`}
              max={4}
              label="Aggiungi foto"
              allowOffline
            />
          </Field>
          {workPhotos.length < 2 && (
            <p className="flex items-start gap-1.5 rounded-sm border border-warning/25 bg-warning/10 px-3 py-2 text-[11px] text-ink">
              <Icon name="alert-triangle" size={13} className="mt-0.5 shrink-0" />
              Servono almeno 2 foto del lavoro finito: senza prove fotografiche il pulsante resta disattivato.
            </p>
          )}
          <div className="rounded-sm bg-surface-low px-3 py-2 text-[11px] text-muted">
            Completando, l’importo passa in rilascio e viene generata una fattura dimostrativa per il committente.
          </div>
        </div>
      </Modal>
    </div>
  )
}

function outboxLabel(item: OutboxItem) {
  if (item.kind === 'arrived') return 'arrivo GPS'
  if (item.kind === 'start') return 'avvio'
  if (item.kind === 'complete') return 'fine lavoro'
  if (item.kind === 'voice') return 'nota vocale'
  if (item.payload?.type === 'arrived') return 'arrivo'
  if (item.payload?.type === 'terrain_confirmed') return 'terreno verificato'
  return 'passo di cantiere'
}

function FieldStep({
  n,
  title,
  description,
  done,
  action
}: {
  n: number
  title: string
  description: string
  done: boolean
  action?: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-3 rounded-sm bg-surface-low p-3">
      <span
        className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-bold',
          done ? 'bg-success text-white' : 'bg-surface-high text-muted'
        )}
      >
        {done ? <Icon name="check" size={15} /> : n}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-bold text-ink">{title}</p>
        <p className="text-[11px] leading-snug text-muted">{description}</p>
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  )
}
function ClusterSavingCard({ bookingId }: { bookingId: string }) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)
  const offer = useQuery({
    queryKey: ['cluster-offer', bookingId],
    queryFn: () => backend.bookings.clusterOffer(bookingId)
  })

  if (offer.isLoading || offer.isError || !offer.data) return null
  const data = offer.data

  if (data.applied && data.discount > 0) {
    return (
      <Card className="border border-success/30 bg-success/10 p-3 text-[11px] leading-relaxed text-ink">
        <p className="font-bold text-success">Sconto raggruppamento applicato</p>
        <p className="mt-0.5 text-muted">
          {data.pct}% di risparmio di trasferta: −{eur(data.discount)} sul totale, commissioni già ricalcolate.
        </p>
      </Card>
    )
  }

  if (!data.eligible) return null

  const confirm = async () => {
    setBusy(true)
    try {
      await backend.bookings.confirmCluster(bookingId)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.booking(bookingId) }),
        queryClient.invalidateQueries({ queryKey: ['cluster-offer', bookingId] })
      ])
      toast('Sconto raggruppamento applicato.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Sconto non applicato.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-3">
      <h2 className="text-[12px] font-bold text-ink">Risparmio di trasferta</h2>
      <p className="mt-1 text-[11px] leading-relaxed text-muted">
        Hai già un lavoro in questa finestra entro 3 km: puoi condividere la trasferta e applicare il{' '}
        <strong className="text-ink">{data.pct}%</strong> di sconto al committente (−{eur(data.discount)}, cap{' '}
        {eur(data.cap)} su {eur(data.transfer)} di trasferta).
      </p>
      <Button size="sm" variant="outline" className="mt-2" loading={busy} onClick={() => void confirm()}>
        Confermo il risparmio e applico
      </Button>
    </Card>
  )
}
