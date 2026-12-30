import type { CropType, Parcel, Service } from './types'

/**
 * Calendario colturale indicativo per la Puglia (Bari–BAT).
 * È un promemoria, non una prescrizione agronomica: le date vere dipendono
 * dall'annata, dalla varietà e dal consiglio del tecnico.
 */
export interface SeasonTask {
  key: string
  title: string
  /** Mesi 1–12 in cui il lavoro di solito si fa. */
  months: number[]
  /** Codice del servizio prenotabile su Solco, se esiste. */
  serviceCode: string | null
  tip: string
}

const OLIVO: SeasonTask[] = [
  { key: 'potatura', title: 'Potatura', months: [2, 3, 4], serviceCode: 'POTA_MECC', tip: 'Dopo i freddi forti e prima della fioritura.' },
  { key: 'trinciatura-primavera', title: 'Trinciatura erba', months: [4, 5, 6], serviceCode: 'TRINCIATURA', tip: 'Riduce la competizione per l’acqua e il rischio incendi d’estate.' },
  { key: 'trattamento-mosca', title: 'Difesa mosca e occhio di pavone', months: [6, 7, 9], serviceCode: 'DRONE_TRATT', tip: 'Segui i bollettini fitosanitari della zona prima di trattare.' },
  { key: 'pulizia-preraccolta', title: 'Pulizia sotto chioma prima della raccolta', months: [9, 10], serviceCode: 'TRINCIATURA', tip: 'Campo pulito = reti stese più in fretta e meno olive perse.' },
  { key: 'raccolta', title: 'Raccolta olive', months: [10, 11, 12], serviceCode: 'RACCOLTA_OLI', tip: 'Prenota presto: a novembre gli scuotitori sono tutti impegnati.' },
  { key: 'rame', title: 'Trattamento rameico dopo la raccolta', months: [12, 1], serviceCode: 'DRONE_TRATT', tip: 'Protegge le ferite di raccolta e potatura.' }
]

const VITE: SeasonTask[] = [
  { key: 'potatura', title: 'Potatura secca', months: [12, 1, 2], serviceCode: 'POTA_MECC', tip: 'A riposo vegetativo, prima del germogliamento.' },
  { key: 'lavorazione', title: 'Lavorazione interfila', months: [2, 3], serviceCode: 'ARATURA', tip: 'Arieggia il terreno e interra la sostanza organica.' },
  { key: 'trinciatura', title: 'Trinciatura interfila', months: [4, 5, 6], serviceCode: 'TRINCIATURA', tip: 'Mantiene il vigneto pulito e transitabile.' },
  { key: 'difesa', title: 'Difesa peronospora e oidio', months: [4, 5, 6, 7], serviceCode: 'DRONE_TRATT', tip: 'Dopo le piogge il rischio sale: controlla i bollettini.' },
  { key: 'vendemmia', title: 'Vendemmia', months: [8, 9, 10], serviceCode: null, tip: 'Organizza per tempo squadre e conferimento in cantina.' }
]

const SEMINATIVO: SeasonTask[] = [
  { key: 'diserbo', title: 'Diserbo e concimazione in copertura', months: [2, 3], serviceCode: 'DRONE_TRATT', tip: 'Con terreno asciutto e senza vento.' },
  { key: 'mietitura', title: 'Mietitura', months: [6, 7], serviceCode: null, tip: 'Prenota la mietitrebbia con anticipo.' },
  { key: 'aratura', title: 'Aratura / preparazione letto di semina', months: [8, 9, 10], serviceCode: 'ARATURA', tip: 'Dopo le prime piogge il terreno lavora meglio.' }
]

const ALTRO: SeasonTask[] = [
  { key: 'trinciatura', title: 'Trinciatura erba', months: [4, 5, 6], serviceCode: 'TRINCIATURA', tip: 'Campo pulito prima dell’estate: meno rischio incendi.' },
  { key: 'lavorazione', title: 'Lavorazione del terreno', months: [10, 11], serviceCode: 'ARATURA', tip: 'Con il terreno in tempera, né troppo secco né fangoso.' }
]

export const seasonCalendar: Record<CropType, SeasonTask[]> = {
  olivo_tradizionale: OLIVO,
  olivo_intensivo: OLIVO,
  vite_tendone: VITE,
  vite_spalliera: VITE,
  seminativo: SEMINATIVO,
  altro: ALTRO
}

export const monthNames = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic']

export interface SeasonSuggestion {
  id: string
  parcel: Parcel
  task: SeasonTask
  service: Service | null
  /** 'now' = siamo nel periodo; 'soon' = inizia il mese prossimo. */
  when: 'now' | 'soon'
}

/** Lavori del periodo per ogni particella: questo mese e il prossimo. */
export function seasonSuggestions(parcels: Parcel[], services: Service[], today = new Date()): SeasonSuggestion[] {
  const month = today.getMonth() + 1
  const next = (month % 12) + 1
  const out: SeasonSuggestion[] = []
  for (const parcel of parcels) {
    for (const task of seasonCalendar[parcel.crop] ?? ALTRO) {
      const when = task.months.includes(month) ? 'now' : task.months.includes(next) ? 'soon' : null
      if (!when) continue
      out.push({
        id: `${parcel.id}:${task.key}`,
        parcel,
        task,
        service: task.serviceCode ? services.find((s) => s.code === task.serviceCode && s.active) ?? null : null,
        when
      })
    }
  }
  return out.sort((a, b) => (a.when === b.when ? a.parcel.name.localeCompare(b.parcel.name, 'it') : a.when === 'now' ? -1 : 1))
}

/* Promemoria segnati come «fatto» o «non serve» per quest'anno: restano sul dispositivo. */
const DISMISS_KEY = 'solco-season-dismissed'

export function dismissedSeasonIds(year = new Date().getFullYear()): Set<string> {
  try {
    const all = JSON.parse(localStorage.getItem(DISMISS_KEY) ?? '{}') as Record<string, string[]>
    return new Set(all[String(year)] ?? [])
  } catch {
    return new Set()
  }
}

export function dismissSeason(id: string, year = new Date().getFullYear()) {
  try {
    const all = JSON.parse(localStorage.getItem(DISMISS_KEY) ?? '{}') as Record<string, string[]>
    const list = new Set(all[String(year)] ?? [])
    list.add(id)
    // tiene solo l'anno corrente e il precedente
    const kept: Record<string, string[]> = { [String(year)]: [...list] }
    if (all[String(year - 1)]) kept[String(year - 1)] = all[String(year - 1)]
    localStorage.setItem(DISMISS_KEY, JSON.stringify(kept))
  } catch {
    // ignora
  }
}
