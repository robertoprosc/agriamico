import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { backend } from '../../lib/backend'
import {
  qk,
  useCoefficients,
  useParcels,
  useServices,
  useSettings,
  useOperators
} from '../../lib/hooks'
import { computeQuote, nearestOperatorDistanceKm } from '../../lib/pricing'
import type { CoeffFactor, PricingCoefficient, Service, Settings } from '../../lib/types'
import { cropLabels, eur, ha, slopeLabels, stoneLabels } from '../../lib/format'
import {
  Badge,
  Button,
  Card,
  Field,
  PageHeader,
  Section,
  Skeleton,
  StatCard,
  cn,
  useToast
} from '../../components/ui'
import { Icon } from '../../components/Icon'
import { QuoteBreakdown } from '../../components/QuoteBreakdown'

const factorLabels: Record<CoeffFactor, string> = {
  slope: 'Pendenza',
  stone: 'Pietrosità',
  crop: 'Coltura',
  gate: 'Accesso'
}

function valueLabel(factor: CoeffFactor, value: string) {
  if (factor === 'slope') return slopeLabels[value as keyof typeof slopeLabels] ?? value
  if (factor === 'stone') return stoneLabels[value as keyof typeof stoneLabels] ?? value
  if (factor === 'crop') return cropLabels[value as keyof typeof cropLabels] ?? value
  return value === 'ok' ? 'Accesso ok (≥ 2,60 m)' : 'Accesso stretto (< 2,60 m)'
}

