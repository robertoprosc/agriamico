import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { BookingFull, Parcel, Service } from '../lib/types'
import { dateIt, eur } from '../lib/format'
import { dismissSeason, dismissedSeasonIds, monthNames, seasonSuggestions } from '../lib/seasons'
import { Badge, Button, Card, Section } from './ui'
import { Icon } from './Icon'

/** «Il calendario dei tuoi campi»: i lavori del periodo per ogni particella, con prenotazione in un tocco. */
export function SeasonCard({
  parcels,
  services,
  bookings
}: {
  parcels: Parcel[]
  services: Service[]
  bookings: BookingFull[]
}) {
  const [dismissed, setDismissed] = useState(() => dismissedSeasonIds())
  const [showAll, setShowAll] = useState(false)

  const items = useMemo(() => {
    const thisYear = new Date().getFullYear()
    return seasonSuggestions(parcels, services)
      .filter((s) => !dismissed.has(s.id))
      .map((s) => {
        const sameService = bookings.filter((b) => b.parcelId === s.parcel.id && s.service && b.serviceId === s.service.id)
        // Già prenotato quest'anno: niente promemoria.
        const booked = sameService.some(
          (b) => b.status !== 'cancelled' && new Date(b.windowStart).getFullYear() === thisYear && s.task.months.includes(new Date(b.windowStart).getMonth() + 1)
        )
        const last = sameService
          .filter((b) => b.status === 'completed')
          .sort((a, b) => b.windowStart.localeCompare(a.windowStart))[0]
        return { ...s, booked, last }
      })
      .filter((s) => !s.booked)
  }, [parcels, services, bookings, dismissed])

  if (parcels.length === 0 || items.length === 0) return null
  const visible = showAll ? items : items.slice(0, 3)

  return (
    <Section
      title="Il calendario dei tuoi campi"
      icon="calendar"
      description="Cosa si fa di solito in questo periodo, campo per campo. Un tocco e prenoti."
    >
      <div className="space-y-2">
        {visible.map((item) => (
          <Card key={item.id} className="p-3 sm:p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-variant text-primary">
                <Icon name={item.when === 'now' ? 'clock' : 'calendar'} size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="text-[15px] font-bold text-ink">{item.task.title}</p>
                  <Badge tone={item.when === 'now' ? 'warning' : 'neutral'}>
                    {item.when === 'now' ? 'è il periodo' : 'dal mese prossimo'}
                  </Badge>
                </div>
                <p className="text-[12px] text-muted">
                  {item.parcel.name} · {item.task.months.map((m) => monthNames[m - 1]).join(', ')}
                </p>
                <p className="mt-1 text-[12px] leading-relaxed text-ink">{item.task.tip}</p>
                {item.last && (
                  <p className="mt-1 text-[11px] text-muted">
                    L’anno scorso: {dateIt(item.last.windowStart)} · {eur(item.last.total + item.last.clientFee)}
                    {item.last.operator ? ` con ${item.last.operator.companyName ?? item.last.operator.fullName}` : ''}
                  </p>
                )}
              </div>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {item.service ? (
                <Link to={`/c/quote/${item.parcel.id}?service=${item.service.id}&when=${item.when === 'now' ? 'week' : 'next'}`}>
                  <Button size="sm" icon="euro">
                    {item.last ? 'Prenota come l’anno scorso' : 'Vedi il prezzo'}
                  </Button>
                </Link>
              ) : (
                <span className="self-center text-[11px] text-muted">Servizio non ancora disponibile su Solco</span>
              )}
              <Button
                size="sm"
                variant="ghost"
                icon="check"
                onClick={() => {
                  dismissSeason(item.id)
                  setDismissed(dismissedSeasonIds())
                }}
              >
                Già fatto / non serve
              </Button>
            </div>
          </Card>
        ))}
        {items.length > 3 && (
          <button type="button" className="link-quiet text-[12px]" onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Mostra meno' : `Mostra altri ${items.length - 3}`}
          </button>
        )}
        <p className="text-[10px] text-muted">Indicazioni generali per la Puglia: per trattamenti e date precise segui il tuo tecnico e i bollettini.</p>
      </div>
    </Section>
  )
}
