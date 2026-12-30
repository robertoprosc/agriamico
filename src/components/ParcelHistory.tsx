import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { backend } from '../lib/backend'
import { useClientBookings } from '../lib/hooks'
import { dateIt, eur } from '../lib/format'
import { Card, EmptyState, Section, StatusPill } from './ui'
import { Icon } from './Icon'

/** Tutto quello che è successo su un campo: interventi Solco e annotazioni del quaderno. */
export function ParcelHistory({ parcelId }: { parcelId: string }) {
  const bookings = useClientBookings()
  const log = useQuery({ queryKey: ['field-log'], queryFn: () => backend.fieldLog.list() })

  const jobs = (bookings.data ?? []).filter((b) => b.parcelId === parcelId)
  const notes = (log.data ?? []).filter((e) => e.parcelId === parcelId && !e.bookingId)
  const spent = jobs.filter((b) => b.status === 'completed').reduce((sum, b) => sum + b.total + b.clientFee, 0)
  const year = String(new Date().getFullYear())
  const spentYear = jobs
    .filter((b) => b.status === 'completed' && b.windowStart.startsWith(year))
    .reduce((sum, b) => sum + b.total + b.clientFee, 0)

  const rows = [
    ...jobs.map((b) => ({
      key: `b-${b.id}`,
      date: b.windowStart,
      title: b.service?.name ?? 'Intervento',
      detail: b.operator ? b.operator.companyName ?? b.operator.fullName : 'Operatore da assegnare',
      amount: b.status === 'cancelled' ? null : b.total + b.clientFee,
      to: `/c/bookings/${b.id}`,
      status: b.status
    })),
    ...notes.map((e) => ({
      key: `l-${e.id}`,
      date: e.date,
      title: e.activity,
      detail: [e.product, e.dose, e.operatorName].filter(Boolean).join(' · ') || 'Annotazione del quaderno',
      amount: null,
      to: '/c/quaderno',
      status: null
    }))
  ].sort((a, b) => b.date.localeCompare(a.date))

  return (
    <Section
      title="Storico del campo"
      icon="clock"
      description={`Speso con Solco: ${eur(spentYear)} quest’anno · ${eur(spent)} in totale`}
    >
      {rows.length === 0 ? (
        <EmptyState icon="clock" title="Ancora niente" description="Qui trovi interventi e trattamenti fatti su questo campo, anno dopo anno." />
      ) : (
        <Card className="divide-y divide-hairline">
          {rows.map((row) => (
            <Link key={row.key} to={row.to} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-low">
              <span className="w-20 shrink-0 font-mono text-[11px] text-muted">{dateIt(row.date)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-ink">{row.title}</span>
                <span className="block truncate text-[11px] text-muted">{row.detail}</span>
              </span>
              {row.amount != null && <span className="shrink-0 font-mono text-[12px] text-ink">{eur(row.amount)}</span>}
              {row.status ? <StatusPill status={row.status} /> : <Icon name="clipboard" size={15} className="shrink-0 text-muted" />}
            </Link>
          ))}
        </Card>
      )}
    </Section>
  )
}
