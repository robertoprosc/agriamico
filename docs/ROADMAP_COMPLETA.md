# Roadmap completa di Solco

Data: 13 dicembre 2026 · Stato di partenza: MVP funzionante con 5 account demo, privacy posizione a due livelli, modalità scura, simulatore multi-utente.
Questo documento elenca le proposte; lo stato aggiornato è nel riquadro qui sotto.

> **Aggiornamento del 13 dicembre 2026.** Su richiesta dell'utente (notifiche **solo in-app, nessuna email**) è stato costruito il primo blocco: centro notifiche con campanella e trigger sugli eventi, blocco delle doppie accettazioni nella stessa finestra, recensioni post-lavoro, opzione **testo grande** (Normale/Grande/Molto grande), dialoghi di conferma al posto dei popup del browser, recupero password, badge "stima / prezzo confermato" nel preventivo e glossario (escrow → garanzia, fee → trattenute, mock → dimostrative). Restano fuori per scelta o dipendenza esterna: email e push (esclusi dall'utente), PSP/escrow reale, SDI, Quaderno ufficiale, coda offline, audit e metriche.

Come leggerlo: **P0** = senza questa il prodotto non regge; **P1** = serve per crescere; **P2** = quando c'è volume. Sforzo: **S** ≤ 1 giornata, **M** 2–4, **L** 1–2 settimane.

---

## 0. Cosa c'è oggi, in una tabella

| Area | Stato |
|---|---|
| Preventivo | C'è: formula parametrica su dati dichiarati (superficie, pendenza, pietrosità, coltura, varco, distanza). Foto facoltative. |
| Prenotazione | C'è: finestre, escrow simulato, stati completi, timeline, contestazioni, risoluzione admin. |
| Privacy | C'è: bacheca a zona ~1,5 km, posizione esatta solo dopo l'accettazione (migrazione 006). |
| UI | C'è: tema chiaro/scuro/sistema, target 44px, contrasti AA, pill di stato piene. |
| Fatture | Simulate: documento HTML "non valido ai fini fiscali"; SDI non collegato. |
| Pagamenti | Simulati: nessun PSP, nessun addebito reale. |
| Quaderno di Campagna | Solo informativo: nessun registro trattamenti, nessun export. |
| Notifiche | **Assenti**: nessuna tabella, nessuna email, nessun promemoria, nessuna push. |
| Recensioni / verifica operatori | **Assenti**: nessun documento caricato, nessun rating. |
| Agenda / capacità mezzi | **Assenti**: nessun blocco per mezzo già impegnato. |
| Audit / metriche | **Assenti**: nessun log delle azioni admin, nessun evento analytics. |

Verifica fatta sul codice: zero occorrenze di `notification`, `push_subscription`, `promemoria`, `availability`, `capacity`, `recension`, `audit`; "trattamento" appare solo come nome di servizio in catalogo.

---

## 1. Notifiche — il pezzo che manca di più

Oggi l'utente scopre un cambio di stato solo riaprendo l'app. Per un committente di 60 anni questo sembra che il prodotto "non funzioni". Le notifiche non sono un extra: sono il modo in cui il flusso resta vivo quando l'app è chiusa.

### 1.1 Eventi e destinatari

| Evento | Chi avvisare | Canale predefinito | Esempio |
|---|---|---|---|
| Richiesta accettata | committente | in-app + email | "Giuseppe Rizzi ha accettato il lavoro del 16 dicembre" |
| Operatore assegnato (admin) | operatore | in-app + email | "Ti è stato assegnato un intervento a Terlizzi" |
| Integrazione richiesta | committente | in-app + email | "45 € di integrazione da confermare per l'accesso ostruito" |
| Integrazione decisa | operatore | in-app + email | "Il committente ha accettato l'integrazione di 45 €" |
| Lavoro iniziato | committente | in-app | "Il lavoro è iniziato sul Fondo Murgia" |
| Lavoro completato | committente | in-app + email | "Il lavoro è finito: controlla foto e ettari, poi approva" |
| Importo approvato | operatore | in-app + email | "Il committente ha approvato: l'importo sarà rilasciato" |
| Contestazione aperta | operatore + admin | in-app + email | "Il committente ha contestato l'intervento" |
| Contestazione risolta | entrambi | in-app + email | "L'admin ha chiuso la contestazione: lavoro valido" |
| Prenotazione annullata | operatore | in-app | "La prenotazione del 17 dicembre è stata annullata" |
| Fattura emessa | committente | in-app + email | "Fattura 2026-00004 disponibile" |
| Finestra domani | entrambi | email | "Domani è il giorno del lavoro: varco 2,5 m, 5,5 ha" |

