import { Link } from 'react-router-dom'
import { Card, PageHeader } from '../components/ui'

/** Bozza operativa: da far validare da un legale prima del lancio con utenti reali. */
export default function TermsPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-8">
      <PageHeader
        eyebrow="Documento"
        title="Termini e condizioni del servizio"
        subtitle="Bozza operativa aggiornata al 23 dicembre 2026 · da validare con un legale prima del lancio."
        actions={
          <Link to="/login" className="link-quiet text-[13px]">
            Torna al login
          </Link>
        }
      />
      <Card className="space-y-4 p-5 text-[13px] leading-relaxed text-ink">
        <section>
          <h2 className="text-[14px] font-bold">1. Che cos’è Solco</h2>
          <p className="mt-1 text-muted">
            Solco è un intermediario tecnologico che mette in contatto committenti (aziende agricole e privati) e
            contoterzisti agromeccanici. Solco non esegue i lavori, non possiede i mezzi e non è parte del contratto
            d’opera tra le parti, se non per gli strumenti di coordinamento e garanzia descritti sotto.
          </p>
        </section>
        <section>
          <h2 className="text-[14px] font-bold">2. Contratto d’opera per ogni intervento</h2>
          <p className="mt-1 text-muted">
            Ogni prenotazione genera un contratto d’opera ai sensi dell’art. 2222 c.c. tra committente e contoterzista,
            con oggetto, particella, finestra temporale, prezzo e clausole visibili nella scheda intervento e
            stampabili come “Contratto d’intervento”. Il contoterzista opera con mezzi e personale propri, in autonomia
            organizzativa: Solco non dirige il lavoro e non somministra manodopera.
          </p>
        </section>
        <section>
          <h2 className="text-[14px] font-bold">3. Prezzo, garanzia e rilascio</h2>
          <p className="mt-1 text-muted">
            Il prezzo è calcolato su superficie, coltura, pendenza, pietrosità, accesso e distanza dichiarati e
            verificabili con foto. Nella fase attuale i pagamenti sono simulati: quando saranno attivi, l’importo resta
            bloccato in garanzia e viene rilasciato al contoterzista solo dopo l’approvazione del committente o la
            decisione dell’assistenza in caso di contestazione. Le commissioni di piattaforma sono indicate prima della
            conferma e fatturate separatamente da Solco.
          </p>
        </section>
        <section>
          <h2 className="text-[14px] font-bold">4. Difformità, integrazioni e annullamenti</h2>
          <p className="mt-1 text-muted">
            Se in campo le condizioni differiscono da quelle dichiarate, il contoterzista può proporre un’integrazione
            documentata da foto: il lavoro riparte solo se il committente accetta. Il committente può annullare prima
            dell’avvio; dopo l’avvio valgono le regole di contestazione. Le finestre si possono spostare con proposta e
            conferma dell’altra parte.
          </p>
        </section>
        <section>
          <h2 className="text-[14px] font-bold">5. Posizione dei terreni</h2>
          <p className="mt-1 text-muted">
            La posizione esatta della particella è visibile solo al proprietario, all’assistenza e all’operatore dopo
            l’accettazione. In bacheca è mostrata una zona approssimativa di circa 1,5 km. Il link condiviso mostra solo
            stato e dati essenziali, senza coordinate né contatti.
          </p>
        </section>
        <section>
          <h2 className="text-[14px] font-bold">6. Responsabilità e documenti</h2>
          <p className="mt-1 text-muted">
            Il contoterzista dichiara di possedere i requisiti professionali, le abilitazioni (incluso patentino per i
            trattamenti) e le coperture assicurative richieste, caricandoli in piattaforma. Solco verifica i documenti
            caricati ma non risponde dell’esecuzione del lavoro, che resta in capo al contoterzista.
          </p>
        </section>
        <section>
          <h2 className="text-[14px] font-bold">7. Divieto di aggiramento</h2>
          <p className="mt-1 text-muted">
            Le parti si impegnano a non spostare fuori dalla piattaforma i lavori nati da una richiesta Solco per
            dodici mesi dal primo contatto, a tutela del servizio che le ha fatte incontrare.
          </p>
        </section>
        <section>
          <h2 className="text-[14px] font-bold">8. Controversie e legge applicabile</h2>
          <p className="mt-1 text-muted">
            Le contestazioni passano prima dall’assistenza Solco, che decide sulla base di foto, timeline e documenti.
            Resta salva la possibilità di ricorrere all’autorità giudiziaria. Legge applicabile: italiana.
          </p>
        </section>
      </Card>
    </div>
  )
}