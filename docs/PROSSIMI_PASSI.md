# Solco · Cosa aggiungere adesso per averla «super completa»

Data: 19 dicembre 2026 · Perimetro: **senza pagamenti** (PSP, SDI, escrow reale restano fuori per scelta; sono richiamati in fondo perché servono per vendere).
Metodo: verifica nel codice di cosa esiste davvero dopo l'ultimo rilascio (meteo, riprogrammazione, Sono qui, voce, ripeti, assistita, link condiviso, aggiornatore PWA).

---

## 0. Cosa c'è già (e non va rifatto)

Preventivo parametrico con sconto raggruppamento confermato dall'operatore · privacy posizione a zona · bacheca con rifiuto motivato e cluster · agenda con blocco sovrapposizioni (entro 3 km) · contestazioni e risoluzione admin · integrazioni tariffarie · recensioni · notifiche in-app · meteo 3 giorni in home e nel cantiere · riprogrammazione con meteo · Sono qui (GPS) · nota vocale + Leggimi · Ripeti ultimo lavoro · richiesta assistita «Ti richiamiamo noi» con coda admin · link condiviso in sola lettura · modalità campo · striscia settimanale · registro costi/margine e KPI (clienti che ripetono, senza mezzo) · dark mode, testo grande, PWA con banner Aggiorna.

---

## 1. Le tre lacune che bloccano davvero l'uso con persone vere

### 1.1 Registrazione e attivazione degli utenti — **la più grave**
Oggi nel login c'è scritto: *"Accesso riservato agli account abilitati. Nessuna registrazione pubblica."* Gli account nascono solo dal seed o dal SQL Editor: una persona nuova **non può entrare**.
**Cosa serve**: modulo di registrazione (committente o contoterzista) → richiesta in attesa → approvazione dell'admin → profilo guidato (telefono, azienda, base operativa per l'operatore; particelle per il committente) → primo accesso.
**Perché**: senza questo Solco è una demo per 5 account, non un'app.
**Sforzo**: M. **Done when**: un estraneo crea la richiesta dal sito, l'admin la approva e lui accede senza che nessuno tocchi il database.

### 1.2 Delega familiare multi-utente
In paese è il figlio/nipote a gestire il telefono. Oggi l'account è di una persona sola; la delega esiste solo come link in sola lettura.
**Cosa serve**: più persone collegate alla stessa azienda (titolare, delegato amministrativo, delegato di campo), selettore «operi per…», notifiche a entrambi, traccia di chi ha fatto cosa.
**Perché**: è il canale di adozione reale nei piccoli comuni.
**Sforzo**: M–L (tocca RLS e le azioni per conto di). **Done when**: il figlio prenota dal suo telefono per l'azienda del padre e il padre vede la richiesta e chi l'ha inserita.

### 1.3 Offline in campo + prove fotografiche obbligatorie
Oggi in campagna senza rete l'app non registra arrivo/avvio/fine/foto; e il lavoro si chiude anche senza foto (si valida solo l'ettaraggio).
**Cosa serve**: coda locale delle azioni (IndexedDB) con sincronizzazione al ritorno e indicatore «da sincronizzare»; almeno 2 foto obbligatorie per completare, con pulsante disabilitato che spiega perché; foto guidate (varco, filare, suolo) già al preventivo.
**Perché**: senza prove fotografiche le contestazioni sono parole contro parole; senza offline l'operatore in campo è bloccato.
**Sforzo**: M. **Done when**: in modalità aereo arrivo/avvio/fine restano in coda e si inviano da soli; nessun lavoro si chiude senza foto.

---

## 2. Le cinque cose che rendono il servizio credibile (P1)

