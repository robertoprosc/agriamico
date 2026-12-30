import { backend, isDemo } from './backend'

/**
 * Coda locale delle azioni di cantiere fatte senza rete.
 * Le azioni dello stesso intervento si inviano in ordine: se una fallisce,
 * le successive dello stesso intervento aspettano il giro dopo.
 */
export type OutboxKind = 'arrived' | 'event' | 'start' | 'complete' | 'voice'

export interface OutboxItem {
  id: string
  kind: OutboxKind
  bookingId: string
  payload?: Record<string, unknown>
  createdAt: string
  attempts?: number
  lastError?: string | null
}

const KEY = 'solco-outbox'
const listeners = new Set<(items: OutboxItem[]) => void>()
let flushing: Promise<number> | null = null

export function outboxList(): OutboxItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(parsed) ? (parsed as OutboxItem[]) : []
  } catch {
    return []
  }
}

function write(list: OutboxItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // memoria piena: la coda resta quella in RAM per questa sessione
  }
  listeners.forEach((listener) => listener(list))
}

export function onOutboxChange(listener: (items: OutboxItem[]) => void) {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) listener(outboxList())
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function outboxPush(item: Omit<OutboxItem, 'id' | 'createdAt'>) {
  const list = outboxList()
  // Evita doppioni dello stesso passo (es. due tocchi su «Sono arrivato» senza rete).
  const duplicate = list.some(
    (existing) =>
      existing.bookingId === item.bookingId &&
      existing.kind === item.kind &&
      existing.kind !== 'voice' &&
      (existing.kind !== 'event' || existing.payload?.type === item.payload?.type)
  )
  if (duplicate) return
  list.push({
    ...item,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    attempts: 0,
    lastError: null
  })
  write(list)
}

/** Azioni ancora da inviare per un intervento. */
export function outboxFor(bookingId: string) {
  return outboxList().filter((item) => item.bookingId === bookingId)
}

export function outboxDiscard(id: string) {
  write(outboxList().filter((item) => item.id !== id))
}

/**
 * Le foto scattate senza rete sono salvate come data URL: prima di chiudere il lavoro
 * vanno caricate nello storage. Il percorso caricato viene scritto subito nella coda,
 * così un nuovo tentativo non ricarica due volte la stessa foto.
 */
async function uploadPendingPhotos(item: OutboxItem, paths: string[]) {
  if (isDemo) return paths
  const result: string[] = []
  for (const path of paths) {
    if (!path.startsWith('data:')) {
      result.push(path)
      continue
    }
    const blob = await (await fetch(path)).blob()
    const file = new File([blob], `campo-${Date.now()}.jpg`, { type: blob.type || 'image/jpeg' })
    result.push(await backend.photos.upload(file, `b/${item.bookingId}`))
    const list = outboxList().map((entry) =>
      entry.id === item.id
        ? { ...entry, payload: { ...entry.payload, photoPaths: [...result, ...paths.slice(result.length)] } }
        : entry
    )
    write(list)
  }
  return result
}

async function send(item: OutboxItem) {
  if (item.kind === 'arrived') {
    await backend.bookings.arrivedHere(item.bookingId, Number(item.payload?.lat ?? 0), Number(item.payload?.lng ?? 0))
  } else if (item.kind === 'event') {
    await backend.bookings.logEvent(item.bookingId, String(item.payload?.type ?? 'note'), { offline_at: item.createdAt })
  } else if (item.kind === 'start') {
    await backend.bookings.action(item.bookingId, 'start', { offline_at: item.createdAt })
  } else if (item.kind === 'complete') {
    const payload: Record<string, unknown> = { ...(item.payload ?? {}), offline_at: item.createdAt }
    if (Array.isArray(payload.photoPaths)) {
      payload.photoPaths = await uploadPendingPhotos(item, payload.photoPaths as string[])
    }
    await backend.bookings.action(item.bookingId, 'complete', payload)
  } else if (item.kind === 'voice') {
    await backend.bookings.saveVoiceNote(item.bookingId, String(item.payload?.voiceNote ?? ''))
  }
}

async function runFlush(): Promise<number> {
  const items = outboxList()
  if (!items.length || (typeof navigator !== 'undefined' && !navigator.onLine)) return 0
  const done = new Set<string>()
  const blocked = new Set<string>()
  const failed = new Map<string, string>()
  for (const item of items) {
    if (blocked.has(item.bookingId)) continue
    try {
      await send(item)
      done.add(item.id)
    } catch (error) {
      blocked.add(item.bookingId)
      failed.set(item.id, error instanceof Error ? error.message : String(error))
    }
  }
  if (done.size || failed.size) {
    // Rilegge la coda: nel frattempo potrebbero essere state aggiunte azioni.
    const next = outboxList()
      .filter((item) => !done.has(item.id))
      .map((item) =>
        failed.has(item.id)
          ? { ...item, attempts: (item.attempts ?? 0) + 1, lastError: failed.get(item.id) ?? null }
          : item
      )
    write(next)
  }
  return done.size
}

/** Invia le azioni in coda. Ritorna quante ne ha sincronizzate. */
export function flushOutbox(): Promise<number> {
  if (!flushing) {
    flushing = runFlush().finally(() => {
      flushing = null
    })
  }
  return flushing
}
