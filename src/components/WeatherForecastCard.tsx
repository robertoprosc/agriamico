import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchDailyForecast, weatherKind, weatherLabel, type WeatherKind } from '../lib/weather'
import { Card, Skeleton } from './ui'
import { Icon, type IconName } from './Icon'

export interface WeatherPoint {
  id: string
  title: string
  subtitle: string
  lat: number
  lng: number
}

const KIND_ICON: Record<WeatherKind, IconName> = {
  clear: 'sun',
  partly: 'cloud',
  fog: 'cloud',
  rain: 'cloud-rain',
  snow: 'cloud-snow',
  storm: 'cloud-lightning'
}

const KIND_COLOR: Record<WeatherKind, string> = {
  clear: 'text-warning',
  partly: 'text-primary',
  fog: 'text-muted',
  rain: 'text-info',
  snow: 'text-info',
  storm: 'text-error'
}

function dayLabel(date: string, index: number) {
  if (index === 0) return 'Oggi'
  if (index === 1) return 'Domani'
  const parsed = new Date(`${date}T12:00:00`)
  return parsed.toLocaleDateString('it-IT', { weekday: 'short' }).replace('.', '')
}

export function WeatherForecastCard({
  points,
  title = 'Meteo dei prossimi 3 giorni'
}: {
  points: WeatherPoint[]
  title?: string
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const valid = points.filter((p) => p.lat != null && p.lng != null)
  const selected = valid.find((p) => p.id === selectedId) ?? valid[0]

  const forecast = useQuery({
    queryKey: ['weather-forecast', selected?.lat, selected?.lng],
    queryFn: () => fetchDailyForecast(selected!.lat, selected!.lng, 3),
    enabled: Boolean(selected),
    staleTime: 30 * 60 * 1000,
    retry: false
  })

  if (!selected) return null

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-variant text-primary">
            <Icon name="sun" size={19} />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-bold text-ink">{title}</p>
            <p className="truncate text-[11px] text-muted">
              {selected.title} · {selected.subtitle}
            </p>
          </div>
        </div>
        {valid.length > 1 && (
          <select
            className="field-input max-w-[190px]"
            value={selected.id}
            onChange={(event) => setSelectedId(event.target.value)}
            aria-label="Scegli la particella per il meteo"
          >
            {valid.map((point) => (
              <option key={point.id} value={point.id}>
                {point.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {forecast.isLoading && (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      )}

      {!forecast.isLoading && !forecast.data && (
        <p className="mt-3 text-[11px] text-muted">Previsioni non disponibili in questo momento.</p>
      )}

      {forecast.data && (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {forecast.data.map((day, index) => {
            const kind = weatherKind(day.code)
            const risky = day.rainPct >= 50 || day.windKmh >= 25
            return (
              <div
                key={day.date}
                className={`flex flex-col items-center rounded-md border px-2 py-3 text-center ${
                  risky
                    ? 'border-warning/35 bg-warning/10'
                    : index === 0
                      ? 'border-primary/25 bg-surface-low'
                      : 'border-hairline bg-surface-lowest'
                }`}
              >
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
                  {dayLabel(day.date, index)}
                </p>
                <Icon name={KIND_ICON[kind]} size={24} className={`my-1.5 ${KIND_COLOR[kind]}`} />
                <p className="text-[14px] font-semibold text-ink">
                  {Math.round(day.tMax)}°
                  <span className="ml-1 text-[11px] font-normal text-muted">/{Math.round(day.tMin)}°</span>
                </p>
                <p className="mt-1 text-[10px] text-muted">
                  <Icon name="cloud-rain" size={11} className="mr-1 inline align-[-1px]" />
                  {day.rainPct}%
                </p>
                <p className="text-[10px] text-muted">vento {day.windKmh} km/h</p>
                <p className="sr-only">{weatherLabel(day.code)}</p>
              </div>
            )
          })}
        </div>
      )}

      <p className="mt-2 text-[10px] text-muted">
        Dati Open-Meteo · il meteo del campo, non della città. Vento e pioggia massimi della giornata.
      </p>
    </Card>
  )
}