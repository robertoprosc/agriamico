export interface WindowWeather {
  rainPct: number
  windKmh: number
  rainyDays: number
  risky: boolean
}

export interface DailyForecast {
  date: string
  code: number
  tMax: number
  tMin: number
  rainPct: number
  windKmh: number
}

export type WeatherKind = 'clear' | 'partly' | 'fog' | 'rain' | 'snow' | 'storm'

export function weatherKind(code: number): WeatherKind {
  if (code === 0) return 'clear'
  if (code <= 2) return 'partly'
  if (code === 3 || code === 45 || code === 48) return 'fog'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if (code >= 95) return 'storm'
  return 'rain'
}

export function weatherLabel(code: number): string {
  const kind = weatherKind(code)
  return { clear: 'Sereno', partly: 'Poco nuvoloso', fog: 'Nuvoloso/nebbia', rain: 'Pioggia', snow: 'Neve', storm: 'Temporale' }[kind]
}

/** Previsioni giornaliere per i prossimi giorni (default 3) da Open-Meteo. */
export async function fetchDailyForecast(lat: number, lng: number, days = 3): Promise<DailyForecast[] | null> {
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.searchParams.set('latitude', String(lat))
  url.searchParams.set('longitude', String(lng))
  url.searchParams.set(
    'daily',
    'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max'
  )
  url.searchParams.set('timezone', 'Europe/Rome')
  url.searchParams.set('forecast_days', String(days))
  const response = await fetch(url.toString())
  if (!response.ok) return null
  const data = await response.json()
  const dates = (data.daily?.time ?? []) as string[]
  const codes = (data.daily?.weather_code ?? []) as (number | null)[]
  const tMax = (data.daily?.temperature_2m_max ?? []) as (number | null)[]
  const tMin = (data.daily?.temperature_2m_min ?? []) as (number | null)[]
  const rain = (data.daily?.precipitation_probability_max ?? []) as (number | null)[]
  const wind = (data.daily?.wind_speed_10m_max ?? []) as (number | null)[]
  return dates.map((date, index) => ({
    date,
    code: codes[index] ?? 0,
    tMax: tMax[index] ?? 0,
    tMin: tMin[index] ?? 0,
    rainPct: Math.round(rain[index] ?? 0),
    windKmh: Math.round(wind[index] ?? 0)
  }))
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