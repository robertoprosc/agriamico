import type { Parcel, Service, ServiceCategory } from './types'

/** Riconoscimento vocale del browser (Chrome/Android/Safari recenti). Nessun audio inviato a Solco. */
type Recognition = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}

function recognitionCtor(): (new () => Recognition) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function voiceSupported() {
  return typeof window !== 'undefined' && recognitionCtor() !== null
}

/** Ascolta una frase in italiano e la restituisce come testo. */
export function listenOnce(): { promise: Promise<string>; stop: () => void } {
  const Ctor = recognitionCtor()
  if (!Ctor) return { promise: Promise.reject(new Error('Dettatura non disponibile su questo telefono.')), stop: () => undefined }
  const recognition = new Ctor()
  recognition.lang = 'it-IT'
  recognition.interimResults = false
  recognition.maxAlternatives = 1
  const promise = new Promise<string>((resolve, reject) => {
    let done = false
    recognition.onresult = (event) => {
      done = true
      resolve(String(event.results[0]?.[0]?.transcript ?? ''))
    }
    recognition.onerror = (event) => {
      done = true
      reject(
        new Error(
          event.error === 'not-allowed'
            ? 'Microfono non autorizzato: consenti l’accesso nelle impostazioni del browser.'
            : event.error === 'no-speech'
              ? 'Non ho sentito niente: riprova parlando vicino al telefono.'
              : 'Non ho capito: riprova o scegli con i pulsanti.'
        )
      )
    }
    recognition.onend = () => {
      if (!done) reject(new Error('Non ho sentito niente: riprova parlando vicino al telefono.'))
    }
  })
  recognition.start()
  return { promise, stop: () => recognition.stop() }
}

const CATEGORY_WORDS: Record<ServiceCategory, string[]> = {
  potatura: ['pota', 'potare', 'potatura', 'potatur'],
  trinciatura: ['trincia', 'trinciare', 'trinciatura', 'erba', 'pulire', 'pulizia', 'sfalcio', 'erbacce'],
  raccolta: ['raccolta', 'raccogliere', 'olive', 'scuotitore', 'scuotere'],
  trattamenti: ['tratta', 'trattamento', 'trattare', 'drone', 'spruzza', 'irrorare', 'rame', 'mosca', 'diserbo'],
  lavorazione: ['ara', 'arare', 'aratura', 'fresa', 'fresare', 'fresatura', 'zappare', 'lavorare la terra', 'lavorazione']
}

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

export interface VoiceIntent {
  text: string
  service: Service | null
  parcel: Parcel | null
  /** 'week' = questa settimana / presto; 'next' = prossima settimana. */
  when: 'week' | 'next' | null
}

/** Capisce servizio, campo e quando da una frase tipo «devo trinciare l’uliveto di Bitetto la settimana prossima». */
export function parseVoiceIntent(text: string, services: Service[], parcels: Parcel[]): VoiceIntent {
  const t = normalize(text)
  let service: Service | null = null
  for (const [category, words] of Object.entries(CATEGORY_WORDS) as [ServiceCategory, string[]][]) {
    if (words.some((word) => t.includes(word))) {
      service = services.find((s) => s.category === category && s.active) ?? null
      if (service) break
    }
  }
  const scored = parcels
    .map((parcel) => {
      const name = normalize(parcel.name)
      const comune = normalize(parcel.comune)
      let score = 0
      if (t.includes(name)) score += 3
      name
        .split(/\s+/)
        .filter((w) => w.length > 3)
        .forEach((word) => {
          if (t.includes(word)) score += 1
        })
      if (comune && t.includes(comune)) score += 1
      if (/olivo|uliv|oliv/.test(t) && parcel.crop.startsWith('olivo')) score += 1
      if (/vign|vite|uva/.test(t) && parcel.crop.startsWith('vite')) score += 1
      return { parcel, score }
    })
    .sort((a, b) => b.score - a.score)
  const parcel = scored[0]?.score ? scored[0].parcel : parcels.length === 1 ? parcels[0] : null
  const when = /prossima settimana|settimana prossima/.test(t)
    ? 'next'
    : /oggi|domani|subito|presto|questa settimana|urgente/.test(t)
      ? 'week'
      : null
  return { text, service, parcel, when }
}
