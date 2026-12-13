import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { backend } from '../../lib/backend'
import { qk, useParcels } from '../../lib/hooks'
import { cropLabels, ha, stoneLabels, slopeLabels } from '../../lib/format'
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton, cn, useToast } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { PolygonPreview } from '../../components/PolygonPreview'
import { useConfirm } from '../../components/confirm'

export default function ParcelList() {
  const parcels = useParcels()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const confirm = useConfirm()
  const [search, setSearch] = useState('')
  const [deleting, setDeleting] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const list = parcels.data ?? []
    if (!search.trim()) return list
    const needle = search.trim().toLowerCase()
    return list.filter((p) =>
      [p.name, p.comune, p.foglio, p.particella].some((value) => value.toLowerCase().includes(needle))
    )
  }, [parcels.data, search])

  const totalHa = (parcels.data ?? []).reduce((sum, p) => sum + p.areaHa, 0)

  async function remove(id: string, name: string) {
    if (
      !(await confirm({
        title: 'Eliminare questa particella?',
        body: `“${name}” verrà rimossa. L’operazione non è reversibile.`,
        confirmLabel: 'Elimina',
        tone: 'danger'
      }))
    )
      return
    setDeleting(id)
    try {
      await backend.parcels.remove(id)
      await queryClient.invalidateQueries({ queryKey: qk.parcels })
      toast('Particella eliminata.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Eliminazione non riuscita.', 'error')
    } finally {
      setDeleting(null)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Catasto e parametri"
        title="I miei terreni in Puglia"
        subtitle={`${parcels.data?.length ?? 0} particelle · ${ha(totalHa)} dichiarati. Ogni particella conserva coltura, pendenza, pietrosità e accesso per il preventivo.`}
        actions={
          <Link to="/c/parcels/new">
            <Button icon="plus">Disegna particella</Button>
          </Link>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative w-full sm:max-w-sm">
          <Icon name="search" size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cerca per nome, comune, foglio o particella"
            className="field-input pl-9"
          />
        </label>
        <div className="flex items-center gap-2 text-[11px] text-muted">
          <Badge tone="primary" icon="layers">
            {parcels.data?.length ?? 0} poligoni
          </Badge>
          <Badge tone="neutral" icon="map">
            {ha(totalHa)}
          </Badge>
        </div>
      </div>

      {parcels.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-72" />
          ))}
        </div>
      ) : filtered.length ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((parcel) => (
            <Card key={parcel.id} className="flex flex-col overflow-hidden transition-shadow hover:shadow-lift">
              <Link to={`/c/parcels/${parcel.id}`} className="relative block">
                <PolygonPreview points={parcel.polygon} className="h-36 w-full" />
                <span className="absolute left-3 top-3 rounded-full bg-surface-lowest/90 px-2.5 py-1 font-mono text-[10px] font-semibold text-ink shadow">
                  {ha(parcel.areaHa)}
                </span>
                <span className="absolute right-3 top-3">
                  <Badge tone="primary">{cropLabels[parcel.crop]}</Badge>
                </span>
              </Link>
              <div className="flex flex-1 flex-col gap-3 p-4">
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="truncate font-body text-[15px] font-bold text-ink">{parcel.name}</h2>
                    <span className="shrink-0 font-mono text-[10px] text-outline">
                      Fg. {parcel.foglio} / {parcel.particella}
                    </span>
                  </div>
                  <p className="truncate text-[12px] text-muted">
                    {parcel.comune} ({parcel.provincia}) · {slopeLabels[parcel.slope]} · Pietrosità{' '}
                    {stoneLabels[parcel.stoniness].toLowerCase()}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="neutral" icon="sun">
                    {parcel.slope}
                  </Badge>
                  <Badge tone="neutral" icon="truck">
                    Varco {parcel.gateWidthM != null ? `${parcel.gateWidthM.toLocaleString('it-IT')} m` : 'n.d.'}
                  </Badge>
                  {parcel.photoPaths.length > 0 && (
                    <Badge tone="success" icon="camera">
                      {parcel.photoPaths.length} foto
                    </Badge>
                  )}
                </div>
                <div className="mt-auto flex items-center justify-between gap-2 border-t border-outline-variant pt-3">
                  <Link to={`/c/quote/${parcel.id}`}>
                    <Button size="sm" icon="euro" variant="soft">
                      Preventivo
                    </Button>
                  </Link>
                  <div className="flex items-center gap-1">
                    <Link to={`/c/parcels/${parcel.id}`} aria-label={`Modifica ${parcel.name}`}>
                      <span className="flex h-9 w-9 items-center justify-center rounded-full text-primary hover:bg-surface-low">
                        <Icon name="edit" size={16} />
                      </span>
                    </Link>
                    <button
                      type="button"
                      aria-label={`Elimina ${parcel.name}`}
                      disabled={deleting === parcel.id}
                      onClick={() => void remove(parcel.id, parcel.name)}
                      className={cn(
                        'flex h-9 w-9 items-center justify-center rounded-full text-error hover:bg-error-container/50',
                        deleting === parcel.id && 'opacity-50'
                      )}
                    >
                      <Icon name={deleting === parcel.id ? 'loader' : 'trash'} size={16} className={deleting === parcel.id ? 'animate-spin' : ''} />
                    </button>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon="map"
          title={search ? 'Nessun risultato' : 'Nessuna particella ancora'}
          description={
            search
              ? 'Prova con un altro nome, comune o numero di foglio.'
              : 'Traccia il perimetro sulla mappa satellitare: area, pendenza e accesso alimentano il preventivo parametrico.'
          }
          action={
            search ? (
              <Button variant="outline" onClick={() => setSearch('')}>
                Azzera ricerca
              </Button>
            ) : (
              <Link to="/c/parcels/new">
                <Button icon="plus">Disegna la prima particella</Button>
              </Link>
            )
          }
        />
      )}

      <p className="flex items-center gap-1.5 text-[11px] text-muted">
        <Icon name="info" size={13} />
        Import catastale automatico (AGEA / WMS Catasto) previsto in fase 2. Oggi il perimetro si disegna a mano.
      </p>
    </div>
  )
}