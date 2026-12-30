import type { LatLng } from './types'

/**
 * Cartografia catastale dell'Agenzia delle Entrate (servizio WMS pubblico INSPIRE).
 * Le immagini dei confini si caricano direttamente; le interrogazioni (GetFeatureInfo)
 * passano dal proxy `/catasto-wms` (Vite in sviluppo, Netlify in produzione) perché
 * il servizio non permette chiamate dirette dal browser (CORS).
 */
export const CATASTO_WMS_URL = 'https://wms.cartografia.agenziaentrate.gov.it/inspire/wms/ows01.php'
const PROXY = '/catasto-wms'

/** Codici catastali (Belfiore) verificati sul servizio per l'area di lancio. */
export const comuniCatastali: Record<string, { comune: string; provincia: string }> = {
  A055: { comune: 'Adelfia', provincia: 'BA' },
  A285: { comune: 'Andria', provincia: 'BT' },
  A662: { comune: 'Bari', provincia: 'BA' },
  A892: { comune: 'Bitetto', provincia: 'BA' },
  A893: { comune: 'Bitonto', provincia: 'BA' },
  A894: { comune: 'Bitritto', provincia: 'BA' },
  C983: { comune: 'Corato', provincia: 'BA' },
  E047: { comune: 'Giovinazzo', provincia: 'BA' },
  E223: { comune: 'Grumo Appula', provincia: 'BA' },
  F262: { comune: 'Modugno', provincia: 'BA' },
  F284: { comune: 'Molfetta', provincia: 'BA' },
  G291: { comune: 'Palo del Colle', provincia: 'BA' },
  H643: { comune: 'Rutigliano', provincia: 'BA' },
  H645: { comune: 'Ruvo di Puglia', provincia: 'BA' },
  I053: { comune: 'Sannicandro di Bari', provincia: 'BA' },
  L109: { comune: 'Terlizzi', provincia: 'BA' },
  L220: { comune: 'Toritto', provincia: 'BA' }
}

export interface CatastoParcel {
  /** Riferimento completo, es. A892_000700.247 */
  reference: string
  codiceComune: string
  comune: string | null
  provincia: string | null
  sezione: string | null
  foglio: string
  particella: string
  /** Rettangolo che contiene la particella: punto di partenza da rifinire. */
  bounds: { south: number; west: number; north: number; east: number } | null
}

/**
 * Interpreta il riferimento nazionale: CCCC + (sezione o «_») + foglio(4) + allegato(2) + «.» + particella.
 * Esempi: A892_000700.247 → foglio 7, particella 247; A662B001000.9 → sezione B, foglio 10.
 */
export function parseCadastralReference(reference: string): Omit<CatastoParcel, 'bounds'> | null {
  const match = /^([A-Z]\d{3})([A-Z_])(\d{4})([0-9A-Z]{2})\.([0-9A-Z]+)$/.exec(reference.trim())
  if (!match) return null
  const [, code, section, foglio, , particella] = match
  const known = comuniCatastali[code]
  return {
    reference,
    codiceComune: code,
    comune: known?.comune ?? null,
    provincia: known?.provincia ?? null,
    sezione: section === '_' ? null : section,
    foglio: String(Number(foglio)),
    particella
  }
}

function featureInfoUrl(point: LatLng, format: string) {
  const d = 0.0008
  const params = new URLSearchParams({
    SERVICE: 'WMS',
    VERSION: '1.3.0',
    REQUEST: 'GetFeatureInfo',
    LAYERS: 'CP.CadastralParcel',
    QUERY_LAYERS: 'CP.CadastralParcel',
    STYLES: '',
    FORMAT: 'image/png',
    CRS: 'EPSG:4258',
    // EPSG:4258 in WMS 1.3.0: ordine lat,lon
    BBOX: [point.lat - d, point.lng - d, point.lat + d, point.lng + d].map((v) => v.toFixed(6)).join(','),
    WIDTH: '101',
    HEIGHT: '101',
    I: '50',
    J: '50',
    INFO_FORMAT: format
  })
  return `${PROXY}?${params.toString()}`
}

/** Particella catastale sotto un punto toccato sulla mappa. */
export async function catastoAt(point: LatLng): Promise<CatastoParcel | null> {
  const [htmlResponse, gmlResponse] = await Promise.all([
    fetch(featureInfoUrl(point, 'text/html')),
    fetch(featureInfoUrl(point, 'application/vnd.ogc.gml'))
  ])
  if (!htmlResponse.ok) throw new Error('Catasto non raggiungibile in questo momento.')
  const html = await htmlResponse.text()
  const reference = /([A-Z]\d{3}[A-Z_]\d{4}[0-9A-Z]{2}\.[0-9A-Z]+)/.exec(html)?.[1]
  if (!reference) return null
  const parsed = parseCadastralReference(reference)
  if (!parsed) return null
  let bounds: CatastoParcel['bounds'] = null
  if (gmlResponse.ok) {
    const gml = await gmlResponse.text()
    const coords = /<gml:coordinates>\s*([\d.]+),([\d.]+)\s+([\d.]+),([\d.]+)\s*<\/gml:coordinates>/.exec(gml)
    if (coords) {
      const [west, south, east, north] = coords.slice(1).map(Number)
      bounds = { south, west, north, east }
    }
  }
  return { ...parsed, bounds }
}

/** Rettangolo della particella come poligono da rifinire trascinando gli angoli. */
export function boundsToPolygon(bounds: NonNullable<CatastoParcel['bounds']>): LatLng[] {
  return [
    { lat: bounds.north, lng: bounds.west },
    { lat: bounds.north, lng: bounds.east },
    { lat: bounds.south, lng: bounds.east },
    { lat: bounds.south, lng: bounds.west }
  ]
}