Regola: **nessuna notifica senza un'azione o un'informazione utile**. La bacheca non manda "nuova richiesta" a tutti gli operatori: sarebbe spam. Al massimo un riepilogo giornaliero opzionale ("3 richieste vicino a te").

### 1.2 Canali, costi e limiti

| Canale | Costo | Pro | Contro |
|---|---|---|---|
| In-app (centro notifiche) | 0 | Immediato, nessun permesso | Richiede aprire l'app |
| Email transazionale | Piano free: ~100–300 email/giorno (Resend/Brevo, **da verificare al momento**) | Funziona sempre, archiviabile | Serve dominio verificato (SPF/DKIM), deliverability |
| Web push | 0 (servizio del browser) | Raggiunge la PWA chiusa | Su iPhone richiede app installata (iOS 16.4+); permesso da chiedere con giudizio |
| SMS | € per messaggio | Universale | Costo, testo breve, niente allegati |
| WhatsApp API | € e verifica business | Usatissimo in Puglia | Oneri e compliance; per ora solo link "condividi" |

Consiglio: **in-app + email adesso**, push dopo (quando ci sono 20+ operatori attivi), SMS/WhatsApp solo per l'assistenza.

### 1.3 Architettura consigliata

1. Tabella `notifications`:
   `id, profile_id, booking_id, type, title, body, data jsonb, read_at, emailed_at, pushed_at, created_at`
   con indice `(profile_id, read_at)` e vincolo di deduplica `(booking_id, profile_id, type, dedupe_key)`.
2. Trigger sulle transizioni esistenti (`booking_events`, `surcharge_requests`, `invoices_mock`) che crea la riga per i destinatari giusti. Nessuna logica duplicata: la fonte resta `booking_events`.
3. Edge Function `dispatch-notifications` (Supabase) chiamata ogni minuto da `pg_cron` o da un webhook: prende le righe non inviate, manda email/push, marca `emailed_at/pushed_at`. **Idempotenza** garantita dal vincolo di deduplica.
4. Tabella `push_subscriptions` (`profile_id, endpoint, keys jsonb, user_agent`) e pagina/voce **Notifiche** in Impostazioni con le preferenze per tipo e canale.
5. Campanella in barra con conteggio non letti; centro notifiche con "segna come lette" e link diretto all'intervento.

Privacy: nelle email non mettere indirizzi o coordinate (la posizione resta protetta); solo comune, servizio, data e un link all'app.

### 1.4 Fasi

| Fase | Contenuto | Sforzo | Done when |
|---|---|---|---|
| N1 | Tabella + centro notifiche + campanella + preferenze base | S–M | Un cambio di stato compare in-app per il destinatario giusto, con badge e "letto/non letto" |
| N2 | Email transazionali su 6 eventi principali + promemoria finestra | M | Chi riceve "lavoro completato" trova l'email entro un minuto, con link funzionante |
| N3 | Web push + riepilogo giornaliero operatori + anteprima nelle preferenze | M | Su Android installato arriva la push a app chiusa; su iPhone si spiega il limite |

---

## 2. Le altre aree, una per una

### 2.1 Operatività contoterzista
| Funzione | Oggi | Proposta | P | Sforzo | Dipende da |
|---|---|---|---|---|---|
| Disponibilità mezzi | Assente | Blocca l'accettazione se il mezzo è già impegnato nella finestra | P0 | M | Agenda |
| Agenda giornaliera | Assente | Vista "oggi/domani" per operatore con mezzi e lavori | P0 | M | Disponibilità |
| Manutenzione mezzi | Solo flag disponibile | Tagliandi, ore, scadenze revisione con avviso | P1 | M | Notifiche |
| Costi per lavoro | Assente | Carburante/ore/trasferta per capire il margine vero | P1 | M | — |
| Clienti ricorrenti | Assente | Storico per azienda, "ripeti lo scorso lavoro" | P2 | M | — |

