# Solco · Audit d'uso quotidiano (senza pagamenti)

Data: 14 dicembre 2026 · Perimetro: **solo usabilità e logiche di utilizzo giornaliero**. Pagamenti, escrow e SDI restano fuori, come richiesto.
Metodo: prova dei flussi nel codice e nelle schermate, con verifica delle azioni realmente disponibili e dei punti in cui l'utente si blocca.

---

## 0. Risposta diretta

**Con una persona che guida il primo giro, sì: i flussi sono lineari e coerenti.** La home dice una cosa alla volta, il preventivo è spiegato, la bacheca è leggibile, la privacy è chiara, il mobile è stabile.

**Da solo, ogni giorno, non ancora.** Ci sono cinque blocchi che non dipendono dai pagamenti e che oggi costringono l'utente a chiamare te:

1. l'operatore **non può rifiutare** una richiesta che non riesce a fare;
2. **non si può spostare** una finestra (pioggia, mezzo rotto, ritardo);
3. il completamento **non richiede foto**, quindi la prova del lavoro è facoltativa;
4. **in campo, senza rete, l'app non registra** arrivo/avvio/fine;
5. non c'è **aiuto dentro l'app** e gli errori del database arrivano in inglese.

Sono tutti risolvibili in circa **due sprint**, senza toccare i soldi.

---

## 1. Prova dei flussi, ruolo per ruolo

### Committente
| Passo | Cosa trova | Attrito |
|---|---|---|
| Home | Una sola decisione: "esamina / approva / prenota" | Bene |
| Disegno particella | Mappa + poligono, campi dichiarati | Il disegno è il passo più difficile; manca il rettangolo rapido |
| Preventivo | Prezzo, breakdown, "stima/confermato" | Le foto non sono obbligatorie: può nascere una stima senza prove |
| Checkout | Importo in garanzia (simulato), conferma | Regge, ma il testo "garanzia" convive ancora con riferimenti tecnici residui |
| Segue il lavoro | Timeline, notifiche in-app | Bene; se chiude l'app non arriva nulla (scelta: niente email/push) |
| Approva / contesta | Azione + motivo | La contestazione non chiede prove strutturate |
| Fine | Recensione | Bene, una per lavoro |

### Contoterzista
| Passo | Cosa trova | Attrito |
|---|---|---|
| Bacheca | Richieste con zona, prezzo netto, distanza, cluster | **Non può rifiutare** una richiesta che non è in grado di fare |
| Accetta | Blocco automatico se ha già un lavoro sovrapposto | Bene, ma non può proporre un'altra data |
| Cantiere | Telefono del committente, navigazione, foto particella | Contatti scambiati solo dopo l'accettazione: corretto |
| In campo | Arrivato → Avvia → Termina, integrazione con foto | **Nessuna coda offline**: in campagna perde i passaggi |
| Termina | Ettari + note + foto | **Le foto sono facoltative**: può chiudere senza prove |
| Incassi/fatture | Riepilogo e fatture dimostrative | Bene in demo |

### Admin
| Passo | Cosa trova | Attrito |
|---|---|---|
| Overview | Coda prenotazioni, KPI | Nessun filtro per data/zona, nessuna metrica storica |
| Assegna | Scelta operatore con distanza | Bene, blocco sovrapposizioni attivo |
| Contesta | Risoluzione con esito | Nessun audit di chi ha deciso e perché |
| Utenti | Elenco e ruoli | **Nessuna verifica documenti** (visura, assicurazione) |
| Assistenza | — | **Nessuna coda segnalazioni** |

---

## 2. Cosa funziona e non va toccato

- **Home a una decisione**: riduce il carico mentale.
- **Preventivo parametrico** con breakdown comprensibile e badge stima/confermato.
- **Privacy della posizione**: zona prima, punto esatto dopo l'accettazione.
- **Agenda**: doppia accettazione sovrapposta bloccata, con messaggio chiaro.
- **Timeline eventi** e **notifiche in-app** con campanella.
- **Contatti utili** (telefono) visibili nella scheda dopo l'accettazione.
- **Filtri lavori operatore** (attivi / conclusi / tutti) e **ricerca particelle**.
- **Mobile**: shell fissa, niente zoom/rimbalzo, testi ingrandibili, tema scuro.
- **Recensioni** solo dopo lavoro completato.

---

## 3. I cinque blocchi quotidiani, con la prova

| # | Blocco | Prova nel codice | Conseguenza |
|---|---|---|---|
| 1 | Nessun **rifiuto** dell'operatore | `booking_action` accetta solo `pay, cancel, accept, assign, start, complete, dispute, resolve` | Richieste impossibili restano in bacheca; l'operatore sparisce o chiama l'admin |
| 2 | Nessuna **riprogrammazione** | nessuna azione di cambio finestra; unica via: annullare | Pioggia o mezzo rotto = lavoro perso e cliente perso |
| 3 | Prova di lavoro **facoltativa** | `completeWork()` valida solo `areaDone > 0`; le foto sono un campo libero | Approvazione e contestazioni senza prove oggettive |
| 4 | Nessuna **coda offline** | service worker di sola cache, nessun outbox | In campo senza rete si perde arrivo/avvio/foto |
| 5 | Nessun **aiuto guidato** e errori tecnici | nessuna pagina "come funziona"; messaggi DB passati in chiaro | Utente poco pratico si ferma al primo errore |

Nota: le notifiche sono **solo in-app** (tua scelta). Va bene, ma va aggiunto un **riepilogo all'apertura**: "mentre eri via sono successe 3 cose".

---

