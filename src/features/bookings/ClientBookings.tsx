import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useClientBookings } from '../../lib/hooks'
import { dateIt, eur, ha, rangeIt } from '../../lib/format'
import { Badge, Button, Card, EmptyState, PageHeader, Section, Skeleton, StatusPill } from '../../components/ui'
import { Icon } from '../../components/Icon'
import type { BookingFull } from '../../lib/types'

function BookingRow({ booking }: { booking: BookingFull }) {
  return (
    <Card className="flex flex-wrap items-center gap-3 px-3 py-2.5 transition-shadow hover:shadow-lift sm:flex-nowrap">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-variant text-primary">
        <Icon name="tractor" size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-[13px] font-bold text-ink">{booking.service?.name ?? 'Intervento'}</p>
          {booking.surcharges.some((s) => s.status === 'pending') && (
            <Badge tone="warning" icon="alert-triangle">
              integrazione
            </Badge>
          )}
        </div>
        <p className="truncate text-[11px] text-muted">
          {booking.parcel?.name} · {booking.parcel?.comune} · {ha(booking.parcel?.areaHa)} ·{' '}
          {rangeIt(booking.windowStart, booking.windowEnd)}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <span className="hidden font-mono text-[12px] font-semibold text-ink tabular-nums sm:block">
          {eur(booking.total + booking.clientFee)}
        </span>
        <StatusPill status={booking.status} />
        <Link to={`/c/bookings/${booking.id}`} aria-label="Apri intervento">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-low text-primary hover:bg-surface-high">
            <Icon name="eye" size={16} />
          </span>
        </Link>
      </div>
    </Card>
  )
}

export default function ClientBookings() {
  const bookings = useClientBookings()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'all' | 'active' | 'closed'>('all')

  const groups = useMemo(() => {
    const list = (bookings.data ?? []).filter((b) => {
      if (status === 'active' && ['completed', 'cancelled'].includes(b.status)) return false
      if (status === 'closed' && !['completed', 'cancelled'].includes(b.status)) return false
      if (!search.trim()) return true
      const needle = search.trim().toLowerCase()
      return [b.service?.name, b.parcel?.name, b.parcel?.comune, b.operator?.companyName]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle))
    })
    return {
      todo: list.filter((b) => b.status === 'draft' || b.surcharges.some((s) => s.status === 'pending')),
      active: list.filter(
        (b) =>
          ['open', 'assigned', 'in_progress', 'disputed'].includes(b.status) &&
          !b.surcharges.some((s) => s.status === 'pending')
      ),
      closed: list.filter((b) => ['completed', 'cancelled'].includes(b.status))
    }
  }, [bookings.data, search, status])

  const totalSpent = (bookings.data ?? [])
    .filter((b) => b.payment === 'released')
    .reduce((sum, b) => sum + b.total + b.clientFee, 0)

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Agenda e stato"
        title="I miei interventi"
        subtitle={`${bookings.data?.length ?? 0} richieste · ${eur(totalSpent)} già regolati. Ogni richiesta conserva timeline, foto e importi.`}
        actions={
          <Link to="/c/parcels">
            <Button icon="plus">Nuovo intervento</Button>
          </Link>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative w-full sm:max-w-xs">
          <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cerca servizio, particella o operatore"
            className="field-input pl-9"
          />
        </label>
        <div className="flex items-center gap-1 rounded-full bg-surface-low p-1">
          {[
            { value: 'all', label: 'Tutti' },
            { value: 'active', label: 'In corso' },
            { value: 'closed', label: 'Conclusi' }
          ].map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setStatus(item.value as typeof status)}
              className={
                status === item.value
                  ? 'rounded-full bg-primary px-3 py-1.5 text-[11px] font-semibold text-on-primary'
                  : 'rounded-full px-3 py-1.5 text-[11px] font-semibold text-muted hover:text-ink'
              }
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {bookings.isLoading ? (
        <Skeleton className="h-64" />
      ) : (bookings.data ?? []).length === 0 ? (
        <EmptyState
          icon="calendar"
          title="Nessun intervento"
          description="Scegli una particella e prenota il primo servizio: il preventivo è istantaneo e trasparente."
          action={
            <Link to="/c/parcels">
              <Button icon="plus">Prenota un intervento</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {groups.todo.length > 0 && (
            <Section title="Da completare" icon="alert-circle" description="Serve un’azione da parte tua">
              <div className="space-y-2">
                {groups.todo.map((booking) => (
                  <BookingRow key={booking.id} booking={booking} />
                ))}
              </div>
            </Section>
          )}
          {groups.active.length > 0 && (
            <Section title="In corso" icon="tractor" description="Richieste aperte, assegnate o in campo">
              <div className="space-y-2">
                {groups.active.map((booking) => (
                  <BookingRow key={booking.id} booking={booking} />
                ))}
              </div>
            </Section>
          )}
          {groups.closed.length > 0 && (
            <Section title="Conclusi" icon="check-circle" description="Storico con fattura mock">
              <div className="space-y-2">
                {groups.closed.map((booking) => (
                  <BookingRow key={booking.id} booking={booking} />
                ))}
              </div>
            </Section>
          )}
          {groups.todo.length + groups.active.length + groups.closed.length === 0 && (
            <EmptyState
              icon="search"
              title="Nessun risultato"
              description="Prova a cambiare filtro o ricerca."
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch('')
                    setStatus('all')
                  }}
                >
                  Azzera filtri
                </Button>
              }
            />
          )}
        </div>
      )}

      <p className="flex items-center gap-1.5 text-[11px] text-muted">
        <Icon name="info" size={13} />
        Ultimo aggiornamento {bookings.dataUpdatedAt ? dateIt(new Date(bookings.dataUpdatedAt)) : '—'} · timeline aggiornata
        con gli eventi della prenotazione.
      </p>
    </div>
  )
}