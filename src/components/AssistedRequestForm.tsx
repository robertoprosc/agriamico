import { useState } from 'react'
import { backend } from '../lib/backend'
import { Button, Modal, useToast } from './ui'

const SERVICES = [
  'Trinciatura',
  'Potatura meccanica',
  'Raccolta olive',
  'Aratura',
  'Trattamento con drone',
  'Altro'
]

export function AssistedRequestForm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { toast } = useToast()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [comune, setComune] = useState('')
  const [service, setService] = useState(SERVICES[0])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  const submit = async () => {
    setBusy(true)
    try {
      await backend.assisted.request({ name, phone, comune, service, note })
      setDone(true)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Richiesta non inviata.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const close = () => {
    setDone(false)
    setName('')
    setPhone('')
    setComune('')
    setNote('')
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title={done ? 'Ti richiamiamo noi' : 'Non riesci? Fatti richiamare'}
      description={
        done
          ? 'Abbiamo preso la tua richiesta. Una persona di Solco ti chiamerà per sistemare tutto al telefono.'
          : 'Lascia il tuo numero: ti chiamiamo e prenotiamo noi per te. Nessuna app da imparare.'
      }
      size="sm"
      footer={
        done ? (
          <Button onClick={close}>Chiudi</Button>
        ) : (
          <>
            <Button variant="outline" onClick={close}>
              Annulla
            </Button>
            <Button icon="phone" loading={busy} onClick={() => void submit()}>
              Fatti richiamare
            </Button>
          </>
        )
      }
    >
      {done ? (
        <p className="text-[13px] leading-relaxed text-muted">
          Se vuoi anticipare, chiama il numero che trovi sul volantino del tuo comune.
        </p>
      ) : (
        <div className="space-y-3">
          <label className="block text-[12px] text-muted">
            Come ti chiami
            <input className="field-input mt-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome e cognome" />
          </label>
          <label className="block text-[12px] text-muted">
            Numero di telefono
            <input className="field-input mt-1" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="333 123 4567" />
          </label>
          <label className="block text-[12px] text-muted">
            Comune del campo
            <input className="field-input mt-1" value={comune} onChange={(e) => setComune(e.target.value)} placeholder="Es. Bitetto" />
          </label>
          <label className="block text-[12px] text-muted">
            Cosa ti serve
            <select className="field-input mt-1" value={service} onChange={(e) => setService(e.target.value)}>
              {SERVICES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-[12px] text-muted">
            Due parole sul campo (facoltativo)
            <textarea
              className="field-input mt-1 min-h-[64px]"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Due parole sul campo (facoltativo)"
            />
          </label>
        </div>
      )}
    </Modal>
  )
}