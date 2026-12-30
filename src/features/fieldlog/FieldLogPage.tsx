import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../auth/AuthProvider'
import { backend } from '../../lib/backend'
import { useClientBookings, useParcels } from '../../lib/hooks'
import { dateIt, todayISO } from '../../lib/format'
import type { BookingFull, FieldLogEntry, FieldLogInput, Parcel } from '../../lib/types'
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, Skeleton, cn, useToast } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { useConfirm } from '../../components/confirm'

const LOG_KEY = ['field-log']
const ACTIVITIES = ['Trattamento fitosanitario', 'Concimazione', 'Diserbo', 'Irrigazione', 'Altro']

const escapeHtml = (value: string | null | undefined) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)

function printLog(entries: FieldLogEntry[], parcels: Parcel[], owner: string) {
  const parcelName = (id: string | null) => parcels.find((p) => p.id === id)
  const rows = entries
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => {
      const p = parcelName(e.parcelId)
      return `<tr><td>${dateIt(e.date)}</td><td>${escapeHtml(p ? `${p.name} (${p.comune} fg. ${p.foglio} p.lla ${p.particella})` : '—')}</td><td>${escapeHtml(
        e.activity
      )}</td><td>${escapeHtml(e.product)}</td><td>${escapeHtml(e.dose)}</td><td>${escapeHtml(e.adversity)}</td><td>${escapeHtml(e.operatorName)}</td><td>${escapeHtml(
        e.notes
      )}</td></tr>`
    })
    .join('')
  const html = `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>Quaderno di campagna</title>
<style>body{font-family:Georgia,serif;margin:32px;color:#1b1c19}h1{font-size:20px;margin:0}p{font-size:12px;color:#424840}
table{width:100%;border-collapse:collapse;font-size:11px;margin-top:16px}th,td{border:1px solid #c2c8bd;padding:6px;text-align:left;vertical-align:top}th{background:#eef0e8}</style>
</head><body><h1>Quaderno di campagna · ${escapeHtml(owner)}</h1>
<p>Stampato il ${dateIt(new Date().toISOString())} da Solco · bozza di supporto: verifica con il tuo tecnico o CAA, non sostituisce il registro ufficiale.</p>
<table><thead><tr><th>Data</th><th>Appezzamento</th><th>Intervento</th><th>Prodotto</th><th>Dose</th><th>Avversità / motivo</th><th>Eseguito da</th><th>Note</th></tr></thead>
<tbody>${rows || '<tr><td colspan="8">Nessuna registrazione</td></tr>'}</tbody></table></body></html>`
  const win = window.open('', '_blank', 'width=1000,height=700')
  if (!win) return
  win.document.write(html)
  win.document.close()
  win.focus()
  win.print()
}

