# Solco · Le funzionalità che sbloccano l'uso reale nei piccoli comuni

Data: 17 dicembre 2026 · Perimetro: niente pagamenti, niente email/push (scelte già fatte). Solo prodotto e uso quotidiano.
Metodo: verifica nel codice di cosa c'è già, poi analisi delle barriere reali di un utente di paese e delle funzioni che le eliminano.

---

## 0. La tesi in cinque righe

In un paese nessuno usa un'app perché è bella: la usa se **fa una cosa che una telefonata non fa**, senza chiedergli di scrivere, leggere molto, usare una mappa o fidarsi di uno sconosciuto.
Nel piccolo comune le risorse scarse non sono i soldi: sono **la manualità digitale**, **la fiducia** (che è personale, non a stelle), **il tempo** (che è stagionale) e **la rete** (che in campagna manca).
Quindi il punto di svolta non è un'altra schermata: è togliere di mezzo tastiera, mappa e solitudine.
Le funzioni sotto sono ordinate per questo criterio, non per quanto sono "moderne".

---

## 1. Le sei barriere reali

| Barriera | Come si manifesta | Cosa la elimina |
|---|---|---|
| **Non so scrivere** (o scrivo male) | Abbandona moduli e note; telefona | Voce, foto, pochi tocchi guidati |
| **Non so leggere testi lunghi** | Non capisce il preventivo, non trova il pulsante giusto | "Leggimi" ad alta voce, frasi corte, un'azione per schermata |
| **Non so usare la mappa** | Disegna male il campo, sbaglia il pin | "Sono qui", rettangolo rapido, arrivo automatico |
| **Non mi fido di chi non conosco** | Chiede "chi è questo?" prima di prenotare | Verifica documenti, recensioni, referenze di zona, passaparola |
| **Non sono io che gestisco il telefono** | Il figlio/nipote prenota, il padre vuole vedere | Delega familiare con ruoli e storico |
| **Non capisco cosa succede dopo** | "Ho prenotato, e adesso?" | Riepilogo all'apertura, stato condivisibile, richiamami noi |

---

## 2. I sei punti di svolta (approfonditi)

### 2.1 Delega familiare: "lo gestisce mio figlio"
**Cosa**: un'azienda agricola può avere più persone collegate (titolare, delegato amministrativo, delegato di campo). Il titolare vede tutto; il delegato prenota, carica foto, approva; ogni azione è firmata con chi l'ha fatta.
**Perché è il punto di svolta**: in paese l'adozione passa quasi sempre da un familiare più giovane. Oggi l'account è una persona sola: se il figlio usa il suo telefono, il padre non vede nulla e viceversa. Con la delega il giovane lavora e l'anziano resta titolare.
**Come**: tabella `company_members` (profilo azienda → utenti, ruolo); selettore "stai operando per…"; notifiche a entrambi; log di chi ha fatto cosa.
**Sforzo**: M–L · **Dipende da**: RLS per ruolo, audit.
**Done when**: il figlio prenota dal suo telefono per l'azienda del padre, e il padre vede la richiesta e chi l'ha inserita.

### 2.2 Richiesta assistita: "Ti richiamiamo noi"
**Cosa**: un pulsante grande "Non riesco? Fatti richiamare", con numero di telefono. La richiesta finisce in una coda in admin; una persona dello staff chiama, compila la prenotazione **per conto del committente** e la assegna. Tutto resta tracciato nell'app.
**Perché è il punto di svolta**: i primi 50 lavori di un paese si chiudono al telefono. Invece di combattere contro la tastiera, il telefono diventa il canale d'ingresso e l'app il registro che genera fiducia. È il modello "concierge" che le startup usano per partire.
**Come**: tabella `assisted_requests` (chi, telefono, comune, servizio, finestra, stato); coda in admin con presa in carico; azione admin "crea prenotazione per…" (serve una funzione `create_booking_for`); notifica "ti ha contattato Marco" se il committente ha l'app.
**Sforzo**: M · **Dipende da**: niente di esterno, solo lavoro admin.
**Done when**: una persona senza account chiama, lo staff crea la richiesta, l'operatore la vede in bacheca e il committente riceve un riepilogo condivisibile.

