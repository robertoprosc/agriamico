import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { backend } from '../../lib/backend'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import { useInvoices, useOperatorJobs } from '../../lib/hooks'
import { dateIt, eur, ha, rangeIt } from '../../lib/format'
import { Badge, Button, Card, EmptyState, PageHeader, Section, Skeleton, StatCard } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { printInvoice } from '../../lib/invoice'

const monthLabel = new Intl.DateTimeFormat('it-IT', { month: 'short' })

export default function OperatorEarnings() {
  const { profile } = useAuth()
  const jobs = useOperatorJobs()
  const invoices = useInvoices()
  const direct = useQuery({ queryKey: ['direct-jobs'], queryFn: () => backend.direct.jobs() })
  const directDone = (direct.data ?? []).filter((j) => j.status === 'done')
  const directPaid = (direct.data ?? []).filter((j) => j.status === 'paid')
  const directCosts = [...directDone, ...directPaid].reduce((sum, j) => sum + (j.fuelEur ?? 0), 0)
  const directGross = [...directDone, ...directPaid].reduce((sum, j) => sum + (j.price ?? 0), 0)
  const bookingMap = useMemo(
    () => new Map((jobs.data ?? []).map((booking) => [booking.id, booking])),
    [jobs.data]
  )

  const released = (jobs.data ?? []).filter((b) => b.payment === 'released')
  const escrow = (jobs.data ?? []).filter((b) => b.payment === 'escrow_held')

  const grossTotal = released.reduce((sum, b) => sum + b.total, 0)
  const feeTotal = released.reduce((sum, b) => sum + b.operatorFee, 0)
  const netTotal = grossTotal - feeTotal
  const escrowNet = escrow.reduce((sum, b) => sum + b.total - b.operatorFee, 0)

  const months = useMemo(() => {
    const result: { key: string; label: string; net: number }[] = []
    const base = new Date()
    for (let i = 5; i >= 0; i -= 1) {
      const date = new Date(base.getFullYear(), base.getMonth() - i, 1)
      result.push({
        key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
        label: monthLabel.format(date),
        net: 0
      })
    }
    for (const invoice of invoices.data ?? []) {
      const date = new Date(invoice.issuedAt)
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
      const bucket = result.find((item) => item.key === key)
      if (bucket) bucket.net += invoice.netAmount
    }
    return result
  }, [invoices.data])

  const maxMonth = Math.max(1, ...months.map((month) => month.net))

  if (!profile) return null

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Incassi e fatture"
        title="Guadagni e incassi"
        subtitle="Solo gli importi con garanzia rilasciata sono incassati. Le fatture dimostrative vengono emesse alla chiusura del cantiere."
        actions={
          <Link to="/o/jobs">
            <Button variant="outline" icon="tractor">
              I miei cantieri
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Incassato netto" value={eur(netTotal)} hint={`${released.length} lavori`} icon="check-circle" tone="success" />
        <StatCard label="Bloccati in garanzia" value={eur(escrowNet)} hint={`${escrow.length} lavori`} icon="lock" tone="info" />
        <StatCard label="Trattenute Solco" value={eur(feeTotal)} hint="commissioni" icon="euro" tone="secondary" />
        <StatCard label="Fatture emesse" value={String(invoices.data?.length ?? 0)} hint="dimostrative" icon="file" tone="primary" />
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[13px] font-bold text-ink">Lavori presi da te (fuori Solco)</h2>
            <p className="mt-0.5 text-[12px] text-muted">
              Fatturato {eur(directGross)} · gasolio {eur(directCosts)} ·{' '}
              <strong className="text-ink">resta {eur(directGross - directCosts)}</strong>
            </p>
            <p className="mt-0.5 text-[12px] text-muted">
              Incassati {directPaid.length} · da incassare{' '}
              <strong className="text-secondary">{eur(directDone.reduce((sum, j) => sum + (j.price ?? 0), 0))}</strong>
            </p>
          </div>
          <Link to="/o/agenda?tab=incassi">
            <Button size="sm" variant="outline" icon="euro">
              Vedi da incassare
            </Button>
          </Link>
        </div>
      </Card>

      <Card className="p-4">
        <Section title="Andamento ultimi 6 mesi" icon="chart" description="Netto per mese di emissione">
          <div className="mt-2 flex h-44 items-end gap-3 border-b border-outline-variant pb-1">
            {months.map((month, index) => {
              const height = month.net > 0 ? Math.max(8, (month.net / maxMonth) * 100) : 3
              return (
                <div key={month.key} className="flex flex-1 flex-col items-center justify-end gap-1">
                  <span className="font-mono text-[9px] text-muted">{month.net > 0 ? eur(month.net) : ''}</span>
                  <div
                    className={
                      index === months.length - 1
                        ? 'w-full rounded-t-sm bg-secondary'
                        : 'w-full rounded-t-sm bg-primary'
                    }
                    style={{ height: `${height}%`, minHeight: 4 }}
                    title={`${month.label}: ${eur(month.net)}`}
                  />
                  <span className="text-[10px] font-semibold capitalize text-muted">{month.label}</span>
                </div>
              )
            })}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px]">
            <div className="rounded-sm bg-surface-low px-2 py-2">
              <p className="text-[9px] uppercase tracking-wide text-muted">Lordo</p>
              <p className="font-mono font-semibold text-ink">{eur(grossTotal)}</p>
            </div>
            <div className="rounded-sm bg-surface-low px-2 py-2">
              <p className="text-[9px] uppercase tracking-wide text-muted">Fee</p>
              <p className="font-mono font-semibold text-secondary">− {eur(feeTotal)}</p>
            </div>
            <div className="rounded-sm bg-success/15 px-2 py-2">
              <p className="text-[9px] uppercase tracking-wide text-success">Netto</p>
              <p className="font-mono font-semibold text-success">{eur(netTotal)}</p>
            </div>
          </div>
        </Section>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Section title="Fatture emesse" icon="file" description="Documenti dimostrativi">
            {invoices.isLoading ? (
              <Skeleton className="h-40" />
            ) : (invoices.data ?? []).length ? (
              <div className="space-y-2">
                {invoices.data!.map((invoice) => {
                  const booking = bookingMap.get(invoice.bookingId)
                  return (
                    <Card key={invoice.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5 sm:flex-nowrap">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-variant text-primary">
                        <Icon name="file" size={16} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-bold text-ink">
                          Fattura <span className="font-mono">{invoice.number}</span>
                        </p>
                        <p className="truncate text-[10px] text-muted">
                          {dateIt(invoice.issuedAt)} · {booking?.parcel?.name ?? ''}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-[12px] font-semibold text-success">{eur(invoice.netAmount)}</p>
                        <p className="text-[9px] text-muted">trattenuta {eur(invoice.platformFee)}</p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        icon="printer"
                        onClick={() =>
                          printInvoice({
                            invoice,
                            booking: booking ?? null,
                            issuer: booking?.operator ?? profile,
                            recipient: booking?.client ?? null
                          })
                        }
                      >
                        PDF
                      </Button>
                    </Card>
                  )
                })}
              </div>
            ) : (
              <EmptyState
                icon="file"
                title="Nessuna fattura"
                description="Completa un cantiere per generare la prima fattura dimostrativa."
              />
            )}
          </Section>
        </div>

        <aside className="space-y-4 lg:col-span-5">
          <Card className="p-4">
            <h2 className="text-[12px] font-bold text-ink">Prossimi rilasci</h2>
            {escrow.length ? (
              <div className="mt-2 space-y-2">
                {escrow.map((booking) => (
                  <Link key={booking.id} to={`/o/jobs/${booking.id}`} className="block rounded-sm bg-surface-low px-3 py-2 hover:bg-surface-container">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[12px] font-semibold text-ink">{booking.service?.name}</p>
                      <span className="font-mono text-[12px] font-semibold text-success">
                        {eur(booking.total - booking.operatorFee)}
                      </span>
                    </div>
                    <p className="truncate text-[10px] text-muted">
                      {booking.parcel?.name} · {rangeIt(booking.windowStart, booking.windowEnd)} · {ha(booking.parcel?.areaHa)}
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-[11px] text-muted">Nessun importo in attesa di rilascio.</p>
            )}
          </Card>

          <div className="rounded-md border border-outline-variant bg-surface-low p-4 text-[11px] leading-relaxed text-muted">
            <p className="flex items-center gap-1.5 font-semibold text-ink">
              <Icon name="info" size={14} className="text-primary" /> Come vengono calcolati gli incassi
            </p>
            <p className="mt-1">
              Incassato = importo servizio con garanzia rilasciata meno la trattenuta Solco. Le integrazioni accettate
              aumentano l’importo e vengono incluse nel netto.
            </p>
            <Badge tone="warning" className="mt-2">pagamento simulato</Badge>
          </div>
        </aside>
      </div>
    </div>
  )
}