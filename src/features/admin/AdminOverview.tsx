import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { backend } from '../../lib/backend'
import { AdminAssist } from './AdminAssist'
import { Link } from 'react-router-dom'
import { useAllBookings, useKpis, useUsers } from '../../lib/hooks'
import { dateIt, downloadCsv, eur, ha, haversineKm, rangeIt } from '../../lib/format'
import { Badge, Button, Card, PageHeader, Section, Skeleton, StatCard, StatusPill, cn, statusLabel } from '../../components/ui'
import { Icon } from '../../components/Icon'
import type { BookingStatus } from '../../lib/types'

const statusOrder: BookingStatus[] = ['draft', 'open', 'assigned', 'in_progress', 'completed', 'disputed', 'cancelled']

const statusColors: Record<BookingStatus, string> = {
  draft: 'bg-[#8A8F86]',
  open: 'bg-warning',
  assigned: 'bg-[#1D4ED8]',
  in_progress: 'bg-accent',
  completed: 'bg-success',
  disputed: 'bg-error',
  cancelled: 'bg-inverse-surface'
}

const auditLabels: Record<string, string> = {
  assign: 'Assegnazione manuale',
  dispute_resolve: 'Disputa risolta',
  settings_update: 'Parametri piattaforma',
  settings_change: 'Parametro modificato',
  document_review: 'Documento verificato',
  pricing_update: 'Coefficiente prezzi'
}

