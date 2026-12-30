import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { backend } from '../lib/backend'
import { dateIt, eur, ha } from '../lib/format'
import { Button, Card, Spinner, cn } from '../components/ui'
import { Icon } from '../components/Icon'

/** Pagina aperta dal link WhatsApp del contoterzista: si conferma senza account. */
export default function ProposalPage() {
  const { token = '' } = useParams()
  const queryClient = useQueryClient()
  const proposal = useQuery({ queryKey: ['proposal', token], queryFn: () => backend.proposal(token), retry: false })
  const [mode, setMode] = useState<'idle' | 'other_date'>('idle')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function respond(response: 'accepted' | 'declined' | 'other_date') {
    setBusy(response)
    setError(null)
    try {
      await backend.respondProposal(token, response, response === 'other_date' ? note : undefined)
      await queryClient.invalidateQueries({ queryKey: ['proposal', token] })
      setMode('idle')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Risposta non inviata: riprova.')
    } finally {
      setBusy(null)
    }
  }

  const data = proposal.data
  const answered = data?.clientResponse
  const closed = data && !['proposed', 'confirmed'].includes(data.status)

  return (
    <div className="min-h-screen bg-surface px-4 py-8">
      <div className="mx-auto flex max-w-md flex-col gap-4">
        <div className="flex items-center gap-2 text-primary">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-on-primary">
            <Icon name="leaf" size={18} />
          </span>
          <span className="font-display text-[20px] font-semibold">Solco</span>
        </div>

        {proposal.isLoading && <Spinner label="Apro la proposta" />}

        {!proposal.isLoading && !data && (
          <Card className="p-5 text-center">
            <Icon name="alert-circle" size={28} className="mx-auto text-warning" />
            <p className="mt-2 text-[17px] font-bold text-ink">Link non valido</p>
            <p className="mt-1 text-[14px] text-muted">
              La proposta è stata cancellata o il link è incompleto. Chiedi al contoterzista di rimandarlo.
            </p>
          </Card>
        )}

        {data && (
          <>
            <Card className="overflow-hidden">
              <div className="bg-brand px-5 py-4 text-on-brand">
                <p className="text-[12px] uppercase tracking-[0.12em] text-on-brand/70">
                  {data.clientName ? `Per ${data.clientName}, da` : 'Proposta di'}
                </p>
                <p className="font-display text-[22px] font-semibold leading-tight">{data.operatorName}</p>
              </div>
              <dl className="divide-y divide-hairline text-[16px]">
                <Row icon="wheat" label="Lavoro" value={data.serviceName} />
                <Row icon="calendar" label="Giorno" value={dateIt(data.date)} strong />
                {data.place && <Row icon="pin" label="Dove" value={data.place} />}
                {data.areaHa != null && <Row icon="map" label="Superficie" value={ha(data.areaHa)} />}
                {data.price != null && <Row icon="euro" label="Prezzo" value={eur(data.price)} strong />}
              </dl>
            </Card>

            {answered && (
              <div
                role="status"
                className={cn(
                  'flex items-start gap-2 rounded-md px-4 py-3 text-[15px]',
                  answered === 'accepted'
                    ? 'bg-success/15 text-ink'
                    : answered === 'declined'
                      ? 'bg-surface-high text-ink'
                      : 'bg-warning/15 text-ink'
                )}
              >
                <Icon
                  name={answered === 'accepted' ? 'check-circle' : answered === 'declined' ? 'close' : 'clock'}
                  size={20}
                  className="mt-0.5 shrink-0"
                />
                <span>
                  {answered === 'accepted' && (
                    <>
                      <strong>Confermato.</strong> {data.operatorName} ha ricevuto la tua conferma.
                    </>
                  )}
                  {answered === 'declined' && <strong>Hai detto che non ti serve. Grazie per averlo fatto sapere.</strong>}
                  {answered === 'other_date' && (
                    <>
                      <strong>Hai chiesto un altro giorno</strong>
                      {data.clientNote ? `: «${data.clientNote}»` : ''}. Ti richiama {data.operatorName}.
                    </>
                  )}
                </span>
              </div>
            )}

            {closed && !answered && (
              <p className="rounded-md bg-surface-high px-4 py-3 text-[15px] text-ink">
                {data.status === 'cancelled' ? 'Questo lavoro è stato annullato.' : 'Questo lavoro risulta già fatto.'}
              </p>
            )}

            {!closed && mode === 'idle' && (
              <div className="flex flex-col gap-2">
                {answered !== 'accepted' && (
                  <Button size="lg" variant="success" icon="check" className="min-h-[60px] text-[18px]" loading={busy === 'accepted'} onClick={() => void respond('accepted')}>
                    Confermo
                  </Button>
                )}
                <Button size="lg" variant="outline" icon="calendar" className="min-h-[56px] text-[16px]" onClick={() => setMode('other_date')}>
                  Mi serve un altro giorno
                </Button>
                {answered !== 'declined' && (
                  <Button size="lg" variant="ghost" className="min-h-[52px] text-[15px]" loading={busy === 'declined'} onClick={() => void respond('declined')}>
                    Non mi serve più
                  </Button>
                )}
              </div>
            )}

            {mode === 'other_date' && (
              <Card className="space-y-3 p-4">
                <label className="block text-[15px] font-semibold text-ink" htmlFor="other-date">
                  Quale giorno ti va meglio?
                </label>
                <textarea
                  id="other-date"
                  className="field-input min-h-[90px] text-[16px]"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Es. sabato mattina, oppure dopo il 10"
                />
                <div className="flex gap-2">
                  <Button variant="outline" className="flex-1" onClick={() => setMode('idle')}>
                    Indietro
                  </Button>
                  <Button className="flex-1" icon="check" loading={busy === 'other_date'} disabled={!note.trim()} onClick={() => void respond('other_date')}>
                    Invia
                  </Button>
                </div>
              </Card>
            )}

            {error && (
              <p role="alert" className="rounded-md bg-error-container px-4 py-3 text-[14px] text-on-error-container">
                {error}
              </p>
            )}

            {data.operatorPhone && (
              <a href={`tel:${data.operatorPhone}`} className="block">
                <Button variant="ghost" block icon="phone" className="min-h-[52px] text-[15px]">
                  Chiama {data.operatorName}
                </Button>
              </a>
            )}

            <p className="text-center text-[12px] text-muted">
              Nessun pagamento online: il prezzo lo saldi direttamente con il contoterzista. Servizio in fase di test.
            </p>
          </>
        )}
      </div>
    </div>
  )
}

function Row({ icon, label, value, strong }: { icon: 'wheat' | 'calendar' | 'pin' | 'map' | 'euro'; label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center gap-3 px-5 py-3">
      <Icon name={icon} size={18} className="shrink-0 text-primary" />
      <dt className="w-24 shrink-0 text-[13px] text-muted">{label}</dt>
      <dd className={cn('min-w-0 flex-1 text-ink', strong && 'font-bold')}>{value}</dd>
    </div>
  )
}
