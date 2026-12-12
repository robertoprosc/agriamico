import areaOf from '@turf/area'
import centroidOf from '@turf/centroid'
import type {
  LatLng,
  Parcel,
  PricingCoefficient,
  Profile,
  QuoteBreakdown,
  Service,
  Settings
} from './types'
import { haversineKm } from './format'

const round2 = (n: number) => Math.round(n * 100) / 100

export function polygonAreaHa(points: LatLng[]) {
  if (points.length < 3) return 0
  const ring = points.map((p) => [p.lng, p.lat])
  ring.push(ring[0])
  const feature = {
    type: 'Feature' as const,
    properties: {},
    geometry: { type: 'Polygon' as const, coordinates: [ring] }
  }
  return areaOf(feature) / 10_000
}

export function polygonCentroid(points: LatLng[]): LatLng {
  if (points.length < 3) return points[0] ?? { lat: 41.04, lng: 16.73 }
  const ring = points.map((p) => [p.lng, p.lat])
  ring.push(ring[0])
  const feature = {
    type: 'Feature' as const,
    properties: {},
    geometry: { type: 'Polygon' as const, coordinates: [ring] }
  }
  const c = centroidOf(feature)
  const [lng, lat] = c.geometry.coordinates
  return { lat, lng }
}

export function coefficientFor(
  coefficients: PricingCoefficient[],
  factor: PricingCoefficient['factor'],
  value: string
) {
  return coefficients.find((c) => c.factor === factor && c.value === value)?.k ?? 1
}

export interface QuoteComputation {
  total: number
  clientFee: number
  operatorFee: number
  breakdown: QuoteBreakdown
}

export function computeQuote(params: {
  parcel: Pick<Parcel, 'areaHa' | 'slope' | 'stoniness' | 'crop' | 'gateWidthM'>
  service: Pick<Service, 'baseRateHa' | 'minCharge'>
  coefficients: PricingCoefficient[]
  settings: Settings
  distanceKm: number
}): QuoteComputation {
  const { parcel, service, coefficients, settings, distanceKm } = params
  const kSlope = coefficientFor(coefficients, 'slope', parcel.slope)
  const kStone = coefficientFor(coefficients, 'stone', parcel.stoniness)
  const kCrop = coefficientFor(coefficients, 'crop', parcel.crop)
  const gateValue = parcel.gateWidthM != null && parcel.gateWidthM < 2.6 ? 'stretto' : 'ok'
  const kGate = coefficientFor(coefficients, 'gate', gateValue)

  const subtotal =
    service.baseRateHa * parcel.areaHa * kSlope * kStone * kCrop * kGate
  const transferCost =
    Math.max(0, distanceKm - settings.transferFreeKm) * settings.transferEurPerKm
  const total = round2(Math.max(subtotal + transferCost, service.minCharge))
  const clientFee = round2((total * settings.feeClientPct) / 100)
  const operatorFee = round2((total * settings.feeOperatorPct) / 100)

  return {
    total,
    clientFee,
    operatorFee,
    breakdown: {
      baseRateHa: service.baseRateHa,
      areaHa: parcel.areaHa,
      kSlope,
      kStone,
      kCrop,
      kGate,
      subtotal: round2(subtotal),
      distanceKm: Math.round(distanceKm * 10) / 10,
      transferCost: round2(transferCost),
      minCharge: service.minCharge
    }
  }
}

export function nearestOperatorDistanceKm(centroid: LatLng, profiles: Profile[]) {
  const distances = profiles
    .filter((p) => p.role === 'contoterzista' && p.baseLocation)
    .map((p) => haversineKm(p.baseLocation as LatLng, centroid))
  return distances.length ? Math.min(...distances) : 0
}