## 4. Funzionalità da aggiungere, in ordine

### P0 — servono per usarlo davvero (2 sprint)
| Funzione | Logica | Done when |
|---|---|---|
| **Rifiuto motivato** | L'operatore rifiuta con motivo (troppo lontano, mezzo inadatto, data piena); la richiesta torna in bacheca senza penalità; il committente riceve una notifica con il motivo | Una richiesta rifiutata da 2 operatori resta aperta e il committente sa perché |
| **Riprogrammazione** | Client o operatore propongono una nuova finestra (max 2 proposte); l'altra parte accetta/rifiuta; il blocco agenda viene rieseguito | Un lavoro assegnato si sposta con conferma di entrambi e nessun conflitto |
| **Foto obbligatorie a fine lavoro** | Minimo 2 foto + ettari; pulsante "Completa" disabilitato con spiegazione ("servono 2 foto") | Nessun lavoro si chiude senza prova fotografica |
| **Coda offline** | Arrivato/Avvia/Termina/foto salvati in locale e sincronizzati al ritorno; indicatore "in attesa di sincronizzazione" | In modalità aereo i passaggi restano e si inviano da soli |
| **Centro aiuto + errori in italiano** | Pagina "Come funziona" per ruolo (4 passi), aiuto sui campi tecnici, mapper errori DB → frase + cosa fare | Un utente nuovo completa il primo preventivo senza chiamare |
| **Agenda "oggi/domani"** | In cima ai lavori: oggi, domani, poi; riepilogo in-app all'apertura | L'operatore sa cosa fare senza aprire ogni cantiere |
| **Profilo completo come condizione** | Senza base operativa (operatore) o telefono (committente) il flusso si blocca con un avviso chiaro, non con un errore | Preventivo e contatti funzionano sempre |

### P1 — per lavorare meglio (dopo)
- **Capacità per mezzo** (non solo per operatore) e durata stimata del lavoro.
- **Lista d'attesa** per finestre sature, con alternative nei comuni vicini.
- **Cluster reale**: più particelle vicine in un solo giro, con sconto sulla trasferta.
- **Lavori ricorrenti** ("ripeti lo scorso intervento") per clienti abituali.
- **Prove di contestazione**: foto, nota, scadenza richiesta all'operatore.
- **Verifica documenti** operatore con scadenza e badge.
- **Coda segnalazioni admin** con stato e tempi.
- **Eventi analytics** (imbuto, tempi, contenziosi).
- **Riepilogo periodico in-app** invece delle email.

### P2 — quando c'è volume
Chat interna, push, registro trattamenti/Quaderno, listini per operatore, preventivo PDF, abbonamenti.

---

## 5. Logiche da decidere (regole, non schermate)

1. **Annullamento dopo l'accettazione**: oggi rimborso e zero compenso per l'operatore. Serve una regola scritta (es. rimborso pieno fino a 48h, altrimenti trattenuta per trasferta).
2. **Mancata presentazione**: cosa succede, chi paga, quante volte.
3. **Quante riprogrammazioni** sono ammesse e chi le può proporre.
4. **Approvazione automatica** dopo N giorni (es. 7) o resta solo manuale? Cambia il senso di "garanzia".
5. **Priorità in bacheca**: distanza, affidabilità, cluster, recensioni. Oggi solo distanza.
6. **Soglia recensioni**: pubblicare la media da 3 lavori; l'operatore può replicare?
7. **Cosa vede l'operatore prima di accettare**: oggi zona, foto, note, dati dichiarati. Le note possono contenere indirizzi.
8. **Preventivo scaduto**: se il cliente paga tardi, la finestra si ricalcola o si rifiuta?

---

## 6. È intuitiva? Voto per area

| Area | Voto | Perché |
|---|---|---|
| Chiarezza del prossimo passo | 4,5 | Home a una decisione, CTA unica |
| Coerenza del linguaggio | 4 | Glossario corretto sulle schermate principali; restano "demo" e "MVP" in fatture/earnings |
| Mobile | 4,5 | Shell fissa, nessuno zoom, testi ingrandibili, griglie allineate |
| Recupero dagli errori | 2,5 | Errori DB in chiaro, nessun "cosa fare ora" |
| Autonomia del primo utilizzo | 3 | Manca la guida dentro l'app |
| Vita reale in campo | 3 | Manca offline, manca il rifiuto, manca lo spostamento |

Sintesi: **3,6/5 per un utente guidato, 2,9/5 per uso autonomo**. I due punti che alzano di più il voto sono "rifiuto + spostamento" e "offline + foto obbligatorie".

---

## 7. Piano 30 giorni (senza pagamenti)

| Sprint | Cosa | Done when |
|---|---|---|
| 1 | Rifiuto motivato, riprogrammazione con conferma, notifiche relative; riepilogo all'apertura | Una richiesta rifiutata e una spostata funzionano senza intervento admin |
| 2 | Foto obbligatorie, filtri lavori (oggi/domani/da approvare), centro aiuto 4 passi, errori tradotti | Nessun lavoro chiude senza 2 foto; un nuovo utente arriva al preventivo da solo |
| 3 | Coda offline per arrivo/avvio/fine/foto, agenda giornaliera operatore, profilo completo bloccante | In modalità aereo i passaggi si registrano e si sincronizzano |

---

## 8. Cosa non aggiungere adesso

Chat interna, push, Quaderno, abbonamenti, multi-area, aste: aumentano superficie senza risolvere i cinque blocchi.

**La frase guida**: un utente torna domani se ieri ha finito senza chiamare nessuno. Oggi, in cinque punti, deve ancora chiamare.