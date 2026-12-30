import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { homeForRole, useAuth } from '../auth/AuthProvider'
import { backend } from '../lib/backend'
import { initials, roleLabels } from '../lib/format'
import { getActingAs, onActingAsChange, setActingAs } from '../lib/actingAs'
import { flushOutbox, onOutboxChange, outboxList } from '../lib/outbox'
import { useOnline } from '../lib/useOnline'
import { Icon, type IconName } from './Icon'
import { Badge, Button, cn, useToast } from './ui'
import { useConfirm } from './confirm'

interface NavItem {
  to: string
  label: string
  shortLabel: string
  icon: IconName
  end?: boolean
}

const navByRole: Record<string, NavItem[]> = {
  committente: [
    { to: '/c', label: 'Home', shortLabel: 'Home', icon: 'leaf', end: true },
    { to: '/c/parcels', label: 'I miei terreni', shortLabel: 'Terreni', icon: 'map' },
    { to: '/c/bookings', label: 'Interventi', shortLabel: 'Lavori', icon: 'calendar' },
    { to: '/c/quaderno', label: 'Quaderno', shortLabel: 'Quaderno', icon: 'clipboard' },
    { to: '/c/invoices', label: 'Fatture SDI', shortLabel: 'Fatture', icon: 'file' }
  ],
  contoterzista: [
    { to: '/o', label: 'Bacheca', shortLabel: 'Bacheca', icon: 'list', end: true },
    { to: '/o/agenda', label: 'Agenda e clienti', shortLabel: 'Agenda', icon: 'calendar' },
    { to: '/o/jobs', label: 'Cantieri Solco', shortLabel: 'Cantieri', icon: 'tractor' },
    { to: '/o/machines', label: 'Mezzi', shortLabel: 'Mezzi', icon: 'truck' },
    { to: '/o/earnings', label: 'Incassi', shortLabel: 'Incassi', icon: 'euro' }
  ],
  admin: [
    { to: '/a', label: 'Overview', shortLabel: 'KPI', icon: 'chart', end: true },
    { to: '/a/bookings', label: 'Prenotazioni', shortLabel: 'Prenot.', icon: 'calendar' },
    { to: '/a/pricing', label: 'Pricing', shortLabel: 'Pricing', icon: 'euro' },
    { to: '/a/users', label: 'Utenti', shortLabel: 'Utenti', icon: 'users' }
  ]
}

