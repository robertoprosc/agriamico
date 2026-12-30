import type { BookingEvent, BookingFull } from '../lib/types'
import { dateTimeIt, eur, ha, rangeIt } from '../lib/format'
import { Icon, type IconName } from './Icon'
import { cn } from './ui'

const meta: Record<string, { icon: IconName; tone: string }> = {
  created: { icon: 'plus', tone: 'bg-surface-high text-muted' },
  pay: { icon: 'lock', tone: 'bg-info/15 text-info' },
  accept: { icon: 'check', tone: 'bg-success/15 text-success' },
  assign: { icon: 'user', tone: 'bg-info/15 text-info' },
  arrived: { icon: 'pin', tone: 'bg-surface-variant text-primary' },
  terrain_confirmed: { icon: 'check-circle', tone: 'bg-surface-variant text-primary' },
  start: { icon: 'tractor', tone: 'bg-warning/15 text-warning' },
  complete: { icon: 'check-circle', tone: 'bg-success/15 text-success' },
  approved: { icon: 'shield', tone: 'bg-success/15 text-success' },
  dispute: { icon: 'alert-triangle', tone: 'bg-error-container text-error' },
  resolve: { icon: 'scale', tone: 'bg-surface-high text-ink' },
  surcharge_requested: { icon: 'euro', tone: 'bg-warning/15 text-warning' },
  surcharge_accepted: { icon: 'euro', tone: 'bg-success/15 text-success' },
  surcharge_rejected: { icon: 'euro', tone: 'bg-error-container text-error' },
  cancel: { icon: 'close', tone: 'bg-surface-high text-muted' },
  cancelled: { icon: 'close', tone: 'bg-surface-high text-muted' },
  decline: { icon: 'close', tone: 'bg-surface-high text-muted' },
  cluster_discount: { icon: 'euro', tone: 'bg-success/15 text-success' },
  reschedule_proposed: { icon: 'calendar', tone: 'bg-warning/15 text-warning' },
  reschedule_accepted: { icon: 'calendar', tone: 'bg-success/15 text-success' },
  reschedule_rejected: { icon: 'calendar', tone: 'bg-surface-high text-muted' }
}

const labels: Record<string, string> = {
  created: 'Richiesta creata',
  pay: 'Importo in garanzia',
  accept: 'Intervento accettato',
  assign: 'Operatore assegnato',
  arrived: 'Arrivo in campo',
  terrain_confirmed: 'Terreno verificato',
  start: 'Lavoro avviato',
  complete: 'Lavoro completato',
  approved: 'Intervento approvato',
  dispute: 'Contestazione aperta',
  resolve: 'Disputa risolta',
  surcharge_requested: 'Integrazione richiesta',
  surcharge_accepted: 'Integrazione accettata',
  surcharge_rejected: 'Integrazione rifiutata',
  cancel: 'Prenotazione annullata',
  cancelled: 'Prenotazione annullata',
  decline: 'Richiesta rifiutata da un operatore',
  cluster_discount: 'Sconto raggruppamento applicato',
  reschedule_proposed: 'Proposta di nuova data',
  reschedule_accepted: 'Nuova data accettata',
  reschedule_rejected: 'Proposta di nuova data rifiutata'
}

