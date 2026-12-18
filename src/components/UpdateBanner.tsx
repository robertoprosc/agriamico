import { useRegisterSW } from 'virtual:pwa-register/react'
import { Icon } from './Icon'

/**
 * Mostra "Nuova versione disponibile · Aggiorna" quando il service worker
 * trova un bundle nuovo. Controlla a intervalli e al ritorno nell'app.
 */
export function UpdateBanner() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return
      const check = () => {
        registration.update().catch(() => undefined)
      }
      check()
      const timer = window.setInterval(check, 60_000)
      const onVisible = () => {
        if (document.visibilityState === 'visible') check()
      }
      document.addEventListener('visibilitychange', onVisible)
      window.addEventListener('focus', check)
      window.addEventListener('beforeunload', () => {
        window.clearInterval(timer)
        document.removeEventListener('visibilitychange', onVisible)
        window.removeEventListener('focus', check)
      })
    }
  })

  if (!needRefresh) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-24 z-[70] mx-auto flex max-w-md items-center gap-3 rounded-md border border-white/15 bg-brand px-4 py-3 text-on-brand shadow-lift sm:bottom-6"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-on-brand/15">
        <Icon name="refresh" size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold">Nuova versione disponibile</p>
        <p className="text-[11px] text-on-brand/80">Aggiorna per vedere le ultime novità.</p>
      </div>
      <button
        type="button"
        onClick={() => updateServiceWorker(true)}
        className="min-h-[40px] shrink-0 rounded-full bg-on-brand px-4 text-[12px] font-bold text-brand"
      >
        Aggiorna
      </button>
      <button
        type="button"
        aria-label="Chiudi avviso"
        onClick={() => setNeedRefresh(false)}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-on-brand/80 hover:bg-on-brand/10"
      >
        <Icon name="close" size={14} />
      </button>
    </div>
  )
}