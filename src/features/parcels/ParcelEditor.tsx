import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { backend } from '../../lib/backend'
import { qk, useParcel } from '../../lib/hooks'
import { polygonAreaHa } from '../../lib/pricing'
import type { CropType, LatLng, SlopeClass, StoneClass } from '../../lib/types'
import { cropLabels, ha, slopeDescriptions } from '../../lib/format'
import { Badge, Button, Card, ChoiceChips, EmptyState, Field, PageHeader, Section, Spinner, cn, useToast } from '../../components/ui'
import { Icon, type IconName } from '../../components/Icon'
import { PolygonEditor } from '../../components/MapViews'
import { PhotoInput } from '../../components/Photo'
import { boundsToPolygon, catastoAt } from '../../lib/catasto'
import { ParcelHistory } from '../../components/ParcelHistory'

const cropOptions: { value: CropType; label: string; icon: IconName }[] = [
  { value: 'olivo_tradizionale', label: 'Oliveto tradizionale', icon: 'leaf' },
  { value: 'olivo_intensivo', label: 'Oliveto intensivo', icon: 'leaf' },
  { value: 'vite_tendone', label: 'Vite a tendone', icon: 'wheat' },
  { value: 'vite_spalliera', label: 'Vite a spalliera', icon: 'wheat' },
  { value: 'seminativo', label: 'Seminativo', icon: 'wheat' },
  { value: 'altro', label: 'Altro', icon: 'map' }
]

const slopeOptions: { value: SlopeClass; label: string; hint: string }[] = [
  { value: 'pianeggiante', label: 'Pianeggiante', hint: '0–3%' },
  { value: 'lieve', label: 'Lieve', hint: '3–8%' },
  { value: 'media', label: 'Media', hint: '8–15%' },
  { value: 'forte', label: 'Forte', hint: '>15%' }
]

const stoneOptions: { value: StoneClass; label: string; hint: string }[] = [
  { value: 'assente', label: 'Assente', hint: 'nessun affioramento' },
  { value: 'moderata', label: 'Moderata', hint: 'pietre sparse' },
  { value: 'alta', label: 'Alta', hint: 'roccia frequente' }
]

const defaultForm = {
  name: '',
  comune: '',
  provincia: 'BA',
  foglio: '',
  particella: '',
  crop: 'olivo_tradizionale' as CropType,
  slope: 'lieve' as SlopeClass,
  stoniness: 'moderata' as StoneClass,
  gateWidthM: '3.1',
  notes: '',
  photoPaths: [] as string[]
}

