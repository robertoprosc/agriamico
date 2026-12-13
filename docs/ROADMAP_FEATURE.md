# Roadmap — prevenzione dei rischi e nuovi casi d'uso

Data: 13 dicembre 2026 · Stato di partenza: MVP Solco funzionante (2 committenti, 2 contoterzisti, 1 admin, dati demo completi)
Documento di analisi e pianificazione: **non** contiene modifiche al codice.

Riferimenti: `MVP_Marketplace_Agromeccanico.md` (§13 cosa è simulato, §14 rischi legali), `docs/MIGLIORAMENTI.md` (lista P0/P1/P2 già esistente: qui non la ripeto, la richiamo per sigla quando una tua idea coincide).

---

## 0. Sintesi in cinque righe

1. Il rischio "preventivo sbagliato" oggi è reale ma **non per colpa dei coefficienti**: pendenza, pietrosità, varco e coltura sono **dichiarati dal committente** e le foto sono **facoltative**. Il preventivo è matematicamente coerente con i dati inseriti, non con il campo.
2. La clausola "difformità in campo" **esiste già all'80%**: richiesta di integrazione con foto, blocco dell'avvio finché è pendente, ricalcolo di totale e commissioni all'accettazione. Manca il pezzo economico: se il committente rifiuta, l'operatore non ha un diritto di uscita compensato.
3. Sull'adozione degli operatori il vero lock-in non è l'app: è **fattura SDI + Quaderno + escrow reale**. Senza questi resti un canale di lead generation, e il lavoro successivo migra fuori piattaforma.
4. Sull'effetto cluster hai già badge, conteggio e suggerimento admin, ma **nessuno sconto**: senza sconto il cluster resta decorativo. Le liste d'attesa invece non hanno senso finché non esiste una capacità (agenda mezzi).
5. Sulla privacy della posizione: oggi la posizione **è già esposta** prima dell'accettazione (dettaglio sotto con i riferimenti al codice). È il caso più piccolo, più visibile e senza dipendenze esterne: candidato ideale per partire.

---

## 1. Verdetto sulle idee incollate

Legenda: **Fai ora** = alto valore / basso costo, **Pianifica** = utile ma con dipendenze, **Dopo** = solo con trazione, **Non fare** = sconsigliato.
Sforzo come in `MIGLIORAMENTI.md`: **S** ≤ 1 giornata · **M** 2–4 giornate · **L** 1–2 settimane.

| # | Idea | Già nell'MVP? | Verdetto | Sforzo | Perché |
|---|---|---|---|---|---|
| 1a | Preventivo a due fasce (stima + verifica pre-avvio) | No. Oggi c'è un prezzo unico calcolato su dati dichiarati | **Fai ora** | M | Risolve il punto 1 senza satellite: prima foto obbligatorie + conferma guidata, il prezzo diventa vincolante solo dopo. Non promette più precisione di quella che hai. |
| 1b | Clausola "difformità" con prova fotografica | Sì, tranne l'uscita compensata | **Fai ora (parte finale)** | S–M | `surcharge_requests` + blocco avvio + ricalcolo totali ci sono. Manca lo stato "operatore si ritira, trattenuta trasferta" se il committente rifiuta. |
| 1c | Catalogo a perimetro chiaro | Parziale: 5 servizi, nessun "cosa è incluso" | **Fai ora (contenuto)** | S | Nessun dissodamento ignoto in catalogo: giusto. Serve la scheda servizio con incluso/escluso e i vincoli normativi (drone/fitosanitari). |
| 2a | App operatore zero-attrito | Parziale: scheda cantiere, avvia/termina, foto, rapportino | **Pianifica** | M | Navigazione 1 tap (link gratuito, nessuna API), poi coda offline. Il rapportino esiste già. |
| 2b | Valore amministrativo (SDI + Quaderno) | No: fattura HTML dimostrativa, Quaderno solo testo | **Pianifica (il più importante)** | M–L | È il motivo per cui l'operatore resta. Richiede provider SDI e verifica normativa. Vedi A2/C8 in `MIGLIORAMENTI.md`. |
| 2c | Incentivi permanenza + escrow | Escrow simulato | **Dopo** | L | L'escrow vero richiede un PSP autorizzato (A1). Gli sconti commissione prima del volume sono soldi bruciati. |
| 3a | Sconto cluster | Solo badge e conteggio | **Pianifica** | M | Differenziatore economico, ma va deciso chi lo paga. Vedi C1 esistente. |
| 3b | Code e overbooking controllato | No | **Dopo** | M | Senza capacità/agenda (C9) una lista d'attesa è teatro: non sai chi è pieno. |
| 3c | Destagionalizzazione | Catalogo già su 5 servizi stagionali | **Parziale, poi** | S / L | Aggiungere 2–3 servizi fuori picco è contenuto (S); gli abbonamenti ricorrenti sono un altro prodotto (L). |
| 4 | Privacy posizione tipo Airbnb | **No, ed è oggi un buco** | **Fai ora** | S–M | Vedi §2.4: geometria e pin esatti visibili in bacheca prima dell'accettazione. |

