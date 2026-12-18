import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { backend } from '../lib/backend'
import { useAuth } from '../auth/AuthProvider'
import { dateIt } from '../lib/format'
import { Button, Card, useToast } from './ui'

export function RescheduleCard({ bookingId, status }: { bookingId: string; status: string }) {
  const { profile } = useAuth()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [busy, setBusy] = useState(false)

  const proposal = useQuery({
    queryKey: ['reschedule', bookingId],
    queryFn: () => backend.bookings.pendingReschedule(bookingId)
  })

  if (!profile) return null
  const pending = proposal.data
  const canPropose = ['draft', 'open', 'assigned'].includes(status) && !pending

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['booking', bookingId] }),
      queryClient.invalidateQueries({ queryKey: ['reschedule', bookingId] }),
      queryClient.invalidateQueries({ queryKey: ['notifications-unread'] })
    ])
  }

  const propose = async () => {
    if (!start || !end) {
      toast('Indica la nuova data di inizio e fine.', 'error')
      return
    }
    setBusy(true)
    try {
      await backend.bookings.proposeReschedule(bookingId, start, end)
      await refresh()
      setOpen(false)
      toast('Proposta inviata: attende la conferma dell’altra parte.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Proposta non inviata.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const respond = async (accept: boolean) => {
    if (!pending) return
    setBusy(true)
    try {
      await backend.bookings.respondReschedule(pending.id, accept)
      await refresh()
      toast(accept ? 'Nuova data accettata.' : 'Proposta rifiutata.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Risposta non inviata.', 'error')
    } finally {
      setBusy(false)
    }
  }

  if (!pending && !canPropose) return null

  return (
    <Card className="p-3">
      <h2 className="text-[12px] font-bold text-ink">Data del lavoro</h2>

      {pending && (
        <div className="mt-1 text-[12px] leading-relaxed text-muted">
          {pending.proposedBy === profile.id ? (
            <p>
              Hai proposto {dateIt(pending.newStart)} – {dateIt(pending.newEnd)}. In attesa di risposta.
            </p>
          ) : (
            <>
              <p>
                Proposta di spostare a <strong className="text-ink">{dateIt(pending.newStart)} – {dateIt(pending.newEnd)}</strong>.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" icon="check" loading={busy} onClick={() => void respond(true)}>
                  Accetta nuova data
                </Button>
                <Button size="sm" variant="outline" loading={busy} onClick={() => void respond(false)}>
                  Rifiuta
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {canPropose && !open && (
        <Button size="sm" variant="outline" icon="calendar" className="mt-2" onClick={() => setOpen(true)}>
          Proponi un’altra data
        </Button>
      )}

      {open && (
        <div className="mt-2 space-y-2">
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
          <div className="flex flex-wrap gap-2">
            <Button size="sm" loading={busy} onClick={() => void propose()}>
              Invia proposta
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Annulla
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}