export default function AdminPricing() {
  const servicesQuery = useServices()
  const coefficientsQuery = useCoefficients()
  const settingsQuery = useSettings()
  const parcelsQuery = useParcels()
  const operatorsQuery = useOperators()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [services, setServices] = useState<Service[]>([])
  const [coeff, setCoeff] = useState<Record<string, number>>({})
  const [settings, setSettings] = useState<Settings | null>(null)
  const [saving, setSaving] = useState<string | null>(null)
  const [parcelId, setParcelId] = useState('')
  const [serviceId, setServiceId] = useState('')

  useEffect(() => {
    if (servicesQuery.data) setServices(servicesQuery.data.map((service) => ({ ...service })))
  }, [servicesQuery.data])
  useEffect(() => {
    if (coefficientsQuery.data) {
      const map: Record<string, number> = {}
      for (const item of coefficientsQuery.data) map[`${item.factor}:${item.value}`] = item.k
      setCoeff(map)
    }
  }, [coefficientsQuery.data])
  useEffect(() => {
    if (settingsQuery.data) setSettings({ ...settingsQuery.data })
  }, [settingsQuery.data])
  useEffect(() => {
    if (!parcelId && parcelsQuery.data?.length) setParcelId(parcelsQuery.data[0].id)
  }, [parcelsQuery.data, parcelId])
  useEffect(() => {
    if (!serviceId && services.length) setServiceId(services[0].id)
  }, [services, serviceId])

  const coefficientList: PricingCoefficient[] = useMemo(
    () =>
      Object.entries(coeff).map(([key, value]) => {
        const [factor, ...rest] = key.split(':')
        return { factor: factor as CoeffFactor, value: rest.join(':'), k: value }
      }),
    [coeff]
  )

  const simulation = useMemo(() => {
    const parcel = parcelsQuery.data?.find((p) => p.id === parcelId)
    const service = services.find((s) => s.id === serviceId)
    if (!parcel || !service || !settings) return null
    const distance = nearestOperatorDistanceKm(parcel.centroid, operatorsQuery.data ?? [])
    return computeQuote({
      parcel,
      service,
      coefficients: coefficientList,
      settings,
      distanceKm: distance
    })
  }, [parcelId, serviceId, parcelsQuery.data, services, settings, coefficientList, operatorsQuery.data])

  async function saveServices() {
    setSaving('services')
    try {
      for (const service of services) {
        await backend.admin.updateService(service.id, {
          baseRateHa: service.baseRateHa,
          minCharge: service.minCharge
        })
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.services }),
        queryClient.invalidateQueries({ queryKey: qk.settings })
      ])
      toast('Tariffe servizi aggiornate.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Salvataggio non riuscito.', 'error')
    } finally {
      setSaving(null)
    }
  }

  async function saveCoefficients() {
    setSaving('coeff')
    try {
      for (const item of coefficientList) {
        await backend.admin.updateCoefficient(item.factor, item.value, item.k)
      }
      await queryClient.invalidateQueries({ queryKey: qk.coefficients })
      toast('Coefficienti aggiornati.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Salvataggio non riuscito.', 'error')
    } finally {
      setSaving(null)
    }
  }

  async function saveSettings() {
    if (!settings) return
    setSaving('settings')
    try {
      await backend.admin.updateSettings(settings)
      await backend.admin.log('settings_update', 'app_settings', undefined, { keys: Object.keys(settings) }).catch(() => undefined)
      await queryClient.invalidateQueries({ queryKey: qk.settings })
      toast('Parametri piattaforma aggiornati.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Salvataggio non riuscito.', 'error')
    } finally {
      setSaving(null)
    }
  }

  if (servicesQuery.isLoading || coefficientsQuery.isLoading || settingsQuery.isLoading) {
    return <Skeleton className="h-96" />
  }

  const grouped = (['slope', 'stone', 'crop', 'gate'] as CoeffFactor[]).map((factor) => ({
    factor,
    items: coefficientList.filter((item) => item.factor === factor)
  }))
  const avgCoeff =
    coefficientList.length > 0
      ? coefficientList.reduce((sum, item) => sum + item.k, 0) / coefficientList.length
      : 0

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Pricing"
        title="Tariffe e coefficienti"
        subtitle="Le modifiche valgono per i nuovi preventivi. I valori di seed sono placeholder: vanno calibrati con 5–10 contoterzisti reali."
        actions={
          <Badge tone="warning" icon="alert-triangle">
            calibrare prima del lancio
          </Badge>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Servizi attivi" value={String(services.length)} hint="catalogo" icon="wrench" tone="primary" />
        <StatCard label="Coefficienti" value={String(coefficientList.length)} hint="matrice K" icon="layers" tone="info" />
        <StatCard
          label="Fee committente"
          value={`${settings?.feeClientPct ?? 0}%`}
          hint="su importo servizio"
          icon="euro"
          tone="secondary"
        />
        <StatCard label="K medio" value={avgCoeff.toFixed(2)} hint="moltiplicatore" icon="chart" tone="success" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <Card className="p-4">
            <Section
              title="Tariffe per servizio"
              icon="wrench"
              description="€/ha e importo minimo garantito"
              action={
                <Button size="sm" icon="check" loading={saving === 'services'} onClick={() => void saveServices()}>
                  Salva tariffe
                </Button>
              }
            >
              <div className="overflow-x-auto scroll-thin">
                <table className="w-full min-w-[520px] border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-outline-variant text-left text-[10px] uppercase tracking-wide text-muted">
                      <th className="py-1.5 pr-2 font-semibold">Servizio</th>
                      <th className="px-2 py-1.5 font-semibold">Codice</th>
                      <th className="px-2 py-1.5 text-right font-semibold">€/ha</th>
                      <th className="px-2 py-1.5 text-right font-semibold">Minimo</th>
                      <th className="py-1.5 pl-2 text-right font-semibold">Stato</th>
                    </tr>
                  </thead>
                  <tbody>
                    {services.map((service, index) => (
                      <tr key={service.id} className="border-b border-outline-variant/60">
                        <td className="py-1.5 pr-2 font-semibold text-ink">{service.name}</td>
                        <td className="px-2 py-1.5 font-mono text-[10px] text-muted">{service.code}</td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={service.baseRateHa}
                            onChange={(e) =>
                              setServices((current) =>
                                current.map((item, i) =>
                                  i === index ? { ...item, baseRateHa: Number(e.target.value) } : item
                                )
                              )
                            }
                            className="field-input w-24 py-1.5 text-right"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={service.minCharge}
                            onChange={(e) =>
                              setServices((current) =>
                                current.map((item, i) =>
                                  i === index ? { ...item, minCharge: Number(e.target.value) } : item
                                )
                              )
                            }
                            className="field-input w-24 py-1.5 text-right"
                          />
                        </td>
                        <td className="py-1.5 pl-2 text-right">
                          <Badge tone="success">attivo</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-[10px] text-muted">
                La disattivazione di un servizio è in fase 2: oggi il catalogo attivo è sempre disponibile.
              </p>
            </Section>
          </Card>

          <Card className="p-4">
            <Section
              title="Coefficienti moltiplicativi K"
              icon="layers"
              description="Il prezzo è (tariffa × ha) × K pendenza × K pietrosità × K coltura × K accesso"
              action={
                <Button size="sm" icon="check" loading={saving === 'coeff'} onClick={() => void saveCoefficients()}>
                  Salva K
                </Button>
              }
            >
              <div className="grid gap-3 sm:grid-cols-2">
                {grouped.map((group) => (
                  <div key={group.factor} className="rounded-sm border border-hairline">
                    <div className="border-b border-outline-variant bg-surface-low px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-muted">
                      {factorLabels[group.factor]}
                    </div>
                    <div className="divide-y divide-outline-variant/60">
                      {group.items.map((item) => {
                        const key = `${item.factor}:${item.value}`
                        return (
                          <div key={key} className="flex items-center justify-between gap-2 px-3 py-1.5">
                            <span className="min-w-0 truncate text-[11px] text-ink">{valueLabel(item.factor, item.value)}</span>
                            <div className="flex items-center gap-1">
                              <span className="font-mono text-[10px] text-muted">×</span>
                              <input
                                type="number"
                                min={0.5}
                                max={2}
                                step={0.01}
                                value={coeff[key] ?? item.k}
                                onChange={(e) => setCoeff((current) => ({ ...current, [key]: Number(e.target.value) }))}
                                className="field-input w-20 py-1 text-right font-mono text-[11px]"
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </Section>
          </Card>

          <Card className="p-4">
            <Section
              title="Parametri piattaforma"
              icon="settings"
              description="Fee, trasferta e validità del preventivo"
              action={
                <Button size="sm" icon="check" loading={saving === 'settings'} onClick={() => void saveSettings()}>
                  Salva parametri
                </Button>
              }
            >
              {settings && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Fee committente (%)" hint="Applicata sopra l’importo servizio.">
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={settings.feeClientPct}
                      onChange={(e) => setSettings({ ...settings, feeClientPct: Number(e.target.value) })}
                      className="field-input"
                    />
                  </Field>
                  <Field label="Fee contoterzista (%)" hint="Trattenuta dal netto dell’operatore.">
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={settings.feeOperatorPct}
                      onChange={(e) => setSettings({ ...settings, feeOperatorPct: Number(e.target.value) })}
                      className="field-input"
                    />
                  </Field>
                  <Field label="Trasferta (€/km)" hint="Oltre i chilometri gratuiti.">
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      value={settings.transferEurPerKm}
                      onChange={(e) => setSettings({ ...settings, transferEurPerKm: Number(e.target.value) })}
                      className="field-input"
                    />
                  </Field>
                  <Field label="Km gratuiti">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={settings.transferFreeKm}
                      onChange={(e) => setSettings({ ...settings, transferFreeKm: Number(e.target.value) })}
                      className="field-input"
                    />
                  </Field>
                  <Field label="Validità preventivo (giorni)">
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={settings.quoteValidityDays}
                      onChange={(e) => setSettings({ ...settings, quoteValidityDays: Number(e.target.value) })}
                      className="field-input"
                    />
                  </Field>
                  <Field label="Sconto 2° campo (%)" hint="Sul secondo lavoro raggruppato, se il trasferimento è condiviso.">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      value={settings.clusterDiscountSecondPct}
                      onChange={(e) => setSettings({ ...settings, clusterDiscountSecondPct: Number(e.target.value) })}
                      className="field-input"
                    />
                  </Field>
                  <Field label="Sconto dal 3° campo (%)">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      value={settings.clusterDiscountThirdPct}
                      onChange={(e) => setSettings({ ...settings, clusterDiscountThirdPct: Number(e.target.value) })}
                      className="field-input"
                    />
                  </Field>
                  <Field label="Tetto sconto (€)" hint="Massimo sconto per lavoro, oltre al risparmio di trasferta.">
                    <input
                      type="number"
                      min={0}
                      step={5}
                      value={settings.clusterDiscountCapEur}
                      onChange={(e) => setSettings({ ...settings, clusterDiscountCapEur: Number(e.target.value) })}
                      className="field-input"
                    />
                  </Field>
                  <Field label="Lavori al giorno per operatore" hint="Oltre questa soglia l'accettazione viene bloccata e si apre la lista d'attesa.">
                    <input
                      type="number"
                      min={1}
                      max={6}
                      step={1}
                      value={settings.operatorDailyCapacity}
                      onChange={(e) => setSettings({ ...settings, operatorDailyCapacity: Number(e.target.value) })}
                      className="field-input"
                    />
                  </Field>
                  <div className="flex items-end">
                    <div className="w-full rounded-sm bg-surface-low px-3 py-2 text-[10px] text-muted">
                      Esempio: fee committente {eur((settings.feeClientPct / 100) * 300)} su un servizio da {eur(300)}.
                    </div>
                  </div>
                </div>
              )}
            </Section>
          </Card>
        </div>

        <aside className="space-y-4 lg:col-span-4">
          <Card className="p-4 lg:sticky lg:top-20">
            <Section title="Simulatore preventivo" icon="sparkles" description="Prova prima di salvare">
              <div className="space-y-2">
                <Field label="Particella">
                  <select className="field-input" value={parcelId} onChange={(e) => setParcelId(e.target.value)}>
                    <option value="">Seleziona particella</option>
                    {(parcelsQuery.data ?? []).map((parcel) => (
                      <option key={parcel.id} value={parcel.id}>
                        {parcel.name} · {parcel.comune}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Servizio">
                  <select className="field-input" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
                    <option value="">Seleziona servizio</option>
                    {services.map((service) => (
                      <option key={service.id} value={service.id}>
                        {service.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              {simulation ? (
                <div className="mt-3 space-y-2">
                  <div className="rounded-md bg-primary p-3 text-on-primary">
                    <p className="text-[9px] font-semibold uppercase tracking-wide text-on-primary-container">
                      Il committente pagherebbe
                    </p>
                    <p className="font-display text-[28px] font-semibold leading-none tabular-nums">
                      {eur(simulation.total + simulation.clientFee)}
                    </p>
                    <p className="mt-1 text-[10px] text-on-primary/75">
                      servizio {eur(simulation.total)} + fee {eur(simulation.clientFee)}
                    </p>
                  </div>
                  <QuoteBreakdown
                    breakdown={simulation.breakdown}
                    total={simulation.total}
                    clientFee={simulation.clientFee}
                    operatorFee={simulation.operatorFee}
                  />
                  <div className="flex items-center justify-between text-[10px] text-muted">
                    <span>Distanza operatore più vicino</span>
                    <span className="font-mono">{simulation.breakdown.distanceKm} km</span>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex items-center gap-2 rounded-sm bg-surface-low px-3 py-4 text-[11px] text-muted">
                  <Icon name="info" size={15} />
                  Seleziona particella e servizio per simulare.
                </div>
              )}
            </Section>
          </Card>

          <div className="rounded-md border border-warning/30 bg-warning/10 p-4 text-[11px] leading-relaxed text-muted">
            <p className="flex items-center gap-1.5 font-bold text-warning">
              <Icon name="alert-triangle" size={14} /> Dati di esempio
            </p>
            <p className="mt-1">
              I coefficienti sono una baseline tecnica, non un listino validato. Prima di aprire a utenti reali vanno
              confrontati con i costi effettivi dei contoterzisti (ore, gasolio, ammortamento mezzo).
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}