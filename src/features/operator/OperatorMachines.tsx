import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { backend } from '../../lib/backend'
import { qk, useMachines, useServices } from '../../lib/hooks'
import { eur } from '../../lib/format'
import type { Machine, Service } from '../../lib/types'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Section,
  Skeleton,
  StatCard,
  cn,
  useToast
} from '../../components/ui'
import { Icon } from '../../components/Icon'
import { useConfirm } from '../../components/confirm'

const emptyForm = {
  name: '',
  serviceId: '',
  widthM: '',
  tracked: false,
  available: true
}

export default function OperatorMachines() {
  const machines = useMachines()
  const services = useServices()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const confirm = useConfirm()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Machine | null>(null)
  const [form, setForm] = useState({ ...emptyForm })
  const [saving, setSaving] = useState(false)

  const serviceMap = useMemo(() => {
    const map = new Map<string, Service>()
    for (const service of services.data ?? []) map.set(service.id, service)
    return map
  }, [services.data])

  const available = (machines.data ?? []).filter((machine) => machine.available).length
  const tracked = (machines.data ?? []).filter((machine) => machine.tracked).length

  function openNew() {
    setEditing(null)
    setForm({ ...emptyForm, serviceId: services.data?.[0]?.id ?? '' })
    setOpen(true)
  }

  function openEdit(machine: Machine) {
    setEditing(machine)
    setForm({
      name: machine.name,
      serviceId: machine.serviceId,
      widthM: machine.widthM != null ? String(machine.widthM).replace('.', ',') : '',
      tracked: machine.tracked,
      available: machine.available
    })
    setOpen(true)
  }

  async function save() {
    if (!form.name.trim() || !form.serviceId) {
      toast('Indica nome e servizio del mezzo.', 'error')
      return
    }
    setSaving(true)
    try {
      await backend.machines.save(
        {
          name: form.name.trim(),
          serviceId: form.serviceId,
          widthM: form.widthM ? Number(form.widthM.replace(',', '.')) : null,
          tracked: form.tracked,
          available: form.available
        },
        editing?.id
      )
      await queryClient.invalidateQueries({ queryKey: qk.machines })
      toast(editing ? 'Mezzo aggiornato.' : 'Mezzo aggiunto alla flotta.', 'success')
      setOpen(false)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Salvataggio non riuscito.', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function toggle(machine: Machine) {
    try {
      await backend.machines.toggle(machine.id, !machine.available)
      await queryClient.invalidateQueries({ queryKey: qk.machines })
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Aggiornamento non riuscito.', 'error')
    }
  }

  async function remove(machine: Machine) {
    if (
      !(await confirm({
        title: 'Rimuovere il mezzo?',
        body: `“${machine.name}” non sarà più disponibile per i nuovi lavori.`,
        confirmLabel: 'Rimuovi',
        tone: 'danger'
      }))
    )
      return
    try {
      await backend.machines.remove(machine.id)
      await queryClient.invalidateQueries({ queryKey: qk.machines })
      toast('Mezzo rimosso.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Rimozione non riuscita.', 'error')
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Flotta e servizi"
        title="I miei mezzi"
        subtitle="Larghezza d’ingombro, cingolatura e disponibilità guidano l’abbinamento con le particelle. Solo i mezzi disponibili entrano in bacheca."
        actions={
          <Button icon="plus" onClick={openNew}>
            Aggiungi mezzo
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Mezzi in flotta" value={String(machines.data?.length ?? 0)} hint="totali" icon="truck" tone="primary" />
        <StatCard label="Disponibili" value={String(available)} hint="in bacheca" icon="check-circle" tone="success" />
        <StatCard label="Cingolati" value={String(tracked)} hint="pendenze forti" icon="tractor" tone="warning" />
        <StatCard
          label="Servizi coperti"
          value={String(new Set((machines.data ?? []).map((m) => m.serviceId)).size)}
          hint={`su ${services.data?.length ?? 0} attivi`}
          icon="wrench"
          tone="info"
        />
      </div>

      <Section title="Parco mezzi" icon="truck" description="Tieni aggiornata la disponibilità prima di accettare lavori">
        {machines.isLoading ? (
          <Skeleton className="h-56" />
        ) : (machines.data ?? []).length === 0 ? (
          <EmptyState
            icon="truck"
            title="Nessun mezzo in flotta"
            description="Aggiungi trattore, trincia, drone o scuotitore: la disponibilità determina le richieste assegnabili."
            action={
              <Button icon="plus" onClick={openNew}>
                Aggiungi il primo mezzo
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {machines.data!.map((machine) => (
              <Card key={machine.id} className="flex flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <span
                      className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
                        machine.available ? 'bg-surface-variant text-primary' : 'bg-surface-high text-muted'
                      )}
                    >
                      <Icon name="tractor" size={19} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-bold text-ink">{machine.name}</p>
                      <p className="truncate text-[11px] text-muted">
                        {serviceMap.get(machine.serviceId)?.name ?? 'Servizio'}
                      </p>
                    </div>
                  </div>
                  <Badge tone={machine.available ? 'success' : 'neutral'}>{machine.available ? 'disponibile' : 'fermo'}</Badge>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="neutral" icon="truck">
                    {machine.widthM != null ? `${machine.widthM.toLocaleString('it-IT')} m` : 'larghezza n.d.'}
                  </Badge>
                  {machine.tracked && <Badge tone="warning" icon="tractor">cingolato</Badge>}
                  <Badge tone="neutral" icon="euro">{eur(serviceMap.get(machine.serviceId)?.baseRateHa ?? 0)}/ha</Badge>
                </div>

                <div className="mt-auto flex items-center justify-between border-t border-outline-variant pt-3">
                  <button
                    type="button"
                    onClick={() => void toggle(machine)}
                    className={cn(
                      'flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors',
                      machine.available
                        ? 'bg-success/15 text-success hover:bg-success/25'
                        : 'bg-surface-high text-muted hover:bg-surface-highest'
                    )}
                  >
                    <span
                      className={cn(
                        'relative h-4 w-7 rounded-full transition-colors',
                        machine.available ? 'bg-success' : 'bg-outline'
                      )}
                    >
                      <span
                        className={cn(
                          'absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all',
                          machine.available ? 'left-3.5' : 'left-0.5'
                        )}
                      />
                    </span>
                    {machine.available ? 'In servizio' : 'Metti online'}
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Modifica ${machine.name}`}
                      onClick={() => openEdit(machine)}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-primary hover:bg-surface-low"
                    >
                      <Icon name="edit" size={15} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Rimuovi ${machine.name}`}
                      onClick={() => void remove(machine)}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-error hover:bg-error-container/50"
                    >
                      <Icon name="trash" size={15} />
                    </button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Section>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Modifica mezzo' : 'Aggiungi mezzo'}
        description="I dati tecnici alimentano l’abbinamento e il coefficiente d’accesso."
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Annulla
            </Button>
            <Button icon="check" loading={saving} onClick={() => void save()}>
              Salva
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Nome mezzo" required>
            <input
              className="field-input"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Trincia Berti TFB 260"
            />
          </Field>
          <Field label="Servizio collegato" required>
            <select
              className="field-input"
              value={form.serviceId}
              onChange={(e) => setForm({ ...form, serviceId: e.target.value })}
            >
              <option value="">Seleziona un servizio</option>
              {(services.data ?? []).map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Larghezza d’ingombro (m)" hint="Verifica il varco della particella prima di accettare.">
            <input
              className="field-input"
              inputMode="decimal"
              value={form.widthM}
              onChange={(e) => setForm({ ...form, widthM: e.target.value })}
              placeholder="2,60"
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center gap-2 rounded-sm border border-hairline-strong px-3 py-2 text-[12px] font-semibold text-ink">
              <input
                type="checkbox"
                checked={form.tracked}
                onChange={(e) => setForm({ ...form, tracked: e.target.checked })}
                className="h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary"
              />
              Cingolato
            </label>
            <label className="flex items-center gap-2 rounded-sm border border-hairline-strong px-3 py-2 text-[12px] font-semibold text-ink">
              <input
                type="checkbox"
                checked={form.available}
                onChange={(e) => setForm({ ...form, available: e.target.checked })}
                className="h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary"
              />
              Disponibile
            </label>
          </div>
        </div>
      </Modal>
    </div>
  )
}