export default function FieldLogPage() {
  const { profile } = useAuth()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const confirm = useConfirm()
  const parcels = useParcels()
  const bookings = useClientBookings()
  const log = useQuery({ queryKey: LOG_KEY, queryFn: () => backend.fieldLog.list() })
  const [parcelFilter, setParcelFilter] = useState('')
  const [editing, setEditing] = useState<{ entry: FieldLogEntry | null; preset: Partial<FieldLogInput> } | null>(null)

  const entries = log.data ?? []
  // Trattamenti fatti con Solco non ancora nel quaderno: vanno solo completati con prodotto e dose.
  const pending = useMemo(
    () =>
      (bookings.data ?? []).filter(
        (b: BookingFull) =>
          b.status === 'completed' && b.service?.category === 'trattamenti' && !entries.some((e) => e.bookingId === b.id)
      ),
    [bookings.data, entries]
  )
  const visible = entries.filter((e) => !parcelFilter || e.parcelId === parcelFilter)
  const byYear = useMemo(() => {
    const map = new Map<string, FieldLogEntry[]>()
    for (const e of visible) map.set(e.date.slice(0, 4), [...(map.get(e.date.slice(0, 4)) ?? []), e])
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [visible])
  const parcelById = new Map((parcels.data ?? []).map((p) => [p.id, p]))

  async function remove(entry: FieldLogEntry) {
    const ok = await confirm({ title: 'Eliminare la registrazione?', body: `${entry.activity} del ${dateIt(entry.date)}.`, confirmLabel: 'Elimina', tone: 'danger' })
    if (!ok) return
    try {
      await backend.fieldLog.remove(entry.id)
      await queryClient.invalidateQueries({ queryKey: LOG_KEY })
      toast('Registrazione eliminata.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Eliminazione non riuscita.', 'error')
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Registro dei trattamenti"
        title="Quaderno di campagna"
        subtitle="I trattamenti fatti con Solco si scrivono quasi da soli: aggiungi prodotto e dose e hai il registro pronto da stampare."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon="printer" onClick={() => printLog(visible, parcels.data ?? [], profile?.companyName ?? profile?.fullName ?? '')}>
              Stampa
            </Button>
            <Button icon="plus" onClick={() => setEditing({ entry: null, preset: {} })}>
              Aggiungi
            </Button>
          </div>
        }
      />

      {pending.length > 0 && (
        <Card className="border border-warning/30 bg-warning/10 p-4">
          <p className="flex items-center gap-2 text-[14px] font-bold text-ink">
            <Icon name="clipboard" size={17} /> {pending.length === 1 ? '1 trattamento da completare' : `${pending.length} trattamenti da completare`}
          </p>
          <p className="mt-0.5 text-[12px] text-muted">Data, campo e chi l’ha fatto ci sono già: manca solo il prodotto usato.</p>
          <div className="mt-3 space-y-2">
            {pending.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface-lowest px-3 py-2">
                <span className="min-w-0 text-[13px] text-ink">
                  <strong>{b.service?.name}</strong> · {b.parcel?.name} · {dateIt(b.proof?.endedAt ?? b.windowEnd)}
                </span>
                <Button
                  size="sm"
                  icon="edit"
                  onClick={() =>
                    setEditing({
                      entry: null,
                      preset: {
                        bookingId: b.id,
                        parcelId: b.parcelId,
                        date: (b.proof?.endedAt ?? b.windowEnd).slice(0, 10),
                        activity: 'Trattamento fitosanitario',
                        operatorName: b.operator ? b.operator.companyName ?? b.operator.fullName : null,
                        notes: b.service?.name ?? null
                      }
                    })
                  }
                >
                  Completa
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {(parcels.data?.length ?? 0) > 1 && (
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Filtra per campo">
          {[{ id: '', name: 'Tutti i campi' }, ...(parcels.data ?? [])].map((p) => (
            <button
              key={p.id || 'all'}
              type="button"
              role="radio"
              aria-checked={parcelFilter === p.id}
              onClick={() => setParcelFilter(p.id)}
              className={cn(
                'min-h-[36px] rounded-full px-3 text-[12px] font-semibold',
                parcelFilter === p.id ? 'bg-primary text-on-primary' : 'bg-surface-variant text-primary'
              )}
            >
              {p.name}
            </button>
          ))}
        </div>
      )}

      {log.isLoading ? (
        <Skeleton className="h-40" />
      ) : byYear.length === 0 ? (
        <EmptyState
          icon="clipboard"
          title="Quaderno vuoto"
          description="Registra qui trattamenti, concimazioni e diserbi: data, campo, prodotto e dose. Lo stampi quando serve per i controlli."
          action={
            <Button icon="plus" onClick={() => setEditing({ entry: null, preset: {} })}>
              Prima registrazione
            </Button>
          }
        />
      ) : (
        byYear.map(([year, list]) => (
          <section key={year} className="space-y-2">
            <h2 className="text-[12px] font-bold uppercase tracking-[0.1em] text-muted">
              {year} · {list.length} {list.length === 1 ? 'registrazione' : 'registrazioni'}
            </h2>
            {list.map((e) => {
              const p = parcelById.get(e.parcelId ?? '')
              return (
                <Card key={e.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-[14px] font-bold text-ink">
                        {e.activity}
                        {e.bookingId && <Badge tone="primary">da Solco</Badge>}
                      </p>
                      <p className="text-[12px] text-muted">
                        {dateIt(e.date)} · {p ? p.name : 'Campo non indicato'}
                        {e.operatorName ? ` · ${e.operatorName}` : ''}
                      </p>
                      {(e.product || e.dose || e.adversity) && (
                        <p className="mt-1 text-[13px] text-ink">
                          {[e.product, e.dose, e.adversity ? `contro ${e.adversity}` : null].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {e.notes && <p className="mt-0.5 text-[12px] text-muted">{e.notes}</p>}
                    </div>
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" icon="edit" onClick={() => setEditing({ entry: e, preset: {} })}>
                        Modifica
                      </Button>
                      <Button size="sm" variant="ghost" icon="trash" aria-label="Elimina" onClick={() => void remove(e)}>
                        <span className="sr-only">Elimina</span>
                      </Button>
                    </div>
                  </div>
                </Card>
              )
            })}
          </section>
        ))
      )}

      <p className="text-center text-[11px] text-muted">
        Strumento di supporto in fase di test: verifica con il tuo tecnico o CAA, non sostituisce il registro ufficiale.
      </p>

      <EntryModal
        state={editing}
        parcels={parcels.data ?? []}
        onClose={() => setEditing(null)}
        onSaved={async () => {
          await queryClient.invalidateQueries({ queryKey: LOG_KEY })
          setEditing(null)
          toast('Registrato nel quaderno.', 'success')
        }}
      />
    </div>
  )
}

function EntryModal({
  state,
  parcels,
  onClose,
  onSaved
}: {
  state: { entry: FieldLogEntry | null; preset: Partial<FieldLogInput> } | null
  parcels: Parcel[]
  onClose: () => void
  onSaved: () => void | Promise<void>
}) {
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState<FieldLogInput>(blank())
  const [lastKey, setLastKey] = useState<string | null>(null)

  function blank(): FieldLogInput {
    return { parcelId: parcels.length === 1 ? parcels[0].id : null, bookingId: null, date: todayISO(), activity: ACTIVITIES[0], product: null, dose: null, adversity: null, operatorName: null, notes: null }
  }

  const key = state ? (state.entry?.id ?? `new-${state.preset.bookingId ?? ''}`) : null
  if (key !== lastKey) {
    setLastKey(key)
    if (state) {
      if (state.entry) {
        const { id: _id, ownerId: _owner, createdAt: _created, ...rest } = state.entry
        setForm(rest)
      } else setForm({ ...blank(), ...state.preset })
    }
  }

  const set = (patch: Partial<FieldLogInput>) => setForm((prev) => ({ ...prev, ...patch }))
  const text = (value: string) => (value.trim() ? value : null)

  async function submit() {
    setBusy(true)
    try {
      await backend.fieldLog.save(form, state?.entry?.id)
      await onSaved()
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Salvataggio non riuscito.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={state !== null}
      onClose={onClose}
      title={state?.entry ? 'Modifica registrazione' : 'Nuova registrazione'}
      description="Scrivi come sull’etichetta del prodotto: nome commerciale e dose usata."
      footer={
        <>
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
        <div className="grid grid-cols-2 gap-2">
          <Field label="Data" required>
            <input type="date" className="field-input" value={form.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field label="Campo">
            <select className="field-input" value={form.parcelId ?? ''} onChange={(e) => set({ parcelId: e.target.value || null })}>
              <option value="">Non indicato</option>
              {parcels.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Intervento" required>
          <div className="flex flex-wrap gap-1.5">
            {ACTIVITIES.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => set({ activity: a })}
                className={cn(
                  'min-h-[36px] rounded-full px-3 text-[12px] font-semibold',
                  form.activity === a ? 'bg-primary text-on-primary' : 'bg-surface-variant text-primary'
                )}
              >
                {a}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Prodotto" hint="Nome commerciale, come in etichetta">
          <input className="field-input" value={form.product ?? ''} onChange={(e) => set({ product: text(e.target.value) })} placeholder="Es. poltiglia bordolese" />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Dose">
            <input className="field-input" value={form.dose ?? ''} onChange={(e) => set({ dose: text(e.target.value) })} placeholder="Es. 3 kg/ha" />
          </Field>
          <Field label="Contro cosa">
            <input className="field-input" value={form.adversity ?? ''} onChange={(e) => set({ adversity: text(e.target.value) })} placeholder="Es. occhio di pavone" />
          </Field>
        </div>
        <Field label="Eseguito da">
          <input className="field-input" value={form.operatorName ?? ''} onChange={(e) => set({ operatorName: text(e.target.value) })} placeholder="Tu o il contoterzista" />
        </Field>
        <Field label="Note">
          <textarea className="field-input min-h-[70px]" value={form.notes ?? ''} onChange={(e) => set({ notes: text(e.target.value) })} />
        </Field>
      </div>
    </Modal>
  )
}
