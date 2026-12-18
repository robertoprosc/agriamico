export interface WindowWeather {
  rainPct: number
  windKmh: number
  rainyDays: number
  risky: boolean
}

/** Previsioni per la finestra del lavoro da Open-Meteo (gratuito, nessuna chiave). */
export async function fetchWindowWeather(
  lat: number,
  lng: number,
  start: string,
  end: string
): Promise<WindowWeather | null> {
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.searchParams.set('latitude', String(lat))
  url.searchParams.set('longitude', String(lng))
  url.searchParams.set('daily', 'precipitation_probability_max,wind_speed_10m_max')
  url.searchParams.set('timezone', 'Europe/Rome')
  url.searchParams.set('start_date', start)
  url.searchParams.set('end_date', end)
  const response = await fetch(url.toString())
  if (!response.ok) return null
  const data = await response.json()
  const rain = ((data.daily?.precipitation_probability_max ?? []) as (number | null)[]).map((v) => v ?? 0)
  const wind = ((data.daily?.wind_speed_10m_max ?? []) as (number | null)[]).map((v) => v ?? 0)
  const rainPct = Math.round(Math.max(0, ...rain))
  const windKmh = Math.round(Math.max(0, ...wind))
  return {
    rainPct,
    windKmh,
    rainyDays: rain.filter((v) => v >= 50).length,
    risky: rainPct >= 50 || windKmh >= 25
  }
}