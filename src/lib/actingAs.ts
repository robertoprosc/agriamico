let current: string | null = null
try {
  current = localStorage.getItem('solco-acting') || null
} catch {
  current = null
}

const listeners = new Set<(value: string | null) => void>()

/** Azienda per conto della quale si sta operando (delega familiare). */
export function getActingAs() {
  return current
}

export function setActingAs(value: string | null) {
  current = value
  try {
    if (value) localStorage.setItem('solco-acting', value)
    else localStorage.removeItem('solco-acting')
  } catch {
    // ignora
  }
  listeners.forEach((listener) => listener(value))
}

export function onActingAsChange(listener: (value: string | null) => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}