### 2.2 Preventivo e fiducia
| Funzione | Oggi | Proposta | P | Sforzo |
|---|---|---|---|---|
| Foto obbligatorie + checklist | Facoltative | 3 foto guidate (varco, filare, suolo) + domande sì/no prima del prezzo vincolante | P0 | M |
| Stima vs conferma | Un solo prezzo | Badge "stima" / "confermato" con banda indicativa | P0 | S–M |
| Verifica operatore | Assente | Caricamento visura, assicurazione, patentino; badge "verificato" con scadenza | P0 | M |
| Recensioni | Assenti | Solo interne (visibili ad admin e al committente) o pubbliche? da decidere | P1 | M |
| Storico lavori per particella | Parziale (timeline) | "Cosa è stato fatto qui" con prodotti e dosi | P1 | S |

### 2.3 Pagamenti e fatturazione
| Funzione | Oggi | Proposta | P | Sforzo |
|---|---|---|---|---|
| PSP + escrow reale | Simulato | Stripe Connect o Mangopay: incasso, split, rilascio, rimborso | P0 | L |
| SDI | Finto | Provider accreditato: invio, stato, ricevute | P1 | M–L |
| Note di credito | Assenti | Storno su annullamento dopo fattura | P1 | S–M |
| Riconciliazione | Assente | Elenco incassi/rimborsi allineati alle prenotazioni | P1 | M |
| Solleciti | Assenti | Email automatica su bozza non pagata a 24/48 h | P2 | S |

### 2.4 Trattamenti e Quaderno di Campagna
| Funzione | Oggi | Proposta | P | Sforzo |
|---|---|---|---|---|
| Registro trattamenti | Assente | Prodotto, dose, avversità, particella, operatore, mezzo, data | P1 | M |
| Export | Assente | CSV/PDF per il Quaderno; formato ufficiale **da verificare con un consulente** | P1 | M |
| Scadenze e rientri | Assenti | Avviso "rientro 7 giorni" e "non trattare prima di…" | P2 | M |
| Allegati | Assenti | Etichetta prodotto, foto, ricevuta | P2 | S |

### 2.5 Geo e logistica
| Funzione | Oggi | Proposta | P | Sforzo |
|---|---|---|---|---|
| Navigazione 1 tap | Assente | Link mappe (nessuna API a pagamento) dal cantiere assegnato | P0 | S |
| Ottimizzazione cluster | Solo conteggio | Percorso multi-tappa per accorpare 2–3 campi | P2 | M |
| Sconto trasferta cluster | Assente | Sconto sulla sola trasferta, con tetto | P2 | M |
| Traccia GPS | Campo presente, non usato | Registrazione punti durante il lavoro per dispute | P2 | M |
| Lista d'attesa | Assente | Solo dopo capacità mezzi | P2 | M |

### 2.6 Amministrazione
| Funzione | Oggi | Proposta | P | Sforzo |
|---|---|---|---|---|
| Audit log | Assente | Chi ha fatto cosa, quando (assegnazioni, prezzi, risoluzioni) | P1 | S |
| Ruoli fini | Solo admin unico | Operatore supporto (vede, non decide) | P1 | M |
| Metriche di prodotto | Assenti | Imbuto: particella → preventivo → pagamento → completato | P1 | M |
| Segnalazioni utenti | Assenti | Coda ticket/segnalazioni con stato | P2 | M |
| A/B prezzi | Assente | Esperimenti su coefficienti e conversione | P2 | L |

### 2.7 Accessibilità e linguaggio
Già dettagliato in `docs/UTENTI_POCO_PRATICI.md`. Le tre voci a più alto impatto: **testo grande**, **glossario** (escrow/fee/mock), **recupero password**. Sforzo S–M, nessuna dipendenza esterna.

### 2.8 Offline e PWA
| Funzione | Oggi | Proposta | P | Sforzo |
|---|---|---|---|---|
| Coda offline | Assente | Arrivato/Avvia/Termina e foto in coda, sincronizzati al ritorno | P0 | M |
| Installazione guidata | Assente | Istruzioni per Android/iOS, nascoste nell'app nativa | P1 | S |
| Cache mappa | Assente | Ultima zona visitata disponibile senza rete | P2 | M |

