import { backend } from './backend'

export type OutboxKind = 'arrived' | 'start' | 'complete' | 'voice'

export interface OutboxItem {
  id: string
  kind: OutboxKind
  bookingId: string
  payload?: Record<string, unknown>
  createdAt: string
}

const KEY = 'solco-outbox'

export function outboxList(): OutboxItem[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as OutboxItem[]
  } catch {
    return []
  }
}

export function outboxPush(item: Omit<OutboxItem, 'id' | 'createdAt'>) {
  const list = outboxList()
  list.push({ ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, createdAt: new Date().toISOString() })
  localStorage.setItem(KEY, JSON.stringify(list))
}

function outboxRemove(ids: string[]) {
  const list = outboxList().filter((item) => !ids.includes(item.id))
  localStorage.setItem(KEY, JSON.stringify(list))
}

/** Invia le azioni in coda. Ritorna quante ne ha sincronizzate. */
export async function flushOutbox(): Promise<number> {
  const items = outboxList()
  if (!items.length || typeof navigator !== 'undefined' && !navigator.onLine) return 0
  const done: string[] = []
  for (const item of items) {
    try {
      if (item.kind === 'arrived') {
        await backend.bookings.arrivedHere(
          item.bookingId,
          Number(item.payload?.lat ?? 0),
          Number(item.payload?.lng ?? 0)
        )
      } else if (item.kind === 'start') {
        await backend.bookings.action(item.bookingId, 'start')
      } else if (item.kind === 'complete') {
        await backend.bookings.action(item.bookingId, 'complete', item.payload)
      } else if (item.kind === 'voice') {
        await backend.bookings.saveVoiceNote(item.bookingId, String(item.payload?.voiceNote ?? ''))
      }
      done.push(item.id)
    } catch {
      // si riprova al prossimo giro
    }
  }
  if (done.length) outboxRemove(done)
  return done.length
}