function describe(event: BookingEvent, booking: BookingFull) {
  const payload = event.payload ?? {}
  const amount = payload.amount != null ? eur(Number(payload.amount)) : null
  switch (event.type) {
    case 'created':
      return `Richiesta inviata per la finestra ${rangeIt(booking.windowStart, booking.windowEnd)}.`
    case 'pay':
      return 'Importo bloccato in garanzia (pagamento simulato nell’MVP).'
    case 'accept':
      return `${booking.operator?.companyName ?? 'Un contoterzista'} ha accettato l’intervento.`
    case 'assign':
      return `Assegnata a ${booking.operator?.companyName ?? 'un operatore'} dall’amministratore.`
    case 'arrived':
      return 'Operatore arrivato sul terreno.'
    case 'terrain_confirmed':
      return 'Terreno confermato come dichiarato dall’operatore.'
    case 'start':
      return 'Lavoro avviato in campo.'
    case 'complete': {
      const done = payload.area_done_ha ?? payload.areaDoneHa
      return done != null
        ? `Lavoro completato su ${ha(Number(done))}.`
        : 'Lavoro completato.'
    }
    case 'approved':
      return 'Intervento approvato dal committente: nessuna contestazione.'
    case 'dispute':
      return payload.reason ? `Contestazione: ${String(payload.reason)}` : 'Contestazione aperta dal committente.'
    case 'resolve':
      return `Disputa risolta: ${payload.outcome === 'cancelled' ? 'annullata e rimborsata' : 'completata e rilasciata'}.`
    case 'surcharge_requested':
      return `${amount} richiesti per difformità: ${String(payload.reason ?? '')}`
    case 'surcharge_accepted':
      return `${amount} accettati: importo della prenotazione aggiornato.`
    case 'surcharge_rejected':
      return `${amount} rifiutati: resta valido il preventivo iniziale.`
    case 'cancel':
    case 'cancelled':
      return 'Prenotazione annullata.'
    case 'decline':
      return payload.reason
        ? `Rifiutata: ${payload.reason === 'no_machine' ? 'mezzo non disponibile' : payload.reason === 'too_far' ? 'troppo lontano' : payload.reason === 'not_available' ? 'data non disponibile' : 'altro motivo'}.`
        : 'Un operatore ha rifiutato la richiesta.'
    case 'cluster_discount':
      return `Sconto raggruppamento ${payload.pct ?? ''}%: ${eur(Number(payload.discount ?? 0))} di risparmio di trasferta.`
    case 'reschedule_proposed':
      return `Proposta di spostare al ${rangeIt(String(payload.new_start ?? booking.windowStart), String(payload.new_end ?? booking.windowEnd))}.`
    case 'reschedule_accepted':
      return `Nuova data confermata: ${rangeIt(String(payload.new_start ?? booking.windowStart), String(payload.new_end ?? booking.windowEnd))}.`
    case 'reschedule_rejected':
      return 'Proposta rifiutata: resta la data originale.'
    default:
      return event.type.replace(/_/g, ' ')
  }
}

function actor(event: BookingEvent, booking: BookingFull) {
  if (!event.actorId) return 'Sistema'
  if (event.actorId === booking.clientId) return booking.client?.fullName ?? 'Committente'
  if (event.actorId === booking.operatorId) return booking.operator?.companyName ?? 'Contoterzista'
  return 'Solco'
}

export function BookingTimeline({ booking }: { booking: BookingFull }) {
  const events = booking.events.length
    ? booking.events
    : ([
        {
          id: 'fallback',
          bookingId: booking.id,
          actorId: booking.clientId,
          type: 'created',
          payload: {},
          createdAt: booking.createdAt
        }
      ] as BookingEvent[])

  return (
    <ol className="relative space-y-0">
      {events.map((event, index) => {
        const config = meta[event.type] ?? { icon: 'info' as IconName, tone: 'bg-surface-high text-muted' }
        return (
          <li key={event.id} className="relative flex gap-3 pb-4 last:pb-0">
            {index < events.length - 1 && (
              <span className="absolute left-[15px] top-8 h-[calc(100%-20px)] w-px bg-outline-variant" />
            )}
            <span
              className={cn(
                'relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                config.tone
              )}
            >
              <Icon name={config.icon} size={15} />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <p className="text-[13px] font-semibold text-ink">
                  {labels[event.type] ?? event.type.replace(/_/g, ' ')}
                </p>
                <time className="font-mono text-[10px] text-muted">{dateTimeIt(event.createdAt)}</time>
              </div>
              <p className="mt-0.5 text-[12px] leading-snug text-muted">{describe(event, booking)}</p>
              {typeof event.payload?.offline_at === 'string' && (
                <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-ink">
                  <Icon name="cloud-off" size={12} className="text-warning" />
                  Fatto in campo senza rete alle {dateTimeIt(String(event.payload.offline_at))}, inviato dopo.
                </p>
              )}
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-outline">
                {actor(event, booking)}
              </p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}