### 2.9 Legale e privacy
| Funzione | Oggi | Proposta | P | Sforzo |
|---|---|---|---|---|
| Contratto PDF | Assente | Documento per intervento con le parti, l'oggetto e il prezzo | P1 | S |
| Consenso foto | Assente | Conferma di titolarità e uso delle foto della particella | P1 | S |
| Export/cancellazione dati | Assente | Richiesta GDPR self-service | P1 | M |
| Registro accessi | Assente | Log di chi ha visto la posizione esatta e quando | P1 | S |

### 2.10 Analytics
Eventi minimi da registrare subito, senza tool esterni invasivi: `parcel_created`, `quote_opened`, `quote_created`, `checkout_started`, `payment_simulated`, `booking_completed`, `photo_added`, `notification_sent`. Bastano una tabella e una riga di codice per evento; servono a dimostrare che i miglioramenti funzionano.

---

## 3. Tre release, in ordine

### R1 — "Fiducia e notifiche" (circa 4–6 settimane)
Notifiche N1+N2, promemoria finestra, foto obbligatorie + checklist, verifica operatore base, testo grande + glossario + recupero password, navigazione 1 tap, audit log.
**Done when**: ogni cambio di stato che richiede un'azione manda in-app + email; un preventivo senza foto resta "stima"; un operatore senza documenti non è "verificato"; il testo si legge a 12px minimo e si può ingrandire.
**KPI**: email consegnate > 97%, azioni completate entro 24h +20%, reclami "non sapevo" → 0.

### R2 — "Soldi e burocrazia" (6–8 settimane)
PSP + escrow reale, SDI via provider, note di credito, riconciliazione, registro trattamenti + export, contratto PDF, export/cancellazione dati.
**Done when**: un pagamento vero muove denaro e si rimborsa; una fattura passa dallo SDI; un trattamento esce in un file coerente.
**KPI**: incassi riconciliati 100%, fatture scartate < 1%, export usati da > 50% degli operatori.

### R3 — "Efficienza e crescita" (6+ settimane)
Agenda e capacità mezzi, lista d'attesa, sconto cluster, routing multi-tappa, recensioni, metriche, ruoli fini.
**Done when**: due accettazioni sullo stesso mezzo nella stessa finestra vengono bloccate; un cluster riduce i km; la dashboard mostra l'imbuto.
**KPI**: km a vuoto −15%, saturazione +10%, conversione preventivo → prenotazione +15%.

---

## 4. Se dovessi scegliere solo tre cose

1. **Notifiche in-app + email** (N1+N2): è il salto di percezione più grande, e sblocca promemoria, solleciti e assistenza.
2. **Testo grande + glossario + recupero password**: senza questo, metà del pubblico non arriva al secondo utilizzo.
3. **Foto obbligatorie + verifica operatore**: sono il "perché pagare la piattaforma" invece di WhatsApp.

---

## 5. Decisioni che servono da te

1. **Canale notifiche iniziale**: in-app + email (consigliato) o subito anche push?
2. **Provider email**: Resend (100/giorno free) o Brevo (300/giorno free)? Serve un dominio o si parte dall'indirizzo del progetto?
3. **Recensioni**: pubbliche sul profilo operatore o solo interne? Le pubbliche aumentano la fiducia ma spaventano i primi operatori.
4. **SDI/PSP**: chi paga i costi per documento/transazione, la piattaforma o l'operatore? Va deciso prima di R2.

---

## 6. Cosa non fare (ancora)

- Promessa di arrivo "entro 2 ore" e taxi-style: non regge sulla stagionalità.
- Notifiche push a tutti per ogni richiesta aperta: spam, disinstallazioni.
- SMS come canale principale: costo e poca informazione.
- GPS continuo sempre attivo: batteria, privacy, valore solo in caso di disputa.
- Escrow "fatto in casa": serve un PSP autorizzato.
- Overbooking automatico prima di avere la capacità mezzi.

---

## 7. Nota di onestà

Prezzi e quote dei fornitori (Resend, Brevo, PSP, SDI) sono indicativi e **da verificare al momento dell'attivazione**; i KPI sono obiettivi, non misure: oggi il prodotto non registra eventi. Il primo lavoro di R1 è anche il più economico: aggiungere gli eventi minimi, così ogni release successiva si può dimostrare con i numeri e non con le impressioni.