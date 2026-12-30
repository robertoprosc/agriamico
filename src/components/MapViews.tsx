import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Circle, CircleMarker, ImageOverlay, MapContainer, Marker, Polygon, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import type { LatLng, OperatorListing, Parcel } from '../lib/types'
import { mapTilesUrl } from '../lib/supabase'
import { eur, ha, rangeIt } from '../lib/format'
import { CATASTO_WMS_URL } from '../lib/catasto'

const ATTRIBUTION = 'Esri, Maxar, Earthstar Geographics'

function FitPoints({ points, singleZoom = 14 }: { points: LatLng[]; singleZoom?: number }) {
  const map = useMap()
  const key = points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join('|')
  useEffect(() => {
    if (!points.length) return
    const apply = () => {
      map.invalidateSize()
      if (points.length === 1) {
        map.setView([points[0].lat, points[0].lng], singleZoom, { animate: false })
        return
      }
      map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), {
        padding: [26, 26],
        maxZoom: 16,
        animate: false
      })
    }
    const timer = window.setTimeout(apply, 120)
    return () => window.clearTimeout(timer)
  }, [key])
  return null
}

export function ParcelMap({
  parcel,
  className = 'h-56',
  zoom,
  approximateM = null
}: {
  parcel: Pick<Parcel, 'polygon' | 'centroid' | 'name'>
  className?: string
  zoom?: number
  /** quando valorizzato la posizione non è ancora rivelata: mostra solo la zona */
  approximateM?: number | null
}) {
  const center: [number, number] = [parcel.centroid.lat || 41.04, parcel.centroid.lng || 16.73]
  const points = parcel.polygon.map((p) => [p.lat, p.lng]) as [number, number][]
  const [tilesReady, setTilesReady] = useState(false)
  return (
    <div className={`relative overflow-hidden rounded-md ${className}`}>
      <MapContainer center={center} zoom={zoom ?? (approximateM ? 13 : 15)} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          url={mapTilesUrl}
          attribution={ATTRIBUTION}
          maxZoom={19}
          eventHandlers={{ load: () => setTilesReady(true) }}
        />
        {approximateM ? (
          <>
            <Circle
              center={center}
              radius={approximateM}
              interactive={false}
              pathOptions={{ color: '#A23E18', weight: 2, dashArray: '6 6', fillColor: '#A23E18', fillOpacity: 0.08 }}
            />
            <CircleMarker center={center} radius={5} pathOptions={{ color: '#FFFFFF', weight: 1, fillColor: '#A23E18', fillOpacity: 0.9 }} />
          </>
        ) : points.length > 2 ? (
          <Polygon
            positions={points}
            interactive={false}
            pathOptions={{ color: '#A9D1A2', weight: 3, fillColor: '#163816', fillOpacity: 0.25 }}
          />
        ) : (
          <CircleMarker center={center} radius={9} pathOptions={{ color: '#FFFFFF', weight: 2, fillColor: '#A23E18', fillOpacity: 1 }} />
        )}
        <FitPoints points={parcel.polygon.length ? parcel.polygon : [{ lat: center[0], lng: center[1] }]} />
      </MapContainer>
      {!tilesReady && (
        <span className="pointer-events-none absolute left-2 top-2 z-[450] rounded-full bg-surface-lowest/90 px-2.5 py-1 text-[10px] font-semibold text-muted shadow">
          Carico ortofoto…
        </span>
      )}
    </div>
  )
}