| Funzione | Cosa serve | Perché | Sforzo |
|---|---|---|---|
| **Verifica operatori** | Caricamento visura, assicurazione RC, DURC, patentino; scadenza con blocco automatico; badge «Verificato» in bacheca | Un mezzo non assicurato è un rischio per tutti; è il «perché» della piattaforma | M |
| **Centro aiuto e errori tradotti** | Pagina «Come funziona» in 4 passi per ruolo; aiuto su ogni campo tecnico; errori del database in italiano con «cosa fare» | Un utente poco pratico si blocca al primo errore | S–M |
| **Contratto e documenti legali** | PDF del contratto d'opera per intervento; Termini e Condizioni; informativa privacy pubblicata e accettata; export/cancellazione dati | Oggi il checkout fa accettare «contratto, termini e privacy» che non esistono come documenti | M |
| **Capacità mezzi e agenda disponibilità** | Disponibilità per giorno/mezzo, durata stimata, lista d'attesa su finestra satura | Oggi si blocca solo la sovrapposizione: non si sa quanto può fare un mezzo | M |
| **Audit e metriche** | Log delle azioni admin (assegnazioni, prezzi, risoluzioni) e eventi imbuto (particella → preventivo → pagamento → completato) | Per gestire contenziosi e dimostrare i miglioramenti | S–M |

---

## 3. Rifiniture «carine» che si sentono in paese (P2)

- **Bacheca pubblica del paese**: pagina per comune con operatori verificati, servizi, recensioni medie — fa da vetrina e da biglietto da visita.
- **QR del paese**: adesivo/volantino in comune, rivenditori, cooperative.
- **«Porta un vicino»**: link invito per committenti e operatori, premio sullo sconto trasferta.
- **Promemoria illustrato condivisibile**: immagine con data, campo, mappa e numero da incollare su WhatsApp.
- **«Chi viene oggi?»**: scheda con foto, nome e ora prevista dell'operatore sul giorno del lavoro.
- **Foto prima/dopo** affiancate nella prova; **prezzo in parole** («circa 2 ore di mezzo»); **disponibile oggi** per l'operatore; **promemoria stagionale** («a novembre si pota: ripeti?»).
- **Multi-particella in un solo giro**: due campi dello stesso committente nella stessa finestra con un unico intervento.

---

## 4. Fuori perimetro qui, ma necessari per vendere

PSP + escrow reale, fattura elettronica SDI, fattura di commissione Solco, backup e monitoraggio errori: sono nel `docs/PIANO_BUSINESS.md`. Senza questi non si incassa; senza quelli del §1 l'app non si usa con clienti veri.

---

## 5. Ordine consigliato (3 ondate)

| Ondata | Contenuto | Perché insieme |
|---|---|---|
| **1 · «Si entra»** | Registrazione con approvazione admin + delega familiare + contratto/T&C/privacy + centro aiuto | Senza ingresso e fiducia il resto non serve |
| **2 · «Si lavora bene»** | Offline + foto obbligatorie + verifica documenti + agenda mezzi/lista d'attesa | Rende il lavoro in campo affidabile e difendibile |
| **3 · «Si cresce»** | Bacheca paese/QR/referral + audit/analytics + multi-particella + promemoria stagionali | Porta nuovi utenti e ti dà i numeri per decidere |

---

## 6. La mia raccomandazione

Partire dall'**Ondata 1**, e in particolare da **Registrazione + delega familiare**: sono le due cose che oggi impediscono a una persona reale di usare Solco senza di te. Tutto il resto è rifinitura di qualcosa che già funziona.

---

## 7. Decisioni da prendere prima di partire

1. **Registrazione**: pubblica con approvazione admin (consigliato) oppure solo su invito con codice?
2. **Delega**: ruoli titolare / amministrativo / campo, e quanti delegati per azienda?
3. **Verifica operatori**: caricamento documenti in app con controllo admin, o prima solo admin che segna «verificato»?
4. **Termini e privacy**: chi li scrive (testo legale) e chi li valida?
5. **Foto obbligatorie**: 2 foto minime (consigliato) o 3 con le guide?