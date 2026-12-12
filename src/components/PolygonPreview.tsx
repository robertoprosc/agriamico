import type { LatLng } from '../lib/types'

function bounds(points: LatLng[]) {
  const lats = points.map((p) => p.lat)
  const lngs = points.map((p) => p.lng)
  return {
    minLat: Math.min(...lats),
    maxLat: Math.max(...lats),
    minLng: Math.min(...lngs),
    maxLng: Math.max(...lngs)
  }
}

export function PolygonPreview({
  points,
  className,
  tone = 'primary',
  showVertices = true
}: {
  points: LatLng[]
  className?: string
  tone?: 'primary' | 'secondary' | 'muted'
  showVertices?: boolean
}) {
  const colors = {
    primary: { fill: '#163816', fillOpacity: 0.24, stroke: '#163816' },
    secondary: { fill: '#A23E18', fillOpacity: 0.2, stroke: '#A23E18' },
    muted: { fill: '#73796F', fillOpacity: 0.16, stroke: '#73796F' }
  } as const
  const c = colors[tone]

  if (points.length < 3) {
    return (
      <div className={`flex items-center justify-center rounded-md bg-surface-variant/60 ${className ?? ''}`}>
        <svg viewBox="0 0 120 80" className="h-full w-full opacity-40" aria-hidden="true">
          <defs>
            <pattern id="grid" width="12" height="12" patternUnits="userSpaceOnUse">
              <path d="M12 0H0V12" fill="none" stroke="#73796F" strokeWidth="0.5" />
            </pattern>
          </defs>
          <rect width="120" height="80" fill="url(#grid)" />
        </svg>
      </div>
    )
  }

  const b = bounds(points)
  const pad = 12
  const spanLat = Math.max(0.00001, b.maxLat - b.minLat)
  const spanLng = Math.max(0.00001, b.maxLng - b.minLng)
  const scale = Math.min((100 - pad * 2) / spanLng, (72 - pad * 2) / spanLat)
  const offsetX = (100 - spanLng * scale) / 2
  const offsetY = (72 - spanLat * scale) / 2
  const projected = points.map((p) => ({
    x: offsetX + (p.lng - b.minLng) * scale,
    y: 72 - (offsetY + (p.lat - b.minLat) * scale)
  }))
  const d = projected.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')

  return (
    <svg viewBox="0 0 100 72" className={className} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <defs>
        <pattern id="field-grid" width="12" height="12" patternUnits="userSpaceOnUse">
          <path d="M12 0H0V12" fill="none" stroke="#C2C8BD" strokeWidth="0.4" />
        </pattern>
        <linearGradient id="field-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={c.fill} stopOpacity={c.fillOpacity + 0.12} />
          <stop offset="100%" stopColor={c.fill} stopOpacity={c.fillOpacity * 0.55} />
        </linearGradient>
      </defs>
      <rect width="100" height="72" fill="#EEF0E6" />
      <rect width="100" height="72" fill="url(#field-grid)" />
      <polygon points={d} fill="url(#field-fill)" stroke={c.stroke} strokeWidth="1.4" strokeLinejoin="round" />
      {showVertices &&
        projected.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="1.6" fill="#FFFFFF" stroke={c.stroke} strokeWidth="0.9" />
        ))}
    </svg>
  )
}