export function BoardMap({
  listings,
  base,
  radiusKm,
  className = 'h-[420px]',
  selectedId
}: {
  listings: OperatorListing[]
  base: LatLng | null
  radiusKm: number
  className?: string
  selectedId?: string | null
}) {
  const points = useMemo(
    () => [
      ...(base ? [base] : []),
      ...listings.map((l) => l.parcel?.centroid).filter(Boolean) as LatLng[]
    ],
    [base, listings]
  )
  const center: [number, number] = base ? [base.lat, base.lng] : [41.08, 16.65]
  const [tilesReady, setTilesReady] = useState(false)
  return (
    <div className={`relative overflow-hidden rounded-md ${className}`}>
      <MapContainer center={center} zoom={11} scrollWheelZoom className="h-full w-full">
        <TileLayer
          url={mapTilesUrl}
          attribution={ATTRIBUTION}
          maxZoom={19}
          eventHandlers={{ load: () => setTilesReady(true) }}
        />
        {base && (
          <>
            <Circle center={[base.lat, base.lng]} radius={radiusKm * 1000} interactive={false} pathOptions={{ color: '#2D4F2B', weight: 1.5, fillColor: '#2D4F2B', fillOpacity: 0.06 }} />
            <CircleMarker center={[base.lat, base.lng]} radius={7} pathOptions={{ color: '#FFFFFF', weight: 2, fillColor: '#163816', fillOpacity: 1 }}>
              <Tooltip permanent direction="top" offset={[0, -8]}>Base operativa</Tooltip>
            </CircleMarker>
          </>
        )}
        {listings.map((listing) =>
          listing.parcel ? (
            <Fragment key={listing.id}>
              {listing.zoneRadiusM ? (
                <Circle
                  center={[listing.parcel.centroid.lat, listing.parcel.centroid.lng]}
                  radius={listing.zoneRadiusM}
                  interactive={false}
                  pathOptions={{ color: '#A23E18', weight: 1.5, dashArray: '5 5', fillColor: '#A23E18', fillOpacity: 0.07 }}
                />
              ) : null}
              <CircleMarker
                center={[listing.parcel.centroid.lat, listing.parcel.centroid.lng]}
                radius={listing.id === selectedId ? 12 : 9}
                pathOptions={{
                  color: '#FFFFFF',
                  weight: listing.id === selectedId ? 3 : 2,
                  fillColor: listing.clusterCount > 0 ? '#A23E18' : '#163816',
                  fillOpacity: 1
                }}
              >
                <Tooltip direction="top" offset={[0, -8]}>
                  <span className="font-semibold">{listing.service?.name}</span>
                  <br />
                  {listing.parcel.comune} · {ha(listing.parcel.areaHa)} · {eur(listing.total)}
                  {listing.zoneRadiusM ? <><br />zona approssimativa</> : null}
                </Tooltip>
              </CircleMarker>
            </Fragment>
          ) : null
        )}
        <FitPoints points={points} />
      </MapContainer>
      {!tilesReady && (
        <span className="pointer-events-none absolute left-2 top-2 z-[450] rounded-full bg-surface-lowest/90 px-2.5 py-1 text-[10px] font-semibold text-muted shadow">
          Carico ortofoto…
        </span>
      )}
    </div>
  )
}

function FitOnce({ points }: { points: LatLng[] }) {
  const map = useMap()
  const done = useRef(false)
  useEffect(() => {
    if (done.current || points.length < 3) return
    done.current = true
    const timer = window.setTimeout(() => {
      map.invalidateSize()
      map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), {
        padding: [30, 30],
        maxZoom: 17,
        animate: false
      })
    }, 150)
    return () => window.clearTimeout(timer)
  }, [])
  return null
}

function DrawEvents({ onAdd }: { onAdd: (point: LatLng) => void }) {
  useMapEvents({
    click(e) {
      onAdd({ lat: e.latlng.lat, lng: e.latlng.lng })
    }
  })
  return null
}

/**
 * Confini catastali sopra il satellite. Il WMS dell'Agenzia delle Entrate non serve
 * la proiezione web (EPSG:3857): chiediamo un'immagine del riquadro visibile in
 * coordinate geografiche (EPSG:4258); alla scala di un campo la differenza è invisibile.
 */
