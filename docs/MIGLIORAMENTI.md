# Miglioramenti proposti — Solco MVP

Stato attuale: flusso completo committente → operatore → admin, preventivatore, escrow simulato, prova foto, fattura mock, PWA, RLS e demo locale.
Questa lista è ordinata per **impatto sul business** e divisa per tipo. Non è stata implementata: richiede decisioni di prodotto/legali.

Legenda: **P0** prima di utenti reali · **P1** prossimo ciclo · **P2** dopo trazione.
Sforzo: **S** ≤ 1 giornata · **M** 2–4 giornate · **L** 1–2 settimane.

---

## A. Priorità assoluta (prima di aprire a utenti reali)

| # | Miglioramento | Tipo | Perché | Sforzo |
|---|---|---|---|---|
| A1 | **Pagamenti ed escrow reali** (Stripe Connect o Mangopay) con pre-autorizzazione, split fee e KYC | Logica | L’MVP simula `escrow_held`; senza PSP autorizzato non si può incassare né rilasciare. | L |
| A2 | **Fatturazione SDI reale** (Fatture in Cloud / Aruba via Edge Function) + conservazione | Logica | La fattura HTML è dimostrativa e non valida fiscalmente. | M–L |
| A3 | **Suite RLS + E2E** (matrice 5 utenti × tabelle, pgTAP, Playwright sui 14 step di accettazione) | Strutturale | Oggi esistono solo typecheck/build: una policy sbagliata non viene intercettata. | M |
| A4 | **Verifica operatori** (visura, ATECO 01.61, RC conto terzi, patentini con scadenza) | Logica | Il marketplace deve garantire chi esegue il servizio; oggi sono campi dichiarativi. | M |
| A5 | **Privacy, termini, DPA e conservazione dati** | Legale/Ops | Prerequisito GDPR e contrattuale per il primo utente reale. | S–M |

---

## B. Miglioramenti UI / UX

### B1. Coda offline per le azioni di campo — P0, M
Oggi “Arrivato / Avvia / Termina” richiede rete. In campagna la connessione manca proprio nel momento operativo.
**Come:** IndexedDB con outbox delle azioni + foto, sync al ritorno della rete (Background Sync), badge “in attesa di invio”, conflitti risolti lato server con timestamp. È il miglioramento che più riduce l’attrito reale.

### B2. Agenda settimanale operatore con percorso — P1, M
La pagina *I miei cantieri* è una lista. Una griglia settimanale con finestre, buchi e tratte a vuoto rende evidente dove conviene accettare un cluster.
**Come:** vista calendario 7 giorni, drag della finestra (solo admin/operatore), bottone “ottimizza percorso” con OpenRouteService (free tier), stima km/ore.

### B3. Mappa operativa admin con assegnazione dal pin — P1, M
La mappa esiste per l’operatore, non per l’admin. Serve una vista particelle richieste + basi operatori + raggio, con click sul pin → assegna.
**Come:** riuso `BoardMap` con marker per stato, pannello laterale, selezione multipla per `cluster_hint`, suggerimento operatore più vicino.

### B4. Modalità “guanti e sole” — P1, S
In campo i target sono troppo piccoli e il contrasto cala sotto il sole.
**Come:** toggle “Campo” che aumenta target a ≥ 56 px, testo a 17 px, riduce densità e usa il giallo/arancio per le azioni primarie. Già parzialmente presente nella scheda cantiere.

### B5. Foto: flusso unico dopo il salvataggio — P1, S
In Supabase le foto caricate su una particella nuova finiscono in `p/new` e l’operatore non le vede. Va chiuso prima di usare il prodotto con dati reali.
**Come:** salvataggio particella → upload nella cartella `p/<id>`; oppure spostamento oggetti con `storage.move` dopo il save.

### B6. Feed notifiche in-app + badge — P1, S–M
La timeline è ottima nel dettaglio, ma fuori schermo non si sa che è cambiato qualcosa.
**Come:** campanella con eventi `booking_events` non letti (tabella `notifications_read`), badge sulla bottom nav, poi Web Push (VAPID) in fase 2.

### B7. Onboarding guidato del primo utilizzo — P2, S
Un committente che entra per la prima volta non sa cosa sia un coefficiente o perché serve la foto del varco.
**Come:** tre slide contestuali sulla prima particella e sul primo preventivo, con “salta”; nessun tour forzato.

### B8. Tabelle admin virtualizzate e filtri salvati — P2, S
Con centinaia di prenotazioni il rendering riga-per-riga diventa pesante e i filtri si perdono al refresh.
**Come:** `@tanstack/react-virtual`, filtri in query string, export CSV della selezione.

### B9. Accessibilità e contrasto — P2, S
Falta un audit sistematico (focus, label, contrasto, `prefers-reduced-motion`).
**Come:** axe + test manuale con tastiera e zoom 200%; obiettivo WCAG 2.2 AA sulle schermate operative.

---

## C. Miglioramenti di logica / funzionalità

### C1. Cluster automatico con sconto esplicito — P1, M
Oggi il cluster è un badge informativo e un suggerimento admin. È il differenziatore economico del progetto.
**Come:** query PostGIS `st_dwithin(…, 3000)` + finestre sovrapposte + stesso servizio; sconto trasferta configurabile (es. −18%) mostrato nel preventivo come voce separata; il committente vede “mezzo già in zona”.

### C2. Integrazione tariffaria: controproposta e parziale — P2, S
Il committente può solo accettare o rifiutare. Una controproposta riduce le dispute.
**Come:** `counter_amount` + stato `negotiating`, poi accettazione; trigger di ricalcolo già pronto.