export default function AdminOverview() {
  const kpis = useKpis()
  const bookings = useAllBookings()
  const costs = useQuery({ queryKey: ['costs-summary'], queryFn: () => backend.admin.costsSummary() })
  const noMachine = useQuery({ queryKey: ['no-machine'], queryFn: () => backend.admin.noMachineRequests() })
  const metrics = useQuery({ queryKey: ['metrics'], queryFn: () => backend.admin.metrics() })
  const audit = useQuery({ queryKey: ['audit'], queryFn: () => backend.admin.auditList() })
  const users = useUsers()
  const waitlist = useQuery({ queryKey: ['waitlist-admin'], queryFn: () => backend.waitlist.list() })

  const open = (bookings.data ?? []).filter((b) => b.status === 'open')
  const disputes = (bookings.data ?? []).filter((b) => b.status === 'disputed')
  const recent = (bookings.data ?? []).slice(0, 6)
  const clientStats = useMemo(() => {
    const byClient = new Map<string, { completed: number; lastCreated: string }>()
    for (const booking of bookings.data ?? []) {
      const entry = byClient.get(booking.clientId) ?? { completed: 0, lastCreated: booking.createdAt }
      if (booking.status === 'completed') entry.completed += 1
      if (booking.createdAt > entry.lastCreated) entry.lastCreated = booking.createdAt
      byClient.set(booking.clientId, entry)
    }
    const rows = [...byClient.values()]
    const cutoff = Date.now() - 60 * 24 * 60 * 60 * 1000
    return {
      clients: rows.length,
      repeat: rows.filter((row) => row.completed >= 2).length,
      atRisk: rows.filter((row) => row.completed === 1 && new Date(row.lastCreated).getTime() < cutoff).length
    }
  }, [bookings.data])
  const margin = (kpis.data?.fees ?? 0) - (costs.data?.total ?? 0)

  const clusters = useMemo(() => {
    const pairs: { aId: string; bId: string; label: string; distance: number }[] = []
    for (let i = 0; i < open.length; i += 1) {
      for (let j = i + 1; j < open.length; j += 1) {
        const a = open[i]
        const b = open[j]
        if (!a.parcel || !b.parcel) continue
        if (a.serviceId !== b.serviceId) continue
        const overlap = a.windowStart <= b.windowEnd && b.windowStart <= a.windowEnd
        if (!overlap) continue
        const distance = haversineKm(a.parcel.centroid, b.parcel.centroid)
        if (distance <= 3) {
          pairs.push({
            aId: a.id,
            bId: b.id,
            label: `${a.parcel.comune} · ${a.service?.name ?? ''}`,
            distance: Math.round(distance * 10) / 10
          })
        }
      }
    }
    return pairs.slice(0, 3)
  }, [open])

  const maxStatus = Math.max(1, ...Object.values(kpis.data?.byStatus ?? { open: 1 }))

  function exportAll() {
    const rows: (string | number | null)[][] = [
      ['ID', 'Stato', 'Servizio', 'Particella', 'Comune', 'Cliente', 'Operatore', 'Dal', 'Al', 'Totale', 'Fee', 'Pagamento'],
      ...(bookings.data ?? []).map((b) => [
        b.id,
        statusLabel(b.status),
        b.service?.name ?? '',
        b.parcel?.name ?? '',
        b.parcel?.comune ?? '',
        b.client?.companyName ?? b.client?.fullName ?? '',
        b.operator?.companyName ?? '',
        b.windowStart,
        b.windowEnd,
        b.total,
        b.clientFee + b.operatorFee,
        b.payment
      ])
    ]
    downloadCsv(`solco-prenotazioni-${new Date().toISOString().slice(0, 10)}.csv`, rows)
  }

  if (kpis.isLoading || bookings.isLoading) return <Skeleton className="h-96" />

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Back-office"
        title="Overview operativa"
        subtitle="Domanda, assegnazioni e ricavi fee in un colpo d’occhio. I dati sono quelli correnti della piattaforma."
        actions={
          <>
            <Button variant="outline" icon="download" onClick={exportAll}>
              Export CSV
            </Button>
            <Link to="/a/bookings">
              <Button icon="calendar">Coda prenotazioni</Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="GMV in escrow/rilasciato" value={eur(kpis.data?.gmv ?? 0)} hint={`${kpis.data?.total ?? 0} prenotazioni`} icon="euro" tone="primary" />
        <StatCard label="Ricavi fee" value={eur(kpis.data?.fees ?? 0)} hint="committente + operatore" icon="chart" tone="secondary" />
        <StatCard label="Senza operatore" value={String(kpis.data?.openWithoutOperator ?? 0)} hint="richieste aperte" icon="alert-circle" tone="warning" />
        <StatCard
          label="Tempo medio assegnazione"
          value={kpis.data?.avgAssignmentHours != null ? `${kpis.data.avgAssignmentHours} h` : '—'}
          hint="accettazione o assign"
          icon="clock"
          tone="info"
        />
        <StatCard label="Rete" value={`${kpis.data?.operators ?? 0} / ${kpis.data?.clients ?? 0}`} hint="operatori / committenti" icon="users" tone="success" />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Clienti che ripetono"
          value={`${clientStats.repeat}/${clientStats.clients}`}
          hint="due o più lavori"
          icon="users"
          tone="success"
        />
        <StatCard
          label="Da ricontattare"
          value={String(clientStats.atRisk)}
          hint="un solo lavoro, 60+ giorni"
          icon="phone"
          tone="warning"
        />
        <StatCard
          label="Richieste senza mezzo"
          value={String(noMachine.data ?? 0)}
          hint="rifiuti per mezzo"
          icon="tractor"
          tone="info"
        />
        <StatCard
          label="Margine registrato"
          value={eur(margin)}
          hint={`costi ${eur(costs.data?.total ?? 0)}`}
          icon="chart"
          tone="primary"
        />
      </div>

      <AdminAssist />

      {(waitlist.data?.length ?? 0) > 0 && (
        <Section
          title="Lista d’attesa operatori"
          icon="clock"
          description="Operatori al completo che vorrebbero il lavoro se si libera: contattali se l’assegnatario rinuncia."
        >
          <Card className="divide-y divide-hairline">
            {waitlist.data!.slice(0, 8).map((entry) => {
              const booking = (bookings.data ?? []).find((b) => b.id === entry.bookingId)
              const person = users.data?.find((u) => u.id === entry.profileId)
              return (
                <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[12px]">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">
                      {person?.companyName ?? person?.fullName ?? 'Operatore'}
                      {booking && (
                        <span className="font-normal text-muted">
                          {' '}
                          · {booking.service?.name ?? 'Intervento'} a {booking.parcel?.comune ?? '—'}
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-muted">
                      {booking ? rangeIt(booking.windowStart, booking.windowEnd) : 'Intervento non trovato'} · in lista dal{' '}
                      {dateIt(entry.createdAt)}
                      {entry.note ? ` · ${entry.note}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {booking && <StatusPill status={booking.status} />}
                    {person?.phone && (
                      <a href={`tel:${person.phone}`}>
                        <Button size="sm" variant="outline" icon="phone">
                          Chiama
                        </Button>
                      </a>
                    )}
                  </div>
                </div>
              )
            })}
          </Card>
        </Section>
      )}

      <Section
        title="Imbuto e registro azioni"
        icon="chart"
        description="Eventi tracciati dall’app e azioni sensibili dell’assistenza."
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="p-4 lg:col-span-7">
            <div className="flex flex-wrap gap-2">
              {[
                ['Particelle create', metrics.data?.parcel_created ?? 0],
                ['Preventivi', metrics.data?.quote_created ?? 0],
                ['Pagamenti', metrics.data?.payment_simulated ?? 0],
                ['Lavori completati', metrics.data?.job_completed ?? 0],
                ['Approvazioni', metrics.data?.payment_approved ?? 0],
                ['Contestazioni', metrics.data?.dispute_opened ?? 0],
                ['Lavori ripetuti', metrics.data?.job_repeated ?? 0],
                ['Condivisioni', metrics.data?.booking_shared ?? 0]
              ].map(([label, value]) => (
                <span key={String(label)} className="rounded-full bg-surface-low px-3 py-1.5 text-[11px] text-ink">
                  <strong className="font-mono text-primary">{value}</strong> {label}
                </span>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-muted">
              Conversione preventivo → pagamento:{' '}
              {metrics.data?.quote_created
                ? `${Math.round(((metrics.data?.payment_simulated ?? 0) / metrics.data.quote_created) * 100)}%`
                : '—'}
            </p>
          </Card>
          <Card className="p-4 lg:col-span-5">
            <ul className="space-y-1.5">
              {(audit.data ?? []).slice(0, 6).map((entry) => (
                <li key={entry.id} className="flex items-start justify-between gap-2 text-[11px]">
                  <span className="min-w-0 text-ink">
                    <strong>{auditLabels[entry.action] ?? entry.action}</strong>
                    {entry.entity === 'booking' && entry.entityId ? (
                      <>
                        {' · '}
                        <Link to={`/a/bookings/${entry.entityId}`} className="font-mono text-primary hover:underline">
                          #{entry.entityId.slice(0, 6)}
                        </Link>
                      </>
                    ) : entry.entityId ? (
                      <span className="font-mono text-muted"> · {entry.entityId.slice(0, 12)}</span>
                    ) : null}
                    <span className="block text-[10px] text-muted">
                      {users.data?.find((u) => u.id === entry.actorId)?.fullName ?? 'sistema'} · {dateIt(entry.createdAt)}
                    </span>
                  </span>
                </li>
              ))}
              {(audit.data ?? []).length === 0 && <li className="text-[11px] text-muted">Nessuna azione registrata.</li>}
            </ul>
          </Card>
        </div>
      </Section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="p-4 lg:col-span-5">
          <Section title="Distribuzione stati" icon="chart" description="Tutte le prenotazioni">
            <div className="space-y-2.5">
              {statusOrder.map((status) => {
                const count = kpis.data?.byStatus[status] ?? 0
                return (
                  <div key={status}>
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-ink">{statusLabel(status)}</span>
                      <span className="font-mono text-muted">{count}</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-surface-high">
                      <div
                        className={cn('h-full rounded-full', statusColors[status])}
                        style={{ width: `${Math.max(3, (count / maxStatus) * 100)}%`, opacity: count ? 1 : 0.25 }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </Section>
        </Card>

        <Card className="p-4 lg:col-span-7">
          <Section
            title="Coda operativa"
            icon="list"
            description={`${open.length} richieste aperte da assegnare`}
            action={
              <Link to="/a/bookings" className="link-quiet">
                Apri coda
              </Link>
            }
          >
            {open.length ? (
              <div className="space-y-2">
                {open.slice(0, 5).map((booking) => (
                  <Link
                    key={booking.id}
                    to={`/a/bookings/${booking.id}`}
                    className="flex items-center gap-3 rounded-sm bg-surface-low px-3 py-2 transition-colors hover:bg-surface-container"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-variant text-primary">
                      <Icon name="tractor" size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-semibold text-ink">
                        {booking.service?.name} · {booking.parcel?.comune}
                      </p>
                      <p className="truncate text-[10px] text-muted">
                        {booking.parcel?.name} · {ha(booking.parcel?.areaHa)} · {rangeIt(booking.windowStart, booking.windowEnd)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-[11px] font-semibold text-ink">{eur(booking.total + booking.clientFee)}</p>
                      <p className="text-[9px] text-muted">creata {dateIt(booking.createdAt)}</p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="rounded-sm bg-surface-low px-3 py-6 text-center text-[12px] text-muted">
                Nessuna richiesta in attesa: buon segno.
              </div>
            )}
          </Section>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="p-4 lg:col-span-5">
          <Section title="Dispute da risolvere" icon="scale" description="Escrow bloccato">
            {disputes.length ? (
              <div className="space-y-2">
                {disputes.map((booking) => (
                  <Link
                    key={booking.id}
                    to={`/a/bookings/${booking.id}`}
                    className="flex items-center justify-between gap-3 rounded-sm border border-[#F3B5AC] bg-error-container/50 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-bold text-on-error-container">
                        {booking.parcel?.name} · {booking.service?.name}
                      </p>
                      <p className="truncate text-[10px] text-on-error-container/80">
                        {String(booking.events.find((e) => e.type === 'dispute')?.payload.reason ?? 'Contestazione aperta')}
                      </p>
                    </div>
                    <Badge tone="error">risolvi</Badge>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="rounded-sm bg-surface-low px-3 py-6 text-center text-[12px] text-muted">
                Nessuna disputa aperta.
              </div>
            )}
          </Section>
        </Card>

        <Card className="p-4 lg:col-span-7">
          <Section title="Cluster suggeriti" icon="route" description="Stesso servizio, finestre sovrapposte, entro 3 km">
            {clusters.length ? (
              <div className="space-y-2">
                {clusters.map((cluster) => (
                  <div key={`${cluster.aId}-${cluster.bId}`} className="flex items-center justify-between gap-3 rounded-sm bg-secondary-container/50 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <Icon name="route" size={15} className="text-secondary" />
                      <p className="text-[12px] font-semibold text-on-secondary-container">{cluster.label}</p>
                    </div>
                    <Badge tone="secondary">{cluster.distance} km</Badge>
                  </div>
                ))}
                <p className="text-[10px] text-muted">
                  Nell’MVP il cluster è un suggerimento: l’assegnazione resta manuale.
                </p>
              </div>
            ) : (
              <div className="rounded-sm bg-surface-low px-3 py-6 text-center text-[12px] text-muted">
                Nessuna coppia di richieste compatibile al momento.
              </div>
            )}
          </Section>
        </Card>
      </div>

      <Card className="p-4">
        <Section
          title="Ultime prenotazioni"
          icon="calendar"
          action={
            <Link to="/a/bookings" className="link-quiet">
              Vedi tutte
            </Link>
          }
        >
          <div className="divide-y divide-outline-variant">
            {recent.map((booking) => (
              <Link
                key={booking.id}
                to={`/a/bookings/${booking.id}`}
                className="flex flex-wrap items-center gap-2 py-2.5 transition-colors hover:bg-surface-low sm:flex-nowrap"
              >
                <span className="w-24 shrink-0 font-mono text-[10px] text-muted">{dateIt(booking.createdAt)}</span>
                <p className="min-w-0 flex-1 truncate text-[12px] font-semibold text-ink">
                  {booking.service?.name} · {booking.parcel?.name}
                </p>
                <span className="text-[10px] text-muted">{booking.client?.companyName ?? booking.client?.fullName}</span>
                <span className="font-mono text-[11px] font-semibold text-ink">{eur(booking.total)}</span>
                <StatusPill status={booking.status} />
              </Link>
            ))}
          </div>
        </Section>
      </Card>
    </div>
  )
}