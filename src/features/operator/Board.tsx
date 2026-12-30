import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../auth/AuthProvider'
import { backend } from '../../lib/backend'
import { qk, useOpenBoard, useServices } from '../../lib/hooks'
import { cropLabels, eur, ha, km, rangeIt, slopeLabels, stoneLabels } from '../../lib/format'
import type { OperatorListing } from '../../lib/types'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  PageHeader,
  Section,
  Skeleton,
  StatCard,
  cn,
  moneyRow,
  useToast
} from '../../components/ui'
import { Icon } from '../../components/Icon'
import { BoardMap, ParcelMap } from '../../components/MapViews'
import { PhotoStrip } from '../../components/Photo'
import { WeatherForecastCard } from '../../components/WeatherForecastCard'

type SortMode = 'distance' | 'earning' | 'window'

const gate = (value: number | null | undefined) =>
  value != null ? `${value.toLocaleString('it-IT', { maximumFractionDigits: 1 })} m` : 'n.d.'

export default function OperatorBoard() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const board = useOpenBoard()
  const services = useServices()
  const [mode, setMode] = useState<'list' | 'map'>('list')
  const [serviceFilter, setServiceFilter] = useState('all')
  const [sort, setSort] = useState<SortMode>('distance')
  const [clusterOnly, setClusterOnly] = useState(false)
  const [maxDistance, setMaxDistance] = useState(60)
  const [selected, setSelected] = useState<OperatorListing | null>(null)
  const [declineTarget, setDeclineTarget] = useState<OperatorListing | null>(null)
  const [declineReason, setDeclineReason] = useState<'no_machine' | 'too_far' | 'not_available' | 'other'>('no_machine')
  const [declineNote, setDeclineNote] = useState('')
  const [declining, setDeclining] = useState(false)
  const [accepting, setAccepting] = useState(false)
  const [capacityBlocked, setCapacityBlocked] = useState<string | null>(null)
  const waitCount = useQuery({
    queryKey: ['waitlist', selected?.id],
    queryFn: () => backend.waitlist.count(selected!.id),
    enabled: Boolean(selected)
  })

  const listings = useMemo(() => {
    let list = (board.data ?? []).filter((listing) => {
      if (serviceFilter !== 'all' && listing.serviceId !== serviceFilter) return false
      if (clusterOnly && listing.clusterCount === 0) return false
      if (listing.distanceKm > maxDistance) return false
      return true
    })
    list = [...list].sort((a, b) => {
      if (sort === 'earning') return b.total - b.operatorFee - (a.total - a.operatorFee)
      if (sort === 'window') return a.windowStart.localeCompare(b.windowStart)
      return a.distanceKm - b.distanceKm
    })
    return list
  }, [board.data, serviceFilter, sort, clusterOnly, maxDistance])

  const potential = listings.reduce((sum, listing) => sum + listing.total - listing.operatorFee, 0)
  const clusters = (board.data ?? []).filter((listing) => listing.clusterCount > 0).length

  async function decline() {
    if (!declineTarget) return
    setDeclining(true)
    try {
      await backend.bookings.decline(declineTarget.id, declineReason, declineNote || undefined)
      await queryClient.invalidateQueries({ queryKey: qk.openBoard })
      toast('Richiesta rifiutata. Resta disponibile per gli altri operatori.', 'success')
      setDeclineTarget(null)
      setDeclineNote('')
      setSelected(null)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Rifiuto non riuscito.', 'error')
    } finally {
      setDeclining(false)
    }
  }

  async function accept(listing: OperatorListing) {
    setAccepting(true)
    try {
      await backend.bookings.action(listing.id, 'accept')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.openBoard }),
        queryClient.invalidateQueries({ queryKey: qk.operatorJobs }),
        queryClient.invalidateQueries({ queryKey: qk.booking(listing.id) })
      ])
      toast('Intervento accettato. Apri la scheda cantiere.', 'success')
      setSelected(null)
      navigate(`/o/jobs/${listing.id}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Accettazione non riuscita.'
      if (/capacità|non disponibile in questa data/i.test(message)) setCapacityBlocked(listing.id)
      toast(message, 'error')
    } finally {
      setAccepting(false)
    }
  }

  async function joinWaitlist(listing: OperatorListing) {
    try {
      await backend.waitlist.join(listing.id, 'Capacità o data piena: interessato se si libera')
      await queryClient.invalidateQueries({ queryKey: ['waitlist', listing.id] })
      setCapacityBlocked(null)
      toast('Sei in lista d’attesa: ti avvisiamo se si libera.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Inserimento in lista non riuscito.', 'error')
    }
  }

  if (!profile) return null

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Bacheca richieste"
        title="Cantieri disponibili vicino a te"
        subtitle={`${board.data?.length ?? 0} richieste aperte · ${clusters} con cluster entro 3 km · posizione approssimativa fino all’accettazione. Ordinamento per distanza dalla base di ${profile.companyName ?? profile.fullName}.`}
        actions={
          <div className="flex items-center gap-1 rounded-full bg-surface-low p-1">
            <button
              type="button"
              onClick={() => setMode('list')}
              className={cn(
                'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold',
                mode === 'list' ? 'bg-primary text-on-primary' : 'text-muted'
              )}
            >
              <Icon name="list" size={14} /> Lista
            </button>
            <button
              type="button"
              onClick={() => setMode('map')}
              className={cn(
                'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold',
                mode === 'map' ? 'bg-primary text-on-primary' : 'text-muted'
              )}
            >
              <Icon name="map" size={14} /> Mappa
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Richieste aperte" value={String(board.data?.length ?? 0)} hint="in bacheca" icon="list" tone="primary" />
        <StatCard label="Cluster 3 km" value={String(clusters)} hint="trasferta condivisibile" icon="route" tone="secondary" />
        <StatCard
          label="Distanza minima"
          value={listings.length ? km(Math.min(...listings.map((l) => l.distanceKm))) : '—'}
          hint="dal deposito"
          icon="pin"
          tone="info"
        />
        <StatCard label="Netto potenziale" value={eur(potential)} hint="su richieste filtrate" icon="euro" tone="success" />
      </div>

      {profile.baseLocation && (
        <WeatherForecastCard
          points={[
            {
              id: 'base',
              title: profile.companyName ?? profile.fullName,
              subtitle: 'Base operativa',
              lat: profile.baseLocation.lat,
              lng: profile.baseLocation.lng
            }
          ]}
        />
      )}

      <div className="flex flex-col gap-2 rounded-md bg-surface-lowest p-3 shadow-soft lg:flex-row lg:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <select
            className="field-input max-w-[190px] py-2 text-[12px]"
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            aria-label="Filtra per servizio"
          >
            <option value="all">Tutti i servizi</option>
            {(services.data ?? []).map((service) => (
              <option key={service.id} value={service.id}>
                {service.name}
              </option>
            ))}
          </select>
          <select
            className="field-input max-w-[170px] py-2 text-[12px]"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortMode)}
            aria-label="Ordina richieste"
          >
            <option value="distance">Distanza</option>
            <option value="earning">Guadagno netto</option>
            <option value="window">Data finestra</option>
          </select>
          <label className="flex items-center gap-2 text-[11px] font-semibold text-muted">
            <input
              type="checkbox"
              checked={clusterOnly}
              onChange={(e) => setClusterOnly(e.target.checked)}
              className="h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary"
            />
            Solo cluster
          </label>
        </div>
        <label className="flex items-center gap-2 text-[11px] font-semibold text-muted">
          Raggio
          <input
            type="range"
            min={5}
            max={70}
            step={5}
            value={maxDistance}
            onChange={(e) => setMaxDistance(Number(e.target.value))}
            className="w-28 accent-primary"
          />
          <span className="w-12 font-mono text-ink">{maxDistance} km</span>
        </label>
      </div>

      {board.isLoading ? (
        <Skeleton className="h-80" />
      ) : listings.length === 0 ? (
        <EmptyState
          icon="search"
          title="Nessun cantiere con questi filtri"
          description="Allarga il raggio o disattiva il filtro cluster. Nuove richieste compaiono qui in tempo reale."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setServiceFilter('all')
                setClusterOnly(false)
                setMaxDistance(70)
              }}
            >
              Azzera filtri
            </Button>
          }
        />
      ) : mode === 'map' ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <BoardMap
              listings={listings}
              base={profile.baseLocation}
              radiusKm={profile.serviceRadiusKm || 30}
              selectedId={selected?.id}
              className="h-[440px]"
            />
          </div>
          <div className="space-y-2 lg:col-span-5 lg:max-h-[440px] lg:overflow-y-auto lg:pr-1 scroll-thin">
            {listings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} compact onOpen={() => setSelected(listing)} onAccept={() => void accept(listing)} onDecline={() => setDeclineTarget(listing)} />
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {listings.map((listing) => (
            <ListingCard key={listing.id} listing={listing} onOpen={() => setSelected(listing)} onAccept={() => void accept(listing)} onDecline={() => setDeclineTarget(listing)} />
          ))}
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.service?.name ?? 'Dettaglio richiesta'}
        description={selected ? `${selected.parcel?.comune} · ${ha(selected.parcel?.areaHa)} · ~${km(selected.distanceKm)} dal deposito` : undefined}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setSelected(null)}>
              Chiudi
            </Button>
            <Button variant="ghost" icon="close" onClick={() => selected && setDeclineTarget(selected)}>
              Rifiuta
            </Button>
            <Button icon="check" loading={accepting} onClick={() => selected && void accept(selected)}>
              Accetta e apri cantiere
            </Button>
          </>
        }
      >
        {selected && (
          <div className="space-y-3">
            {selected.parcel && (
              <ParcelMap parcel={selected.parcel} approximateM={selected.zoneRadiusM} className="h-44" />
            )}
            {selected.zoneRadiusM ? (
              <p className="flex items-start gap-2 rounded-sm bg-secondary-container px-3 py-2 text-[11px] text-on-secondary-container">
                <Icon name="shield" size={15} className="mt-0.5 shrink-0" />
                <span>
                  <strong>Posizione riservata:</strong> cerchio di zona ~{km(selected.zoneRadiusM / 1000)}. Il punto
                  esatto e i riferimenti catastali compaiono solo dopo l’accettazione.
                </span>
              </p>
            ) : null}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-sm bg-surface-low px-2 py-2">
                <p className="text-[9px] uppercase tracking-wide text-muted">Superficie</p>
                <p className="font-mono text-[13px] font-semibold text-ink">{ha(selected.parcel?.areaHa)}</p>
              </div>
              <div className="rounded-sm bg-surface-low px-2 py-2">
                <p className="text-[9px] uppercase tracking-wide text-muted">Finestra</p>
                <p className="font-mono text-[12px] font-semibold text-ink">{rangeIt(selected.windowStart, selected.windowEnd)}</p>
              </div>
              <div className="rounded-sm bg-surface-low px-2 py-2">
                <p className="text-[9px] uppercase tracking-wide text-muted">Netto</p>
                <p className="font-mono text-[13px] font-semibold text-success">{eur(selected.total - selected.operatorFee)}</p>
              </div>
            </div>
            {capacityBlocked === selected.id && (
              <Card className="border border-warning/30 bg-warning/10 p-3">
                <p className="text-[12px] font-bold text-ink">In quella data sei al completo</p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  Puoi entrare in lista d’attesa: se la richiesta si libera, l’assistenza ti contatta. Già in lista:{' '}
                  {waitCount.data ?? 0}.
                </p>
                <Button size="sm" variant="outline" className="mt-2" onClick={() => void joinWaitlist(selected)}>
                  Entra in lista d’attesa
                </Button>
              </Card>
            )}
            <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
              <Badge tone="neutral">{cropLabels[selected.parcel?.crop ?? 'altro']}</Badge>
              <Badge tone="neutral">Pend. {slopeLabels[selected.parcel?.slope ?? 'lieve']}</Badge>
              <Badge tone="neutral">Pietre {stoneLabels[selected.parcel?.stoniness ?? 'assente']}</Badge>
              <Badge tone="neutral">Varco {gate(selected.parcel?.gateWidthM)}</Badge>
            </div>
            {selected.parcel?.notes && (
              <p className="rounded-sm bg-surface-low px-3 py-2 text-[11px] text-muted">{selected.parcel.notes}</p>
            )}
            <PhotoStrip paths={selected.parcel?.photoPaths ?? []} empty="Il committente non ha allegato foto" />
            <div className="rounded-sm border border-hairline p-3">
              <p className="text-[11px] font-bold text-ink">Il tuo guadagno</p>
              <div className="mt-1.5 space-y-1">
                {moneyRow('Importo servizio', eur(selected.total))}
                {moneyRow('Trattenute Solco', `− ${eur(selected.operatorFee)}`)}
                {moneyRow('Netto', eur(selected.total - selected.operatorFee), true, 'success')}
              </div>
            </div>
            {selected.clusterCount > 0 && (
              <div className="flex items-start gap-2 rounded-sm bg-secondary-container px-3 py-2 text-[11px] text-on-secondary-container">
                <Icon name="route" size={15} className="mt-0.5 shrink-0" />
                <span>
                  <strong>Cluster:</strong> {selected.clusterCount} altre richieste con lo stesso servizio entro 3 km e finestra
                  sovrapposta. Trasferta condivisibile.
                </span>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(declineTarget)}
        onClose={() => setDeclineTarget(null)}
        title="Perché rifiuti?"
        description="La richiesta resta aperta per gli altri operatori; il committente non vede il tuo nome."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeclineTarget(null)}>
              Annulla
            </Button>
            <Button variant="danger" icon="close" loading={declining} onClick={() => void decline()}>
              Rifiuta richiesta
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          {[
            { value: 'no_machine', label: 'Non ho il mezzo adatto' },
            { value: 'too_far', label: 'Troppo lontano' },
            { value: 'not_available', label: 'Non ho disponibilità in quella data' },
            { value: 'other', label: 'Altro motivo' }
          ].map((reason) => (
            <label
              key={reason.value}
              className="flex cursor-pointer items-center gap-2 rounded-sm border border-hairline-strong px-3 py-2.5 text-[13px] text-ink has-[:checked]:border-primary has-[:checked]:bg-surface-low"
            >
              <input
                type="radio"
                name="decline-reason"
                value={reason.value}
                checked={declineReason === reason.value}
                onChange={() => setDeclineReason(reason.value as typeof declineReason)}
              />
              {reason.label}
            </label>
          ))}
          <textarea
            className="field-input min-h-[64px]"
            placeholder="Nota facoltativa (non visibile al committente)"
            value={declineNote}
            onChange={(event) => setDeclineNote(event.target.value)}
            maxLength={300}
          />
        </div>
      </Modal>
    </div>
  )
}

function ListingCard({
  listing,
  compact = false,
  onOpen,
  onAccept,
  onDecline
}: {
  listing: OperatorListing
  compact?: boolean
  onOpen: () => void
  onAccept: () => void
  onDecline: () => void
}) {
  return (
    <Card className={cn('flex flex-col gap-3 p-3 transition-shadow hover:shadow-lift', compact && 'p-2.5')}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-variant text-primary">
            <Icon name="tractor" size={17} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-ink">{listing.service?.name}</p>
            <p className="truncate text-[11px] text-muted">
              {listing.parcel?.comune} · {ha(listing.parcel?.areaHa)}
              {listing.zoneRadiusM ? ' · posizione approssimativa' : ` · ${listing.parcel?.name}`}
            </p>
          </div>
        </div>
        <Badge tone={listing.distanceKm <= 15 ? 'success' : 'neutral'}>{km(listing.distanceKm)}</Badge>
      </div>

      {listing.clusterCount > 0 && (
        <div className="flex items-center gap-1.5 rounded-sm bg-secondary-container px-2 py-1 text-[10px] font-semibold text-on-secondary-container">
          <Icon name="route" size={12} />
          Cluster: {listing.clusterCount} {listing.clusterCount === 1 ? 'richiesta' : 'richieste'} entro 3 km
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
        <Badge tone="neutral">{rangeIt(listing.windowStart, listing.windowEnd)}</Badge>
        {listing.zoneRadiusM ? <Badge tone="neutral">Zona ~{km(listing.zoneRadiusM / 1000)}</Badge> : null}
        <Badge tone="neutral">Pend. {slopeLabels[listing.parcel?.slope ?? 'lieve']}</Badge>
        <Badge tone="neutral">Pietre {stoneLabels[listing.parcel?.stoniness ?? 'assente']}</Badge>
        <Badge tone="neutral">Varco {gate(listing.parcel?.gateWidthM)}</Badge>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-2 border-t border-hairline pt-2.5">
        <div className="min-w-0">
          <p className="text-[9px] font-semibold uppercase tracking-wide text-muted">Netto dopo fee</p>
          <p className="font-mono text-[18px] font-semibold leading-tight text-success tabular-nums">
            {eur(listing.total - listing.operatorFee)}
          </p>
          <p className="text-[9px] text-muted">lordo {eur(listing.total)}</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <Button size="sm" variant="ghost" icon="close" aria-label="Rifiuta richiesta" onClick={onDecline}>
            {compact ? '' : <span className="hidden sm:inline">Rifiuta</span>}
          </Button>
          <Button size="sm" variant="outline" icon="eye" aria-label="Dettagli richiesta" onClick={onOpen}>
            {compact ? '' : <span className="hidden sm:inline">Dettagli</span>}
          </Button>
          <Button size="sm" icon="check" onClick={onAccept}>
            Accetta
          </Button>
        </div>
      </div>
    </Card>
  )
}