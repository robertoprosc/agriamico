# Solco · Piano business e prodotto per il giorno 0

Data: 14 dicembre 2026 · Stato dell'app: MVP funzionante su Supabase con dati demo, privacy posizione, modalità scura, notifiche in-app, recensioni, blocco sovrapposizioni agenda. **Pagamenti, escrow e fatture sono simulati.** Questo documento dice cosa serve per trasformarlo in un servizio che puoi vendere e incassare davvero dal primo giorno.

Come leggerlo: **P0** = senza questo non puoi incassare; **P1** = serve per i primi 90 giorni; **P2** = dopo i primi numeri. Gli importi sono **ipotesi di lavoro da validare**, non previsioni.

---

## 1. Sintesi in dieci righe

1. Oggi Solco è un **prototipo credibile**, non un servizio vendibile: manca il denaro vero, la fattura elettronica, la verifica degli operatori, il contratto e l'assistenza.
2. Il prodotto ha già tre cose difficili da costruire e giuste: preventivo parametrico, privacy della posizione, flusso di lavoro completo con contestazioni e approvazione.
3. Il modello economico è già scritto nel codice: **3% al committente + 10% al contoterzista** sul valore del servizio.
4. Il primo mercato non è l'Italia: è **un'area con 10 contoterzisti e 3 aziende agricole di riferimento** (Bari–BAT), per saturare la bacheca.
5. La vendita parte dall'**offerta**, non dalla domanda: senza operatori disponibili, un committente che prenota e aspetta è un cliente perso.
6. Il "giorno 0" si definisce con una frase: *un committente paga, un operatore lavora, il denaro arriva, la fattura esiste, e se qualcosa va storto c'è qualcuno che risponde*.
7. Tutto il resto (cluster, Quaderno, lista d'attesa, recensioni pubbliche) è crescita, non sopravvivenza.
8. Il vero lock-in non è il marketplace: è **burocrazia risparmiata** (fattura, Quaderno, riconciliazione) e **pagamento garantito**.
9. Il rischio numero uno non è tecnico: è la **disintermediazione** (primo lavoro in piattaforma, i successivi su WhatsApp).
10. Servono tre decisioni prima di scrivere altro codice: **commissione del pilota**, **provider di pagamento**, **forma legale/assicurazione**.

---

## 2. Mercato e posizionamento

### 2.1 Chi compra
| Segmento | Dimensione tipica | Cosa compra davvero | Come si convince |
|---|---|---|---|
| Azienda agricola familiare | 2–20 ha, ulivo/vite/seminativo | Certezza del prezzo e del giorno; non perdere il raccolto | Preventivo chiaro, importo protetto, un numero di telefono |
| Azienda strutturata | 20–100 ha, più particelle | Pianificazione e documenti per i controlli | Storico lavori, report, Quaderno, fatture corrette |
| Contoterzista piccolo | 1–3 mezzi, agenda a voce | Lavoro pagato e meno km a vuoto | Commesse vicine, incasso garantito, fattura fatta da noi |
| Contoterzista strutturato | 4+ mezzi, squadre | Saturazione e margine per mezzo | Calendario, cluster, misura dei km |

### 2.2 Posizionamento
- **Per il committente**: "Il prezzo lo sai prima, il lavoro è tracciato, paghi solo quando approvi."
- **Per il contoterzista**: "Lavori vicini, incassi sicuri, la carta la facciamo noi."
- **Contro chi**: WhatsApp e passaparola non danno garanzia, non documentano, non pianificano. Solco non vende "un'altra app": vende **certezza e documenti**.

### 2.3 Area di lancio
Un solo bacino raggiungibile in mezz'ora d'auto: **Bitonto–Terlizzi–Bitetto–Palo del Colle–Rutigliano**. Regola: non aprire un secondo comune finché la bacheca del primo non ha almeno **8 operatori attivi** e **fill rate > 70%**.

---

## 3. Modello di business

### 3.1 Ricavi
| Fonte | Oggi nel codice | Proposta giorno 0 | Note |
|---|---|---|---|
| Commissione committente | 3% | 3% (invariata) | Già accettata, bassa frizione |
| Commissione contoterzista | 10% | **5% nel pilota**, 10% dal 4° mese | Il 13% totale è troppo per chi lavora in nero |
| Fattura/Quaderno come servizio | assente | €2–5 per pratica o incluso nel 10% | È il vero motivo per restare |
| Escrow/incasso | simulato | Incluso nella commissione | Non vendere il "pagamento sicuro" a parte |
| Abbonamento operatore (futuro) | assente | Solo dopo 50 lavori/mese | Non ora |

**Regola d'oro**: la commissione si applica solo sul **servizio effettivamente approvato**, mai sulla trasferta annullata o sull'integrazione rifiutata.

### 3.2 Unit economics (ipotesi, da misurare)
Ordine medio assunto: **€ 1.200** di servizio.

| Voce | Con 13% | Con 8% (pilota) |
|---|---|---|
| Commissione Solco | € 156,00 | € 96,00 |
| Costo PSP (~1,5% + €0,25) | −€ 18,40 | −€ 18,40 |
| Fattura elettronica (1 documento) | −€ 0,50 | −€ 0,50 |
| Assistenza variabile | −€ 10,00 | −€ 10,00 |
| **Margine di contribuzione** | **≈ € 127** | **≈ € 67** |
| Lavori/mese per coprire € 4.000 fissi | 32 | 60 |
| Lavori/mese per coprire € 8.000 fissi | 63 | 120 |

Con 60 lavori/mese e 8% il pilota è in pari solo con costi fissi bassi: è per questo che il pilota va tenuto **corto (90 giorni)** e con supporto minimo.

### 3.3 Chi incassa e chi fattura
Oggi Solco è una **ditta individuale in regime forfettario**: questo è compatibile con il pilota **solo se** i soldi del committente non transitano su un tuo conto. Il flusso corretto è: il PSP incassa e detiene l'importo (conto di salvaguardia), il lavoro viene approvato, il PSP paga il contoterzista, e tu emetti **una fattura di sola commissione** (3% + 5–10%) con la tua P. IVA. Tu non sei il depositario dei fondi di terzi: se un giorno vorrai tenere saldi in piattaforma o concedere credito, servirà una forma giuridica e un conto dedicato, da valutare con un consulente.

La fattura al committente per il servizio la emette il **contoterzista**, non Solco; Solco emette solo la propria commissione e, se la venderai come servizio, la pratica Quaderno.

### 3.4 Prezzo psicologico
- Il committente confronta con "quanto mi chiede quello che conosco": il 3% su €1.200 sono €36, meno di una telefonata di trattativa.
- Il contoterzista confronta con "quanto mi resta": a 10% su €1.200 restano €1.080 meno carburante. A 5% restano €1.140.
- **Non** introdurre abbonamenti prima di aver dimostrato che la piattaforma porta lavoro ripetuto.

---

## 4. Cosa rende l'app vendibile dal giorno 0

Definizione operativa: puoi aprire le vendite quando questi **dieci** punti sono veri.

| # | Requisito | Stato oggi | Cosa manca |
|---|---|---|---|
| 1 | **Incasso reale** con carta e bonifico, con split e rimborsi | Simulato | PSP (Stripe Connect / Mangopay), ledger, webhook, riconciliazione |
| 2 | **Rilascio del denaro** solo dopo approvazione, con tempi chiari (es. T+2) | Simulato | Ledger escrow, payout, gestione rimborsi e chargeback |
| 3 | **Fattura elettronica** all'operatore e al committente | HTML dimostrativo | Provider SDI, stati invio/ricevuta, note di credito |
| 4 | **Fattura di commissione** emessa da Solco | Assente | Dati fiscali piattaforma, numerazione, SDI, incasso |
| 5 | **Verifica operatori** con scadenze | Assente | Upload visura/assicurazione/DURC/patentino, badge, blocco alla scadenza |
| 6 | **Contratto per intervento** e condizioni d'uso | Assente | PDF generato, accettazione, conservazione, privacy |
| 7 | **Assistenza** con orari e tempi di risposta | Assente | Numero/WhatsApp, coda segnalazioni, SLA dispute |
| 8 | **Contestazioni** con esito e rimborso | Parziale (flusso c'è) | SLA, prove, decisione admin tracciata (audit) |
| 9 | **Metriche minime** per decidere | Assenti | Eventi: particella, preventivo, checkout, lavoro, contesa, rimborso |
| 10 | **Fiducia tecnica**: backup, log, monitoraggio errori, uptime | Parziale | Backup verificati, Sentry, audit log admin, runbook |

Senza 1–4 non puoi incassare; senza 5–7 non puoi gestire il primo intoppo; senza 8–10 non puoi migliorare.

---

## 5. Funzionalità e logiche mancanti, per pilastro

### 5.1 Denaro (P0)
| Funzione | Logica richiesta | Perché |
|---|---|---|
| PSP + KYC | Conto merchant, verifica identità, payout su IBAN, fee trasparenti | Senza non c'è ricavo |
| Ledger a partita doppia | Ogni euro: autorizzato → trattenuto → rilasciato/rimborsato; nessun saldo calcolato a runtime | Gli errori sui soldi non si correggono con un `if` |
| Idempotenza | Chiave per pagamento/rimborso/payout, webhook firmati | Doppi addebiti = causa persa |
| Rilascio automatico | Approvazione → payout T+2; contestazione → blocco; annullo → rimborso totale | Regola già scritta nel prodotto |
| Commissione | Calcolo su totale approvato, fattura Solco, IVA corretta | Oggi la commissione è solo un numero |
| Riconciliazione | Export incassi/rimborsi/payout allineati per prenotazione | Chiusura mensile |
| Solleciti | Promemoria su bozza non pagata (in-app; email solo se decisa) | Recupero carrelli |

### 5.2 Burocrazia (P0/P1)
| Funzione | Logica | Perché |
|---|---|---|
| Fattura elettronica | Provider SDI, XML, conservazione, stati | Obbligo di legge per chi fattura |
| Registro trattamenti | Prodotto, dose, avversità, particella, operatore, mezzo, data, foto etichetta | Base del Quaderno |
| Export Quaderno | CSV/PDF con formato concordato; **da validare con consulente** | Serve all'azienda agricola, non al contoterzista |
| Contratto intervento | Parti, particella, servizio, prezzo, finestra, clausole (difformità, annullo, contesa) | Riduce le liti |
| Conservazione documenti | 10 anni fiscali, accesso cliente/operatore | Requisito, non optional |

### 5.3 Fiducia (P0/P1)
| Funzione | Logica | Perché |
|---|---|---|
| Verifica documentale | Visura camerale, RC professionale, DURC, patentino; scadenza con blocco automatico | Un mezzo non assicurato è un rischio per tutti |
| Recensioni con regole | Solo dopo lavoro completato (fatto), soglia minima di lavori per pubblicare la media, replica dell'operatore | Già fatto in parte |
| Badge verificato | Visibile in bacheca e scheda, con data ultima verifica | Segnale commerciale |
| SLA contestazioni | Prima risposta 24h, decisione 5 giorni, prove foto/timeline | Se non rispondi, perdi entrambi |
| Assicurazione interventi | Copertura danni a cose/terzi durante il lavoro | Da valutare con broker |

### 5.4 Operatività (P0/P1)
| Funzione | Logica | Perché |
|---|---|---|
| Disponibilità mezzi | Blocco accettazione se il mezzo è impegnato (agenda per operatore già fatta) | Evita promesse impossibili |
| Matching | Ordinamento per distanza, mezzi compatibili, affidabilità, cluster | Più accettazioni, meno km |
| Navigazione | Link mappe (già presente) | Chi arriva tardi perde fiducia |
| Offline in campo | Coda Arrivato/Avvia/Termina + foto | In campagna la rete manca |
| Supporto operatore | Numero/WhatsApp, aggiornamento agenda assistito nei primi 30 giorni | Gli operatori poco digitali hanno bisogno di una mano |
| Onboarding | Prima particella in < 3 minuti, video da 30 secondi, aiuto su ogni campo | Riduce abbandoni |

### 5.5 Comunicazione (P1, con scelta dell'utente)
Hai scelto **notifiche solo in-app**: resta così per gli eventi di lavoro. Però alcune comunicazioni sono **legali o di servizio**, non "notifiche": ricevuta di pagamento, fattura, recupero password, comunicazione di contestazione. Vanno decise esplicitamente (vedi §12), perché senza un canale scritto alcune tutele non esistono.

### 5.6 Controllo e metriche (P0)
| Evento | A cosa serve |
|---|---|
| `parcel_created`, `quote_opened`, `quote_created`, `checkout_started`, `payment_succeeded` | Imbuto e punti di abbandono |
| `booking_accepted` (tempo), `job_started`, `job_completed`, `payment_released` | Liquidità e tempi |
| `surcharge_requested/accepted/rejected` | Quanto il preventivo sbaglia |
| `dispute_opened/resolved`, `refund_issued` | Rischio e qualità |
| `operator_verified`, `document_expired` | Rischio legale |

Oggi **zero** di questi eventi è tracciato: senza numeri, ogni release è un'opinione.

---

## 6. Piano prodotto in tre fasi

### Fase 0 · "Si può incassare" (4–8 settimane)
PSP + ledger + payout/rimborsi; SDI + fattura commissione; verifica operatori con scadenze; contratto PDF; assistenza minima; analytics eventi; backup e monitoraggio.
**Done when**: un lavoro reale da €1.000 produce un addebito, un payout, due fatture elettroniche accettate e un rimborso di prova.

### Fase 1 · "Si può crescere" (settimane 9–16)
Disponibilità mezzi, onboarding guidato, coda offline, export Quaderno, cluster con sconto trasferta, lista d'attesa, centro assistenza segnalazioni.
**Done when**: un operatore chiude 3 lavori in una settimana senza chiamare il supporto; il 60% dei preventivi ha foto; i km a vuoto scendono.

### Fase 2 · "Si può scalare" (oltre)
Seconda area, ruoli supporto, recensioni pubbliche con moderazione, abbonamenti operatori, integrazione gestionale, report per assicurazioni/banche.

---

## 7. Go-to-market del giorno 0 (90 giorni)

### Settimane 1–2 · Offerta
- Seleziona **10 contoterzisti** in un raggio di 20 km: 6 con trincia/trattore, 2 potatura, 2 raccolta.
- Offerta: 0% commissione per i primi 3 lavori, agenda aggiornata da te per telefono, pagamento a 48h dall'approvazione.
- Raccogli: visura, assicurazione, IBAN, disponibilità per fasce.

### Settimane 3–4 · Domanda
- **3 aziende agricole "ancora"** con 10–30 ha ciascuna, disposte a fare da caso studio.
- Onboarding in campo: disegni la particella insieme, fai il primo preventivo tu, spieghi la garanzia.
- Materiale: una pagina con tre schermate e il numero di telefono.

### Settimane 5–12 · Ciclo
- Obiettivo: **20 lavori**, non 200. Ogni lavoro: preventivo con foto, escrow, approvazione, fattura.
- Ogni venerdì: 15 minuti con operatori (WhatsApp), 15 con committenti; raccogli attriti e li trasformi in backlog.
- Misura: fill rate, tempo di accettazione, contestazioni, riuso.

### Perdita di clienti: come evitarla
- **Escrow trattenuto** fino all'approvazione: chi vuole uscire lo fa prima del lavoro, non dopo.
- **Valore fuori piattaforma**: fattura, Quaderno, storico, garanzia, sconto trasferta sui lavori vicini.
- **Patti chiari**: chi prende un lavoro e lo chiude fuori paga una penale (da scrivere nel contratto e nelle condizioni operatore).
- **Relazione**: il supporto chiama, non aspetta la mail.

---

## 8. Numeri del pilota (scenari)

Ipotesi: area singola, 10 operatori, 3 aziende ancora, ticket medio €1.200, take 8% nel pilota.

| | Pessimistico | Base | Ottimistico |
|---|---|---|---|
| Lavori/mese al mese 3 | 8 | 20 | 35 |
| GMV/mese | € 9.600 | € 24.000 | € 42.000 |
| Ricavo commissioni | € 768 | € 1.920 | € 3.360 |
| Costi variabili (PSP, SDI, supporto) | € 250 | € 520 | € 900 |
| Margine di contribuzione | € 518 | € 1.400 | € 2.460 |
| Costi fissi (solo fondatore + strumenti) | € 3.500 | € 3.500 | € 3.500 |
| **Risultato** | **−€ 2.982** | **−€ 2.100** | **−€ 1.040** |

Conclusione: **il pilota non si autofinanzia**. Serve o un fondo di 6 mesi (≈ € 15–25k) o un modello di ricavo aggiuntivo (servizi di fatturazione/Quaderno, consulenza, contributi), oppure partire con costi fissi quasi zero. Il numero da tenere d'occhio non è il GMV: è **quanti lavori ripetono lo stesso cliente**.

---

## 9. Rischi e mitigazioni

| Rischio | Probabilità | Impatto | Mitigazione |
|---|---|---|---|
| Disintermediazione dopo il primo lavoro | Alta | Alto | Escrow, fattura/Quaderno, penale contrattuale, cluster, assistenza |
| Bacheca vuota (offerta insufficiente) | Alta | Alto | Partire con 10 operatori prima di aprire ai committenti |
| Stagionalità (6–8 mesi di lavoro) | Certa | Medio | Servizi fuori picco, abbonamenti, manutenzione |
| Contestazioni e rimborsi | Media | Alto | Foto obbligatorie, checklist, SLA, ledger corretto |
| Provider PSP/SDI che cambia prezzi | Media | Medio | Contratto, secondo fornitore valutato |
| Normativa (drone, fitosanitari, Quaderno) | Media | Alto | Consulente legale/agronomo prima di vendere il servizio |
| Insolvenza del contoterzista | Bassa | Alto | Verifica documenti, assicurazione, trattenuta |
| Frode (identità, mezzi) | Bassa | Alto | KYC, verifica visura, limiti ai primi lavori |

---

## 10. Cosa non costruire adesso

- App native iOS/Android: la PWA installata basta fino a 100 operatori.
- Chat interna: WhatsApp è dove sono già; una chat abbandonata è peggio di nessuna chat.
- Marketplace multi-regione: diluisce la liquidità.
- Aste al ribasso: distruggono il prezzo e la fiducia.
- Gamification e badge decorativi: non pagano il conto.
- Integrazione con gestionali prima di 50 lavori/mese: nessuno la chiede davvero.

---

## 11. Checklist "giorno 0" (operativa)

**Prodotto**
- [ ] PSP in produzione con un pagamento di prova reale e rimborso
- [ ] Fattura elettronica accettata dal SDI, con nota di credito provata
- [ ] Fattura di commissione Solco emessa e incassata
- [ ] Verifica operatore bloccante (senza documenti non appare in bacheca)
- [ ] Contratto PDF generato e archiviato per ogni lavoro
- [ ] Notifiche in-app verificate su accetta/completa/approva/contesta
- [ ] Backup e ripristino provati; monitoraggio errori attivo
- [ ] Analytics: imbuto visibile in admin

**Legale**
- [ ] Termini e privacy pubblicati e accettati alla registrazione
- [ ] DPA con PSP e provider SDI
- [ ] Conservazione documenti e tempi dichiarati
- [ ] Assicurazione RC della piattaforma valutata
- [ ] Consulente per Quaderno/fitosanitari interpellato

**Commerciale**
- [ ] 10 operatori verificati con disponibilità
- [ ] 3 aziende ancora con particelle caricate
- [ ] Numero di assistenza attivo con orari
- [ ] Prezzi del pilota scritti (3 committente / 5 operatore, 90 giorni)
- [ ] Pagina "come funziona" con tre schermate e contatto

---

## 12. Decisioni che servono da te

1. **Commissione del pilota**: 3% + 5% per 90 giorni (consigliato) oppure subito 3% + 10%?
2. **PSP**: Stripe Connect (veloce, documentazione forte) o Mangopay (più orientato ai marketplace e all'escrow)? Serve una società con P. IVA e IBAN.
3. **Forma legale**: per il pilota la tua **forfettario va bene** se il PSP detiene i fondi e tu fatturi solo la commissione; valuta SRL/altro solo se vorrai tenere saldi, concedere credito o firmare contratti con grandi aziende.
4. **Comunicazioni di servizio**: confermi che, oltre alle notifiche in-app, vuoi almeno le comunicazioni legali via email (ricevute, fatture, contestazioni)? Senza, alcune tutele non sono dimostrabili.
5. **Comune di lancio**: Bitetto/Bitonto o Terlizzi? (consiglio: quello dove hai già i contatti più forti; la tua base è Bitetto)

---

## 13. La frase da tenere in mente

Un cliente non compra "un marketplace agromeccanico": compra **la certezza di pagare il giusto, di avere il lavoro fatto e di essere coperto se qualcosa va storto**. Ogni funzione che non aumenta una di queste tre certezze è, per ora, decorazione.