function CatastoOverlay({ onZoomHint }: { onZoomHint: (tooFar: boolean) => void }) {
  const map = useMap()
  const [overlay, setOverlay] = useState<{ url: string; bounds: L.LatLngBounds } | null>(null)
  useEffect(() => {
    let timer = 0
    const update = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const zoom = map.getZoom()
        onZoomHint(zoom < 15)
        if (zoom < 15) {
          setOverlay(null)
          return
        }
        const bounds = map.getBounds()
        const size = map.getSize()
        const params = new URLSearchParams({
          SERVICE: 'WMS',
          VERSION: '1.3.0',
          REQUEST: 'GetMap',
          LAYERS: 'CP.CadastralParcel,codice_plla',
          STYLES: ',',
          CRS: 'EPSG:4258',
          BBOX: [bounds.getSouth(), bounds.getWest(), bounds.getNorth(), bounds.getEast()].map((v) => v.toFixed(6)).join(','),
          WIDTH: String(Math.min(2048, size.x)),
          HEIGHT: String(Math.min(2048, size.y)),
          FORMAT: 'image/png',
          TRANSPARENT: 'TRUE'
        })
        setOverlay({ url: `${CATASTO_WMS_URL}?${params.toString()}`, bounds })
      }, 250)
    }
    update()
    map.on('moveend zoomend resize', update)
    return () => {
      window.clearTimeout(timer)
      map.off('moveend zoomend resize', update)
    }
  }, [map])
  if (!overlay) return null
  return <ImageOverlay key={overlay.url} url={overlay.url} bounds={overlay.bounds} opacity={0.65} className="catasto-overlay" interactive={false} />
}

const vertexIcon = L.divIcon({
  className: 'solco-vertex',
  html: '<span></span>',
  iconSize: [22, 22],
  iconAnchor: [11, 11]
})

function EditorControls({ onUndo, onClear }: { onUndo: () => void; onClear: () => void }) {
  const map = useMap()
  const [locating, setLocating] = useState(false)
  return (
    <div className="absolute right-3 top-3 z-[500] flex flex-col gap-2">
      <button
        type="button"
        title="Centra sulla mia posizione"
        aria-label="Centra sulla mia posizione"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-lowest text-primary shadow-float"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          if (!navigator.geolocation) return
          setLocating(true)
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              map.flyTo([pos.coords.latitude, pos.coords.longitude], 16)
              setLocating(false)
            },
            () => setLocating(false),
            { timeout: 6000 }
          )
        }}
      >
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        </svg>
      </button>
      <button
        type="button"
        title="Annulla ultimo vertice"
        aria-label="Annulla ultimo vertice"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-lowest text-ink shadow-float"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          onUndo()
        }}
      >
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M9 14 4 9l5-5" />
          <path d="M4 9h11a5 5 0 0 1 0 10H9" />
        </svg>
      </button>
      <button
        type="button"
        title="Cancella disegno"
        aria-label="Cancella disegno"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-lowest text-error shadow-float"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          onClear()
        }}
      >
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M3 6h18" />
          <path d="M8 6V4h8v2" />
          <path d="M6 6l1 14h10l1-14" />
        </svg>
      </button>
      {locating && (
        <span className="rounded-full bg-surface-lowest px-2 py-1 text-[10px] font-semibold text-muted shadow">
          GPS…
        </span>
      )}
    </div>
  )
}

