# Utenti poco pratici: cosa li blocca e cosa fare

Data: 13 dicembre 2026 · Stato: analisi su codice e schermate reali (nessuna modifica al prodotto oltre alla modalità scura, già implementata)

Le due persone che useranno Solco non sono "utenti digitali":

- **Il committente** ha 55–70 anni, gestisce 2–10 ettari, usa WhatsApp e il telefono. Disegna un campo col dito, non con il mouse. Vuole capire *quanto paga* e *cosa succede se qualcosa va storto*, senza leggere parole inglesi.
- **Il contoterzista** sta in campo, con guanti e sole. Ha fretta, spesso una mano sola, e poca pazienza per i moduli. Se l'app gli fa perdere tempo, chiama il cliente e chiude fuori piattaforma.

Il metro di giudizio non è "è bello": è **quante cose deve capire prima di riuscire**.

---

## 1. Cosa ho trovato (con le prove)

### Linguaggio
| # | Problema | Dove | Perché blocca |
|---|---|---|---|
| 1 | **"Escrow"** usato come parola quotidiana | home ("In escrow"), checkout ("Blocchi l'importo in escrow"), timeline, fatture | Non è italiano e non è una banca: l'utente non sa se i soldi sono **presi** o solo **bloccati**, e da chi |
| 2 | **"Fee"** in inglese | "Netto dopo fee", "Fee piattaforma", "servizio + fee" | Non sa se è una tassa, una commissione o un errore |
| 3 | **"Mock"** in inglese | "Fatture mock e SDI", "Con fattura mock", "le fatture mock nascono quando…" | Sembra un guasto, non una funzione dimostrativa |
| 4 | Gergo tecnico nel disegno della particella | "poligono geodetico (WGS84)", "il dato DEM automatico arriva in…" | Sono concetti da geometri, non da agricoltori |
| 5 | Parole non spiegate | "cluster", "sesto", "P. IVA", "SDI" | Ogni parola non spiegata è una telefonata all'assistenza |

### Leggibilità
| # | Problema | Prova | Perché blocca |
|---|---|---|---|
| 6 | **220 testi sotto i 12px** | 18 a 9px, 76 a 10px, 126 a 11px; nav mobile 10px, etichette importi 9px | Al sole, a 60 anni, 10px non si leggono. È il difetto più misurabile e il più facile da sentire dall'utente |

### Flussi
| # | Problema | Prova | Perché blocca |
|---|---|---|---|
| 7 | Disegnare il perimetro è il passo più difficile | editor particella: si tocca la mappa per i vertici, nessuno strumento "rettangolo", nessuna maniglia da trascinare | Un dito grosso su uno schermo piccolo sbaglia il vertice e l'area; senza capire l'errore, si abbandona |
| 8 | **Nessun recupero password** | 0 occorrenze di "password dimenticata" | Chi non ricorda la password non può rientrare, e non c'è registrazione self-service |
| 9 | **Nessuna guida** | 0 occorrenze di "guida"/"aiuto"/"come funziona" | La home spiega *la prossima decisione*, non *come funziona Solco* |
| 10 | Foto facoltative nel preventivo | il wizard preventivo non ha upload foto | Proprio le foto che evitano le contestazioni (e le integrazioni) mancano nel punto in cui servono |
| 11 | Conferme native e tecniche | 6 `window.confirm`, es. "Se l'escrow è attivo verrà rimborsato" | Un popup del browser, senza titolo, con due pulsanti generici: si sbaglia a premere |
| 12 | Errori del database in chiaro | 32 passaggi di `error.message` dai backend | Se qualcosa va storto l'utente legge una frase in inglese e non sa cosa fare |

### Fiducia
| # | Problema | Perché blocca |
|---|---|---|
| 13 | Al pagamento si spiega il PSP, non "cosa succede se il lavoro non va bene" | La paura vera è pagare e non avere il lavoro fatto; va risposta in una riga, prima del pulsante |
| 14 | Nessuna notifica quando lo stato cambia | Il committente approva, l'operatore lo scopre riaprendo l'app; sembra che l'app "non funzioni" |

---

## 2. Piano in tre onde