Cosa **non** fare adesso, con motivo:

- **Promessa "entro 2 ore"**: non regge sulla stagionalità e rovina la fiducia al primo ritardo. Le finestre a 48–72 h che hai già sono la scelta giusta.
- **Escrow fatto in casa**: serve un PSP autorizzato, non un conto della piattaforma.
- **Prezzi dinamici automatici**: senza dati reali di costo sono scommesse che gli operatori pagano.
- **GPS continuo e telemetria ISOBUS**: costo e complessità alti, valore percepito basso finché le dispute sono poche (C6).
- **Dissodamenti e lavorazioni a incertezza massima**: fuori catalogo finché non hai verifica del suolo.

---

## 2. Stato reale del prodotto, con prove nel codice

Serve per non ricostruire ciò che c'è già.

### 2.1 Preventivo
- `calc_quote()` (`supabase/migrations/003_functions.sql`) usa `area_ha`, `slope`, `stoniness`, `crop`, `gate_width_m` della particella, i coefficienti di `pricing_coefficients`, la distanza dal deposito più vicino e la tariffa minima. **Nessun dato satellite**: tutto ciò che è in ingresso è dichiarato dal committente.
- Le foto della particella sono facoltative (`PhotoInput` nell'editor, max 3) e non bloccano il preventivo. La bacheca mostra "Il committente non ha allegato foto" (Board).
- Il breakdown è coerente: ho verificato che il preventivo salvato dal seed coincida al centesimo con la RPC (`1264,33 = 1264,33`).

### 2.2 Integrazione tariffaria
- Richiesta con foto e stato `pending` → **blocca l'avvio** (`booking_action`, azione `start`).
- All'accettazione il trigger `apply_accepted_surcharge` aggiorna totale, commissione committente e commissione operatore.
- Al rifiuto non succede nulla: il preventivo iniziale resta valido. **Manca** un'uscita compensata per l'operatore.

### 2.3 Cluster e finestre
- `cluster_candidates()` (005) e `clusterCount` lato backend: stesso servizio, finestre sovrapposte, entro 3 km.
- Badge in bacheca, conteggio, sezione "Cluster suggeriti" in admin. **Nessuno sconto**, nessuna ottimizzazione percorso.
- Finestre: `window_start`/`window_end` per prenotazione; **nessuna capacità** (quanti lavori al giorno per operatore/mezzo).

### 2.4 Privacy della posizione — il buco attuale
- La vista `parcels_public` (005) espone `geojson`, `centroid_lat`, `centroid_lng` a chi ha diritto di leggere la particella.
- La policy `"parcels: operatori su prenotazioni"` (002) dà accesso **a ogni contoterzista** quando esiste una prenotazione `open` senza operatore.
- Nel dettaglio richiesta della bacheca la mappa usa il **centroide esatto** (`src/features/operator/Board.tsx:242`), con pendenza, pietre e varco; il poligono completo era comunque ottenibile via API leggendo `parcels_public`.
- Quindi oggi un operatore può localizzare il campo al metro prima di accettare, e confrontarlo con la propria agenda. È esattamente il rischio che vuoi evitare.

### 2.5 Fattura e Quaderno
- `invoices_mock` + `invoice.ts`: documento HTML con disclaimer "non valido ai fini fiscali"; SDI dichiarato "fase 2" con provider.
- La sezione Quaderno in `InvoicesPage.tsx` è un blocco informativo, nessun export.

---

## 3. Privacy posizione: disegno a due livelli

Modello Airbnb: in vetrina vedi la zona, non l'indirizzo; l'indirizzo arriva quando c'è un impegno.

### Livelli

| Livello | Chi | Cosa vede |
|---|---|---|
| **0 · Zona** | Operatori sulla bacheca, prima dell'accettazione | Comune, superficie, coltura, pendenza/pietrosità dichiarate, foto (facoltative), **cerchio di zona** da 1–3 km con centro offuscato, distanza indicativa, finestra, prezzo. Nessun poligono, nessun centroid reale, nessun nome azienda del committente. |
| **1 · preciso** | Operatore **assegnato** (assigned, in_progress, completed, disputed), committente proprietario, admin | Poligono esatto, navigazione, foto, nome particella, contatti. |
| **1 · preciso, revocato** | Operatore dopo `cancelled` senza avvio | Torna a livello 0: nessuna necessità operativa, e il luogo resta riservato. Se il lavoro è stato svolto, lo storico resta visibile per le contestazioni. |
| **Admin** | sempre | Tutto, per assegnazione e risoluzione dispute. |

### Come implementarlo (senza fidarsi della UI)

Nascondere il pin nel frontend **non basta**: la geometria arriverebbe comunque al browser. Serve lato dati.

1. **Policy**: sostituire `"parcels: operatori su prenotazioni"` con accesso pieno solo se `b.operator_id = auth.uid()` (assegnato) o admin/proprietario. Niente più accesso pieno sulle `open`.
2. **Vista di bacheca** (es. `parcels_board`, security definer con filtro esplicito): restituisce `zone_lat`, `zone_lng`, `zone_radius_m`, comune, area, coltura, pendenza/pietre; `geojson` e centroidi reali `null` finché non sei assegnato. L'offuscamento deve essere **deterministico** (offset derivato da `hash(id)`, non `random()`), altrimenti la zona "salta" a ogni refresh e si triangola.
3. **Conteggio cluster lato server**: `clusterCount` oggi è calcolato nel client sui centroidi reali; va spostato in una RPC che usa la geometria vera e restituisce solo il numero, altrimenti il conteggio stesso è un canale di fuga.
4. **UI**: in bacheca sostituire `ParcelMap` con una mappa a cerchio ("zona approssimativa") e togliere il nome della particella quando contiene la località (es. "Masseria De Nicolò — Terlizzi" → "Vigneto · Terlizzi, zona nord"). Dopo l'accettazione la scheda cantiere torna a `ParcelMap` esatta.
5. **Preventivo e trasferta**: restano calcolati sulla geometria reale lato server (RPC security definer). Il cliente non perde precisione di prezzo, l'operatore non guadagna la posizione.
6. **Rivelazione**: alla transizione `accept`/`assign`. Invalidare la cache della bacheca e della prenotazione, così il pin esatto compare subito all'operatore e sparisce agli altri.
7. **Opt-in del committente** (opzionale, fase 2): "mostra la posizione in bacheca" per lavori urgenti, con avviso chiaro. Default: nascosta.

Rischi da gestire:

- **Accettare alla cieca**: è il patto Airbnb. Mitigazione: comune + distanza indicativa + foto + dati dichiarati + clausola difformità (già pronta). Se l'operatore arriva e il campo non è quello dichiarato, apre l'integrazione o si ritira (punto 1b).
- **Doppio screenshot**: chi accetta per primo vede il punto; gli altri no. È il comportamento voluto, non un bug.
- **Distanza e cluster approssimati**: etichettare "~" in UI; lo sconto cluster si calcola dopo, sul dato reale.
- **Storage foto**: una foto del cancello può contenere un cartello con l'indirizzo. Fase 1: foto visibili in bacheca solo se il committente le carica (già così). Fase 2: avviso in upload "evita targhe e cartelli".

Sforzo: **S–M** (una migrazione per policy/vista, una RPC per il cluster, due componenti mappa, test RLS con i 5 account). Nessuna dipendenza esterna.

---

## 4. Roadmap a tre casi

Ogni caso è un pacchetto coerente, non una lista della spesa: si sceglie il caso, si esegue per intero, si misura.

### Caso A — "Preventivo blindato" (fiducia nel prezzo)
Tesi: se il prezzo è credibile e la posizione è protetta, il committente prenota e l'operatore accetta senza litigare.

| Fase | Cosa | Tocca | Sforzo | Done when |
|---|---|---|---|---|
| A1 | Privacy posizione due livelli (§3) | migrazione RLS + vista/RPC, Board, BookingDetail, tipi | S–M | Da un secondo account operatore la bacheca mostra solo il cerchio; dopo `accept` compare il poligono esatto |
| A2 | Foto obbligatorie + checklist guidata prima del preventivo vincolante (varco ≥ 2,6 m, rocce visibili, accesso, sesto) | ParcelEditor/QuoteWizard, `calc_quote` (flag `verified`), UI | M | Senza 3 foto e checklist il preventivo resta "stima"; con foto diventa "confermato" e il badge cambia |
| A3 | Stima vs conferma: banda indicativa e dicitura chiara ("stima da verificare" / "prezzo confermato") | QuoteWizard, BookingDetail, checkout | S–M | Il committente vede la differenza prima di pagare; nessun testo promette precisione non misurata |
| A4 | Uscita compensata su integrazione rifiutata (stato `withdrawn` + trattenuta trasferta, simulata) | `booking_action`, timeline, policy | S–M | Con integrazione rifiutata l'operatore chiude con "trasferta riconosciuta"; il committente vede il rimborso parziale |
| A5 | Catalogo a perimetro: incluso/escluso, vincoli normativi (drone/fitosanitari da verificare) | dati servizi + AdminPricing + schede | S | Ogni servizio mostra cosa comprende e cosa no |

KPI: % preventivi con foto completa; delta medio preventivo/finale; contenziosi per 100 lavori; tasso di accettazione in bacheca.
Rischi: foto obbligatorie = più attrito all'inizio → misurare l'abbandono nel wizard e prevedere "salva e completa dopo".

### Caso B — "Operatore zero-attrito" (offerta)
Tesi: l'operatore resta se chiudere un lavoro costa meno tempo che farlo fuori piattaforma.

| Fase | Cosa | Tocca | Sforzo | Done when |
|---|---|---|---|---|
| B1 | Navigazione 1 tap verso la particella (link mappe, nessuna API a pagamento) | OperatorJobDetail | S | Dal cantiere assegnato si apre il navigatore con la destinazione |
| B2 | Coda offline per Arrivato/Avvia/Termina + foto | client IndexedDB/outbox | M | In modalità aereo le azioni restano in coda e si sincronizzano al ritorno (vedi B1 in `MIGLIORAMENTI.md`) |
| B3 | Fattura SDI in sandbox, poi reale, via provider accreditato | Edge Function + provider | M–L | Una fattura di prova supera la validazione del provider; il documento HTML resta solo come anteprima |
| B4 | Export Quaderno dai trattamenti (data, prodotto, dose, particella, mezzo, operatore) | nuova vista/export | M | Un trattamento genera un file coerente e archiviato (C8) |
| B5 | Supporto assistito ai primi operatori (telefono/WhatsApp) | processo, non software | — | Primi 5 operatori con agenda aggiornata per 4 settimane |

KPI: tempo medio per chiudere un lavoro; % lavori chiusi in app; fatture emesse; riuso a 30 giorni.
Dipendenze: provider SDI (costo per documento), verifica normativa su Quaderno (la data 1/1/2027 indicata nella tua nota va confermata con un consulente), contratto/DPA.

### Caso C — "Capacità e stagioni" (efficienza)
Tesi: il vantaggio economico si vede quando il mezzo non viaggia a vuoto.

| Fase | Cosa | Tocca | Sforzo | Done when |
|---|---|---|---|---|
| C1 | Disponibilità mezzi e capacità giornaliera (blocco accettazione se il mezzo è impegnato) | nuova tabella + `booking_action` | M | Due accettazioni sullo stesso mezzo nella stessa finestra vengono bloccate con messaggio chiaro (C9) |
| C2 | Sconto trasferta cluster, applicato solo sulla voce trasferta e con tetto | `calc_quote`, checkout, badge | M | Con due richieste in cluster lo sconto appare come riga separata e non supera la trasferta (C1 esistente) |
| C3 | Lista d'attesa trasparente per zona e finestra | dopo C1 | M | Chi prenota su una finestra satura vede la coda e le alternative, non un errore |
| C4 | Destagionalizzazione: 2–3 servizi fuori picco con perimetro | catalogo | S | Un operatore ha almeno un servizio prenotabile nei mesi morti |

KPI: km a vuoto per lavoro; saturazione settimanale; % prenotazioni in cluster; mesi con almeno un lavoro per operatore.
Nota: C1 è prerequisito di C3. Senza capacità, la lista d'attesa non sa cosa significa "pieno".

### Confronto

| | Caso A | Caso B | Caso C |
|---|---|---|---|
| Valore percepito dal committente | alto | medio | medio |
| Valore percepito dall'operatore | medio | alto | alto |
| Dipendenze esterne | nessuna | SDI, legale | nessuna |
| Rischio principale | attrito sulle foto | costo provider, tempi | modello capacità da tarare |
| Tempo a valore visibile | 1–2 sprint | 2–3 sprint | 2–3 sprint |
| Differenziazione vs concorrenti | alta (privacy + prezzo verificato) | alta (burocrazia) | media |

---

## 5. Consiglio: da dove partire

**Caso A, e dentro il caso A la privacy (A1) per prima.**

Motivi, in ordine di peso:

1. Oggi la posizione esatta è già visibile prima dell'accettazione: è un difetto dimostrabile, non un'ipotesi, e contraddice il posizionamento "marketplace gestito".
2. Costa poco, non ha dipendenze esterne e si prova con i dati demo già presenti (secondo operatore in bacheca).
3. Abilita la narrazione commerciale giusta: "il committente pubblica la zona, l'operatore accetta e solo allora vede il campo".
4. A2/A3 (foto + stima/conferma) si appoggiano alla stessa schermata e allo stesso momento del flusso: farli insieme riduce il lavoro di UI.

Sequenza consigliata, se scegli A: **A1 → A2 → A3 → A4 → A5** in due sprint. Poi B (B1 → B3 in sandbox). C quando ci sono i primi operatori reali e le prime 20 prenotazioni: senza volume, il cluster non si misura.

Se invece il vincolo è "far vedere qualcosa di nuovo in una demo", A1 + A2 in un solo passaggio danno il cambiamento più visibile con il rischio più basso.

---

## 6. Decisioni che servono da te

1. **Soglia di privacy**: comune + cerchio 1–3 km (consigliato), oppure solo comune senza cerchio (più protettivo, ma la bacheca diventa cieca)? Il cerchio serve a stimare la trasferta.
2. **Foto obbligatorie**: bloccanti per il preventivo vincolante (consigliato) o solo incentivate con un badge "preventivo verificato"?
3. **Chi paga lo sconto cluster**: la piattaforma (costo di marketing, tetto sulla trasferta) o l'operatore (riduce il suo netto)? Consigliato: tetto pari alla trasferta risparmiata, nessun costo se non c'è cluster confermato.

---

## 7. Mappa con `docs/MIGLIORAMENTI.md`

Per non duplicare lavoro già scritto lì:

- Privacy posizione: **nuovo** (non presente in quella lista).
- Preventivo a due fasce / foto obbligatorie: si appoggia a **C7** (catasto/DEM) solo in fase successiva; la parte foto/checklist è nuova.
- Integrazione con uscita compensata: completa **C2** (controproposta) e **C3** (penali).
- Zero-attrito: **B1** (offline), **C5** (geofence), **C6** (GPS); la navigazione 1 tap è nuova e minuscola.
- SDI e Quaderno: **A2** e **C8**.
- Cluster e sconto: **C1**; capacità mezzi **C9**; lista d'attesa è nuova ma dipende da C9.
- Incentivi/routing automatico: **C10**, da tenere dopo.