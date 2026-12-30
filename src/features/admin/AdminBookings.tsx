import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { backend } from '../../lib/backend'
import { useAllBookings, useOperators, useServices } from '../../lib/hooks'
import { dateIt, downloadCsv, eur, ha, haversineKm, rangeIt } from '../../lib/format'
import type { BookingFull } from '../../lib/types'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  PageHeader,
  Skeleton,
  StatCard,
  StatusPill,
  cn,
  useToast
} from '../../components/ui'
import { Icon } from '../../components/Icon'

const statuses = [
  { value: 'all', label: 'Tutti' },
  { value: 'open', label: 'Aperte' },
  { value: 'assigned', label: 'Assegnate' },
  { value: 'in_progress', label: 'In corso' },
  { value: 'completed', label: 'Completate' },
  { value: 'disputed', label: 'Dispute' },
  { value: 'draft', label: 'Bozze' },
  { value: 'cancelled', label: 'Annullate' }
]

export default function AdminBookings() {
  const bookings = useAllBookings()
  const operators = useOperators()
  const services = useServices()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [status, setStatus] = useState('all')
  const [service, setService] = useState('all')
  const [search, setSearch] = useState('')
  const [assignTarget, setAssignTarget] = useState<BookingFull | null>(null)
  const [selectedOperator, setSelectedOperator] = useState<string | null>(null)
  const [assigning, setAssigning] = useState(false)

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return (bookings.data ?? []).filter((booking) => {
      if (status !== 'all' && booking.status !== status) return false
      if (service !== 'all' && booking.serviceId !== service) return false
      if (!needle) return true
      return [
        booking.service?.name,
        booking.parcel?.name,
        booking.parcel?.comune,
        booking.client?.companyName,
        booking.client?.fullName,
        booking.operator?.companyName
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle))
    })
  }, [bookings.data, status, service, search])

  const ranked = useMemo(() => {
    if (!assignTarget?.parcel) return []
    return (operators.data ?? [])
      .map((operator) => ({
        ...operator,
        distanceKm:
          operator.baseLocation && assignTarget.parcel
            ? Math.round(haversineKm(operator.baseLocation, assignTarget.parcel.centroid) * 10) / 10
            : null
      }))
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999))
  }, [operators.data, assignTarget])

  async function assign() {
    if (!assignTarget || !selectedOperator) return
    setAssigning(true)
    try {
      await backend.bookings.action(assignTarget.id, 'assign', { operatorId: selectedOperator })
      await backend.admin.log('assign', 'booking', assignTarget.id, { operatorId: selectedOperator }).catch(() => undefined)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin'] }),
        queryClient.invalidateQueries({ queryKey: ['booking', assignTarget.id] })
      ])
      toast('Operatore assegnato.', 'success')
      setAssignTarget(null)
      setSelectedOperator(null)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Assegnazione non riuscita.', 'error')
    } finally {
      setAssigning(false)
    }
  }

  function exportCsv() {
    const rows: (string | number | null)[][] = [
      ['Stato', 'Servizio', 'Particella', 'Comune', 'Cliente', 'Operatore', 'Dal', 'Al', 'Totale', 'Fee', 'Pagamento'],
      ...filtered.map((b) => [
        b.status,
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
    downloadCsv(`solco-coda-${new Date().toISOString().slice(0, 10)}.csv`, rows)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Back-office"
        title="Coda prenotazioni"
        subtitle="Assegna manualmente, controlla pagamenti e risolvi eccezioni. L’RLS impedisce agli operatori di vedere le richieste non proprie."
        actions={
          <>
            <Button variant="outline" icon="download" onClick={exportCsv}>
              Export filtrato
            </Button>
            <Link to="/a">
              <Button variant="ghost" icon="chart">
                Overview
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Aperte"
          value={String((bookings.data ?? []).filter((b) => b.status === 'open').length)}
          hint="senza operatore"
          icon="alert-circle"
          tone="warning"
        />
        <StatCard
          label="In corso"
          value={String((bookings.data ?? []).filter((b) => b.status === 'in_progress').length)}
          hint="cantieri attivi"
          icon="tractor"
          tone="secondary"
        />
        <StatCard
          label="Dispute"
          value={String((bookings.data ?? []).filter((b) => b.status === 'disputed').length)}
          hint="escrow bloccato"
          icon="scale"
          tone="warning"
        />
        <StatCard
          label="Filtrate"
          value={String(filtered.length)}
          hint={`su ${bookings.data?.length ?? 0}`}
          icon="filter"
          tone="info"
        />
      </div>

      <Card className="space-y-3 p-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row">
            <label className="relative flex-1 sm:max-w-xs">
              <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cerca particella, comune, cliente…"
                className="field-input pl-9"
              />
            </label>
            <select className="field-input sm:max-w-[200px]" value={service} onChange={(e) => setService(e.target.value)}>
              <option value="all">Tutti i servizi</option>
              {(services.data ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1 overflow-x-auto rounded-full bg-surface-low p-1 scroll-thin">
            {statuses.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setStatus(item.value)}
                className={cn(
                  'whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-semibold',
                  status === item.value ? 'bg-primary text-on-primary' : 'text-muted hover:text-ink'
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {bookings.isLoading ? (
        <Skeleton className="h-80" />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="search"
          title="Nessuna prenotazione con questi filtri"
          description="Azzera ricerca e stato per vedere tutta la coda."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setStatus('all')
                setService('all')
                setSearch('')
              }}
            >
              Azzera filtri
            </Button>
          }
        />
      ) : (
        <>
          <Card className="hidden overflow-hidden lg:block">
            <div className="grid grid-cols-[2fr_1.4fr_1fr_1fr_auto] gap-3 border-b border-outline-variant bg-surface-low px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted">
              <span>Intervento</span>
              <span>Cliente / operatore</span>
              <span>Finestra</span>
              <span>Importo</span>
              <span className="text-right">Azioni</span>
            </div>
            <div className="divide-y divide-outline-variant">
              {filtered.map((booking) => (
                <div key={booking.id} className="grid grid-cols-[2fr_1.4fr_1fr_1fr_auto] items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-[12px] font-bold text-ink">{booking.service?.name}</p>
                      <StatusPill status={booking.status} />
                    </div>
                    <p className="truncate text-[10px] text-muted">
                      {booking.parcel?.name} · {booking.parcel?.comune} · {ha(booking.parcel?.areaHa)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-semibold text-ink">
                      {booking.client?.companyName ?? booking.client?.fullName}
                    </p>
                    <p className="truncate text-[10px] text-muted">
                      {booking.operator?.companyName ?? 'da assegnare'}
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[11px] font-semibold text-ink">{rangeIt(booking.windowStart, booking.windowEnd)}</p>
                    <p className="text-[9px] text-muted">{dateIt(booking.createdAt)}</p>
                  </div>
                  <div>
                    <p className="font-mono text-[12px] font-semibold text-ink">{eur(booking.total + booking.clientFee)}</p>
                    <p className="text-[9px] text-muted">fee {eur(booking.clientFee + booking.operatorFee)}</p>
                  </div>
                  <div className="flex items-center justify-end gap-1">
                    {booking.status === 'open' && (
                      <Button
                        size="sm"
                        variant="soft"
                        icon="user"
                        onClick={() => {
                          setAssignTarget(booking)
                          setSelectedOperator(null)
                        }}
                      >
                        Assegna
                      </Button>
                    )}
                    <Link to={`/a/bookings/${booking.id}`} aria-label="Apri prenotazione">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-low text-primary hover:bg-surface-high">
                        <Icon name="eye" size={15} />
                      </span>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <div className="space-y-2 lg:hidden">
            {filtered.map((booking) => (
              <Card key={booking.id} className="flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-[12px] font-bold text-ink">{booking.service?.name}</p>
                    <StatusPill status={booking.status} />
                  </div>
                  <p className="truncate text-[10px] text-muted">
                    {booking.parcel?.name} · {booking.parcel?.comune} · {rangeIt(booking.windowStart, booking.windowEnd)}
                  </p>
                  <p className="truncate text-[10px] text-muted">
                    {booking.client?.companyName ?? booking.client?.fullName} · {eur(booking.total)}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {booking.status === 'open' && (
                    <Button
                      size="sm"
                      variant="soft"
                      icon="user"
                      onClick={() => {
                        setAssignTarget(booking)
                        setSelectedOperator(null)
                      }}
                    >
                      Assegna
                    </Button>
                  )}
                  <Link to={`/a/bookings/${booking.id}`} aria-label="Apri prenotazione">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-low text-primary">
                      <Icon name="eye" size={15} />
                    </span>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      <Modal
        open={Boolean(assignTarget)}
        onClose={() => setAssignTarget(null)}
        title="Assegna operatore"
        description={assignTarget ? `${assignTarget.service?.name} · ${assignTarget.parcel?.comune} · ${ha(assignTarget.parcel?.areaHa)}` : undefined}
        footer={
          <>
            <Button variant="outline" onClick={() => setAssignTarget(null)}>
              Annulla
            </Button>
            <Button icon="user" disabled={!selectedOperator} loading={assigning} onClick={() => void assign()}>
              Assegna
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          {ranked.map((operator) => (
            <label
              key={operator.id}
              className={cn(
                'flex cursor-pointer items-center justify-between gap-3 rounded-sm border px-3 py-2.5',
                selectedOperator === operator.id ? 'border-primary bg-surface-low' : 'border-hairline-strong'
              )}
            >
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name="assign-operator"
                  checked={selectedOperator === operator.id}
                  onChange={() => setSelectedOperator(operator.id)}
                  className="h-4 w-4 text-primary focus:ring-primary"
                />
                <div>
                  <p className="text-[12px] font-bold text-ink">{operator.companyName ?? operator.fullName}</p>
                  <p className="text-[10px] text-muted">raggio {operator.serviceRadiusKm} km</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {operator.distanceKm != null && (
                  <Badge tone={operator.distanceKm < 15 ? 'success' : 'neutral'}>{operator.distanceKm} km</Badge>
                )}
                <Badge tone="neutral">{operator.serviceRadiusKm} km</Badge>
              </div>
            </label>
          ))}
          {ranked.length === 0 && <p className="text-[12px] text-muted">Nessun operatore disponibile.</p>}
        </div>
      </Modal>
    </div>
  )
}