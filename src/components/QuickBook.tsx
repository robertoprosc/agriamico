import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { Parcel, Service, ServiceCategory } from '../lib/types'
import { cropLabels, ha } from '../lib/format'
import { listenOnce, parseVoiceIntent, voiceSupported } from '../lib/voice'
import { Button, Card, cn } from './ui'
import { Icon, type IconName } from './Icon'

const categoryLook: Record<ServiceCategory, { icon: IconName; label: string }> = {
  potatura: { icon: 'scissors', label: 'Potatura' },
  trinciatura: { icon: 'leaf', label: 'Trinciatura' },
  raccolta: { icon: 'wheat', label: 'Raccolta' },
  trattamenti: { icon: 'drone', label: 'Trattamento' },
  lavorazione: { icon: 'tractor', label: 'Aratura' }
}

type When = 'week' | 'next' | 'pick'

/**
 * «Cosa ti serve?» → quale campo → quando. Tre tocchi e si arriva al prezzo.
 * Si può anche dire a voce: «devo trinciare l'uliveto la settimana prossima».
 */
export function QuickBook({ services, parcels }: { services: Service[]; parcels: Parcel[] }) {
  const navigate = useNavigate()
  const [service, setService] = useState<Service | null>(null)
  const [parcel, setParcel] = useState<Parcel | null>(null)
  const [listening, setListening] = useState(false)
  const [heard, setHeard] = useState<string | null>(null)
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const canListen = useMemo(() => voiceSupported(), [])

  const offered = useMemo(() => {
    const seen = new Set<ServiceCategory>()
    return services.filter((s) => s.active && !seen.has(s.category) && seen.add(s.category))
  }, [services])

  const go = (s: Service, p: Parcel, when: When) => {
    const query = new URLSearchParams({ service: s.id })
    if (when !== 'pick') query.set('when', when)
    navigate(`/c/quote/${p.id}?${query.toString()}`)
  }

  const chooseService = (s: Service) => {
    setService(s)
    if (parcels.length === 1) setParcel(parcels[0])
  }

  async function listen() {
    setVoiceError(null)
    setHeard(null)
    setListening(true)
    try {
      const text = await listenOnce().promise
      const intent = parseVoiceIntent(text, services, parcels)
      setHeard(text)
      if (intent.service) setService(intent.service)
      if (intent.parcel) setParcel(intent.parcel)
      if (intent.service && intent.parcel && intent.when) go(intent.service, intent.parcel, intent.when)
      if (!intent.service) setVoiceError('Non ho capito che lavoro serve: tocca uno dei pulsanti.')
    } catch (error) {
      setVoiceError(error instanceof Error ? error.message : 'Non ho capito: riprova.')
    } finally {
      setListening(false)
    }
  }

  const reset = () => {
    setService(null)
    setParcel(null)
    setHeard(null)
    setVoiceError(null)
  }

  if (parcels.length === 0) {
    return (
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="text-[15px] font-bold text-ink">Prima aggiungi un campo</p>
          <p className="text-[13px] text-muted">Basta toccarlo sulla mappa del catasto: foglio e particella li compiliamo noi.</p>
        </div>
        <Link to="/c/parcels/new">
          <Button icon="plus">Aggiungi campo</Button>
        </Link>
      </Card>
    )
  }

  const step = !service ? 1 : !parcel ? 2 : 3

  return (
    <Card className="p-4 sm:p-5" aria-label="Prenota in tre tocchi">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-secondary">Passo {step} di 3</p>
          <h2 className="font-display text-[22px] font-semibold leading-tight text-ink">
            {step === 1 ? 'Cosa ti serve?' : step === 2 ? 'Su quale campo?' : 'Quando?'}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {step > 1 && (
            <Button size="sm" variant="ghost" icon="arrow-left" onClick={step === 2 ? reset : () => setParcel(null)}>
              Indietro
            </Button>
          )}
          {canListen && step === 1 && (
            <Button size="sm" variant="outline" icon="mic" loading={listening} onClick={() => void listen()}>
              {listening ? 'Ti ascolto…' : 'Dillo a voce'}
            </Button>
          )}
        </div>
      </div>

      {heard && (
        <p className="mt-2 rounded-sm bg-surface-low px-3 py-2 text-[12px] text-muted">
          Ho sentito: <span className="text-ink">«{heard}»</span>
        </p>
      )}
      {voiceError && (
        <p role="alert" className="mt-2 rounded-sm bg-warning/10 px-3 py-2 text-[12px] text-ink">
          {voiceError}
        </p>
      )}

      {step === 1 && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {offered.map((s) => {
            const look = categoryLook[s.category]
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => chooseService(s)}
                className="flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-md border border-hairline bg-surface-lowest px-2 py-3 text-center transition-colors hover:border-primary hover:bg-surface-low"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-on-primary">
                  <Icon name={look.icon} size={20} />
                </span>
                <span className="text-[14px] font-bold leading-tight text-ink">{look.label}</span>
              </button>
            )
          })}
        </div>
      )}

      {step === 2 && service && (
        <div className="mt-3 space-y-2">
          <p className="text-[12px] text-muted">{service.name}</p>
          {parcels.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setParcel(p)}
              className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-md border border-hairline bg-surface-lowest px-4 py-3 text-left transition-colors hover:border-primary hover:bg-surface-low"
            >
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-bold text-ink">{p.name}</span>
                <span className="block truncate text-[12px] text-muted">
                  {p.comune} · {cropLabels[p.crop]} · {ha(p.areaHa)}
                </span>
              </span>
              <Icon name="chevron-right" size={18} className="shrink-0 text-primary" />
            </button>
          ))}
        </div>
      )}

      {step === 3 && service && parcel && (
        <div className="mt-3 space-y-2">
          <p className="text-[12px] text-muted">
            {service.name} · {parcel.name}
          </p>
          {(
            [
              ['week', 'Prima possibile', 'Nei prossimi giorni'],
              ['next', 'Settimana prossima', 'Da lunedì a venerdì'],
              ['pick', 'Scelgo io le date', 'Apri il calendario']
            ] as [When, string, string][]
          ).map(([value, label, hint], index) => (
            <button
              key={value}
              type="button"
              onClick={() => go(service, parcel, value)}
              className={cn(
                'flex min-h-[60px] w-full items-center justify-between gap-3 rounded-md px-4 py-3 text-left transition-colors',
                index === 0
                  ? 'bg-primary text-on-primary hover:bg-primary-container'
                  : 'border border-hairline bg-surface-lowest text-ink hover:border-primary hover:bg-surface-low'
              )}
            >
              <span>
                <span className="block text-[15px] font-bold">{label}</span>
                <span className={cn('block text-[12px]', index === 0 ? 'text-on-primary/80' : 'text-muted')}>{hint}</span>
              </span>
              <Icon name="arrow-right" size={18} className="shrink-0" />
            </button>
          ))}
          <p className="text-center text-[11px] text-muted">Al passo dopo vedi subito il prezzo: niente si prenota senza la tua conferma.</p>
        </div>
      )}
    </Card>
  )
}
