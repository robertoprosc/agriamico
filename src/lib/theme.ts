export type ThemeMode = 'system' | 'light' | 'dark'
export type TextSize = 'normal' | 'large' | 'xlarge'

const THEME_KEY = 'solco-theme'
const TEXT_KEY = 'solco-text-size'
const BRAND_LIGHT = '#163816'
const BRAND_DARK = '#101C10'

export function getThemeMode(): ThemeMode {
  try {
    const value = localStorage.getItem(THEME_KEY)
    if (value === 'light' || value === 'dark' || value === 'system') return value
  } catch {
    // storage non disponibile (private mode): si resta su "system"
  }
  return 'system'
}

export function getTextSize(): TextSize {
  try {
    const value = localStorage.getItem(TEXT_KEY)
    if (value === 'large' || value === 'xlarge') return value
  } catch {
    // ignora
  }
  return 'normal'
}

export function systemPrefersDark() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
}

/** Applica il tema e lo ricorda. Ritorna se il tema effettivo è scuro. */
export function applyTheme(mode: ThemeMode) {
  const dark = mode === 'dark' || (mode === 'system' && systemPrefersDark())
  const root = document.documentElement
  root.classList.toggle('dark', dark)
  root.style.colorScheme = dark ? 'dark' : 'light'
  try {
    localStorage.setItem(THEME_KEY, mode)
  } catch {
    // ignora: il tema vale comunque per questa sessione
  }
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', dark ? BRAND_DARK : BRAND_LIGHT)
  return dark
}

/** Applica la dimensione del testo e la ricorda. */
export function applyTextSize(size: TextSize) {
  const root = document.documentElement
  if (size === 'normal') root.removeAttribute('data-text-size')
  else root.setAttribute('data-text-size', size)
  try {
    localStorage.setItem(TEXT_KEY, size)
  } catch {
    // ignora
  }
}

/** Segue i cambi di tema di sistema finché l'utente ha scelto "Sistema". */
export function watchSystemTheme() {
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const onChange = () => {
    if (getThemeMode() === 'system') applyTheme('system')
  }
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}