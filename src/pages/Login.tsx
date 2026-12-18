import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { homeForRole, useAuth } from '../auth/AuthProvider'
import { DEMO_PASSWORD } from '../lib/demoDb'
import { Icon } from '../components/Icon'
import { Badge, Button, Field, cn } from '../components/ui'
import { AssistedRequestForm } from '../components/AssistedRequestForm'

const quickAccounts = [
  { email: 'committente1@test.it', name: 'Marco Leone', company: 'Tenuta Leone', role: 'Proprietario', region: 'Bitetto / Bitonto' },
  { email: 'committente2@test.it', name: 'Anna De Nicolò', company: 'Masseria De Nicolò', role: 'Proprietario', region: 'Terlizzi' },
  { email: 'operatore1@test.it', name: 'Giuseppe Rizzi', company: 'Agromec Bitonto Srl', role: 'Contoterzista', region: 'Bitonto · 35 km' },
  { email: 'operatore2@test.it', name: 'Teresa Lorusso', company: 'Terlizzi Servizi Agricoli', role: 'Contoterzista', region: 'Terlizzi · 30 km' },
  { email: 'admin@test.it', name: 'Admin Solco', company: 'Solco', role: 'Admin', region: 'Back-office' }
]

export default function LoginPage() {
  const { profile, loading, signIn, isDemo, resetPassword } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'owner' | 'contractor'>('owner')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [resetNote, setResetNote] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [showAssist, setShowAssist] = useState(false)

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface">
        <Icon name="loader" size={24} className="animate-spin text-primary" />
      </div>
    )
  }
  if (profile) return <Navigate to={homeForRole(profile.role)} replace />

  async function doLogin(nextEmail: string, nextPassword: string) {
    setError(null)
    setBusy(nextEmail)
    const message = await signIn(nextEmail, nextPassword)
    setBusy(null)
    if (message) {
      setError(message)
      return
    }
    navigate('/')
  }

  async function handleReset() {
    setError(null)
    setResetNote(null)
    if (!email.trim()) {
      setError('Scrivi prima la tua email, poi tocca “Password dimenticata?”.')
      return
    }
    setBusy('reset')
    const message = await resetPassword(email.trim())
    setBusy(null)
    if (message) setError(message)
    else setResetNote('Ti abbiamo inviato un’email con il link per reimpostare la password.')
  }

  const accounts = quickAccounts.filter((account) =>
    mode === 'owner' ? account.role === 'Proprietario' : account.role === 'Contoterzista'
  )

  return (
    <div className="grid min-h-screen grid-cols-1 bg-surface lg:grid-cols-12">
      <section className="relative hidden overflow-hidden bg-brand p-10 text-on-brand lg:col-span-5 lg:flex lg:flex-col lg:justify-between xl:p-12">
        <div
          className="pointer-events-none absolute inset-0 opacity-90"
          style={{
            background:
              'radial-gradient(120% 80% at 15% 5%, rgba(169,209,162,0.20), transparent 55%), radial-gradient(90% 60% at 90% 90%, rgba(200,90,50,0.24), transparent 60%)'
          }}
        />
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.16]"
          viewBox="0 0 400 700"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {Array.from({ length: 9 }).map((_, i) => (
            <path
              key={i}
              d={`M-20 ${120 + i * 62} C 90 ${70 + i * 62}, 180 ${190 + i * 62}, 420 ${100 + i * 62}`}
              fill="none"
              stroke="#D3FCCA"
              strokeWidth="1.2"
            />
          ))}
          <circle cx="290" cy="210" r="70" fill="none" stroke="#FFDBCF" strokeWidth="1.2" strokeDasharray="4 7" />
        </svg>

        <div className="relative z-10 flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-on-brand text-brand">
            <Icon name="leaf" size={22} />
          </span>
          <span className="font-display text-[24px] font-semibold">Solco</span>
        </div>

        <div className="relative z-10 max-w-lg space-y-4">
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-on-primary-container">
            Managed marketplace agromeccanico · Puglia
          </span>
          <h1 className="font-display text-[42px] font-semibold leading-[1.03] tracking-[-0.8px] xl:text-[50px]">
            Meccanizzazione chiavi in mano per il tuo terreno.
          </h1>
          <p className="max-w-md text-[15px] leading-relaxed text-on-primary-container">
            Collega le particelle, ricevi un preventivo parametrico istantaneo e prenota contoterzisti abilitati con
            importo in garanzia e fattura elettronica SDI.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <span className="rounded-full border border-on-brand/25 px-3 py-1.5 text-[11px] font-semibold">
              Preventivo trasparente
            </span>
            <span className="rounded-full border border-on-brand/25 px-3 py-1.5 text-[11px] font-semibold">
              Garanzia simulata
            </span>
            <span className="rounded-full border border-on-brand/25 px-3 py-1.5 text-[11px] font-semibold">
              Prova foto in campo
            </span>
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-2 gap-6 border-t border-on-brand/15 pt-5">
          <div>
            <p className="font-body text-[17px] font-bold">Art. 2222 c.c.</p>
            <p className="text-[12px] text-on-primary-container">Contratto d’opera tracciato al 100%</p>
          </div>
          <div>
            <p className="font-body text-[17px] font-bold">Garanzia + SDI</p>
            <p className="text-[12px] text-on-primary-container">Paghi solo a lavoro verificato</p>
          </div>
        </div>
      </section>

      <main className="flex items-center justify-center px-4 py-8 sm:px-8 lg:col-span-7">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-on-primary">
              <Icon name="leaf" size={21} />
            </span>
            <span className="font-display text-[24px] font-semibold text-primary">Solco</span>
          </div>

          <div className="rounded-lg bg-surface-lowest p-6 shadow-soft sm:p-7">
            <div className="space-y-1">
              <h2 className="font-display text-[30px] font-semibold leading-tight tracking-[-0.3px] text-ink">
                Accedi a Solco
              </h2>
              <p className="text-[13px] text-muted">
                Accesso riservato agli account abilitati. Nessuna registrazione pubblica.
              </p>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-1 rounded-full bg-surface-low p-1" role="tablist" aria-label="Tipo di profilo">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'owner'}
                onClick={() => setMode('owner')}
                className={cn(
                  'rounded-full py-2 text-[13px] font-semibold transition-colors duration-state',
                  mode === 'owner' ? 'bg-primary text-on-primary' : 'text-muted hover:text-ink'
                )}
              >
                Proprietario
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'contractor'}
                onClick={() => setMode('contractor')}
                className={cn(
                  'rounded-full py-2 text-[13px] font-semibold transition-colors duration-state',
                  mode === 'contractor' ? 'bg-primary text-on-primary' : 'text-muted hover:text-ink'
                )}
              >
                Contoterzista
              </button>
            </div>

            <button
              type="button"
              disabled
              title="Disponibile in fase 2"
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-full border border-hairline-strong bg-surface-low px-4 py-2.5 text-[13px] font-semibold text-muted"
            >
              <Icon name="lock" size={16} />
              SPID / CIE e import AGEA
              <span className="rounded-full bg-surface-high px-2 py-0.5 text-[9px] uppercase tracking-wide">fase 2</span>
            </button>

            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-outline-variant" />
              <span className="text-[11px] font-semibold text-muted">oppure email e password</span>
              <span className="h-px flex-1 bg-outline-variant" />
            </div>

            <form
              className="space-y-3.5"
              onSubmit={(e) => {
                e.preventDefault()
                void doLogin(email, password)
              }}
            >
              <Field label="Email aziendale" required>
                <input
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nome@azienda.it"
                  className="field-input"
                />
              </Field>
              <Field label="Password" required>
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Inserisci la password"
                  className="field-input"
                />
              </Field>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleReset()}
                  disabled={busy === 'reset'}
                  className="text-[12px] font-semibold text-primary underline-offset-4 hover:underline disabled:opacity-50"
                >
                  Password dimenticata?
                </button>
              </div>

              {resetNote && (
                <div role="status" className="flex items-start gap-2 rounded-sm bg-success/15 px-3 py-2 text-[12px] text-success">
                  <Icon name="check-circle" size={15} className="mt-0.5 shrink-0" />
                  <span>{resetNote}</span>
                </div>
              )}

              {error && (
                <div role="alert" className="flex items-start gap-2 rounded-sm bg-error-container px-3 py-2 text-[12px] text-on-error-container">
                  <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <Button type="submit" block size="lg" icon="arrow-right" loading={Boolean(busy)}>
                Entra
              </Button>
            </form>

            <div className="mt-4 border-t border-hairline pt-4 text-center">
              <p className="text-[11px] text-muted">Non riesci a usare l’app?</p>
              <button
                type="button"
                onClick={() => setShowAssist(true)}
                className="mt-1 inline-flex min-h-[44px] items-center gap-2 text-[13px] font-semibold text-primary underline-offset-4 hover:underline"
              >
                <Icon name="phone" size={15} />
                Fatti richiamare: prenotiamo noi per te
              </button>
            </div>

            <AssistedRequestForm open={showAssist} onClose={() => setShowAssist(false)} />

            {isDemo && (
              <div className="mt-6 border-t border-outline-variant pt-4">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Account demo</p>
                  <Badge tone="warning" icon="sparkles">
                    password {DEMO_PASSWORD}
                  </Badge>
                </div>
                <div className="mt-2.5 space-y-1.5">
                  {accounts.map((account) => (
                    <button
                      key={account.email}
                      type="button"
                      disabled={!!busy}
                      onClick={() => void doLogin(account.email, DEMO_PASSWORD)}
                      className="flex w-full items-center justify-between gap-3 rounded-sm border border-hairline-strong bg-surface-lowest px-3 py-2 text-left transition-colors hover:border-primary/40 hover:bg-surface-low disabled:opacity-50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[12px] font-bold text-ink">
                          {account.name} · {account.company}
                        </span>
                        <span className="block text-[10px] text-muted">{account.role} · {account.region}</span>
                      </span>
                      {busy === account.email ? (
                        <Icon name="loader" size={15} className="animate-spin text-primary" />
                      ) : (
                        <Icon name="arrow-right" size={15} className="shrink-0 text-primary" />
                      )}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => void doLogin('admin@test.it', DEMO_PASSWORD)}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-sm px-3 py-1.5 text-[11px] font-semibold text-muted hover:bg-surface-low hover:text-primary"
                >
                  <Icon name="shield" size={13} />
                  Accedi al back-office admin
                </button>
              </div>
            )}

            <p className="mt-5 text-center text-[10px] leading-relaxed text-muted">
              Ambiente MVP: pagamenti, garanzia e fatturazione SDI sono simulati. I dati demo restano su questo browser.
            </p>
          </div>

          <p className="mt-4 text-center text-[10px] text-muted">
            Solco · servizio chiavi in mano con mezzo e operatore · Art. 2222 c.c.
          </p>
        </div>
      </main>
    </div>
  )
}