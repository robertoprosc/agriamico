import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import { backend } from '../../lib/backend'
import { roleLabels } from '../../lib/format'
import type { DocumentKind, LatLng } from '../../lib/types'
import { Badge, Button, Card, Field, PageHeader, Section, Spinner, useToast } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { LocationPicker } from '../../components/MapViews'

export default function ProfilePage() {
  const { profile, refresh } = useAuth()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [form, setForm] = useState({
    fullName: '',
    companyName: '',
    vatNumber: '',
    phone: '',
    serviceRadiusKm: 30
  })
  const [base, setBase] = useState<LatLng | null>(null)
  const [saving, setSaving] = useState(false)
  const reviews = useQuery({
    queryKey: ['reviews-operator', profile?.id],
    queryFn: () => backend.reviews.forOperator(profile!.id),
    enabled: profile?.role === 'contoterzista'
  })
  const verified = useQuery({
    queryKey: ['operator-verified', profile?.id],
    queryFn: () => backend.documents.verified(profile!.id),
    enabled: profile?.role === 'contoterzista'
  })

  useEffect(() => {
    if (!profile) return
    setForm({
      fullName: profile.fullName,
      companyName: profile.companyName ?? '',
      vatNumber: profile.vatNumber ?? '',
      phone: profile.phone ?? '',
      serviceRadiusKm: profile.serviceRadiusKm || 30
    })
    setBase(profile.baseLocation)
  }, [profile])

  if (!profile) return <Spinner />
  const isOperator = profile.role === 'contoterzista'
  const reviewCount = reviews.data?.length ?? 0
  const avgRating = reviewCount ? (reviews.data ?? []).reduce((sum, r) => sum + r.rating, 0) / reviewCount : 0

  async function save() {
    setSaving(true)
    try {
      await backend.profile.update({
        fullName: form.fullName.trim(),
        companyName: form.companyName.trim() || null,
        vatNumber: form.vatNumber.trim() || null,
        phone: form.phone.trim() || null,
        ...(isOperator ? { baseLocation: base, serviceRadiusKm: form.serviceRadiusKm } : {})
      })
      await refresh()
      await queryClient.invalidateQueries({ queryKey: ['admin', 'operators'] })
      toast('Profilo aggiornato.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Salvataggio non riuscito.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Account"
        title="Profilo e dati aziendali"
        subtitle="I dati compaiono nel contratto d’opera e nelle fatture dimostrative."
        actions={
          <Button icon="check" loading={saving} onClick={() => void save()}>
            Salva modifiche
          </Button>
        }
      />

      {isOperator && (
        <div className="flex flex-wrap items-center gap-2">
          {reviewCount > 0 && (
            <Badge tone="warning" icon="scale">
              ★ {avgRating.toFixed(1)} · {reviewCount} recensioni
            </Badge>
          )}
          {verified.data ? (
            <Badge tone="success" icon="shield">
              Operatore verificato
            </Badge>
          ) : (
            <Badge tone="neutral" icon="shield">
              Documenti da verificare
            </Badge>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Card className="p-4">
            <Section title="Anagrafica" icon="building">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Nome e cognome" required>
                  <input className="field-input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
                </Field>
                <Field label={isOperator ? 'Ragione sociale' : 'Azienda / tenuta'}>
                  <input className="field-input" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
                </Field>
                <Field label="Partita IVA / Codice fiscale">
                  <input className="field-input font-mono" value={form.vatNumber} onChange={(e) => setForm({ ...form, vatNumber: e.target.value })} />
                </Field>
                <Field label="Telefono">
                  <input className="field-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </Field>
              </div>
              <div className="mt-3 rounded-sm bg-surface-low p-3 text-[11px] leading-relaxed text-muted">
                <p className="flex items-center gap-1.5 font-semibold text-ink">
                  <Icon name="shield" size={13} className="text-primary" /> Verifica operatore
                </p>
                <p className="mt-1">
                  Visura camerale, ATECO 01.61, RC conto terzi e patentini (droni/fitosanitari) saranno richiesti prima
                  dell’apertura a utenti reali. Nell’MVP restano campi dichiarativi.
                </p>
              </div>
            </Section>
          </Card>

          {isOperator && (
            <Card className="p-4">
              <Section title="Base operativa e raggio" icon="pin" description="Determina distanza e trasferta nei preventivi">
                <LocationPicker
                  value={base}
                  onChange={setBase}
                  radiusKm={form.serviceRadiusKm}
                  className="h-72"
                />
                <div className="mt-3">
                  <Field label={`Raggio operativo · ${form.serviceRadiusKm} km`} hint="Le richieste oltre il raggio non vengono suggerite in bacheca.">
                    <input
                      type="range"
                      min={5}
                      max={80}
                      step={5}
                      value={form.serviceRadiusKm}
                      onChange={(e) => setForm({ ...form, serviceRadiusKm: Number(e.target.value) })}
                      className="w-full accent-primary"
                    />
                  </Field>
                </div>
                <p className="mt-2 font-mono text-[10px] text-muted">
                  {base ? `${base.lat.toFixed(5)}, ${base.lng.toFixed(5)}` : 'Nessuna base impostata'}
                </p>
              </Section>
            </Card>
          )}

          {isOperator && <DocumentsCard operatorId={profile.id} />}
        </div>

        <aside className="space-y-4 lg:col-span-5">
          <Card className="p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-[16px] font-bold text-on-primary">
                {profile.fullName.slice(0, 2).toUpperCase()}
              </span>
              <div>
                <p className="text-[15px] font-bold text-ink">{profile.companyName ?? profile.fullName}</p>
                <p className="text-[11px] text-muted">{profile.email}</p>
                <div className="mt-1 flex gap-1.5">
                  <Badge tone="primary">{roleLabels[profile.role]}</Badge>
                  <Badge tone="success" icon="check">attivo</Badge>
                </div>
              </div>
            </div>
            <div className="mt-4 space-y-2 border-t border-outline-variant pt-3 text-[11px]">
              <div className="flex justify-between">
                <span className="text-muted">Ruolo</span>
                <span className="font-semibold text-ink">solo admin</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Email</span>
                <span className="font-semibold text-ink">bloccata</span>
              </div>
              <p className="text-muted">La modifica di ruolo ed email avviene dalla dashboard Supabase / Auth.</p>
            </div>
          </Card>

          <Card className="p-4">
            <h3 className="text-[12px] font-bold text-ink">Dati e privacy</h3>
            <ul className="mt-2 space-y-2 text-[11px] text-muted">
              <li className="flex items-start gap-1.5">
                <Icon name="shield" size={13} className="mt-0.5 shrink-0 text-primary" />
                Progetto Supabase in UE; foto private per bucket e RLS.
              </li>
              <li className="flex items-start gap-1.5">
                <Icon name="file" size={13} className="mt-0.5 shrink-0 text-primary" />
                <span>
                  Leggi l’
                  <Link to="/privacy" className="font-semibold text-primary underline-offset-4 hover:underline">
                    informativa privacy
                  </Link>{' '}
                  e i{' '}
                  <Link to="/termini" className="font-semibold text-primary underline-offset-4 hover:underline">
                    termini del servizio
                  </Link>{' '}
                  (bozza da validare prima del primo utente reale).
                </span>
              </li>
              <li className="flex items-start gap-1.5">
                <Icon name="scale" size={13} className="mt-0.5 shrink-0 text-primary" />
                Servizio chiavi in mano con mezzo e operatore, mai sola manodopera.
              </li>
            </ul>
          </Card>

          <div className="rounded-md border border-warning/30 bg-warning/10 p-4 text-[11px] leading-relaxed text-muted">
            <p className="flex items-center gap-1.5 font-bold text-warning">
              <Icon name="alert-triangle" size={14} /> Ambiente dimostrativo
            </p>
            <p className="mt-1">Non inserire dati personali reali negli account demo.</p>
          </div>
        </aside>
      </div>
    </div>
  )
}

const DOC_LABELS: Record<DocumentKind, string> = {
  visura: 'Visura camerale',
  rc: 'Assicurazione RC',
  durc: 'DURC',
  patentino: 'Patentino fitosanitari'
}

function DocumentsCard({ operatorId }: { operatorId: string }) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const docs = useQuery({ queryKey: ['docs', operatorId], queryFn: () => backend.documents.list(operatorId) })
  const [kind, setKind] = useState<DocumentKind>('rc')
  const [expires, setExpires] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)

  const upload = async () => {
    if (!file) {
      toast('Scegli un file: PDF o foto del documento.', 'error')
      return
    }
    setBusy(true)
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error('File non leggibile.'))
        reader.readAsDataURL(file)
      })
      await backend.documents.upload({
        operatorId,
        kind,
        fileName: file.name,
        expiresAt: expires || null,
        file,
        dataUrl
      })
      setFile(null)
      setExpires('')
      await queryClient.invalidateQueries({ queryKey: ['docs', operatorId] })
      await queryClient.invalidateQueries({ queryKey: ['operator-verified', operatorId] })
      toast('Documento caricato: in attesa di verifica.', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Caricamento non riuscito.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-4">
      <Section
        title="Documenti di verifica"
        icon="shield"
        description="Servono per il badge “Operatore verificato” e per lavorare in sicurezza."
      >
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="text-[11px] text-muted">
            Tipo documento
            <select className="field-input mt-1" value={kind} onChange={(e) => setKind(e.target.value as DocumentKind)}>
              {(Object.keys(DOC_LABELS) as DocumentKind[]).map((key) => (
                <option key={key} value={key}>
                  {DOC_LABELS[key]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] text-muted">
            Scadenza (facoltativa)
            <input type="date" className="field-input mt-1" value={expires} onChange={(e) => setExpires(e.target.value)} />
          </label>
          <label className="text-[11px] text-muted">
            File
            <input
              type="file"
              accept="image/*,application/pdf"
              className="field-input mt-1 text-[12px]"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>
        </div>
        <Button size="sm" variant="outline" icon="upload" className="mt-2" loading={busy} onClick={() => void upload()}>
          Carica documento
        </Button>

        <ul className="mt-3 space-y-1.5">
          {(docs.data ?? []).map((doc) => (
            <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-sm bg-surface-low px-3 py-2 text-[12px]">
              <span className="text-ink">
                {DOC_LABELS[doc.kind]} · {doc.fileName ?? 'file'}
                {doc.expiresAt ? ` · scade ${doc.expiresAt}` : ''}
              </span>
              <Badge tone={doc.status === 'verified' ? 'success' : doc.status === 'rejected' ? 'error' : 'warning'}>
                {doc.status === 'verified' ? 'Verificato' : doc.status === 'rejected' ? 'Rifiutato' : 'In verifica'}
              </Badge>
            </li>
          ))}
          {(docs.data ?? []).length === 0 && <li className="text-[11px] text-muted">Nessun documento caricato.</li>}
        </ul>
      </Section>
    </Card>
  )
}