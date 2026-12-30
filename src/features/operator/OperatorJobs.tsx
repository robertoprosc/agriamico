import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useOperatorJobs } from '../../lib/hooks'
import { backend } from '../../lib/backend'
import { dateIt, eur, ha, rangeIt } from '../../lib/format'
import { Badge, Button, Card, EmptyState, PageHeader, Section, Skeleton, StatCard, StatusPill, cn, useToast } from '../../components/ui'
import { Icon } from '../../components/Icon'
import type { BookingFull } from '../../lib/types'

function nextAction(booking: BookingFull) {
  if (booking.status === 'assigned') return { label: 'Da avviare', tone: 'warning' as const }
  if (booking.status === 'in_progress') return { label: 'In corso', tone: 'secondary' as const }
  if (booking.status === 'disputed') return { label: 'In verifica', tone: 'error' as const }
  if (booking.status === 'completed') return { label: 'Completato', tone: 'success' as const }
  return { label: booking.status, tone: 'neutral' as const }
}

export default function OperatorJobs() {
  const jobs = useOperatorJobs()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [filter, setFilter] = useState<'active' | 'completed' | 'all'>('active')
  const daysOff = useQuery({ queryKey: ['days-off'], queryFn: () => backend.capacity.daysOff() })

  const toggleDay = async (iso: string, off: boolean) => {
    try {
      await backend.capacity.toggleDayOff(iso, off)
      await queryClient.invalidateQueries({ queryKey: ['days-off'] })
      toast(off ? 'Giorno segnato come riposo: non riceverai accettazioni in quella data.' : 'Giorno di nuovo disponibile.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Modifica non riuscita.', 'error')
    }
  }

  const list = useMemo(() => {
    const all = jobs.data ?? []
    if (filter === 'active') return all.filter((b) => ['assigned', 'in_progress', 'disputed'].includes(b.status))
    if (filter === 'completed') return all.filter((b) => ['completed', 'cancelled'].includes(b.status))
    return all
  }, [jobs.data, filter])

  const netReleased = (jobs.data ?? [])
    .filter((b) => b.payment === 'released')
    .reduce((sum, b) => sum + b.total - b.operatorFee, 0)
  const inEscrow = (jobs.data ?? [])
    .filter((b) => b.payment === 'escrow_held')
    .reduce((sum, b) => sum + b.total - b.operatorFee, 0)
  const toStart = (jobs.data ?? []).filter((b) => b.status === 'assigned').length
  const inField = (jobs.data ?? []).filter((b) => b.status === 'in_progress').length

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Agenda operatore"
        title="I miei cantieri"
        subtitle="Ogni lavoro conserva finestra, prove, foto e stato del pagamento. Apri la scheda per operare in campo."
        actions={
          <Link to="/o">
            <Button variant="outline" icon="list">
              Bacheca richieste
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Da avviare" value={String(toStart)} hint="assegnati" icon="calendar" tone="warning" />
        <StatCard label="In campo" value={String(inField)} hint="timer attivo" icon="tractor" tone="secondary" />
        <StatCard label="Incassato" value={eur(netReleased)} hint="importo rilasciato" icon="check-circle" tone="success" />
        <StatCard label="Bloccati in garanzia" value={eur(inEscrow)} hint="in attesa" icon="lock" tone="info" />
      </div>

      <div className="grid grid-cols-7 gap-1.5" aria-label="Prossimi sette giorni">
        {Array.from({ length: 7 }, (_, index) => {
          const date = new Date()
          date.setDate(date.getDate() + index)
          const iso = date.toISOString().slice(0, 10)
          const label =
            index === 0
              ? 'Oggi'
              : index === 1
                ? 'Domani'
                : date.toLocaleDateString('it-IT', { weekday: 'short' }).slice(0, 3)
          const count = (jobs.data ?? []).filter(
            (b) => b.status !== 'cancelled' && b.windowStart <= iso && iso <= b.windowEnd
          ).length
          const off = (daysOff.data ?? []).includes(iso)
          return (
            <button
              key={iso}
              type="button"
              onClick={() => void toggleDay(iso, !off)}
              aria-pressed={off}
              title={off ? 'Torna disponibile' : 'Segna come riposo'}
              className={cn(
                'min-h-[56px] rounded-md border px-1 py-2 text-center transition-colors',
                off
                  ? 'border-error/40 bg-error-container/40 text-error'
                  : count > 0
                    ? 'border-primary/30 bg-surface-variant text-primary'
                    : 'border-hairline bg-surface-lowest text-muted'
              )}
            >
              <p className="text-[10px] font-semibold uppercase tracking-[0.04em]">{label}</p>
              <p className="mt-0.5 text-[12px] font-bold">{off ? 'riposo' : count > 0 ? `${count} lavori` : 'libero'}</p>
            </button>
          )
        })}
      </div>

      <div className="flex items-center gap-1 rounded-full bg-surface-low p-1 sm:w-fit">
        {[
          { value: 'active', label: 'Da fare' },
          { value: 'completed', label: 'Conclusi' },
          { value: 'all', label: 'Tutti' }
        ].map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setFilter(item.value as typeof filter)}
            className={cn(
              'flex-1 rounded-full px-4 py-1.5 text-[11px] font-semibold transition-colors sm:flex-none',
              filter === item.value ? 'bg-primary text-on-primary' : 'text-muted hover:text-ink'
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <Section
        title={filter === 'completed' ? 'Cantieri conclusi' : 'Cantieri assegnati'}
        icon="tractor"
        description={`${list.length} interventi`}
      >
        {jobs.isLoading ? (
          <Skeleton className="h-64" />
        ) : list.length === 0 ? (
          <EmptyState
            icon="tractor"
            title="Nessun cantiere"
            description="Accetta una richiesta dalla bacheca: comparirà qui con la scheda operativa."
            action={
              <Link to="/o">
                <Button icon="list">Vai alla bacheca</Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-2">
            {list.map((booking) => {
              const action = nextAction(booking)
              return (
                <Card key={booking.id} className="flex flex-wrap items-center gap-3 px-3 py-3 sm:flex-nowrap">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-variant text-primary">
                    <Icon name="tractor" size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-[13px] font-bold text-ink">{booking.service?.name}</p>
                      <StatusPill status={booking.status} />
                      <Badge tone={action.tone}>{action.label}</Badge>
                    </div>
                    <p className="truncate text-[11px] text-muted">
                      {booking.parcel?.name} · {booking.parcel?.comune} · {ha(booking.parcel?.areaHa)} ·{' '}
                      {rangeIt(booking.windowStart, booking.windowEnd)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="text-right">
                      <p className="font-mono text-[12px] font-semibold text-success tabular-nums">
                        {eur(booking.total - booking.operatorFee)}
                      </p>
                      <p className="text-[9px] text-muted">netto</p>
                    </div>
                    <Link to={`/o/jobs/${booking.id}`} aria-label="Apri cantiere">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-on-primary hover:bg-primary-container">
                        <Icon name="arrow-right" size={16} />
                      </span>
                    </Link>
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </Section>

      <p className="flex items-center gap-1.5 text-[11px] text-muted">
        <Icon name="info" size={13} />
        Dati aggiornati {jobs.dataUpdatedAt ? dateIt(new Date(jobs.dataUpdatedAt)) : '—'} · le azioni di campo richiedono
        connessione (coda offline in fase 2).
      </p>
    </div>
  )
}