export function AppShell() {
  const { profile, signOut, isDemo } = useAuth()
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const unread = useQuery({
    queryKey: ['notifications-unread'],
    queryFn: () => backend.notifications.unreadCount(),
    refetchInterval: 30_000
  })
  const company = useQuery({ queryKey: ['company', profile?.id], queryFn: () => backend.company.people(), enabled: Boolean(profile) })
  const [acting, setActing] = useState<string | null>(getActingAs())
  const [outboxCount, setOutboxCount] = useState(() => outboxList().length)
  const online = useOnline()
  const navigate = useNavigate()
  const { toast } = useToast()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const offOutbox = onOutboxChange((items) => setOutboxCount(items.length))
    const tryFlush = async () => {
      if (!navigator.onLine || outboxList().length === 0) return
      const done = await flushOutbox()
      if (done) {
        await queryClient.invalidateQueries()
        toast(
          done === 1 ? 'Connessione tornata: 1 azione di cantiere inviata.' : `Connessione tornata: ${done} azioni di cantiere inviate.`,
          'success'
        )
      }
    }
    const onOnline = () => void tryFlush()
    window.addEventListener('online', onOnline)
    // All'apertura e poi ogni 30 s: copre reti «a singhiozzo» che non emettono l'evento online.
    void tryFlush()
    const timer = window.setInterval(() => void tryFlush(), 30_000)
    const offActing = onActingAsChange((value) => setActing(value))
    return () => {
      offOutbox()
      window.removeEventListener('online', onOnline)
      window.clearInterval(timer)
      offActing()
    }
  }, [queryClient, toast])

  // Azienda selezionata non più collegata (accesso revocato o altro account): si torna a «Me stesso».
  useEffect(() => {
    if (!company.data || !acting) return
    if (!company.data.companies.some((entry) => entry.ownerId === acting)) {
      setActingAs(null)
      void queryClient.invalidateQueries()
    }
  }, [company.data, acting, queryClient])

  const switchCompany = (value: string) => {
    const next = value || null
    setActingAs(next)
    setActing(next)
    void queryClient.invalidateQueries()
    toast(next ? 'Stai operando per l’azienda selezionata.' : 'Tornato al tuo profilo.', 'success')
  }

  const syncNow = async () => {
    if (!navigator.onLine) {
      toast('Ancora senza rete: le azioni partiranno da sole appena torna il segnale.', 'info')
      return
    }
    const done = await flushOutbox()
    const left = outboxList()
    if (done) await queryClient.invalidateQueries()
    if (left.length === 0) toast(done === 1 ? '1 azione sincronizzata.' : `${done} azioni sincronizzate.`, 'success')
    else toast(left[0].lastError ?? 'Alcune azioni non sono partite: riprova tra poco.', 'error')
  }

  useEffect(() => {
    if (!menuOpen) return
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [menuOpen])

  useEffect(() => {
    const el = mainRef.current
    if (!el) return
    let startY = 0
    const onStart = (event: TouchEvent) => {
      startY = event.touches[0]?.clientY ?? 0
    }
    const onMove = (event: TouchEvent) => {
      const y = event.touches[0]?.clientY ?? 0
      const atTop = el.scrollTop <= 0
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1
      const pullingDown = y > startY
      const pushingUp = y < startY
      if ((atTop && pullingDown) || (atBottom && pushingUp)) {
        if (event.cancelable) event.preventDefault()
      }
    }
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
    }
  }, [profile])

  if (!profile) return null
  const items = navByRole[profile.role] ?? []
  const profilePath =
    profile.role === 'contoterzista' ? '/o/profile' : profile.role === 'committente' ? '/c/profile' : null

  async function handleReset() {
    if (!backend.demo) return
    if (
      !(await confirm({
        title: 'Ripristinare i dati demo?',
        body: 'Le modifiche fatte su questo browser andranno perse.',
        confirmLabel: 'Ripristina',
        tone: 'danger'
      }))
    )
      return
    await backend.demo.reset()
    toast('Dati demo ripristinati.', 'success')
    setMenuOpen(false)
    window.location.reload()
  }

  return (
    <div className="fixed inset-0 flex min-h-0 flex-col overflow-hidden bg-surface">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-[100] focus:rounded-full focus:bg-on-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary"
      >
        Vai al contenuto
      </a>
      <header className="on-dark sticky top-0 z-40 shrink-0 border-b border-white/10 bg-brand pt-[env(safe-area-inset-top)] text-on-brand shadow-header">
        <div className="mx-auto flex w-full max-w-[1320px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <NavLink to={homeForRole(profile.role)} className="flex shrink-0 items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-on-brand text-brand">
                <Icon name="leaf" size={19} />
              </span>
              <span className="font-display text-[21px] font-semibold tracking-[-0.02em] text-on-brand">Solco</span>
            </NavLink>

            <nav aria-label="Navigazione principale" className="hidden items-center gap-1 lg:flex">
              {items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors duration-state',
                      isActive
                        ? 'bg-on-brand/15 text-on-brand'
                        : 'text-on-brand/70 hover:bg-on-brand/10 hover:text-on-brand'
                    )
                  }
                >
                  <Icon name={item.icon} size={16} />
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {(company.data?.companies.length ?? 0) > 0 && (
              <select
                aria-label="Operi per"
                value={acting ?? ''}
                onChange={(event) => switchCompany(event.target.value)}
                className="hidden max-w-[160px] rounded-full border border-on-brand/20 bg-on-brand/10 px-2.5 py-2 text-[12px] font-semibold text-on-brand sm:block"
              >
                <option value="">Me stesso</option>
                {company.data!.companies.map((entry) => (
                  <option key={entry.ownerId} value={entry.ownerId}>
                    {entry.ownerName}
                  </option>
                ))}
              </select>
            )}
            {outboxCount > 0 && (
              <button
                type="button"
                onClick={() => void syncNow()}
                className="hidden items-center gap-1.5 rounded-full bg-warning/20 px-3 py-2 text-[11px] font-semibold text-warning sm:flex"
              >
                <Icon name="cloud-off" size={13} />
                {outboxCount} da sincronizzare
              </button>
            )}
            <NavLink
              to="/notifications"
              aria-label={unread.data ? `Notifiche, ${unread.data} non lette` : 'Notifiche'}
              className="relative flex h-11 w-11 items-center justify-center rounded-full border border-on-brand/20 bg-on-brand/10 text-on-brand transition-colors hover:bg-on-brand/15"
            >
              <Icon name="bell" size={18} />
              {!!unread.data && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-secondary px-1 text-[10px] font-bold text-on-secondary">
                  {unread.data > 9 ? '9+' : unread.data}
                </span>
              )}
            </NavLink>
            {!online && (
              <Badge tone="error" icon="cloud-off" className="hidden sm:inline-flex">
                Offline
              </Badge>
            )}
            {isDemo && (
              <span className="hidden sm:inline-flex">
                <Badge tone="warning" icon="sparkles">
                  Demo locale
                </Badge>
              </span>
            )}
            {profile.role === 'committente' && (
              <Button
                size="sm"
                variant="cream"
                icon="plus"
                className="hidden sm:inline-flex"
                onClick={() => navigate('/c/parcels/new')}
              >
                Nuovo intervento
              </Button>
            )}
            {profile.role === 'committente' && (
              <NavLink
                to="/c/parcels/new"
                aria-label="Nuovo intervento"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-on-secondary shadow-soft sm:hidden"
              >
                <Icon name="plus" size={19} />
              </NavLink>
            )}

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label={`Menu account · ${profile.companyName ?? profile.fullName}`}
                className="flex min-h-[44px] items-center gap-2 rounded-full border border-on-brand/20 bg-on-brand/10 py-1 pl-1 pr-2.5 text-left transition-colors hover:bg-on-brand/15"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-on-brand text-[11px] font-bold text-brand">
                  {initials(profile.fullName)}
                </span>
                <span className="hidden min-w-0 sm:block">
                  <span className="block max-w-[130px] truncate text-[12px] font-semibold leading-tight text-on-brand">
                    {profile.companyName ?? profile.fullName}
                  </span>
                  <span className="block text-[10px] leading-tight text-on-brand/70">{roleLabels[profile.role]}</span>
                </span>
                <Icon name="chevron-down" size={14} className="text-on-brand/70" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="animate-fade-up absolute right-0 top-12 z-50 w-64 overflow-hidden rounded-md border border-hairline bg-surface-lowest shadow-lift"
                >
                  <div className="border-b border-hairline bg-surface-low px-4 py-3">
                    <p className="text-[13px] font-bold text-ink">{profile.fullName}</p>
                    <p className="truncate text-[11px] text-muted">{profile.email}</p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <Badge tone="primary">{roleLabels[profile.role]}</Badge>
                      {isDemo && <Badge tone="warning">demo1234</Badge>}
                    </div>
                  </div>
                  {(company.data?.companies.length ?? 0) > 0 && (
                    <label className="block border-b border-hairline px-4 py-2.5 sm:hidden">
                      <span className="text-[11px] text-muted">Operi per</span>
                      <select
                        value={acting ?? ''}
                        onChange={(event) => switchCompany(event.target.value)}
                        className="field-input mt-1"
                      >
                        <option value="">Me stesso</option>
                        {company.data!.companies.map((entry) => (
                          <option key={entry.ownerId} value={entry.ownerId}>
                            {entry.ownerName}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {outboxCount > 0 && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false)
                        void syncNow()
                      }}
                      className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px] font-semibold text-warning hover:bg-surface-low"
                    >
                      <Icon name="cloud-off" size={16} />
                      {outboxCount} azioni da sincronizzare
                    </button>
                  )}
                  {profilePath && (
                    <NavLink
                      to={profilePath}
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-[13px] text-ink hover:bg-surface-low"
                    >
                      <Icon name="user" size={16} />
                      Profilo e dati aziendali
                    </NavLink>
                  )}
                  {profile.role === 'contoterzista' && (
                    <NavLink
                      to="/o/profile"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-[13px] text-ink hover:bg-surface-low"
                    >
                      <Icon name="pin" size={16} />
                      Base operativa e raggio
                    </NavLink>
                  )}
                  {isDemo && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleReset()}
                      className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px] text-ink hover:bg-surface-low"
                    >
                      <Icon name="refresh" size={16} />
                      Ripristina dati demo
                    </button>
                  )}
                  <NavLink
                    to="/aiuto"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 px-4 py-2.5 text-[13px] text-ink hover:bg-surface-low"
                  >
                    <Icon name="info" size={16} />
                    Come funziona e aiuto
                  </NavLink>
                  <NavLink
                    to="/settings"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 border-t border-hairline px-4 py-2.5 text-[13px] text-ink hover:bg-surface-low"
                  >
                    <Icon name="settings" size={16} />
                    Impostazioni
                  </NavLink>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      // La delega è legata a chi usa il telefono: non deve passare al prossimo account.
                      setActingAs(null)
                      void signOut().then(() => navigate('/login'))
                    }}
                    className="flex w-full items-center gap-2 border-t border-hairline px-4 py-2.5 text-left text-[13px] font-semibold text-error hover:bg-error-container/40"
                  >
                    <Icon name="logout" size={16} />
                    Esci
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {!online ? (
          <div role="status" className="flex items-center justify-center gap-2 bg-warning px-4 py-1.5 text-center text-[11px] font-semibold text-white">
            <Icon name="cloud-off" size={13} className="shrink-0" />
            {profile?.role === 'contoterzista'
              ? `Senza rete: arrivo, avvio e fine lavoro restano in coda e partono da soli${outboxCount ? ` · ${outboxCount} in attesa` : ''}.`
              : 'Sei offline: le modifiche ripartono quando torna la connessione.'}
          </div>
        ) : (
          outboxCount > 0 && (
            <button
              type="button"
              onClick={() => void syncNow()}
              className="flex w-full items-center justify-center gap-2 bg-warning/15 px-4 py-1.5 text-[11px] font-semibold text-warning sm:hidden"
            >
              <Icon name="refresh" size={13} />
              {outboxCount === 1 ? '1 azione da sincronizzare' : `${outboxCount} azioni da sincronizzare`} · tocca per inviare
            </button>
          )
        )}
      </header>

      <main
        ref={mainRef}
        id="main"
        tabIndex={-1}
        className="mx-auto min-h-0 w-full max-w-[1320px] flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-4 pb-6 pt-5 sm:px-6 sm:pb-8 sm:pt-6"
      >
        <Outlet />
      </main>

      <footer className="mx-auto hidden w-full max-w-[1320px] shrink-0 px-6 pb-6 text-[10px] leading-relaxed text-muted sm:block">
        Solco MVP · Servizio chiavi in mano con mezzo e operatore (Art. 2222 c.c.) · Pagamenti e garanzia simulati in
        questa fase. {isDemo && 'Dati dimostrativi salvati solo su questo browser.'}
      </footer>

      <nav
        aria-label="Navigazione mobile"
        className="z-40 shrink-0 border-t border-hairline bg-surface-lowest/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-12px_30px_-26px_rgba(22,56,22,0.65)] backdrop-blur lg:hidden"
      >
        <div className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex min-h-[58px] flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors',
                  isActive ? 'text-primary' : 'text-muted'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      'flex h-8 w-12 items-center justify-center rounded-full transition-colors duration-state',
                      isActive ? 'bg-primary text-on-primary' : 'bg-transparent'
                    )}
                  >
                    <Icon name={item.icon} size={19} />
                  </span>
                  {item.shortLabel}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}