### C3. Penali di annullamento e no-show — P1, S
Annullare a 12 ore dall’avvio danneggia l’operatore e non ha costo.
**Come:** policy configurabile (es. 0 € > 72 h, 20% entro 24 h), trattenuta sull’escrow, evento tracciato.

### C4. Reputazione e ripetizione — P2, M
Nessun rating oggi. Serve per scegliere tra operatori e per il matching futuro.
**Come:** valutazione 1–5 dopo approvazione, media sull’operatore, filtro “già lavorato con lui”, richiesta di ri-prenotazione in un tap.

### C5. Arrivo automatico con geofence — P2, S–M
“Sono arrivato” è un tap manuale. La posizione può confermarlo.
**Come:** `watchPosition` + soglia 150 m dal centroide/particella, proposta automatica “Sembra che tu sia arrivato. Confermi?”, poi evento `arrived`.

### C6. Prova GPS e telemetria — P2, L
L’MVP registra ettari e foto dichiarati. La prova oggettiva riduce le contestazioni.
**Come:** traccia GeoJSON dal telefono, calcolo ettari lavorati, import ISOBUS/xFarm per i mezzi compatibili; fase successiva.

### C7. Import catasto/AGEA e pendenza DEM — P1, L
Oggi il perimetro si disegna a mano e la pendenza è dichiarata: è il maggiore attrito per un proprietario urbano.
**Come:** WMS Catasto/AGEA per il click sulla particella, DEM Copernicus per la pendenza automatica via Edge Function; l’utente conferma, non compila.

### C8. Quaderno di Campagna — P2, M
Promessa del design, assente nel prodotto.
**Come:** export QdC dai trattamenti (data, prodotto, dose, particella, mezzo, operatore), firmato e conservato; integrazione con provider QdC.

### C9. Disponibilità mezzi e calendario — P2, M
Un mezzo “disponibile” non significa libero in una data.
**Come:** tabella `machine_unavailability`, blocco dell’accettazione se il mezzo è impegnato, suggerimento finestre alternative.

### C10. Matching automatico e notifiche — P2, M
La bacheca funziona per pochi operatori; a scala serve assegnazione automatica.
**Come:** punteggio distanza/raggio/servizio/rating, notifica ai primi 3, escalation all’admin dopo N ore, sempre con conferma umana.

---

## D. Miglioramenti strutturali / tecnici

### D1. Code splitting e performance — P1, S
Il bundle è ~860 kB (239 kB gzip). Leaflet e le pagine admin non servono al login.
**Come:** `React.lazy` per rotte, `manualChunks` per `leaflet`, `supabase`, `turf`; obiettivo < 200 kB gzip sulla prima schermata.

### D2. Tipi generati da Supabase — P1, S
L’adattatore usa `any` ai confini PostgREST: un cambio colonna non rompe il build.
**Come:** `supabase gen types typescript` in CI, tipi `Database` e mapping espliciti; sostituire gli `any` residui.

### D3. Test di integrazione e RLS in CI — P0/P1, M
Vedi A3. Aggiungere GitHub Actions: typecheck, build, lint, test RLS con utenti seminati, deploy preview Netlify.

### D4. Edge Functions per i servizi esterni — P2, M
SDI, DEM, PDF, routing e webhook PSP non devono stare nel client né in Netlify Functions sparse.
**Come:** una function per dominio, secret lato server, idempotenza e retry; log strutturati.

### D5. Osservabilità — P2, S
Oggi non c’è traccia degli errori in produzione.
**Come:** Sentry (frontend + Edge), eventi prodotto (funnel preventivo→pagamento→assegnazione) e alert su richieste aperte > 24 h.

### D6. Ambienti separati e migrazioni versionate — P1, S
Un solo progetto Supabase rischia di mescolare test e dati demo.
**Come:** dev/staging/prod, `supabase db push` in CI, seed solo su dev, backup e rollback documentati.

### D7. Storage lifecycle e URL firmati — P2, S
Le foto cresceranno e le signed URL scadono in 1 h.
**Come:** policy di retention (es. 24 mesi), compressione già presente, cache delle URL con refresh e cancellazione alla chiusura pratica.

### D8. Rate limiting e CSP — P2, S
Nessun limite sulle RPC pubbliche e nessuna CSP.
**Come:** limiti per IP/utente su `calc_quote`/`create_booking`, CAPTCHA solo se necessario, CSP con `connect-src` Supabase/Esri.

---

## E. Cosa non fare adesso

- **Registrazione pubblica e onboarding autonomo:** prima servono verifica operatori e contratti.
- **Escrow reale “fatto in casa”:** serve un PSP autorizzato, non un conto della piattaforma.
- **Prezzi dinamici automatici:** senza dati reali sui costi rischiano di bruciare la fiducia degli operatori.
- **Troppe integrazioni insieme:** catasto, DEM, SDI e ISOBUS vanno sequenziati; il primo valore è chiudere il ciclo preventivo→lavoro→pagamento.

---

## F. Ordine consigliato (prossimi 6 sprint)

1. **Sprint 1:** D1 code splitting, D2 tipi generati, B5 foto, B4 modalità campo.
2. **Sprint 2:** C1 cluster + sconto, B2 agenda operatore, B6 notifiche in-app.
3. **Sprint 3:** C7 import catasto + DEM, B3 mappa admin, C3 penali.
4. **Sprint 4:** A1 PSP reale + A2 SDI (sandbox), C9 disponibilità mezzi.
5. **Sprint 5:** A3 test RLS/E2E, D3 CI, D6 ambienti, D5 Sentry.
6. **Sprint 6:** B1 coda offline, C5 geofence, C4 reputazione.

**Il prossimo passo che sblocca più valore:** A1 + A2 in sandbox, preceduti da B5 e D1 perché sono gli unici difetti visibili a un utente reale che oggi userebbe il prodotto.