import { useQuery } from '@tanstack/react-query'
import { fetchWindowWeather } from '../lib/weather'
import { Card } from './ui'
import { Icon } from './Icon'

export function WeatherNote({
  centroid,
  start,
  end
}: {
  centroid?: { lat: number; lng: number } | null
  start: string
  end: string
}) {
  const enabled = Boolean(centroid)
  const weather = useQuery({
    queryKey: ['weather', centroid?.lat, centroid?.lng, start, end],
    queryFn: () => fetchWindowWeather(centroid!.lat, centroid!.lng, start, end),
    enabled,
    staleTime: 30 * 60 * 1000,
    retry: false
  })

  if (!weather.data) return null
  const { rainPct, windKmh, risky } = weather.data

  if (!risky) {
    return (
      <p className="flex items-center gap-1.5 text-[11px] text-muted">
        <Icon name="sun" size={14} />
        Meteo ok nella finestra: pioggia max {rainPct}%, vento {windKmh} km/h.
      </p>
    )
  }

  return (
    <Card className="border border-warning/30 bg-warning/10 p-3 text-[11px] leading-relaxed text-ink">
      <p className="flex items-center gap-1.5 font-bold text-warning">
        <Icon name="alert-triangle" size={15} />
        Meteo da tenere d’occhio
      </p>
      <p className="mt-1 text-muted">
        Pioggia fino al {rainPct}% e vento {windKmh} km/h nella finestra. Se il lavoro non regge, proponi un’altra
        data.
      </p>
    </Card>
  )
}