export default function ParcelEditor() {
  const { id } = useParams()
  const isNew = !id
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const parcelQuery = useParcel(id)
  const [points, setPoints] = useState<LatLng[]>([])
  const [form, setForm] = useState({ ...defaultForm })
  const [saving, setSaving] = useState<'save' | 'quote' | null>(null)
  // Nuovo campo: si parte toccando la particella sul catasto; poi si rifiniscono gli angoli.
  const [mode, setMode] = useState<'pick' | 'draw'>(isNew ? 'pick' : 'draw')
  const [picking, setPicking] = useState(false)
  const [found, setFound] = useState<string | null>(null)

  async function pickFromCatasto(point: LatLng) {
    setPicking(true)
    try {
      const result = await catastoAt(point)
      if (!result) {
        toast('Lì non risulta una particella: avvicinati e tocca dentro il confine del campo.', 'info')
        return
      }
      if (result.bounds) setPoints(boundsToPolygon(result.bounds))
      setForm((prev) => ({
        ...prev,
        comune: result.comune ?? prev.comune,
        provincia: result.provincia ?? prev.provincia,
        foglio: result.foglio,
        particella: result.particella,
        name: prev.name || `${result.comune ?? 'Campo'} fg. ${result.foglio} p.lla ${result.particella}`
      }))
      setFound(
        `Foglio ${result.foglio}, particella ${result.particella}${result.comune ? ` a ${result.comune}` : ''}${result.sezione ? ` (sezione ${result.sezione})` : ''}.`
      )
      setMode('draw')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Catasto non raggiungibile: disegna il campo a mano.', 'error')
      setMode('draw')
    } finally {
      setPicking(false)
    }
  }

  useEffect(() => {
    const parcel = parcelQuery.data
    if (!parcel) return
    setPoints(parcel.polygon)
    setForm({
      name: parcel.name,
      comune: parcel.comune,
      provincia: parcel.provincia,
      foglio: parcel.foglio,
      particella: parcel.particella,
      crop: parcel.crop,
      slope: parcel.slope,
      stoniness: parcel.stoniness,
      gateWidthM: parcel.gateWidthM != null ? String(parcel.gateWidthM).replace('.', ',') : '',
      notes: parcel.notes,
      photoPaths: parcel.photoPaths
    })
  }, [parcelQuery.data])

  const area = useMemo(() => polygonAreaHa(points), [points])
  const areaRounded = Math.round(area * 100) / 100
  const areaError =
    points.length >= 3 && (area < 0.05 || area > 50)
      ? 'La superficie deve essere compresa tra 0,05 e 50 ha.'
      : null

  if (!isNew && parcelQuery.isLoading) return <Spinner label="Carico la particella" />
  if (!isNew && !parcelQuery.isLoading && !parcelQuery.data) {
    return (
      <EmptyState
        icon="map"
        title="Particella non trovata"
        description="Non esiste oppure non hai i permessi per vederla."
        action={
          <Link to="/c/parcels">
            <Button variant="outline">Torna ai terreni</Button>
          </Link>
        }
      />
    )
  }

  function patch<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function validate() {
    if (!form.name.trim()) return 'Dai un nome alla particella.'
    if (!form.comune.trim()) return 'Indica il comune.'
    if (points.length < 3) return 'Traccia almeno tre vertici sulla mappa.'
    if (areaError) return areaError
    return null
  }

  async function save(thenQuote: boolean) {
    const problem = validate()
    if (problem) {
      toast(problem, 'error')
      return
    }
    setSaving(thenQuote ? 'quote' : 'save')
    try {
      const gate = form.gateWidthM.trim()
      const saved = await backend.parcels.save(
        {
          name: form.name.trim(),
          comune: form.comune.trim(),
          provincia: form.provincia.trim().toUpperCase() || 'BA',
          foglio: form.foglio.trim(),
          particella: form.particella.trim(),
          polygon: points,
          areaHa: areaRounded,
          crop: form.crop,
          slope: form.slope,
          stoniness: form.stoniness,
          gateWidthM: gate ? Number(gate.replace(',', '.')) : null,
          notes: form.notes,
          photoPaths: form.photoPaths
        },
        id
      )
      await queryClient.invalidateQueries({ queryKey: qk.parcels })
      toast(isNew ? 'Particella creata.' : 'Particella aggiornata.', 'success')
      navigate(thenQuote ? `/c/quote/${saved.id}` : '/c/parcels')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Salvataggio non riuscito.', 'error')
    } finally {
      setSaving(null)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        back={
          <Link to="/c/parcels" className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary">
            <Icon name="arrow-left" size={14} /> I miei terreni
          </Link>
        }
        eyebrow={isNew ? 'Nuova particella' : 'Modifica particella'}
        title={form.name || (isNew ? 'Disegna il perimetro' : 'Particella senza nome')}
        subtitle="Tocca il tuo campo sulla mappa del catasto: foglio e particella si compilano da soli. Poi sistema gli angoli trascinandoli."
        actions={
          <>
            <Button variant="outline" onClick={() => navigate('/c/parcels')} disabled={!!saving}>
              Annulla
            </Button>
            <Button
              icon="check"
              onClick={() => void save(false)}
              loading={saving === 'save'}
              disabled={saving === 'quote'}
            >
              Salva
            </Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <div role="radiogroup" aria-label="Come vuoi indicare il campo" className="flex gap-1 rounded-full bg-surface-low p-1">
            {(
              [
                ['pick', 'Tocca sul catasto', 'pin'],
                ['draw', 'Disegna o correggi', 'edit']
              ] as const
            ).map(([value, label, icon]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={mode === value}
                onClick={() => setMode(value)}
                className={cn(
                  'flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors',
                  mode === value ? 'bg-surface-lowest text-primary shadow-soft' : 'text-muted hover:text-ink'
                )}
              >
                <Icon name={icon} size={15} />
                {label}
              </button>
            ))}
          </div>
          {found && (
            <p role="status" className="flex items-start gap-2 rounded-md border border-success/30 bg-success/10 px-3 py-2 text-[12px] text-ink">
              <Icon name="check-circle" size={15} className="mt-0.5 shrink-0 text-success" />
              <span>
                <strong>Trovata:</strong> {found} Il catasto dà il riquadro del campo: trascina gli angoli bianchi sul confine
                vero (le linee nere) e aggiungi un angolo toccando la mappa.
              </span>
            </p>
          )}
          <Card className="relative overflow-hidden p-1.5">
            <PolygonEditor
              value={points}
              onChange={setPoints}
              catasto
              onPick={mode === 'pick' ? (point) => void pickFromCatasto(point) : undefined}
              className="h-[440px] lg:h-[560px]"
            />
            {picking && (
              <div className="pointer-events-none absolute inset-0 z-[600] flex items-center justify-center bg-surface/40">
                <span className="rounded-full bg-surface-lowest px-4 py-2 text-[12px] font-semibold text-ink shadow-float">
                  Cerco la particella sul catasto…
                </span>
              </div>
            )}
          </Card>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-md bg-surface-lowest p-3 shadow-soft">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Superficie</p>
              <p className={cn('font-display text-[22px] font-semibold leading-none tabular-nums', areaError ? 'text-error' : 'text-primary')}>
                {points.length >= 3 ? ha(areaRounded) : '—'}
              </p>
            </div>
            <div className="rounded-md bg-surface-lowest p-3 shadow-soft">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Vertici</p>
              <p className="font-display text-[22px] font-semibold leading-none text-ink tabular-nums">{points.length}</p>
            </div>
            <div className="rounded-md bg-surface-lowest p-3 shadow-soft">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Poligono</p>
              <p className={cn('text-[15px] font-bold leading-tight', points.length >= 3 ? 'text-success' : 'text-warning')}>
                {points.length >= 3 ? 'Chiuso' : 'In corso'}
              </p>
            </div>
          </div>
          {areaError && (
            <p className="flex items-center gap-1.5 rounded-sm bg-error-container px-3 py-2 text-[12px] font-semibold text-on-error-container">
              <Icon name="alert-circle" size={14} /> {areaError}
            </p>
          )}
          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
            <Icon name="info" size={13} className="mt-0.5 shrink-0" />
            L’area è calcolata sul poligono geodetico (WGS84). La pendenza è dichiarata: il dato DEM automatico arriva in
            fase 2. Le foto del varco riducono le contestazioni in campo.
          </p>
        </div>

        <div className="space-y-4 lg:col-span-5">
          <Card className="p-4">
            <Section title="Identificativo catastale" icon="clipboard">
              <div className="space-y-3">
                <Field label="Nome particella" required>
                  <input
                    className="field-input"
                    value={form.name}
                    onChange={(e) => patch('name', e.target.value)}
                    placeholder="Es. Uliveto Bitetto Nord"
                  />
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Comune" required>
                    <input
                      className="field-input"
                      value={form.comune}
                      onChange={(e) => patch('comune', e.target.value)}
                      placeholder="Bitetto"
                    />
                  </Field>
                  <Field label="Provincia">
                    <input
                      className="field-input uppercase"
                      maxLength={2}
                      value={form.provincia}
                      onChange={(e) => patch('provincia', e.target.value)}
                    />
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Foglio">
                    <input
                      className="field-input font-mono"
                      value={form.foglio}
                      onChange={(e) => patch('foglio', e.target.value)}
                      placeholder="14"
                    />
                  </Field>
                  <Field label="Particella">
                    <input
                      className="field-input font-mono"
                      value={form.particella}
                      onChange={(e) => patch('particella', e.target.value)}
                      placeholder="302"
                    />
                  </Field>
                </div>
              </div>
            </Section>
          </Card>

          <Card className="p-4">
            <Section title="Coltura e terreno" icon="leaf" description="I coefficienti cambiano il prezzo al metro">
              <div className="space-y-4">
                <div>
                  <p className="mb-1.5 text-[12px] font-semibold text-ink">Coltura</p>
                  <div className="grid grid-cols-3 gap-2">
                    {cropOptions.map((option) => {
                      const active = form.crop === option.value
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => patch('crop', option.value)}
                          className={cn(
                            'flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-sm border px-1 py-2 text-center transition-colors',
                            active
                              ? 'border-primary bg-primary text-on-primary'
                              : 'border-hairline-strong bg-surface-lowest text-ink hover:border-primary/40 hover:bg-surface-low'
                          )}
                        >
                          <Icon name={option.icon} size={16} />
                          <span className="text-[10px] font-semibold leading-tight">{option.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-[12px] font-semibold text-ink">Pendenza dichiarata</p>
                  <ChoiceChips value={form.slope} options={slopeOptions} onChange={(value) => patch('slope', value)} columns={4} />
                </div>

                <div>
                  <p className="mb-1.5 text-[12px] font-semibold text-ink">Pietrosità</p>
                  <ChoiceChips
                    value={form.stoniness}
                    options={stoneOptions}
                    onChange={(value) => patch('stoniness', value)}
                    columns={3}
                  />
                </div>

                <Field
                  label="Larghezza varco d’ingresso (m)"
                  hint="Sotto 2,60 m si applica il coefficiente accesso stretto (×1,10)."
                >
                  <div className="flex items-center gap-2">
                    <input
                      className="field-input"
                      inputMode="decimal"
                      value={form.gateWidthM}
                      onChange={(e) => patch('gateWidthM', e.target.value)}
                      placeholder="3,10"
                    />
                    <span className="shrink-0 font-mono text-[12px] text-muted">
                      {form.gateWidthM && Number(form.gateWidthM.replace(',', '.')) < 2.6 ? (
                        <Badge tone="warning">stretto</Badge>
                      ) : (
                        <Badge tone="success">accesso ok</Badge>
                      )}
                    </span>
                  </div>
                </Field>
              </div>
            </Section>
          </Card>

          <Card className="p-4">
            <Section title="Foto di accesso e terreno" icon="camera" description="Consigliate: varco, terreno e vegetazione">
              <PhotoInput
                paths={form.photoPaths}
                onChange={(paths) => patch('photoPaths', paths)}
                folder={`p/${id ?? 'new'}`}
                label="Scatta foto"
                max={4}
              />
            </Section>
          </Card>

          <Card className="p-4">
            <Section title="Note per l’operatore" icon="file">
              <textarea
                className="field-input min-h-[90px] resize-y"
                value={form.notes}
                onChange={(e) => patch('notes', e.target.value)}
                placeholder="Muretti a secco, accessi secondari, alberi da preservare…"
              />
            </Section>
          </Card>

          <div className="sticky bottom-20 z-20 flex gap-2 rounded-md bg-surface-lowest/95 p-2 shadow-float backdrop-blur sm:bottom-4">
            <Button
              block
              icon="check"
              onClick={() => void save(false)}
              loading={saving === 'save'}
              disabled={saving === 'quote'}
            >
              Salva particella
            </Button>
            <Button
              block
              variant="secondary"
              icon="euro"
              onClick={() => void save(true)}
              loading={saving === 'quote'}
              disabled={saving === 'save'}
            >
              Salva e preventivo
            </Button>
          </div>
        </div>
      </div>

      {!isNew && id && <ParcelHistory parcelId={id} />}
    </div>
  )
}