### Onda 1 — "Parlare come l'utente" (subito, 1 sprint, S–M)
1. **Glossario e sostituzioni**: "escrow" → *importo bloccato in garanzia* (con una riga di spiegazione), "fee" → *trattenuta Solco*, "mock" → *bozza dimostrativa*, "cluster" → *lavori vicini*.
2. **Recupero password** via email Supabase (+ link "Password dimenticata?" nel login).
3. **Dialoghi al posto delle conferme native**: titolo, conseguenza in una riga, pulsante che dice l'azione ("Annulla prenotazione", non "OK").
4. **"Come funziona" in 4 passi**, richiudibile, sulla home: disegni il campo → vedi il prezzo → blocchi l'importo → approvi a lavoro fatto.
5. **Errori tradotti**: mappa dei codici/messaggi frequenti in frasi italiane con "cosa fare ora".

*Done when*: nessuna occorrenza di "escrow/fee/mock" nelle schermate utente; il login ha il recupero password; le 6 conferme native sono sostituite; un utente nuovo trova "Come funziona" senza cercare.

### Onda 2 — "Si legge e si tocca" (1–2 sprint, M)
6. **Testo grande** in Impostazioni (tre livelli: Normale / Grande / Molto grande) accanto a Chiaro/Scuro/Sistema. Con 12px minimo di base e numeri a 14px.
7. **Particella facile**: strumento *rettangolo/ellisse* + maniglie trascinabili sui vertici + istruzioni in 3 righe ("tocca i 4 angoli, puoi trascinarli per correggere").
8. **Foto guidate nel preventivo** (A2 della roadmap): 3 foto richieste con esempi ("varco d'ingresso", "filare", "suolo") e checklist sì/no.
9. **Aiuto contestuale**: un punto interrogativo su ogni campo tecnico che apre una riga di spiegazione.

*Done when*: un campo si crea con rettangolo + 2 correzioni senza errori; un preventivo senza foto resta "stima"; ogni campo tecnico ha il suo aiuto.

### Onda 3 — "Non ti lascio solo" (M–L)
10. **Notifiche di stato** (email prima, push dopo): richiesta accettata, lavoro completato, importo approvato.
11. **Promemoria finestre**: "domani è il giorno del lavoro" a committente e operatore.
12. **Assistenza in un tocco**: pulsante WhatsApp/telefono con il numero dell'assistenza, e testo già compilato con il codice intervento.

*Done when*: ogni cambio di stato che richiede un'azione genera una notifica; il codice intervento è sempre a portata di mano.

---

## 3. Cosa non fare

- Non aggiungere video tutorial lunghi: nessuno li guarda in campo.
- Non usare icone da sole per azioni distruttive (annulla, contesta): le parole servono dove si perde qualcosa.
- Non introdurre nuove parole tecniche per spiegare quelle vecchie ("escrow" non si spiega con "PSP").
- Non lasciare informazioni solo al passaggio del mouse: sul telefono non esiste.

---

## 4. Come misuriamo che funziona

| Segnale | Prima | Obiettivo |
|---|---|---|
| Tempo per creare la prima particella | da misurare | < 3 minuti |
| Preventivi completati / iniziati | da misurare | +30% |
| Abbandoni al checkout | da misurare | < 10% |
| Preventivi con almeno 1 foto | ~0% (facoltative) | > 70% |
| Tempo medio di accettazione di una richiesta | da misurare | −20% |

---

## 5. La mia proposta

Dark mode è già fatta (Impostazioni → Aspetto). Il passo successivo con il miglior rapporto valore/sforzo è **l'Onda 1**: è quasi tutta testo e piccoli componenti, non tocca il motore, si vede subito e riduce le telefonate. Subito dopo **il testo grande**, perché è l'unico intervento che aiuta *tutti* gli utenti 55+ senza chiedere loro di imparare qualcosa.

Nota di onestà: le percentuali della tabella qui sopra sono obiettivi, non misure; oggi il prodotto non ha analytics. Prima di dichiarare un miglioramento servirà registrare gli eventi minimi (particella creata, preventivo aperto, checkout avviato, foto allegata).