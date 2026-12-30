import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { backend, isDemo } from '../../lib/backend'
import { useOperatorJobs, useServices } from '../../lib/hooks'
import { addDaysISO, dateIt, eur, ha, todayISO } from '../../lib/format'
import { appUrl, openWhatsApp } from '../../lib/whatsapp'
import type { DirectJob, DirectJobInput, DirectJobStatus, OwnClient } from '../../lib/types'
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, Skeleton, StatCard, cn, useToast } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { useConfirm } from '../../components/confirm'

const DIRECT_KEY = ['direct-jobs']
const CLIENTS_KEY = ['own-clients']

type Tab = 'agenda' | 'incassi' | 'clienti'

const statusInfo: Record<DirectJobStatus, { label: string; tone: 'neutral' | 'warning' | 'success' | 'info' | 'primary' | 'error' }> = {
  proposed: { label: 'Attende conferma', tone: 'warning' },
  confirmed: { label: 'Confermato', tone: 'info' },
  done: { label: 'Fatto · da incassare', tone: 'primary' },
  paid: { label: 'Incassato', tone: 'success' },
  cancelled: { label: 'Annullato', tone: 'neutral' }
}

function dayLabel(iso: string) {
  const today = todayISO()
  if (iso === today) return 'Oggi'
  if (iso === addDaysISO(1)) return 'Domani'
  if (iso === addDaysISO(-1)) return 'Ieri'
  const date = new Date(`${iso}T12:00:00`)
  const label = date.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

function nextSaturday() {
  const d = new Date()
  const diff = (6 - d.getDay() + 7) % 7 || 7
  return addDaysISO(diff)
}

function proposalText(job: DirectJob, client: OwnClient | undefined) {
  const first = client?.name.split(' ')[0]
  const parts = [
    `${first ? `Ciao ${first}` : 'Buongiorno'}, ti propongo: ${job.serviceName}`,
    job.place ? `a ${job.place}` : null,
    job.areaHa ? `(${ha(job.areaHa)})` : null,
    `il ${dateIt(job.date)}`,
    job.price != null ? `· prezzo ${eur(job.price)}` : null
  ].filter(Boolean)
  return `${parts.join(' ')}.\nConfermi con un tocco qui: ${appUrl(`/p/${job.token}`)}`
}

interface AgendaRow {
  key: string
  date: string
  kind: 'direct' | 'solco'
  direct?: DirectJob
  solco?: { id: string; title: string; subtitle: string; status: string; amount: number }
}

export default function OperatorAgenda() {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const confirm = useConfirm()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'agenda'
  const setTab = (next: Tab) => setParams(next === 'agenda' ? {} : { tab: next }, { replace: true })

  const jobs = useQuery({ queryKey: DIRECT_KEY, queryFn: () => backend.direct.jobs() })
  const clients = useQuery({ queryKey: CLIENTS_KEY, queryFn: () => backend.direct.clients() })
  const solco = useOperatorJobs()

  const [editingJob, setEditingJob] = useState<DirectJob | 'new' | null>(null)
  const [presetClient, setPresetClient] = useState<string | null>(null)
  const [editingClient, setEditingClient] = useState<OwnClient | 'new' | null>(null)
  const [justSaved, setJustSaved] = useState<DirectJob | null>(null)
  const [showPast, setShowPast] = useState(false)

  const clientById = useMemo(() => new Map((clients.data ?? []).map((c) => [c.id, c])), [clients.data])
  const today = todayISO()

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: DIRECT_KEY }),
      queryClient.invalidateQueries({ queryKey: CLIENTS_KEY })
    ])

  const rows = useMemo<AgendaRow[]>(() => {
    const direct: AgendaRow[] = (jobs.data ?? [])
      .filter((job) => job.status !== 'cancelled' && job.status !== 'paid')
      .filter((job) => showPast || job.date >= today || job.status === 'confirmed' || job.status === 'proposed')
      .map((job) => ({ key: `d-${job.id}`, date: job.date, kind: 'direct', direct: job }))
    const platform: AgendaRow[] = (solco.data ?? [])
      .filter((b) => ['assigned', 'in_progress'].includes(b.status))
      .map((b) => ({
        key: `s-${b.id}`,
        date: b.windowStart < today && b.windowEnd >= today ? today : b.windowStart,
        kind: 'solco',
        solco: {
          id: b.id,
          title: `${b.service?.name ?? 'Intervento'} · ${b.parcel?.name ?? ''}`,
          subtitle: `${b.parcel?.comune ?? ''} · ${ha(b.parcel?.areaHa)} · ${b.client?.companyName ?? b.client?.fullName ?? ''}`,
          status: b.status === 'in_progress' ? 'In corso' : 'Da fare',
          amount: b.total - b.operatorFee
        }
      }))
    return [...direct, ...platform].sort((a, b) => a.date.localeCompare(b.date))
  }, [jobs.data, solco.data, showPast, today])

  const groups = useMemo(() => {
    const map = new Map<string, AgendaRow[]>()
    for (const row of rows) map.set(row.date, [...(map.get(row.date) ?? []), row])
    return [...map.entries()]
  }, [rows])

  const all = jobs.data ?? []
  const weekEnd = addDaysISO(7)
  const thisWeek = rows.filter((r) => r.date >= today && r.date <= weekEnd).length
  const toCollect = all.filter((j) => j.status === 'done')
  const toCollectSum = toCollect.reduce((sum, j) => sum + (j.price ?? 0), 0)
  const monthStart = today.slice(0, 7)
  const paidMonth = all.filter((j) => j.status === 'paid' && (j.paidAt ?? '').slice(0, 7) === monthStart)
  const waiting = all.filter((j) => j.status === 'proposed')

  async function setStatus(job: DirectJob, status: DirectJobStatus, message: string) {
    try {
      await backend.direct.setStatus(job.id, status)
      await refresh()
      toast(message, 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Modifica non riuscita.', 'error')
    }
  }

  async function removeJob(job: DirectJob) {
    const ok = await confirm({
      title: 'Eliminare il lavoro?',
      body: `${job.serviceName} del ${dateIt(job.date)} sparisce dall’agenda. Il link inviato al cliente smette di funzionare.`,
      confirmLabel: 'Elimina',
      tone: 'danger'
    })
    if (!ok) return
    try {
      await backend.direct.removeJob(job.id)
      await refresh()
      toast('Lavoro eliminato.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Eliminazione non riuscita.', 'error')
    }
  }

  const sendProposal = (job: DirectJob) => openWhatsApp(proposalText(job, clientById.get(job.clientId ?? '')), clientById.get(job.clientId ?? '')?.phone)

  const remind = (job: DirectJob) => {
    const client = clientById.get(job.clientId ?? '')
    const first = client?.name.split(' ')[0]
    openWhatsApp(
      `${first ? `Ciao ${first}` : 'Buongiorno'}, ti ricordo ${job.serviceName} del ${dateIt(job.date)}${
        job.price != null ? ` (${eur(job.price)})` : ''
      }. Quando puoi saldiamo. Grazie!`,
      client?.phone
    )
  }

  const loading = jobs.isLoading || clients.isLoading

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Il tuo gestionale"
        title="La mia agenda"
        subtitle="Tutti i tuoi lavori in un posto solo: quelli di Solco e quelli presi al telefono o su WhatsApp."
        actions={
          <Button
            size="lg"
            icon="plus"
            onClick={() => {
              setPresetClient(null)
              setEditingJob('new')
            }}
          >
            Nuovo lavoro
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Prossimi 7 giorni" value={String(thisWeek)} hint="lavori in agenda" icon="calendar" tone="primary" />
        <StatCard label="Attendono conferma" value={String(waiting.length)} hint={waiting.length === 1 ? 'proposta inviata' : 'proposte inviate'} icon="clock" tone="warning" />
        <StatCard label="Da incassare" value={eur(toCollectSum)} hint={toCollect.length === 1 ? '1 lavoro fatto' : `${toCollect.length} lavori fatti`} icon="euro" tone="secondary" />
        <StatCard
          label="Incassato nel mese"
          value={eur(paidMonth.reduce((sum, j) => sum + (j.price ?? 0), 0))}
          hint="segnato da te"
          icon="check-circle"
          tone="success"
        />
      </div>

      <div role="tablist" aria-label="Sezioni agenda" className="flex gap-1 rounded-full bg-surface-low p-1">
        {(
          [
            ['agenda', 'Agenda', 'calendar'],
            ['incassi', `Da incassare${toCollect.length ? ` (${toCollect.length})` : ''}`, 'euro'],
            ['clienti', `Clienti${clients.data?.length ? ` (${clients.data.length})` : ''}`, 'users']
          ] as const
        ).map(([value, label, icon]) => (
          <button
            key={value}
            role="tab"
            type="button"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={cn(
              'flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors',
              tab === value ? 'bg-surface-lowest text-primary shadow-soft' : 'text-muted hover:text-ink'
            )}
          >
            <Icon name={icon} size={15} />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {isDemo && tab === 'agenda' && (
        <p className="flex items-start gap-2 rounded-md bg-surface-low px-3 py-2 text-[11px] text-muted">
          <Icon name="info" size={14} className="mt-0.5 shrink-0" />
          Modalità demo: il link della proposta funziona solo su questo browser. Con Supabase lo apre chiunque lo riceva.
        </p>
      )}

      {loading && <Skeleton className="h-48" />}

      {!loading && tab === 'agenda' && (
        <div className="space-y-4">
          {groups.length === 0 ? (
            <EmptyState
              icon="calendar"
              title="Agenda libera"
              description="Aggiungi i lavori che prendi al telefono: ti ricordiamo date, clienti e incassi."
              action={
                <Button icon="plus" onClick={() => setEditingJob('new')}>
                  Aggiungi il primo lavoro
                </Button>
              }
            />
          ) : (
            groups.map(([date, items]) => (
              <section key={date} aria-label={dayLabel(date)}>
                <h2
                  className={cn(
                    'mb-2 text-[12px] font-bold uppercase tracking-[0.1em]',
                    date === today ? 'text-secondary' : date < today ? 'text-error' : 'text-muted'
                  )}
                >
                  {dayLabel(date)}
                  {date < today && ' · in ritardo'}
                </h2>
                <div className="space-y-2">
                  {items.map((row) =>
                    row.kind === 'solco' && row.solco ? (
                      <Link key={row.key} to={`/o/jobs/${row.solco.id}`} className="block">
                        <Card className="flex items-center gap-3 border-l-4 border-primary px-3 py-3 transition-shadow hover:shadow-lift">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary">
                            <Icon name="tractor" size={18} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[14px] font-bold text-ink">{row.solco.title}</p>
                            <p className="truncate text-[12px] text-muted">{row.solco.subtitle}</p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <Badge tone="primary">Solco · {row.solco.status}</Badge>
                            <span className="font-mono text-[12px] font-semibold text-success">{eur(row.solco.amount)}</span>
                          </div>
                        </Card>
                      </Link>
                    ) : row.direct ? (
                      <DirectJobCard
                        key={row.key}
                        job={row.direct}
                        client={clientById.get(row.direct.clientId ?? '')}
                        onEdit={() => setEditingJob(row.direct!)}
                        onSend={() => sendProposal(row.direct!)}
                        onDone={() => void setStatus(row.direct!, 'done', 'Segnato come fatto: lo trovi in «Da incassare».')}
                        onPaid={() => void setStatus(row.direct!, 'paid', 'Segnato come incassato.')}
                        onConfirm={() => void setStatus(row.direct!, 'confirmed', 'Segnato come confermato.')}
                        onRemove={() => void removeJob(row.direct!)}
                      />
                    ) : null
                  )}
                </div>
              </section>
            ))
          )}
          <button type="button" className="link-quiet text-[12px]" onClick={() => setShowPast((v) => !v)}>
            {showPast ? 'Nascondi i lavori passati' : 'Mostra anche i lavori passati non chiusi'}
          </button>
        </div>
      )}

      {!loading && tab === 'incassi' && (
        <div className="space-y-2">
          {toCollect.length === 0 ? (
            <EmptyState icon="check-circle" title="Niente da incassare" description="Quando segni un lavoro come fatto, compare qui finché non lo incassi." />
          ) : (
            toCollect
              .slice()
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((job) => {
                const client = clientById.get(job.clientId ?? '')
                const days = Math.floor((Date.now() - new Date(`${job.date}T12:00:00`).getTime()) / 86_400_000)
                return (
                  <Card key={job.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-bold text-ink">{client?.name ?? 'Cliente senza nome'}</p>
                      <p className="truncate text-[12px] text-muted">
                        {job.serviceName} · {dateIt(job.date)}
                        {days > 0 && <span className={cn(days > 30 && 'font-semibold text-error')}> · da {days} giorni</span>}
                      </p>
                    </div>
                    <span className="font-mono text-[15px] font-semibold text-ink">{job.price != null ? eur(job.price) : '—'}</span>
                    <div className="flex w-full gap-2 sm:w-auto">
                      <Button size="sm" variant="outline" icon="message" className="flex-1 sm:flex-none" onClick={() => remind(job)}>
                        Ricorda
                      </Button>
                      <Button
                        size="sm"
                        variant="success"
                        icon="check"
                        className="flex-1 sm:flex-none"
                        onClick={() => void setStatus(job, 'paid', 'Segnato come incassato.')}
                      >
                        Incassato
                      </Button>
                    </div>
                  </Card>
                )
              })
          )}
          <p className="text-center text-[11px] text-muted">
            Fase di test: nessun pagamento passa da Solco, l’incasso lo segni tu.
          </p>
        </div>
      )}

      {!loading && tab === 'clienti' && (
        <div className="space-y-2">
          <Button variant="outline" icon="plus" onClick={() => setEditingClient('new')}>
            Nuovo cliente
          </Button>
          {(clients.data ?? []).length === 0 ? (
            <EmptyState icon="users" title="Nessun cliente ancora" description="Aggiungi chi ti chiama di solito: lo ritrovi al prossimo lavoro con un tocco." />
          ) : (
            (clients.data ?? []).map((client) => {
              const theirJobs = all.filter((j) => j.clientId === client.id)
              const total = theirJobs.filter((j) => j.status === 'done' || j.status === 'paid').reduce((s, j) => s + (j.price ?? 0), 0)
              const open = theirJobs.filter((j) => j.status === 'done').reduce((s, j) => s + (j.price ?? 0), 0)
              return (
                <Card key={client.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-variant text-[13px] font-bold text-primary">
                    {client.name
                      .split(' ')
                      .map((w) => w[0])
                      .slice(0, 2)
                      .join('')
                      .toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-bold text-ink">{client.name}</p>
                    <p className="truncate text-[12px] text-muted">
                      {[client.comune, `${theirJobs.length} ${theirJobs.length === 1 ? 'lavoro' : 'lavori'}`, total ? eur(total) : null]
                        .filter(Boolean)
                        .join(' · ')}
                      {open > 0 && <span className="font-semibold text-secondary"> · {eur(open)} da incassare</span>}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    {client.phone && (
                      <a href={`tel:${client.phone}`} aria-label={`Chiama ${client.name}`}>
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-low text-primary">
                          <Icon name="phone" size={16} />
                        </span>
                      </a>
                    )}
                    <button
                      type="button"
                      aria-label={`Modifica ${client.name}`}
                      onClick={() => setEditingClient(client)}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-low text-primary"
                    >
                      <Icon name="edit" size={16} />
                    </button>
                    <Button
                      size="sm"
                      icon="plus"
                      onClick={() => {
                        setPresetClient(client.id)
                        setEditingJob('new')
                      }}
                    >
                      Lavoro
                    </Button>
                  </div>
                </Card>
              )
            })
          )}
        </div>
      )}

      <JobModal
        open={editingJob !== null}
        job={editingJob === 'new' ? null : editingJob}
        presetClient={presetClient}
        clients={clients.data ?? []}
        onClose={() => setEditingJob(null)}
        onSaved={async (job, isNew) => {
          await refresh()
          setEditingJob(null)
          if (isNew) setJustSaved(job)
          else toast(job.status === 'proposed' ? 'Lavoro aggiornato: rimanda la proposta al cliente.' : 'Lavoro aggiornato.', 'success')
        }}
      />

      <ClientModal
        open={editingClient !== null}
        client={editingClient === 'new' ? null : editingClient}
        onClose={() => setEditingClient(null)}
        onSaved={async () => {
          await refresh()
          setEditingClient(null)
          toast('Cliente salvato.', 'success')
        }}
        onRemoved={async () => {
          await refresh()
          setEditingClient(null)
          toast('Cliente eliminato. I suoi lavori restano in agenda.', 'success')
        }}
      />

      <Modal
        open={justSaved !== null}
        onClose={() => setJustSaved(null)}
        title="Lavoro in agenda"
        description="Vuoi mandare la proposta al cliente? Riceve un link: vede giorno e prezzo e conferma con un tocco, senza scaricare niente."
        footer={
          <>
            <Button variant="outline" onClick={() => setJustSaved(null)}>
              Non ora
            </Button>
            <Button
              icon="message"
              variant="success"
              onClick={() => {
                if (justSaved) sendProposal(justSaved)
                setJustSaved(null)
              }}
            >
              Manda su WhatsApp
            </Button>
          </>
        }
      >
        {justSaved && (
          <p className="whitespace-pre-line rounded-md bg-surface-low px-3 py-2 text-[12px] text-ink">
            {proposalText(justSaved, clientById.get(justSaved.clientId ?? ''))}
          </p>
        )}
      </Modal>
    </div>
  )
}

function DirectJobCard({
  job,
  client,
  onEdit,
  onSend,
  onDone,
  onPaid,
  onConfirm,
  onRemove
}: {
  job: DirectJob
  client: OwnClient | undefined
  onEdit: () => void
  onSend: () => void
  onDone: () => void
  onPaid: () => void
  onConfirm: () => void
  onRemove: () => void
}) {
  const info = statusInfo[job.status]
  const asksOtherDate = job.status === 'proposed' && job.clientResponse === 'other_date'
  return (
    <Card className={cn('px-3 py-3', asksOtherDate && 'border border-warning/40')}>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-variant text-primary">
          <Icon name="wheat" size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-[14px] font-bold text-ink">{job.serviceName}</p>
            <Badge tone={asksOtherDate ? 'warning' : info.tone}>{asksOtherDate ? 'Chiede un altro giorno' : info.label}</Badge>
          </div>
          <p className="text-[12px] text-muted">
            {[client?.name ?? 'Cliente non indicato', job.place, job.areaHa ? ha(job.areaHa) : null].filter(Boolean).join(' · ')}
          </p>
          {job.clientNote && (
            <p className="mt-1 rounded-sm bg-warning/10 px-2 py-1 text-[12px] text-ink">
              <Icon name="info" size={12} className="mr-1 inline" />
              «{job.clientNote}»
            </p>
          )}
        </div>
        <span className="shrink-0 font-mono text-[14px] font-semibold text-ink">{job.price != null ? eur(job.price) : ''}</span>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {job.status === 'proposed' && (
          <>
            <Button size="sm" variant="success" icon="message" onClick={onSend}>
              {job.respondedAt ? 'Rimanda proposta' : 'Manda su WhatsApp'}
            </Button>
            <Button size="sm" variant="ghost" icon="check" onClick={onConfirm}>
              Confermato a voce
            </Button>
          </>
        )}
        {job.status === 'confirmed' && (
          <Button size="sm" icon="check-circle" onClick={onDone}>
            Segna fatto
          </Button>
        )}
        {job.status === 'done' && (
          <Button size="sm" variant="success" icon="euro" onClick={onPaid}>
            Incassato
          </Button>
        )}
        {client?.phone && (
          <a href={`tel:${client.phone}`}>
            <Button size="sm" variant="outline" icon="phone">
              Chiama
            </Button>
          </a>
        )}
        <Button size="sm" variant="ghost" icon="edit" onClick={onEdit}>
          Modifica
        </Button>
        <Button size="sm" variant="ghost" icon="trash" onClick={onRemove} aria-label="Elimina lavoro">
          <span className="sr-only sm:not-sr-only">Elimina</span>
        </Button>
      </div>
    </Card>
  )
}

function JobModal({
  open,
  job,
  presetClient,
  clients,
  onClose,
  onSaved
}: {
  open: boolean
  job: DirectJob | null
  presetClient: string | null
  clients: OwnClient[]
  onClose: () => void
  onSaved: (job: DirectJob, isNew: boolean) => void | Promise<void>
}) {
  const services = useServices()
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState<{
    clientId: string
    newName: string
    newPhone: string
    serviceName: string
    place: string
    areaHa: string
    date: string
    price: string
    hours: string
    fuelEur: string
    notes: string
  }>(() => emptyForm())
  const [lastKey, setLastKey] = useState<string | null>(null)

  function emptyForm() {
    return {
      clientId: presetClient ?? '',
      newName: '',
      newPhone: '',
      serviceName: '',
      place: '',
      areaHa: '',
      date: addDaysISO(1),
      price: '',
      hours: '',
      fuelEur: '',
      notes: ''
    }
  }

  // Ricarica il modulo quando si apre su un lavoro diverso.
  const key = open ? (job?.id ?? `new-${presetClient ?? ''}`) : null
  if (key !== lastKey) {
    setLastKey(key)
    if (key) {
      setForm(
        job
          ? {
              clientId: job.clientId ?? '',
              newName: '',
              newPhone: '',
              serviceName: job.serviceName,
              place: job.place ?? '',
              areaHa: job.areaHa != null ? String(job.areaHa).replace('.', ',') : '',
              date: job.date,
              price: job.price != null ? String(job.price).replace('.', ',') : '',
              hours: job.hours != null ? String(job.hours).replace('.', ',') : '',
              fuelEur: job.fuelEur != null ? String(job.fuelEur).replace('.', ',') : '',
              notes: job.notes ?? ''
            }
          : emptyForm()
      )
    }
  }

  const set = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }))
  const parseNum = (value: string) => {
    const n = Number(value.replace(/\s/g, '').replace(',', '.'))
    return value.trim() === '' || Number.isNaN(n) ? null : n
  }

  async function submit() {
    if (form.serviceName.trim().length < 2) {
      toast('Scrivi che lavoro è (es. trinciatura).', 'error')
      return
    }
    setBusy(true)
    try {
      let clientId: string | null = form.clientId && form.clientId !== '__new' ? form.clientId : null
      if (form.clientId === '__new') {
        if (form.newName.trim().length < 2) throw new Error('Scrivi il nome del nuovo cliente.')
        const created = await backend.direct.saveClient({
          name: form.newName.trim(),
          phone: form.newPhone.trim() || null,
          comune: null,
          notes: null
        })
        clientId = created.id
      }
      const input: DirectJobInput = {
        clientId,
        serviceName: form.serviceName.trim(),
        place: form.place.trim() || null,
        areaHa: parseNum(form.areaHa),
        date: form.date,
        price: parseNum(form.price),
        hours: parseNum(form.hours),
        fuelEur: parseNum(form.fuelEur),
        notes: form.notes.trim() || null
      }
      const saved = await backend.direct.saveJob(input, job?.id)
      await onSaved(saved, !job)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Salvataggio non riuscito.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const quickDays: [string, string][] = [
    ['Oggi', todayISO()],
    ['Domani', addDaysISO(1)],
    ['Dopodomani', addDaysISO(2)],
    ['Sabato', nextSaturday()]
  ]
  const serviceNames = [...new Set((services.data ?? []).filter((s) => s.active).map((s) => s.name))]

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={job ? 'Modifica lavoro' : 'Nuovo lavoro'}
      description="Bastano chi, cosa e quando. Il resto è facoltativo."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Annulla
          </Button>
          <Button icon="check" loading={busy} onClick={() => void submit()}>
            Salva in agenda
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Cliente">
          <select className="field-input" value={form.clientId} onChange={(e) => set({ clientId: e.target.value })}>
            <option value="">Nessuno / lo scrivo dopo</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.comune ? ` · ${c.comune}` : ''}
              </option>
            ))}
            <option value="__new">+ Nuovo cliente…</option>
          </select>
        </Field>
        {form.clientId === '__new' && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Field label="Nome" required>
              <input className="field-input" value={form.newName} onChange={(e) => set({ newName: e.target.value })} placeholder="Zio Peppe Lorusso" />
            </Field>
            <Field label="Telefono" hint="Serve per WhatsApp">
              <input className="field-input" inputMode="tel" value={form.newPhone} onChange={(e) => set({ newPhone: e.target.value })} placeholder="340 112 7788" />
            </Field>
          </div>
        )}
        <Field label="Che lavoro è" required>
          <input
            className="field-input"
            value={form.serviceName}
            onChange={(e) => set({ serviceName: e.target.value })}
            placeholder="Trinciatura, potatura…"
            list="direct-services"
          />
          <datalist id="direct-services">
            {serviceNames.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {serviceNames.slice(0, 5).map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => set({ serviceName: name })}
                className={cn(
                  'rounded-full px-2.5 py-1 text-[11px] font-semibold',
                  form.serviceName === name ? 'bg-primary text-on-primary' : 'bg-surface-variant text-primary'
                )}
              >
                {name}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Quando" required>
          <input type="date" className="field-input" value={form.date} onChange={(e) => set({ date: e.target.value })} />
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {quickDays.map(([label, iso]) => (
              <button
                key={label}
                type="button"
                onClick={() => set({ date: iso })}
                className={cn(
                  'rounded-full px-2.5 py-1 text-[11px] font-semibold',
                  form.date === iso ? 'bg-primary text-on-primary' : 'bg-surface-variant text-primary'
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Prezzo (€)">
            <input className="field-input" inputMode="decimal" value={form.price} onChange={(e) => set({ price: e.target.value })} placeholder="350" />
          </Field>
          <Field label="Ettari">
            <input className="field-input" inputMode="decimal" value={form.areaHa} onChange={(e) => set({ areaHa: e.target.value })} placeholder="2,5" />
          </Field>
        </div>
        <Field label="Dove">
          <input className="field-input" value={form.place} onChange={(e) => set({ place: e.target.value })} placeholder="Contrada, strada, riferimento" />
        </Field>
        <details className="rounded-md bg-surface-low px-3 py-2">
          <summary className="cursor-pointer text-[12px] font-semibold text-ink">Ore, gasolio e note (per sapere quanto ti resta)</summary>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Field label="Ore di mezzo">
              <input className="field-input" inputMode="decimal" value={form.hours} onChange={(e) => set({ hours: e.target.value })} placeholder="3" />
            </Field>
            <Field label="Gasolio (€)">
              <input className="field-input" inputMode="decimal" value={form.fuelEur} onChange={(e) => set({ fuelEur: e.target.value })} placeholder="40" />
            </Field>
          </div>
          <Field label="Note" className="mt-2">
            <textarea className="field-input min-h-[70px]" value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
        </details>
        {job?.status === 'confirmed' && (
          <p className="rounded-sm bg-warning/10 px-3 py-2 text-[11px] text-ink">
            Se cambi giorno o prezzo, il cliente dovrà riconfermare dal link.
          </p>
        )}
      </div>
    </Modal>
  )
}

function ClientModal({
  open,
  client,
  onClose,
  onSaved,
  onRemoved
}: {
  open: boolean
  client: OwnClient | null
  onClose: () => void
  onSaved: () => void | Promise<void>
  onRemoved: () => void | Promise<void>
}) {
  const { toast } = useToast()
  const confirm = useConfirm()
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ name: '', phone: '', comune: '', notes: '' })
  const [lastKey, setLastKey] = useState<string | null>(null)
  const key = open ? (client?.id ?? 'new') : null
  if (key !== lastKey) {
    setLastKey(key)
    if (key) setForm({ name: client?.name ?? '', phone: client?.phone ?? '', comune: client?.comune ?? '', notes: client?.notes ?? '' })
  }

  async function submit() {
    setBusy(true)
    try {
      await backend.direct.saveClient(
        { name: form.name, phone: form.phone.trim() || null, comune: form.comune.trim() || null, notes: form.notes.trim() || null },
        client?.id
      )
      await onSaved()
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Salvataggio non riuscito.', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!client) return
    const ok = await confirm({
      title: `Eliminare ${client.name}?`,
      body: 'I lavori già in agenda restano, senza nome del cliente.',
      confirmLabel: 'Elimina',
      tone: 'danger'
    })
    if (!ok) return
    try {
      await backend.direct.removeClient(client.id)
      await onRemoved()
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Eliminazione non riuscita.', 'error')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={client ? 'Modifica cliente' : 'Nuovo cliente'}
      footer={
        <>
          {client && (
            <Button variant="ghost" icon="trash" onClick={() => void remove()}>
              Elimina
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Annulla
          </Button>
          <Button icon="check" loading={busy} onClick={() => void submit()}>
            Salva
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Nome" required>
          <input className="field-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field label="Telefono" hint="Per chiamare e mandare le proposte su WhatsApp">
          <input className="field-input" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </Field>
        <Field label="Comune">
          <input className="field-input" value={form.comune} onChange={(e) => setForm({ ...form, comune: e.target.value })} />
        </Field>
        <Field label="Note" hint="Es. dove sta il campo, come entrare">
          <textarea className="field-input min-h-[70px]" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
      </div>
    </Modal>
  )
}
