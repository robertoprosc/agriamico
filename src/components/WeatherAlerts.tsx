import { useQueries } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import type { BookingFull, Parcel } from '../lib/types'
import { fetchDailyForecast, type DailyForecast } from '../lib/weather'
import { cn } from './ui'
import { Icon, type IconName } from './Icon'

interface Alert {
  key: string
  icon: IconName
  tone: 'error' | 'warning' | 'info'
  title: string
  body: string
  bookingId?: string
}

function dayName(iso: string) {
  const today = new Date().toISOString().slice(0, 10)
  if (iso === today) return 'oggi'
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  if (iso === tomorrow) return 'domani'
  return new Date(`${iso}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'long' })
}

/**
 * Avvisi meteo che servono davvero in campagna: gelata, pioggia forte (campi
 * impraticabili per i mezzi), vento forte (niente trattamenti). Silenzioso se va tutto bene.
 */
export function WeatherAlerts({ parcels, bookings }: { parcels: Parcel[]; bookings: BookingFull[] }) {
  // Un punto per zona (~5 km): stessi dati e stessa cache della card meteo.
  const points: Parcel[] = []
  for (const parcel of parcels) {
    if (!parcel.centroid || parcel.centroid.lat == null) continue
    if (points.some((p) => Math.abs(p.centroid.lat - parcel.centroid.lat) < 0.05 && Math.abs(p.centroid.lng - parcel.centroid.lng) < 0.05)) continue
    points.push(parcel)
    if (points.length >= 3) break
  }

  const forecasts = useQueries({
    queries: points.map((p) => ({
      queryKey: ['weather-forecast', p.centroid.lat, p.centroid.lng],
      queryFn: () => fetchDailyForecast(p.centroid.lat, p.centroid.lng, 3),
      staleTime: 30 * 60 * 1000,
      retry: false
    }))
  })

  const alerts: Alert[] = []
  points.forEach((point, index) => {
    const days = (forecasts[index]?.data ?? null) as DailyForecast[] | null
    if (!days) return
    const where = point.comune || point.name
    const frost = days.find((d) => d.tMin <= 1)
    if (frost) {
      alerts.push({
        key: `frost-${point.id}`,
        icon: 'cloud-snow',
        tone: 'error',
        title: `Possibile gelata ${dayName(frost.date)} a ${where}`,
        body: `Minima ${Math.round(frost.tMin)}°. Rimanda potature e trattamenti; proteggi le piante giovani.`
      })
    }
    const rain = days.find((d) => d.rainPct >= 70)
    if (rain) {
      const affected = bookings.find(
        (b) =>
          ['open', 'assigned'].includes(b.status) &&
          b.parcel?.comune === point.comune &&
          b.windowStart <= rain.date &&
          rain.date <= b.windowEnd
      )
      alerts.push({
        key: `rain-${point.id}`,
        icon: 'cloud-rain',
        tone: 'warning',
        title: `Pioggia forte ${dayName(rain.date)} a ${where}`,
        body: affected
          ? `Cade nella finestra di «${affected.service?.name ?? 'un intervento'}»: valuta di spostarlo, col fango i mezzi non entrano.`
          : 'Dopo la pioggia il terreno resta impraticabile per i mezzi per uno o due giorni.',
        bookingId: affected?.id
      })
    }
    const wind = days.find((d) => d.windKmh >= 35)
    if (wind) {
      alerts.push({
        key: `wind-${point.id}`,
        icon: 'cloud',
        tone: 'info',
        title: `Vento forte ${dayName(wind.date)} a ${where}`,
        body: `Fino a ${wind.windKmh} km/h: niente trattamenti, il prodotto finisce fuori bersaglio.`
      })
    }
  })

  if (alerts.length === 0) return null

  return (
    <div className="space-y-2" aria-label="Avvisi meteo per i tuoi campi">
      {alerts.slice(0, 3).map((alert) => (
        <div
          key={alert.key}
          role="status"
          className={cn(
            'flex items-start gap-3 rounded-md border px-4 py-3',
            alert.tone === 'error' && 'border-error/30 bg-error-container text-on-error-container',
            alert.tone === 'warning' && 'border-warning/30 bg-warning/10 text-ink',
            alert.tone === 'info' && 'border-hairline bg-surface-low text-ink'
          )}
        >
          <Icon name={alert.icon} size={20} className="mt-0.5 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-bold">{alert.title}</p>
            <p className="text-[12px] leading-relaxed opacity-90">{alert.body}</p>
          </div>
          {alert.bookingId && (
            <Link to={`/c/bookings/${alert.bookingId}`} className="shrink-0 self-center text-[12px] font-semibold text-primary underline-offset-4 hover:underline">
              Sposta
            </Link>
          )}
        </div>
      ))}
    </div>
  )
}