### 2.3 Voce e orecchio: parlare invece di scrivere, ascoltare invece di leggere
**Cosa**: due pezzi separati.
- **Voce**: sul cantiere e nelle note si registra un messaggio audio di 10–30 secondi (es. "c'è un muretto sul lato est") invece di scrivere; si allega alla prova o all'integrazione.
- **Orecchio**: un pulsante "Leggimi" legge ad alta voce la prossima decisione e le notifiche nuove (sintesi vocale del browser, gratuita).
**Perché è il punto di svolta**: elimina la tastiera per l'operatore con i guanti e la lettura lunga per il committente anziano. Non richiede riconoscimento vocale costoso: registrare è gratis e affidabile anche in dialetto; la sintesi vocale del telefono è già installata.
**Come**: `MediaRecorder` (audio in Storage, con durata e trascrizione facoltativa futura), `speechSynthesis` per "Leggimi"; pulsante con icona altoparlante in home e nella scheda.
**Sforzo**: M (voce) + S (leggimi) · **Rischi**: audio rumoroso in campo, privacy (avviso "messaggio audio condiviso con il committente"), durata massima.
**Done when**: l'operatore chiude un lavoro con una nota vocale; il committente anziano tocca "Leggimi" e sente cosa deve fare.

### 2.4 Meteo e spostamento in un tocco
**Cosa**: per la finestra del lavoro si mostra il meteo del campo (pioggia, vento, temperature) da **Open-Meteo** (gratuito, nessuna chiave). Se il giorno previsto piove: "Giovedì pioggia 80%: vuoi proporre un'altra data?" e parte la riprogrammazione con conferma dell'altra parte.
**Perché è il punto di svolta**: è il motivo più forte per aprire l'app **ogni mattina**. In agricoltura il meteo decide il lavoro; essere avvisati prima evita mezzi fermi e trasferte a vuoto. E trasforma una funzione "carina" in risparmio.
**Come**: previsione oraria per centroide particella (Open-Meteo, nessun account); soglie configurabili (pioggia > 50%, vento > 25 km/h); proposta di spostamento con 2 tocchi; promemoria in-app il giorno prima.
**Sforzo**: M · **Dipende da**: flusso di riprogrammazione (oggi manca, è il blocco P0 dell'audit quotidiano).
**Done when**: con pioggia prevista al 70% il committente vede l'avviso e sposta il lavoro; entrambi ricevono conferma.

### 2.5 "Sono qui": la mappa non si disegna, si mostra
**Cosa**: un pulsante grande usa la posizione del telefono per centrare la mappa e, se sei sul campo, segna "Arrivato" con coordinate e ora. Facoltativo: se il telefono è entro 150 m dalla particella, l'arrivo viene proposto in automatico.
**Perché è il punto di svolta**: per chi non sa usare una mappa, "tocca il mio punto" basta. Dà anche una prova di arrivo oggettiva (data, ora, GPS) che riduce le contestazioni.
**Come**: `navigator.geolocation` (già usato per la base operativa), geofence sul poligono, evento `arrived` con coordinate; funziona anche senza rete e si sincronizza dopo.
**Sforzo**: S–M · **Rischi**: permesso negato → resta il tasto manuale; batteria (solo su richiesta, non in continuo).
**Done when**: l'operatore arriva, tocca una volta e il committente vede "arrivato alle 7:20".

### 2.6 Ripeti l'ultimo lavoro (e lavori ricorrenti)
**Cosa**: dal lavoro concluso, "Ripeti": stessa particella, stesso servizio, stessa persona, nuova data. Per chi pota o trincia ogni anno, "ogni novembre" diventa un promemoria automatico.
**Perché è il punto di svolta**: la ripetizione è il segnale che l'app è entrata nella routine. Per un utente poco pratico ricominciare da zero è una barriera; un tocco no. È anche il modo per misurare il riacquisto.
**Come**: copia prenotazione/preventivo con nuova finestra e pagamento simulato; notifica al committente e all'operatore; "ricorrenza" con promemoria in-app.
**Sforzo**: S–M · **Dipende da**: niente.
**Done when**: un cliente rifà lo stesso intervento in due tocchi e lo storico resta collegato.

---

## 3. Funzionalità "carine" e a basso costo

| Idea | Cosa fa | Perché funziona in paese | Sforzo |
|---|---|---|---|
| **Modalità campo** | Tre pulsanti giganti: Sono arrivato / Avvia / Termina, timer visibile | Una mano, guanti, sole | S |
| **Leggimi** | Legge ad alta voce decisione e notifiche | Utente anziano o con vista debole | S |
| **Promemoria illustrato** | Immagine con data, campo, mappa e numero, condivisibile su WhatsApp | Si incolla nel gruppo di famiglia | S |
| **Chi viene oggi?** | Scheda con nome, foto e telefono dell'operatore + orario previsto | Toglie l'ansia di "chi arriva?" | S |
| **Prezzo in parole** | "Circa 2 ore di mezzo, € 300" accanto al numero | Il numero da solo non dice niente | S |
| **Striscia settimanale** | Lun–Dom con i lavori come pallini colorati | Agenda da almanacco, non da gestionale | S |
| **Disponibile oggi** | Toggle operatore "lavoro oggi / questa settimana" | Evita richieste a chi è pieno | S |
| **Foto prima/dopo** | Due foto affiancate nella prova | Prova immediata in una contestazione | S |
| **Bacheca del paese** | Pagina pubblica del comune: operatori verificati, servizi, media, telefono | Fa da vetrina e da biglietto da visita; si condivide | M |
| **QR del paese** | Volantino/adesivo in comune, rivenditori, cooperative → apre la richiesta | Porta il digitale dove la gente è già | S |
| **"Porta un vicino"** | Link invito per committenti e operatori; premio = sconto trasferta | Il passaparola è il marketing che già funziona | S |
| **Stato condivisibile** | Link in sola lettura allo stato della richiesta, per il familiare senza account | "Fallo vedere a mio figlio" | S |
| **Promemoria stagionale** | "A novembre si pota: vuoi ripetere?" | Trasforma l'app in un aiutante | S |

---

## 4. Cosa NON aggiungere

- **Chat interna**: il paese usa già WhatsApp; una chat vuota fa sembrare l'app morta.
- **Punti, medaglie, classifiche**: adatte ai giochi, non a chi lavora la terra.
- **Assistente vocale che "capisce tutto"**: in dialetto sbaglia e fa perdere fiducia; meglio registrare e leggere.
- **App native iOS/Android**: la PWA installata basta; il QR e la condivisione fanno il resto.
- **Feed social o recensioni pubbliche aggressive**: le prime recensioni negative in un paese fanno più danno del beneficio; meglio medie con soglia minima e replica.

---

## 5. Come pesare ogni idea

Un'idea entra nella roadmap solo se **toglie almeno una barriera** (§1) e rispetta tre regole:

1. funziona **senza email** (scelta già fatta) e senza account di servizi a pagamento;
2. **degrada bene** senza rete o senza permessi (GPS negato, microfono negato);
3. si capisce con **una schermata e un pulsante**.

Se non toglie una barriera, è decorazione: si rimanda.

---

## 6. Piano 30 / 60 / 90 giorni

| Fase | Funzioni | Perché insieme |
|---|---|---|
| **Primi 30 giorni** | Delega familiare (base), "Fatti richiamare" con coda admin, Leggimi, condivisione WhatsApp | Sono le quattro che portano nuovi utenti senza insegnare nulla |
| **Giorni 31–60** | Meteo + riprogrammazione in due tocchi, Ripeti ultimo lavoro, "Sono qui"/arrivo | Creano il ritorno quotidiano e la prova oggettiva |
| **Giorni 61–90** | Note vocali, modalità campo, bacheca del paese, QR e "porta un vicino" | Consolidano l'operatore in campo e il passaparola |

---

## 7. Come si misura se funziona

| Segnale | Perché |
|---|---|
| % di prenotazioni fatte da un delegato | Misura l'adozione familiare |
| % di richieste assistite che diventano lavori | Misura se il telefono porta davvero dentro l'app |
| % di lavori ripetuti entro 12 mesi | Misura la routine |
| % di lavori con nota vocale o foto | Misura l'uso dell'app in campo |
| Comuni con almeno 3 operatori attivi | Misura la copertura del passaparola |

---

## 8. Decisioni da prendere

1. **Delega**: quali ruoli (titolare, amministrativo, campo) e quanti delegati per azienda?
2. **Richiamami**: chi risponde al telefono del pilota (tu? un collaboratore?) e in quali orari?
3. **Meteo**: solo avviso informativo o proposta di spostamento automatica? (consiglio: proposta)
4. **Voce**: solo messaggio audio o anche trascrizione (ha un costo)?
5. **Bacheca pubblica del paese**: pubblica su web (SEO) o visibile solo dentro l'app?

---

## 9. La frase da tenere a mente

L'utente di paese non deve imparare Solco: **deve solo dire sì a qualcosa che Solco gli fa risparmiare**. Ogni funzione di questo documento è un modo di chiedere quel sì con una foto, un dito o una voce invece che con una tastiera.