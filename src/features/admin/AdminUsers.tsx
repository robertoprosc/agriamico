import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAllBookings, useUsers } from '../../lib/hooks'
import { backend } from '../../lib/backend'
import { dateIt, downloadCsv, roleLabels } from '../../lib/format'
import type { OperatorDocument, Profile, Role } from '../../lib/types'
import { Badge, Button, Card, EmptyState, PageHeader, Section, Skeleton, StatCard, cn, useToast } from '../../components/ui'
import { Icon } from '../../components/Icon'

const DOC_LABELS: Record<string, string> = {
  visura: 'Visura camerale',
  rc: 'Assicurazione RC',
  durc: 'DURC',
  patentino: 'Patentino fitosanitari'
}

function DocumentsReview() {
  const users = useUsers()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const operators = (users.data ?? []).filter((u) => u.role === 'contoterzista')
  const docs = useQuery({
    queryKey: ['admin-docs'],
    queryFn: async () => {
      const lists = await Promise.all(operators.map((operator) => backend.documents.list(operator.id)))
      return lists
        .flat()
        .map((doc) => ({ ...doc, operatorName: operators.find((o) => o.id === doc.operatorId)?.companyName ?? operators.find((o) => o.id === doc.operatorId)?.fullName ?? '' }))
        .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
    },
    enabled: operators.length > 0
  })

  const decide = async (doc: OperatorDocument, status: 'verified' | 'rejected') => {
    setBusy(doc.id)
    try {
      await backend.documents.review(doc.id, status)
      await queryClient.invalidateQueries({ queryKey: ['admin-docs'] })
      await queryClient.invalidateQueries({ queryKey: ['operator-verified', doc.operatorId] })
      toast(status === 'verified' ? 'Documento verificato.' : 'Documento rifiutato.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Operazione non riuscita.', 'error')
    } finally {
      setBusy(null)
    }
  }

  const open = async (doc: OperatorDocument) => {
    const url = await backend.documents.url(doc)
    if (url) window.open(url, '_blank')
  }

  const pending = (docs.data ?? []).filter((d) => d.status === 'pending')
  const others = (docs.data ?? []).filter((d) => d.status !== 'pending')

  return (
    <Section
      title="Documenti operatori"
      icon="shield"
      description="Visure, assicurazioni, DURC e patentini caricati dagli operatori."
      action={<Badge tone={pending.length ? 'warning' : 'success'}>{pending.length} da verificare</Badge>}
    >
      <Card className="divide-y divide-hairline">
        {[...pending, ...others].slice(0, 12).map((doc) => (
          <div key={doc.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
            <div className="min-w-0">
              <p className="truncate text-[12px] font-bold text-ink">
                {doc.operatorName} · {DOC_LABELS[doc.kind] ?? doc.kind}
              </p>
              <p className="text-[10px] text-muted">
                {doc.fileName ?? 'file'} · caricato il {dateIt(doc.uploadedAt)}
                {doc.expiresAt ? ` · scade ${doc.expiresAt}` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={doc.status === 'verified' ? 'success' : doc.status === 'rejected' ? 'error' : 'warning'}>
                {doc.status === 'verified' ? 'Verificato' : doc.status === 'rejected' ? 'Rifiutato' : 'In verifica'}
              </Badge>
              <Button size="sm" variant="ghost" icon="eye" onClick={() => void open(doc)}>
                Apri
              </Button>
              {doc.status === 'pending' && (
                <>
                  <Button size="sm" variant="outline" icon="check" loading={busy === doc.id} onClick={() => void decide(doc, 'verified')}>
                    Verifica
                  </Button>
                  <Button size="sm" variant="ghost" icon="close" loading={busy === doc.id} onClick={() => void decide(doc, 'rejected')}>
                    Rifiuta
                  </Button>
                </>
              )}
            </div>
          </div>
        ))}
        {(docs.data ?? []).length === 0 && (
          <p className="p-4 text-[12px] text-muted">Nessun documento caricato.</p>
        )}
      </Card>
    </Section>
  )
}

export default function AdminUsers() {
  const users = useUsers()
  const bookings = useAllBookings()
  const [role, setRole] = useState<Role | 'all'>('all')
  const [search, setSearch] = useState('')

  const counts = useMemo(() => {
    const map = new Map<string, { asClient: number; asOperator: number; active: number }>()
    for (const user of users.data ?? []) map.set(user.id, { asClient: 0, asOperator: 0, active: 0 })
    for (const booking of bookings.data ?? []) {
      const client = map.get(booking.clientId)
      if (client) {
        client.asClient += 1
        if (!['completed', 'cancelled'].includes(booking.status)) client.active += 1
      }
      if (booking.operatorId) {
        const operator = map.get(booking.operatorId)
        if (operator) {
          operator.asOperator += 1
          if (!['completed', 'cancelled'].includes(booking.status)) operator.active += 1
        }
      }
    }
    return map
  }, [users.data, bookings.data])

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return (users.data ?? []).filter((user) => {
      if (role !== 'all' && user.role !== role) return false
      if (!needle) return true
      return [user.fullName, user.companyName, user.email, user.phone]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle))
    })
  }, [users.data, role, search])

  function exportCsv() {
    const rows: (string | number | null)[][] = [
      ['Nome', 'Azienda', 'Ruolo', 'Email', 'Telefono', 'P.IVA', 'Base', 'Raggio km', 'Interventi', 'Attivi'],
      ...filtered.map((user) => {
        const count = counts.get(user.id)
        return [
          user.fullName,
          user.companyName ?? '',
          roleLabels[user.role],
          user.email,
          user.phone ?? '',
          user.vatNumber ?? '',
          user.baseLocation ? `${user.baseLocation.lat}, ${user.baseLocation.lng}` : '',
          user.serviceRadiusKm,
          (count?.asClient ?? 0) + (count?.asOperator ?? 0),
          count?.active ?? 0
        ]
      })
    ]
    downloadCsv(`solco-utenti-${new Date().toISOString().slice(0, 10)}.csv`, rows)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Back-office"
        title="Utenti e ruoli"
        subtitle="Elenco in sola lettura nell’MVP. Creazione, conferma email e cambio ruolo avvengono dalla dashboard Supabase."
        actions={
          <Button variant="outline" icon="download" onClick={exportCsv}>
            Export CSV
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Utenti totali" value={String(users.data?.length ?? 0)} hint="profili" icon="users" tone="primary" />
        <StatCard
          label="Committenti"
          value={String((users.data ?? []).filter((u) => u.role === 'committente').length)}
          hint="domanda"
          icon="user"
          tone="info"
        />
        <StatCard
          label="Contoterzisti"
          value={String((users.data ?? []).filter((u) => u.role === 'contoterzista').length)}
          hint="offerta"
          icon="tractor"
          tone="success"
        />
        <StatCard
          label="Senza telefono"
          value={String((users.data ?? []).filter((u) => !u.phone).length)}
          hint="da completare"
          icon="phone"
          tone="warning"
        />
      </div>

      <Card className="p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <label className="relative w-full sm:max-w-xs">
            <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cerca nome, azienda, email…"
              className="field-input pl-9"
            />
          </label>
          <div className="flex items-center gap-1 rounded-full bg-surface-low p-1">
            {[
              { value: 'all', label: 'Tutti' },
              { value: 'committente', label: 'Committenti' },
              { value: 'contoterzista', label: 'Contoterzisti' },
              { value: 'admin', label: 'Admin' }
            ].map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setRole(item.value as Role | 'all')}
                className={cn(
                  'rounded-full px-3 py-1.5 text-[11px] font-semibold',
                  role === item.value ? 'bg-primary text-on-primary' : 'text-muted hover:text-ink'
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <Section title="Anagrafica piattaforma" icon="users" description={`${filtered.length} profili`}>
        {users.isLoading ? (
          <Skeleton className="h-64" />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="search"
            title="Nessun utente"
            description="Cambia filtro o crea l’utente dalla dashboard Supabase."
          />
        ) : (
          <>
            <Card className="hidden overflow-hidden lg:block">
              <div className="grid grid-cols-[2fr_1.4fr_1fr_1fr_auto] gap-3 border-b border-outline-variant bg-surface-low px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted">
                <span>Utente</span>
                <span>Azienda</span>
                <span>Ruolo</span>
                <span>Interventi</span>
                <span className="text-right">Contatti</span>
              </div>
              <div className="divide-y divide-outline-variant">
                {filtered.map((user) => {
                  const count = counts.get(user.id)
                  return (
                    <div key={user.id} className="grid grid-cols-[2fr_1.4fr_1fr_1fr_auto] items-center gap-3 px-4 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-variant text-[10px] font-bold text-primary">
                          {user.fullName.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[12px] font-bold text-ink">{user.fullName}</p>
                          <p className="truncate text-[10px] text-muted">{user.email}</p>
                        </div>
                      </div>
                      <p className="truncate text-[11px] text-ink">{user.companyName ?? '—'}</p>
                      <Badge
                        tone={user.role === 'admin' ? 'secondary' : user.role === 'contoterzista' ? 'success' : 'primary'}
                      >
                        {roleLabels[user.role]}
                      </Badge>
                      <div className="text-[10px] text-muted">
                        <span className="font-mono text-[11px] font-semibold text-ink">
                          {(count?.asClient ?? 0) + (count?.asOperator ?? 0)}
                        </span>{' '}
                        totali · {count?.active ?? 0} attivi
                        <p className="mt-0.5">
                          {user.role === 'contoterzista'
                            ? `${count?.asOperator ?? 0} come operatore`
                            : `${count?.asClient ?? 0} come committente`}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-[10px] text-ink">{user.phone ?? 'telefono mancante'}</p>
                        <p className="text-[9px] text-muted">
                          {user.baseLocation ? `${user.serviceRadiusKm} km di raggio` : `iscritto ${dateIt(user.createdAt)}`}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>

            <div className="space-y-2 lg:hidden">
              {filtered.map((user: Profile) => (
                <Card key={user.id} className="flex items-center gap-3 p-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-variant text-[10px] font-bold text-primary">
                    {user.fullName.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-bold text-ink">{user.fullName}</p>
                    <p className="truncate text-[10px] text-muted">{user.companyName ?? user.email}</p>
                    <p className="text-[10px] text-muted">{user.phone ?? 'telefono mancante'}</p>
                  </div>
                  <Badge tone={user.role === 'admin' ? 'secondary' : user.role === 'contoterzista' ? 'success' : 'primary'}>
                    {roleLabels[user.role]}
                  </Badge>
                </Card>
              ))}
            </div>
          </>
        )}
      </Section>

      <DocumentsReview />

      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-start gap-2">
          <Icon name="shield" size={18} className="mt-0.5 text-primary" />
          <div>
            <p className="text-[12px] font-bold text-ink">Sicurezza account</p>
            <p className="text-[11px] text-muted">
              Nessuna registrazione pubblica. Gli utenti si creano da Supabase con “Auto Confirm User”; la
              <code className="mx-1 rounded bg-surface-high px-1 font-mono text-[10px]">service_role</code>
              non deve mai finire nel frontend.
            </p>
          </div>
        </div>
        <Badge tone="success" icon="check">
          RLS attiva
        </Badge>
      </Card>
    </div>
  )
}