export function PolygonEditor({
  value,
  onChange,
  className = 'h-[420px]',
  catasto = false,
  onPick
}: {
  value: LatLng[]
  onChange: (points: LatLng[]) => void
  className?: string
  /** Mostra i confini del catasto sopra il satellite. */
  catasto?: boolean
  /** Se presente, un tocco sulla mappa chiama questa funzione invece di aggiungere un vertice. */
  onPick?: (point: LatLng) => void
}) {
  const [tooFar, setTooFar] = useState(false)
  const center: [number, number] = value.length
    ? [value[0].lat, value[0].lng]
    : [41.0405, 16.738]
  const positions = value.map((p) => [p.lat, p.lng]) as [number, number][]

  return (
    <div className={`relative overflow-hidden rounded-md ${className}`}>
      <MapContainer
        center={center}
        zoom={value.length ? 16 : 14}
        scrollWheelZoom
        doubleClickZoom={false}
        className="h-full w-full"
      >
        <TileLayer url={mapTilesUrl} attribution={ATTRIBUTION} maxZoom={19} />
        {catasto && <CatastoOverlay onZoomHint={setTooFar} />}
        <DrawEvents onAdd={(point) => (onPick ? onPick(point) : onChange([...value, point]))} />
        {value.length > 2 && <FitOnce points={value} />}
        {positions.length > 1 && (
          <Polyline positions={positions} interactive={false} pathOptions={{ color: '#FFFFFF', weight: 3, opacity: 0.9 }} />
        )}
        {positions.length > 2 && (
          <Polygon
            positions={positions}
            interactive={false}
            pathOptions={{ color: '#A9D1A2', weight: 3, fillColor: '#163816', fillOpacity: 0.3 }}
          />
        )}
        {/* Vertici trascinabili: si corregge il confine spostando gli angoli col dito. */}
        {value.map((p, i) => (
          <Marker
            key={`v-${i}`}
            position={[p.lat, p.lng]}
            icon={vertexIcon}
            draggable={!onPick}
            keyboard={false}
            eventHandlers={{
              click: (e) => {
                L.DomEvent.stopPropagation(e)
              },
              dragend: (e) => {
                const next = (e.target as L.Marker).getLatLng()
                onChange(value.map((point, index) => (index === i ? { lat: next.lat, lng: next.lng } : point)))
              }
            }}
          />
        ))}
        {catasto && tooFar && (
          <div className="pointer-events-none absolute inset-x-0 bottom-8 z-[400] flex justify-center px-4">
            <span className="rounded-full bg-surface-lowest/95 px-3 py-1.5 text-center text-[11px] font-semibold text-ink shadow-float">
              Avvicinati per vedere i confini del catasto
            </span>
          </div>
        )}
        {value.length === 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-4 z-[400] flex justify-center px-4">
            <span className="rounded-full bg-inverse-surface/85 px-4 py-2 text-center text-[12px] font-semibold text-inverse-ink shadow-float">
              {onPick ? 'Tocca il tuo campo dentro i confini del catasto' : 'Clicca sulla mappa per tracciare i vertici della particella'}
            </span>
          </div>
        )}
        {value.length === 1 && !onPick && (
          <div className="pointer-events-none absolute inset-x-0 top-4 z-[400] flex justify-center px-4">
            <span className="rounded-full bg-inverse-surface/85 px-4 py-2 text-center text-[12px] font-semibold text-inverse-ink shadow-float">
              Aggiungi almeno altri 2 vertici per chiudere il poligono
            </span>
          </div>
        )}
        <EditorControls onUndo={() => onChange(value.slice(0, -1))} onClear={() => onChange([])} />
      </MapContainer>
      <div className="pointer-events-none absolute bottom-2 left-2 z-[400] rounded bg-surface-lowest/90 px-2 py-1 text-[10px] text-muted">
        {ATTRIBUTION}
      </div>
    </div>
  )
}

function LocationClick({ onChange }: { onChange: (point: LatLng) => void }) {
  useMapEvents({
    click(e) {
      onChange({ lat: e.latlng.lat, lng: e.latlng.lng })
    }
  })
  return null
}

export function LocationPicker({
  value,
  onChange,
  radiusKm = 30,
  className = 'h-64'
}: {
  value: LatLng | null
  onChange: (point: LatLng) => void
  radiusKm?: number
  className?: string
}) {
  const center: [number, number] = value ? [value.lat, value.lng] : [41.1085, 16.6906]
  return (
    <div className={`relative overflow-hidden rounded-md ${className}`}>
      <MapContainer center={center} zoom={value ? 12 : 10} scrollWheelZoom className="h-full w-full">
        <TileLayer url={mapTilesUrl} attribution={ATTRIBUTION} maxZoom={19} />
        <LocationClick onChange={onChange} />
        {value && (
          <>
            <Circle
              center={[value.lat, value.lng]}
              radius={radiusKm * 1000}
              interactive={false}
              pathOptions={{ color: '#2D4F2B', weight: 1.5, fillColor: '#2D4F2B', fillOpacity: 0.07 }}
            />
            <CircleMarker
              center={[value.lat, value.lng]}
              radius={8}
              interactive={false}
              pathOptions={{ color: '#FFFFFF', weight: 2, fillColor: '#A23E18', fillOpacity: 1 }}
            />
          </>
        )}
      </MapContainer>
      <div className="pointer-events-none absolute inset-x-0 top-3 z-[500] flex justify-center px-3">
        <span className="rounded-full bg-inverse-surface/85 px-3 py-1.5 text-center text-[11px] font-semibold text-inverse-ink shadow">
          Clicca sulla mappa per spostare la base operativa
        </span>
      </div>
    </div>
  )
}

export function JobMiniMap({
  listing,
  className = 'h-44'
}: {
  listing: OperatorListing
  className?: string
}) {
  if (!listing.parcel) return null
  return (
    <ParcelMap parcel={listing.parcel} className={className} />
  )
}