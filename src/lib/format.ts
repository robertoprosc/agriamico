import type { CropType, LatLng, SlopeClass, StoneClass } from './types'

const eurFmt = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: 'always' as unknown as boolean
})

const numFmt = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: 'always' as unknown as boolean
})

const kmFmt = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1
})

export const eur = (value: number | null | undefined) =>
  `€\u00A0${eurFmt.format(Number(value ?? 0))}`
export const ha = (value: number | null | undefined) => `${numFmt.format(Number(value ?? 0))} ha`
export const km = (value: number) => `${kmFmt.format(value)} km`
export const pct = (value: number) => `${numFmt.format(value)}%`

export function dateIt(value: string | Date | null | undefined) {
  if (!value) return '—'
  const d = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function dateShort(value: string | Date | null | undefined) {
  if (!value) return '—'
  const d = typeof value === 'string' ? new Date(value) : value
  return d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })
}

export function dateTimeIt(value: string | Date | null | undefined) {
  if (!value) return '—'
  const d = typeof value === 'string' ? new Date(value) : value
  return d.toLocaleString('it-IT', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function rangeIt(start: string, end: string) {
  const a = new Date(start)
  const b = new Date(end)
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) {
    return `${a.getDate()}–${b.getDate()} ${b.toLocaleDateString('it-IT', { month: 'short' })}`
  }
  return `${dateShort(a)} – ${dateShort(b)}`
}

export function initials(name: string | null | undefined) {
  if (!name) return 'SL'
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

export function todayISO() {
  return new Date().toISOString().slice(0, 10)
}

export function addDaysISO(days: number) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

export function daysUntil(value: string) {
  const diff = new Date(value).getTime() - Date.now()
  return Math.ceil(diff / 86_400_000)
}

export function hoursBetween(a: string, b: string) {
  return Math.abs(new Date(b).getTime() - new Date(a).getTime()) / 3_600_000
}

export const cropLabels: Record<CropType, string> = {
  olivo_tradizionale: 'Oliveto tradizionale',
  olivo_intensivo: 'Oliveto intensivo',
  vite_tendone: 'Vite a tendone',
  vite_spalliera: 'Vite a spalliera',
  seminativo: 'Seminativo',
  altro: 'Altro'
}

export const slopeLabels: Record<SlopeClass, string> = {
  pianeggiante: 'Pianeggiante',
  lieve: 'Lieve',
  media: 'Media',
  forte: 'Forte'
}

export const slopeDescriptions: Record<SlopeClass, string> = {
  pianeggiante: '0–3%',
  lieve: '3–8%',
  media: '8–15%',
  forte: 'oltre 15%'
}

export const stoneLabels: Record<StoneClass, string> = {
  assente: 'Assente',
  moderata: 'Moderata',
  alta: 'Alta'
}

export const roleLabels = {
  committente: 'Committente',
  contoterzista: 'Contoterzista',
  admin: 'Admin'
} as const

export function haversineKm(a: LatLng, b: LatLng) {
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const lat1 = (a.lat * Math.PI) / 180
  const lat2 = (b.lat * Math.PI) / 180
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function polygonToWkt(points: LatLng[]) {
  if (points.length < 3) return ''
  const ring = [...points, points[0]].map((p) => `${p.lng.toFixed(7)} ${p.lat.toFixed(7)}`)
  return `SRID=4326;POLYGON((${ring.join(',')}))`
}

export function wktToPolygon(wkt: string): LatLng[] {
  const match = wkt.match(/POLYGON\(\(([^)]+)\)\)/i)
  if (!match) return []
  const ring = match[1]
    .split(',')
    .map((pair) => pair.trim().split(/\s+/).map(Number))
    .filter(([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat))
    .map(([lng, lat]) => ({ lat, lng }))
  if (ring.length > 1 && ring[0].lat === ring[ring.length - 1].lat && ring[0].lng === ring[ring.length - 1].lng) {
    ring.pop()
  }
  return ring
}

export function downloadText(filename: string, content: string, type = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function downloadCsv(filename: string, rows: (string | number | null)[][]) {
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          const text = String(cell ?? '')
          return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
        })
        .join(';')
    )
    .join('\n')
  downloadText(filename, '\ufeff' + csv, 'text/csv;charset=utf-8')
}