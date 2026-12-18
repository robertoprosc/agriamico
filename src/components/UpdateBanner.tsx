import { useEffect, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Icon } from './Icon'

/**
 * Mostra "Nuova versione disponibile · Aggiorna" quando il service worker
 * trova un bundle nuovo oppure quando l'index.html online ha una build diversa.
 */
export function UpdateBanner() {
  const [remoteNewer, setRemoteNewer] = useState(false)
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null)
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      registrationRef.current = registration ?? null
    }
  })

  useEffect(() => {
    let cancelled = false
    const checkRemote = async () => {
      try {
        const response = await fetch(`/index.html?t=${Date.now()}`, { cache: 'no-store' })
        if (!response.ok) return
        const html = await response.text()
        const match = html.match(/name="app-build" content="([^"]+)"/)
        if (!cancelled && match && match[1] !== __APP_BUILD__) setRemoteNewer(true)
      } catch {
        // offline: si riprova al prossimo giro
      }
    }
    const check = () => {
      registrationRef.current?.update().catch(() => undefined)
      void checkRemote()
    }
    const initial = window.setTimeout(check, 1500)
    const timer = window.setInterval(check, 60_000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') check()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', check)
    return () => {
      cancelled = true
      window.clearTimeout(initial)
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', check)
    }
  }, [])

  const show = needRefresh || remoteNewer
  if (!show) return null

  const applyUpdate = async () => {
    if (needRefresh) {
      void updateServiceWorker(true)
      return
    }
    try {
      const registrations = await navigator.serviceWorker.getRegistrations()
      await Promise.all(registrations.map((registration) => registration.unregister()))
      if ('caches' in window) {
        const keys = await caches.keys()
        await Promise.all(keys.map((key) => caches.delete(key)))
      }
    } catch {
      // si ricarica comunque
    }
    window.location.reload()
  }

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
        onClick={() => void applyUpdate()}
        className="min-h-[40px] shrink-0 rounded-full bg-on-brand px-4 text-[12px] font-bold text-brand"
      >
        Aggiorna
      </button>
      <button
        type="button"
        aria-label="Chiudi avviso"
        onClick={() => {
          setRemoteNewer(false)
          setNeedRefresh(false)
        }}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-on-brand/80 hover:bg-on-brand/10"
      >
        <Icon name="close" size={14} />
      </button>
    </div>
  )
}