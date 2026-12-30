import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, PageHeader, Section } from '../components/ui'
import { Icon } from '../components/Icon'
import { AssistedRequestForm } from '../components/AssistedRequestForm'

const STEPS_CLIENT = [
  { title: 'Disegna il campo', body: 'Tocca la mappa sui quattro angoli, oppure usa “rettangolo” e correggi trascinando. Scrivi pendenza, pietre e larghezza del varco.' },
  { title: 'Vedi il prezzo', body: 'Il prezzo nasce da superficie, coltura, pendenza, pietre, varco e distanza. Con 3 foto diventa “confermato”, altrimenti resta una stima.' },
  { title: 'Blocchi l’importo', body: 'Nessun addebito reale in questa fase: l’importo resta bloccato in garanzia finché non approvi il lavoro.' },
  { title: 'Approvi a lavoro fatto', body: 'Guardi foto ed ettari, poi approvi. Se qualcosa non va, contesti e decide l’assistenza.' }
]

const STEPS_OPERATOR = [
  { title: 'Guarda la bacheca', body: 'Vedi zona, superficie, prezzo netto e distanza dalla tua base. La posizione esatta arriva solo quando accetti.' },
  { title: 'Accetta o rifiuta', body: 'Se non hai il mezzo o la data, rifiuta con un motivo: la richiesta resta aperta per gli altri.' },
  { title: 'Lavora con tre tocchi', body: 'Sono qui (GPS), Avvia, Termina con foto e nota vocale. Senza rete le azioni restano in coda e partono da sole.' },
  { title: 'Incassa', body: 'Quando il committente approva, l’importo passa in rilascio e nasce la fattura dimostrativa.' }
]

const FAQ = [
  { q: 'Chi vede la posizione del mio campo?', a: 'Solo tu, l’assistenza e l’operatore dopo che ha accettato. In bacheca gli altri vedono una zona di circa 1,5 km.' },
  { q: 'Posso spostare un lavoro?', a: 'Sì: proponi un’altra data dalla scheda intervento; l’altra parte conferma con un tocco.' },
  { q: 'Cosa succede se piove?', a: 'L’app mostra il meteo del campo e ti propone di spostare la finestra prima di partire.' },
  { q: 'Non sono pratico di telefono.', a: 'Nel login c’è “Fatti richiamare”: lasciamo il numero e prenotiamo noi per te, al telefono.' },
  { q: 'Posso far gestire l’app a mio figlio?', a: 'Sì: in Impostazioni → Famiglia e delega generi un codice; chi lo inserisce opera per conto tuo.' }
]

export default function HelpPage() {
  const [assist, setAssist] = useState(false)
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
      <PageHeader
        eyebrow="Guida"
        title="Come funziona Solco"
        subtitle="Quattro passi per chi commissiona, quattro per chi lavora. Niente da imparare a memoria."
        actions={
          <span className="flex items-center gap-3">
            <Link to="/" className="link-quiet text-[13px]">
              Torna all’app
            </Link>
            <Link to="/login" className="link-quiet text-[13px]">
              Login
            </Link>
          </span>
        }
      />

      <Section title="Se commissioni un lavoro" icon="leaf" description="Dal campo al prezzo, senza telefonate.">
        <Card className="divide-y divide-hairline">
          {STEPS_CLIENT.map((step, index) => (
            <div key={step.title} className="flex gap-3 p-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-[13px] font-bold text-on-primary">
                {index + 1}
              </span>
              <div>
                <p className="text-[13px] font-bold text-ink">{step.title}</p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{step.body}</p>
              </div>
            </div>
          ))}
        </Card>
      </Section>

      <Section title="Se lavori con i mezzi" icon="tractor" description="Bacheca, cantiere e incasso.">
        <Card className="divide-y divide-hairline">
          {STEPS_OPERATOR.map((step, index) => (
            <div key={step.title} className="flex gap-3 p-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-[13px] font-bold text-on-secondary">
                {index + 1}
              </span>
              <div>
                <p className="text-[13px] font-bold text-ink">{step.title}</p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{step.body}</p>
              </div>
            </div>
          ))}
        </Card>
      </Section>

      <Section title="Domande frequenti" icon="info">
        <Card className="divide-y divide-hairline">
          {FAQ.map((item) => (
            <details key={item.q} className="group p-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[13px] font-semibold text-ink">
                {item.q}
                <Icon name="chevron-down" size={16} className="shrink-0 text-muted transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-2 text-[12px] leading-relaxed text-muted">{item.a}</p>
            </details>
          ))}
        </Card>
      </Section>

      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="text-[12px] text-muted">Preferisci parlare con una persona?</p>
        <button
          type="button"
          onClick={() => setAssist(true)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-primary px-4 text-[13px] font-semibold text-on-primary"
        >
          <Icon name="phone" size={15} />
          Fatti richiamare
        </button>
      </Card>

      <nav aria-label="Documenti e vetrina" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[12px]">
        <Link to="/paese" className="link-quiet inline-flex items-center gap-1">
          <Icon name="tractor" size={13} /> Operatori del paese
        </Link>
        <Link to="/termini" className="link-quiet inline-flex items-center gap-1">
          <Icon name="file" size={13} /> Termini e contratto
        </Link>
        <Link to="/privacy" className="link-quiet inline-flex items-center gap-1">
          <Icon name="shield" size={13} /> Informativa privacy
        </Link>
      </nav>

      <AssistedRequestForm open={assist} onClose={() => setAssist(false)} />
    </div>
  )
}