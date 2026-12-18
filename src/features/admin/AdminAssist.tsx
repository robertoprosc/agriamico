import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { backend } from '../../lib/backend'
import { useParcels, useServices, useUsers } from '../../lib/hooks'
import { dateIt } from '../../lib/format'
import { Badge, Button, Card, Section, useToast } from '../../components/ui'
import { Icon } from '../../components/Icon'

const fmtDay = (offset: number) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return d.toISOString().slice(0, 10)
}

export function AdminAssist() {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const requests = useQuery({ queryKey: ['assisted'], queryFn: () => backend.assisted.list() })
  const users = useUsers()
  const parcels = useParcels()
  const services = useServices()
  const clients = (users.data ?? []).filter((u) => u.role === 'committente')

  const [converting, setConverting] = useState<string | null>(null)
  const [clientId, setClientId] = useState('')
  const [parcelId, setParcelId] = useState('')
  const [serviceId, setServiceId] = useState('')
  const [start, setStart] = useState(fmtDay(2))
  const [end, setEnd] = useState(fmtDay(4))
  const [busy, setBusy] = useState(false)

  const clientParcels = (parcels.data ?? []).filter((p) => p.ownerId === clientId)

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['assisted'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications-unread'] })
    ])
  }

  const markContacted = async (id: string) => {
    try {
      await backend.assisted.markContacted(id)
      await refresh()
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Aggiornamento non riuscito.', 'error')
    }
  }

  const convert = async (assistedId: string) => {
    if (!clientId || !parcelId || !serviceId) {
      toast('Scegli committente, particella e servizio.', 'error')
      return
    }
    setBusy(true)
    try {
      const bookingId = await backend.assisted.convert({
        assistedId,
        clientId,
        parcelId,
        serviceId,
        start,
        end
      })
      await refresh()
      setConverting(null)
      toast(`Richiesta creata e aperta in bacheca (${bookingId.slice(0, 6)}).`, 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Creazione non riuscita.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const list = requests.data ?? []
  const pending = list.filter((r) => r.status === 'new')

  return (
    <Section
      title="Ti richiamiamo noi"
      icon="phone"
      description="Richieste arrivate dal telefono o dal modulo pubblico: chiama e compila tu la prenotazione."
      action={<Badge tone={pending.length ? 'warning' : 'neutral'}>{pending.length} da chiamare</Badge>}
    >
      {list.length === 0 ? (
        <Card className="p-4 text-[12px] text-muted">Nessuna richiesta di richiamata.</Card>
      ) : (
        <div className="space-y-2">
          {list.slice(0, 8).map((request) => (
            <Card key={request.id} className="p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-ink">
                    {request.name} · {dateIt(request.createdAt)}
                  </p>
                  <p className="text-[11px] text-muted">
                    {request.comune ?? '—'} · {request.service ?? '—'}
                  </p>
                  {request.note && <p className="mt-1 text-[11px] text-muted">“{request.note}”</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={request.status === 'new' ? 'warning' : request.status === 'done' ? 'success' : 'info'}>
                    {request.status === 'new' ? 'Da chiamare' : request.status === 'done' ? 'Fatta' : 'Contattato'}
                  </Badge>
                  <a
                    href={`tel:${request.phone}`}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-hairline-strong px-3 text-[12px] font-semibold text-primary"
                  >
                    <Icon name="phone" size={14} />
                    {request.phone}
                  </a>
                  {request.status === 'new' && (
                    <Button size="sm" variant="outline" onClick={() => void markContacted(request.id)}>
                      Segna contattato
                    </Button>
                  )}
                  {request.status !== 'done' && (
                    <Button size="sm" variant="soft" onClick={() => setConverting(request.id)}>
                      Crea richiesta
                    </Button>
                  )}
                </div>
              </div>

              {converting === request.id && (
                <div className="mt-3 grid grid-cols-1 gap-2 border-t border-hairline pt-3 sm:grid-cols-2">
                  <label className="text-[11px] text-muted">
                    Committente
                    <select
                      className="field-input mt-1"
                      value={clientId}
                      onChange={(e) => {
                        setClientId(e.target.value)
                        setParcelId('')
                      }}
                    >
                      <option value="">Scegli…</option>
                      {clients.map((client) => (
                        <option key={client.id} value={client.id}>
                          {client.companyName ?? client.fullName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[11px] text-muted">
                    Particella
                    <select className="field-input mt-1" value={parcelId} onChange={(e) => setParcelId(e.target.value)}>
                      <option value="">Scegli…</option>
                      {clientParcels.map((parcel) => (
                        <option key={parcel.id} value={parcel.id}>
                          {parcel.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[11px] text-muted">
                    Servizio
                    <select className="field-input mt-1" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
                      <option value="">Scegli…</option>
                      {(services.data ?? []).map((service) => (
                        <option key={service.id} value={service.id}>
                          {service.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] text-muted">
                      Dal
                      <input type="date" className="field-input mt-1" value={start} onChange={(e) => setStart(e.target.value)} />
                    </label>
                    <label className="text-[11px] text-muted">
                      Al
                      <input type="date" className="field-input mt-1" value={end} onChange={(e) => setEnd(e.target.value)} />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2 sm:col-span-2">
                    <Button size="sm" loading={busy} onClick={() => void convert(request.id)}>
                      Crea e apri in bacheca
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setConverting(null)}>
                      Chiudi
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </Section>
  )
}