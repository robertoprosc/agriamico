import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import { useClientBookings, useInvoices, useOperatorJobs } from '../../lib/hooks'
import { dateIt, eur } from '../../lib/format'
import { Badge, Button, Card, EmptyState, PageHeader, Section, Skeleton, StatCard } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { printInvoice } from '../../lib/invoice'
import type { Invoice } from '../../lib/types'

export default function InvoicesPage() {
  const { profile } = useAuth()
  const invoices = useInvoices()
  const clientBookings = useClientBookings(profile?.role === 'committente')
  const operatorJobs = useOperatorJobs(profile?.role === 'contoterzista')
  const bookings = profile?.role === 'committente' ? clientBookings.data : operatorJobs.data
  const loading = invoices.isLoading || clientBookings.isLoading || operatorJobs.isLoading

  const byId = useMemo(() => new Map((bookings ?? []).map((booking) => [booking.id, booking])), [bookings])
  const totalNet = (invoices.data ?? []).reduce((sum, invoice) => sum + invoice.netAmount, 0)
  const totalFee = (invoices.data ?? []).reduce((sum, invoice) => sum + invoice.platformFee, 0)
  const thisYear = new Date().getFullYear()
  const yearInvoices = (invoices.data ?? []).filter((invoice) => new Date(invoice.issuedAt).getFullYear() === thisYear)

  function openInvoice(invoice: Invoice) {
    const booking = byId.get(invoice.bookingId) ?? null
    printInvoice({
      invoice,
      booking,
      issuer: booking?.operator ?? null,
      recipient: booking?.client ?? null
    })
  }

  if (!profile) return null

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Fatture dimostrative e SDI"
        title="Fatture SDI e Quaderno di Campagna"
        subtitle="Documenti dimostrativi generati a chiusura intervento. In fase 2 saranno trasmessi a SDI tramite provider accreditato."
        actions={
          <Badge tone="warning" icon="info">
            non valide fiscalmente
          </Badge>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={profile.role === 'contoterzista' ? 'Fatturato netto' : 'Totale fatture'}
          value={eur(totalNet)}
          hint={`${invoices.data?.length ?? 0} documenti`}
          icon="file"
          tone="primary"
        />
        <StatCard label="Trattenute Solco" value={eur(totalFee)} hint="commissioni" icon="euro" tone="secondary" />
        <StatCard label={`Emesse ${thisYear}`} value={String(yearInvoices.length)} hint="anno corrente" icon="calendar" tone="info" />
        <StatCard
          label={profile.role === 'contoterzista' ? 'Da incassare' : 'In garanzia'}
          value={eur(
            (bookings ?? [])
              .filter((b) => b.payment === 'escrow_held')
              .reduce((sum, b) => sum + b.total - b.operatorFee, 0)
          )}
          hint="in attesa"
          icon="lock"
          tone="warning"
        />
      </div>

      <Section title="Documenti" icon="file" description="Scarica o stampa il PDF dimostrativo">
        {loading ? (
          <Skeleton className="h-64" />
        ) : (invoices.data ?? []).length ? (
          <div className="space-y-2">
            {invoices.data!.map((invoice) => {
              const booking = byId.get(invoice.bookingId)
              const counterpart =
                profile.role === 'committente'
                  ? booking?.operator?.companyName ?? 'Contoterzista'
                  : booking?.client?.companyName ?? 'Committente'
              return (
                <Card key={invoice.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5 sm:flex-nowrap">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-variant text-primary">
                    <Icon name="file" size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-bold text-ink">
                      Fattura <span className="font-mono">{invoice.number}</span> · {booking?.service?.name ?? 'Intervento'}
                    </p>
                    <p className="truncate text-[11px] text-muted">
                      {dateIt(invoice.issuedAt)} · {counterpart} · {booking?.parcel?.name ?? ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-[13px] font-semibold text-ink tabular-nums">{eur(invoice.netAmount)}</p>
                    <p className="text-[10px] text-muted">trattenuta {eur(invoice.platformFee)}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="outline" icon="printer" onClick={() => openInvoice(invoice)}>
                      Stampa
                    </Button>
                    {booking && (
                      <Link to={profile.role === 'committente' ? `/c/bookings/${booking.id}` : `/o/jobs/${booking.id}`}>
                        <span className="flex h-9 w-9 items-center justify-center rounded-full text-primary hover:bg-surface-low" aria-label="Apri intervento">
                          <Icon name="eye" size={16} />
                        </span>
                      </Link>
                    )}
                  </div>
                </Card>
              )
            })}
          </div>
        ) : (
          <EmptyState
            icon="file"
            title="Nessuna fattura"
            description="Le fatture dimostrative nascono quando un intervento viene completato e l’importo rilasciato."
            action={
              profile.role === 'committente' ? (
                <Link to="/c/parcels">
                  <Button variant="outline" icon="plus">
                    Prenota un intervento
                  </Button>
                </Link>
              ) : undefined
            }
          />
        )}
      </Section>

      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-start gap-2">
          <Icon name="wrench" size={18} className="mt-0.5 text-secondary" />
          <div>
            <p className="text-[12px] font-bold text-ink">Quaderno di Campagna</p>
            <p className="text-[11px] text-muted">
              In fase 2 Solco esporterà trattamenti, mezzi e appezzamenti nel formato QdC. Oggi il documento è dimostrativo.
            </p>
          </div>
        </div>
        <Badge tone="neutral">fase 2</Badge>
      </Card>
    </div>
  )
}