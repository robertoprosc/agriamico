import { useRef, useState } from 'react'
import { Button, useToast } from './ui'

/** Registra una nota vocale (max 45 s) e la salva come data URL. */
export function VoiceRecorder({
  existing,
  onSaved
}: {
  existing?: string | null
  onSaved: (dataUrl: string) => Promise<void> | void
}) {
  const { toast } = useToast()
  const [recording, setRecording] = useState(false)
  const [preview, setPreview] = useState<string | null>(existing ?? null)
  const [busy, setBusy] = useState(false)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)

  const stop = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current)
    timerRef.current = null
    recorderRef.current?.stop()
    setRecording(false)
  }

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      chunksRef.current = []
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data)
      }
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        const reader = new FileReader()
        reader.onload = async () => {
          const dataUrl = String(reader.result)
          setPreview(dataUrl)
          setBusy(true)
          try {
            await onSaved(dataUrl)
            toast('Nota vocale salvata.', 'success')
          } catch (error) {
            toast(error instanceof Error ? error.message : 'Nota vocale non salvata.', 'error')
          } finally {
            setBusy(false)
          }
        }
        reader.readAsDataURL(blob)
      }
      recorderRef.current = recorder
      recorder.start()
      setRecording(true)
      timerRef.current = window.setTimeout(stop, 45_000)
    } catch {
      toast('Microfono non disponibile: controlla il permesso del browser.', 'error')
    }
  }

  return (
    <div className="space-y-2">
      {preview && <audio controls src={preview} className="w-full" />}
      <div className="flex items-center gap-2">
        {recording ? (
          <Button type="button" size="sm" variant="danger" icon="pause" onClick={stop}>
            Ferma registrazione
          </Button>
        ) : (
          <Button type="button" size="sm" variant="outline" icon="speaker" loading={busy} onClick={() => void start()}>
            {preview ? 'Registra di nuovo' : 'Registra nota vocale'}
          </Button>
        )}
        <span className="text-[10px] text-muted">Facoltativa, max 45 secondi</span>
      </div>
    </div>
  )
}