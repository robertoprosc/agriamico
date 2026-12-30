import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthProvider'
import { backend } from '../lib/backend'
import { Button, Card, PageHeader, Section, Badge, cn, useToast } from '../components/ui'
import { useConfirm } from '../components/confirm'
import { Icon, type IconName } from '../components/Icon'
import { isDemo } from '../lib/backend'
import { roleLabels } from '../lib/format'
import { applyTextSize, applyTheme, getTextSize, getThemeMode, type TextSize, type ThemeMode } from '../lib/theme'

function CompanySection() {
  const { profile } = useAuth()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const confirm = useConfirm()
  const people = useQuery({ queryKey: ['company', profile?.id], queryFn: () => backend.company.people() })
  const [role, setRole] = useState<'admin' | 'field'>('admin')
  const [code, setCode] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [busy, setBusy] = useState(false)

  if (!profile) return null

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['company'] })
    await queryClient.invalidateQueries()
  }

  const invite = async () => {
    setBusy(true)
    try {
      const generated = await backend.company.invite(role)
      setCode(generated)
      await refresh()
      toast(`Codice invito: ${generated}`, 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Invito non creato.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const join = async () => {
    setBusy(true)
    try {
      await backend.company.accept(joinCode)
      setJoinCode('')
      await refresh()
      toast('Sei collegato all’azienda: la trovi nel menu in alto.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Codice non accettato.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (memberId: string, name: string, ownerId?: string) => {
    const ok = await confirm({
      title: ownerId ? `Uscire da ${name}?` : 'Togliere l’accesso?',
      body: ownerId
        ? 'Non vedrai più terreni e interventi di questa azienda. Per rientrare ti servirà un nuovo codice.'
        : `${name} non vedrà più i dati dell’azienda.`,
      confirmLabel: ownerId ? 'Esci dall’azienda' : 'Togli accesso',
      tone: 'danger'
    })
    if (!ok) return
    try {
      await backend.company.remove(memberId, ownerId)
      await refresh()
      toast(ownerId ? 'Sei uscito dall’azienda.' : 'Accesso revocato.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Revoca non riuscita.', 'error')
    }
  }

  const data = people.data
  return (
    <Section
      title="Famiglia e delega"
      icon="users"
      description="Chi può operare per conto dell’azienda: il figlio, il coniuge, il fattore."
      className="lg:col-span-2"
    >
      <Card className="grid gap-4 p-4 sm:p-5 lg:grid-cols-2">
        <div>
          <p className="text-[12px] font-bold text-ink">Invita una persona</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <select
              className="field-input max-w-[180px]"
              value={role}
              onChange={(event) => setRole(event.target.value as 'admin' | 'field')}
              aria-label="Ruolo del delegato"
            >
              <option value="admin">Può prenotare e approvare</option>
              <option value="field">Solo campo e foto</option>
            </select>
            <Button size="sm" variant="outline" icon="users" loading={busy} onClick={() => void invite()}>
              Genera codice
            </Button>
          </div>
          {code && (
            <p className="mt-2 rounded-sm bg-surface-variant px-3 py-2 font-mono text-[16px] font-bold tracking-[0.2em] text-primary">
              {code}
            </p>
          )}
          {(data?.members.length ?? 0) > 0 && (
            <ul className="mt-3 space-y-1.5">
              {data!.members.map((member) => (
                <li key={member.id} className="flex items-center justify-between gap-2 text-[12px] text-ink">
                  <span>
                    {member.name} · {member.role === 'admin' ? 'prenota e approva' : 'campo e foto'}
                  </span>
                  <Button size="sm" variant="ghost" icon="close" onClick={() => void remove(member.id, member.name)}>
                    Revoca
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="text-[12px] font-bold text-ink">Unisciti a un’azienda</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              className="field-input max-w-[160px] font-mono uppercase tracking-[0.2em]"
              placeholder="CODICE"
              value={joinCode}
              onChange={(event) => setJoinCode(event.target.value)}
            />
            <Button size="sm" loading={busy} onClick={() => void join()} disabled={joinCode.trim().length < 4}>
              Unisciti
            </Button>
          </div>
          {(data?.companies.length ?? 0) > 0 && (
            <ul className="mt-3 space-y-1.5">
              {data!.companies.map((company) => (
                <li key={company.ownerId} className="flex items-center justify-between gap-2 text-[12px] text-ink">
                  <span>
                    {company.ownerName} · {company.role === 'admin' ? 'prenota e approva' : 'campo e foto'}
                  </span>
                  <Button size="sm" variant="ghost" icon="close" onClick={() => void remove(profile.id, company.ownerName, company.ownerId)}>
                    Esci
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Il delegato vede terreni, interventi e notifiche dell’azienda e può operare per conto tuo; ogni azione resta
            tracciata.
          </p>
        </div>
      </Card>
    </Section>
  )
}

const THEMES: { value: ThemeMode; label: string; hint: string; icon: IconName }[] = [
  { value: 'system', label: 'Sistema', hint: 'Segue le impostazioni del telefono', icon: 'monitor' },
  { value: 'light', label: 'Chiaro', hint: 'Sfondo crema, sempre luminoso', icon: 'sun' },
  { value: 'dark', label: 'Scuro', hint: 'Meno luce, comodo di sera e in campo', icon: 'moon' }
]

const TEXT_SIZES: { value: TextSize; label: string; hint: string; sample: number }[] = [
  { value: 'normal', label: 'Normale', hint: 'Come ora', sample: 15 },
  { value: 'large', label: 'Grande', hint: 'Più leggibile al sole', sample: 19 },
  { value: 'xlarge', label: 'Molto grande', hint: 'Per chi vede poco', sample: 23 }
]

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-hairline py-2.5 last:border-0">
      <dt className="shrink-0 text-[12px] text-muted">{label}</dt>
      <dd className="text-right text-[13px] font-semibold text-ink">{value?.trim() ? value : '—'}</dd>
    </div>
  )
}

export default function SettingsPage() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState<ThemeMode>(getThemeMode)
  const [textSize, setTextSize] = useState<TextSize>(getTextSize)

  if (!profile) return null

  const profilePath =
    profile.role === 'committente' ? '/c/profile' : profile.role === 'contoterzista' ? '/o/profile' : null

  const choose = (value: ThemeMode) => {
    setMode(value)
    applyTheme(value)
  }

  const chooseText = (value: TextSize) => {
    setTextSize(value)
    applyTextSize(value)
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Account"
        title="Impostazioni"
        subtitle="Aspetto dell’app, dati dell’account e sessione. Le preferenze restano su questo dispositivo."
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Section
          title="Aspetto"
          icon="sun"
          description="“Sistema” segue chiaro/scuro del telefono; le altre due scelte restano fisse."
          className="lg:col-span-2"
        >
          <Card className="p-4 sm:p-5">
            <div role="radiogroup" aria-label="Tema dell’interfaccia" className="grid gap-2 sm:grid-cols-3">
              {THEMES.map((theme) => {
                const active = mode === theme.value
                return (
                  <button
                    key={theme.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => choose(theme.value)}
                    className={cn(
                      'flex min-h-[56px] items-start gap-3 rounded-sm border p-3 text-left transition-colors duration-state',
                      active
                        ? 'border-primary bg-surface-variant'
                        : 'border-hairline-strong bg-surface-lowest hover:bg-surface-low'
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
                        active ? 'bg-primary text-on-primary' : 'bg-surface-variant text-primary'
                      )}
                    >
                      <Icon name={theme.icon} size={17} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-bold text-ink">{theme.label}</span>
                      <span className="block text-[11px] leading-snug text-muted">{theme.hint}</span>
                    </span>
                    {active && <Icon name="check-circle" size={16} className="shrink-0 text-primary" />}
                  </button>
                )
              })}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-muted">
              La scelta si applica subito e viene ricordata alla prossima apertura.
            </p>

            <div className="mt-4 border-t border-hairline pt-4">
              <p className="mb-2 text-[12px] font-bold text-ink">Dimensione del testo</p>
              <div role="radiogroup" aria-label="Dimensione del testo" className="grid gap-2 sm:grid-cols-3">
                {TEXT_SIZES.map((size) => {
                  const active = textSize === size.value
                  return (
                    <button
                      key={size.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => chooseText(size.value)}
                      className={cn(
                        'flex min-h-[56px] items-center gap-3 rounded-sm border p-3 text-left transition-colors duration-state',
                        active
                          ? 'border-primary bg-surface-variant'
                          : 'border-hairline-strong bg-surface-lowest hover:bg-surface-low'
                      )}
                    >
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center font-display font-semibold text-primary"
                        style={{ fontSize: size.sample }}
                      >
                        A
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-bold text-ink">{size.label}</span>
                        <span className="block text-[11px] leading-snug text-muted">{size.hint}</span>
                      </span>
                      {active && <Icon name="check-circle" size={16} className="shrink-0 text-primary" />}
                    </button>
                  )
                })}
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                Ingrandisce i testi piccoli (etichette, importi, note), non i pulsanti.
              </p>
            </div>
          </Card>
        </Section>

        <Section
          title="Account"
          icon="user"
          description="I dati che compaiono nel contratto e nelle fatture."
          action={
            profilePath ? (
              <Link to={profilePath} className="link-quiet">
                Modifica
              </Link>
            ) : undefined
          }
        >
          <Card className="p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Badge tone="primary">{roleLabels[profile.role]}</Badge>
              {profile.vatNumber && <Badge tone="neutral">P. IVA {profile.vatNumber}</Badge>}
            </div>
            <dl>
              <Row label="Nome" value={profile.fullName} />
              <Row label="Azienda" value={profile.companyName} />
              <Row label="Email" value={profile.email} />
              <Row label="Telefono" value={profile.phone} />
              <Row
                label="Base operativa"
                value={
                  profile.baseLocation
                    ? `${profile.baseLocation.lat.toFixed(3)}, ${profile.baseLocation.lng.toFixed(3)} · ${profile.serviceRadiusKm} km`
                    : null
                }
              />
            </dl>
          </Card>
        </Section>

        <Section title="Dati e privacy" icon="shield" description="Cosa è reale e cosa è simulato in questa fase.">
          <Card className="space-y-2 p-4 text-[12px] leading-relaxed text-muted sm:p-5">
            {isDemo ? (
              <p>
                Stai usando la <strong className="text-ink">demo locale</strong>: i dati restano solo in questo browser e
                si azzerano con “Ripristina dati demo” dal menu account.
              </p>
            ) : (
              <p>
                Il profilo e gli interventi sono salvati su <strong className="text-ink">Supabase</strong>. Pagamenti,
                pagamenti e fatturazione sono <strong className="text-ink">simulati</strong> in questa fase del prodotto.
              </p>
            )}
            <p>
              La posizione esatta della particella è visibile solo al committente, all’admin e all’operatore che ha
              accettato il lavoro.
            </p>
            <p className="border-t border-hairline pt-2 text-[10px] text-muted">
              Versione app: {__APP_BUILD__} UTC · quando esce un aggiornamento compare un avviso con il pulsante
              “Aggiorna”.
            </p>
          </Card>
        </Section>

        <CompanySection />

        <Section title="Sessione" icon="logout" description="Chiudi l’accesso su questo dispositivo.">
          <Card className="p-4 sm:p-5">
            <Button
              variant="outline"
              icon="logout"
              onClick={() => void signOut().then(() => navigate('/login'))}
            >
              Esci dall’account
            </Button>
          </Card>
        </Section>
      </div>
    </div>
  )
}