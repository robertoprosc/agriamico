import { Link } from 'react-router-dom'
import { Card, PageHeader } from '../components/ui'

/** Bozza operativa: da far validare da un legale prima del lancio con utenti reali. */
export default function PrivacyPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-8">
      <PageHeader
        eyebrow="Documento"
        title="Informativa privacy"
        subtitle="Bozza operativa aggiornata al 23 dicembre 2026 · da validare con un legale prima del lancio."
        actions={
          <Link to="/login" className="link-quiet text-[13px]">
            Torna al login
          </Link>
        }
      />
      <Card className="space-y-4 p-5 text-[13px] leading-relaxed text-ink">
        <section>
          <h2 className="text-[14px] font-bold">1. Titolare e contatti</h2>
          <p className="mt-1 text-muted">
            Titolare del trattamento è l’impresa individuale che gestisce Solco, con sede in Italia. Per ogni richiesta
            sui dati: dall’app, sezione Impostazioni → Sessione, oppure tramite il servizio “Fatti richiamare”.
          </p>
        </section>
        <section>
          <h2 className="text-[14px] font-bold">2. Dati trattati e finalità</h2>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted">
            <li>Dati anagrafici e di contatto (nome, azienda, email, telefono): creare l’account e comunicare sul lavoro.</li>
            <li>Dati catastali e geografici delle particelle (poligoni, centroidi): calcolare preventivi e organizzare i lavori.</li>
            <li>Foto e note vocali dei campi e dei lavori: provare lo stato dei luoghi e l’esecuzione.</li>
            <li>Posizione GPS al momento dell’arrivo: certificare la presenza sul campo, solo se l’operatore la invia.</li>
            <li>Dati economici delle prenotazioni (importi, commissioni, stati): gestire garanzia, fatture e assistenza.</li>
            <li>Documenti di verifica (visura, assicurazione, DURC, patentino): accertare i requisiti degli operatori.</li>
          </ul>
        </section>
        <section>
          <h2 className="text-[14px] font-bold">3. Chi vede cosa</h2>
          <p className="mt-1 text-muted">
            La posizione esatta di una particella è visibile solo al proprietario, all’assistenza e all’operatore dopo
            l’accettazione; prima viene mostrata una zona approssimativa. Le foto dei documenti sono visibili solo
            all’operatore che le carica e all’assistenza. Il link condiviso mostra stato e dati essenziali senza
            coordinate né contatti. I membri delegati di un’azienda vedono i dati dell’azienda che li ha invitati.
          </p>
        </section>
        <section>
          <h2 className="text-[14px] font-bold">4. Conservazione</h2>
          <p className="mt-1 text-muted">
            I dati delle prenotazioni e le fatture sono conservati per i termini di legge (10 anni). Foto e note vocali
            dei lavori sono conservate 24 mesi dopo la chiusura, salvo contestazioni in corso. I documenti di verifica
            sono eliminati 12 mesi dopo la scadenza o la revoca. I dati di navigazione e gli eventi analytics sono
            aggregati e conservati 12 mesi.
          </p>
        </section>
        <section>
          <h2 className="text-[14px] font-bold">5. Diritti dell’interessato</h2>
          <p className="mt-1 text-muted">
            Accesso, rettifica, cancellazione, limitazione, portabilità e opposizione si esercitano scrivendo
            all’assistenza dall’app. L’export dei propri dati (particelle, prenotazioni, fatture) è disponibile su
            richiesta; la cancellazione dell’account non elimina i documenti fiscali obbligatori per legge.
          </p>
        </section>
        <section>
          <h2 className="text-[14px] font-bold">6. Fornitori esterni</h2>
          <p className="mt-1 text-muted">
            I dati sono ospitati su Supabase (UE); le mappe usano tile pubblici; le previsioni meteo usano Open-Meteo
            senza chiavi e senza dati personali; i pagamenti, quando attivati, passeranno da un prestatore di servizi
            di pagamento autorizzato con proprio trattamento. Nessun dato è venduto a terzi.
          </p>
        </section>
      </Card>
    </div>
  )
}