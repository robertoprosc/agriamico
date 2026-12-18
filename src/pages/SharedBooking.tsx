import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { backend } from '../lib/backend'
import { dateIt, eur, ha } from '../lib/format'
import { Card, Spinner } from '../components/ui'
import { Icon } from '../components/Icon'

const STATUS_LABELS: Record<string, string> = {
  draft: 'Bozza',
  open: 'In cerca di operatore',
  assigned: 'Operatore assegnato',
  in_progress: 'Lavoro in corso',
  completed: 'Lavoro completato',
  disputed: 'In contestazione',
  cancelled: 'Annullato',
  paid: 'Pagato',
  released: 'Importo rilasciato',
  refunded: 'Rimborsato',
  escrow_held: 'Importo bloccato in garanzia',
  unpaid: 'Da pagare'
}

const EVENT_LABELS: Record<string, string> = {
  created: 'Richiesta creata',
  pay: 'Importo bloccato',
  accept: 'Operatore accettato',
  assign: 'Operatore assegnato',
  arrived: 'Operatore arrivato',
  start: 'Lavoro avviato',
  complete: 'Lavoro completato',
  approved: 'Importo approvato',
  dispute: 'Contestazione aperta',
  resolve: 'Contestazione chiusa',
  cancel: 'Prenotazione annullata',
  decline: 'Richiesta rifiutata da un operatore',
  surcharge_requested: 'Integrazione richiesta',
  surcharge_accepted: 'Integrazione accettata',
  surcharge_rejected: 'Integrazione rifiutata',
  reschedule_proposed: 'Proposta di nuova data',
  reschedule_accepted: 'Nuova data accettata',
  reschedule_rejected: 'Proposta rifiutata',
  cluster_discount: 'Sconto raggruppamento'
}

export default function SharedBookingPage() {
  const { token } = useParams()
  const query = useQuery({
    queryKey: ['shared-booking', token],
    queryFn: () => backend.sharedBooking(token ?? ''),
    enabled: Boolean(token),
    retry: false
  })

  return (
    <div className="mx-auto min-h-screen w-full max-w-xl bg-surface px-4 py-8">
      <div className="mb-6 flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand text-on-brand">
          <Icon name="leaf" size={18} />
        </span>
        <span className="font-display text-[21px] font-semibold tracking-[-0.02em] text-primary">Solco</span>
        <span className="ml-auto text-[11px] text-muted">Pagina condivisa in sola lettura</span>
      </div>

      {query.isLoading && (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      )}

      {query.isError && (
        <Card className="p-5 text-[13px] text-muted">Link non valido o scaduto. Chiedi un nuovo link a chi te l’ha inviato.</Card>
      )}

      {query.data && (
        <div className="space-y-4">
          <Card className="p-5">
            <p className="text-[11px] uppercase tracking-[0.08em] text-secondary">Intervento</p>
            <h1 className="mt-1 font-display text-[24px] font-semibold text-ink">
              {query.data.service ?? 'Servizio'} · {query.data.comune ?? ''}
            </h1>
            <p className="mt-1 text-[12px] text-muted">
              {query.data.areaHa != null ? ha(query.data.areaHa) : ''} · {dateIt(query.data.windowStart)} – {dateIt(query.data.windowEnd)}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="rounded-full bg-primary px-3 py-1 text-[11px] font-semibold text-on-primary">
                {STATUS_LABELS[query.data.status] ?? query.data.status}
              </span>
              <span className="rounded-full bg-info/15 px-3 py-1 text-[11px] font-semibold text-info">
                {STATUS_LABELS[query.data.payment] ?? query.data.payment}
              </span>
            </div>
            <p className="mt-4 text-[26px] font-semibold text-success">{eur(query.data.total)}</p>
            {query.data.clientFirstName && (
              <p className="mt-1 text-[11px] text-muted">Richiesta di {query.data.clientFirstName}</p>
            )}
          </Card>

          {query.data.operatorName && (
            <Card className="p-5">
              <p className="text-[11px] uppercase tracking-[0.08em] text-muted">Operatore</p>
              <p className="mt-1 text-[15px] font-semibold text-ink">{query.data.operatorName}</p>
              {query.data.operatorPhone && (
                <a href={`tel:${query.data.operatorPhone}`} className="mt-2 inline-flex items-center gap-2 text-[13px] font-semibold text-primary">
                  <Icon name="phone" size={15} />
                  {query.data.operatorPhone}
                </a>
              )}
            </Card>
          )}

          <Card className="p-5">
            <p className="text-[11px] uppercase tracking-[0.08em] text-muted">Cosa è successo</p>
            <ol className="mt-3 space-y-2">
              {query.data.events.map((event, index) => (
                <li key={`${event.type}-${index}`} className="flex items-start gap-2 text-[12px] text-ink">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                  <span className="flex-1">{EVENT_LABELS[event.type] ?? event.type}</span>
                  <span className="shrink-0 text-[10px] text-muted">{dateIt(event.createdAt)}</span>
                </li>
              ))}
            </ol>
          </Card>

          <p className="text-center text-[10px] leading-relaxed text-muted">
            Per privacy, questa pagina non mostra l’indirizzo esatto del campo né i contatti del committente.
          </p>
        </div>
      )}
    </div>
  )
}