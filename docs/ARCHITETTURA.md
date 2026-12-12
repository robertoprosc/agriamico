# Architettura — Solco MVP

## 1. Principi

1. **La logica sensibile non sta nel frontend.** Prezzi, fee e transizioni di stato vivono in funzioni Postgres `security definer` e in RLS. Il client può cambiare senza toccare le regole.
2. **Il frontend è sostituibile.** Tutte le schermate parlano con un’unica interfaccia `Backend`, implementata due volte: demo locale e Supabase. Cambiare UI non cambia i contratti.
3. **Demo-first per validare.** Senza credenziali l’app è completa e dimostrabile: è il modo più rapido per testare flussi e pricing con contoterzisti.
4. **Mobile-first in campo, desktop-first in back-office.** Pulsanti grandi, stato sempre visibile, pochi campi per schermata.
5. **Nessun dato personale reale nella demo.** `localStorage` sul browser, reset dal menu account.

## 2. Flusso dati

```
UI (React Query)
   │  chiama metodi tipizzati
   ▼
Backend (src/lib/backend.ts)
   ├── demoBackend   → localStorage (src/lib/demoDb.ts)
   └── supabaseBackend → supabase-js → RPC + tabelle + Storage
                                 │
                                 ▼
                     Postgres/PostGIS + RLS + funzioni
```

`backend.ts` sceglie l’implementazione in base a `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`. La UI non conosce la differenza; l’unica eccezione è il badge “Demo locale” e il pulsante di reset.

### Interfaccia `Backend`

| Gruppo | Metodi principali |
|---|---|
| `auth` | `getProfile`, `signIn`, `signOut` |
| `parcels` | `list`, `get`, `save`, `remove` |
| `catalog` | `services`, `coefficients`, `settings` |
| `quotes` | `create`, `get` |
| `bookings` | `create`, `get`, `forClient`, `forOperator`, `openForOperator`, `all`, `action`, `approve`, `logEvent`, `requestSurcharge`, `decideSurcharge` |
| `invoices` | `forMe` |
| `machines` | `list`, `save`, `toggle`, `remove` |
| `profile` | `update`, `operators`, `users` |
| `admin` | `kpis`, `updateService`, `updateCoefficient`, `updateSettings` |
| `photos` | `sign`, `upload` |

## 3. Modalità demo

- `demoDb.ts` semina 5 profili, 6 particelle, 7 prenotazioni in stati diversi, eventi, una prova di lavoro, un’integrazione pendente e una fattura.
- Persistenza: `localStorage` chiave `solco-demo-db-v1`; sessione `solco-demo-session`; password unica `demo1234`.
- Le regole replicate sono le stesse di `003_functions.sql`: `pay`, `cancel`, `accept`, `assign`, `start`, `complete`, `dispute`, `resolve`, blocco avvio con surcharge pendente, fattura alla chiusura, aggiornamento totale su integrazione accettata.
- I dati demo sono **volutamente vivi**: la home del committente ha sempre una decisione in evidenza; la bacheca operatore ha richieste con cluster entro 3 km; l’admin ha una disputa e una surcharge pendente.

## 4. Scelte Supabase oltre il documento MVP

Il documento originale è stato seguito quasi alla lettera. Le differenze sono correzioni necessarie per far funzionare il client e chiudere gap dichiarati.

| Scelta | Perché |
|---|---|
| `parcels.centroid_lat/lng` + trigger | Il client non deve parsare WKB/EWKB di PostGIS. Servono per distanze, marker e ordinamento bacheca. |
| `profiles.base_lat/lng` + trigger bidirezionale | La geography non è leggibile comodamente da PostgREST. Il trigger tiene sincronizzate geography e coordinate. |
| `profiles.email` + trigger aggiornato | Le anagrafiche embedded nelle prenotazioni non possono leggere `auth.users`: l’email serve a fatture e back-office. |
| Vista `parcels_public` con `st_asgeojson` e `security_invoker` | Restituisce il poligono come GeoJSON rispettando la RLS della tabella base. |
| `bookings.approved_at` + RPC `approve_booking` | L’approvazione esplicita del committente è un evento distinto dal completamento; senza colonna non era persistente. |
| RPC `log_booking_event` | “Arrivato” e “terreno verificato” sono eventi di campo, non transizioni di stato. Whitelist dei tipi. |
| Trigger `surcharge_apply` | Chiude il gap noto: l’integrazione accettata aggiorna totale e fee, non solo lo stato. |
| Trigger `invoices_number` + sequenza | Elimina la race `count(*)+1` nella numerazione fatture. |
| Policy `proofs: operatore aggiorna` | Consente all’operatore di allegare le foto al termine del lavoro. |
| Policy storage con path `uid/p/<parcelId>/…` e `uid/b/<bookingId>/…` | Collega le foto a particella/prenotazione e permette a operatore e committente di vederle senza rendere i bucket pubblici. |
| `parcels_public` + centroidi | Permettono a `openForOperator()` di calcolare distanza e cluster senza chiamate PostGIS per riga. |

## 5. Routing

| Rotta | Ruolo | Schermata |
|---|---|---|
| `/login` | pubblico | Accesso (solo account abilitati) |
| `/c` | committente | Home con “prossima decisione” |
| `/c/parcels`, `/c/parcels/new`, `/c/parcels/:id` | committente | Terreni + editor mappa |
| `/c/quote/:parcelId` | committente | Wizard servizio → finestra → riepilogo |
| `/c/checkout/:bookingId` | committente | Escrow simulato |
| `/c/bookings`, `/c/bookings/:id` | committente | Interventi + dettaglio/timeline |
| `/c/invoices` | committente | Fatture mock stampabili |
| `/c/profile` | committente | Anagrafica |
| `/o` | contoterzista | Bacheca lista/mappa |
| `/o/jobs`, `/o/jobs/:id` | contoterzista | Cantieri + scheda di campo |
| `/o/machines` | contoterzista | Flotta |
| `/o/earnings` | contoterzista | Incassi e fatture |
| `/o/profile` | contoterzista | Base operativa e raggio |
| `/a` | admin | KPI e coda |
| `/a/bookings`, `/a/bookings/:id` | admin | Tutte le prenotazioni, azioni |
| `/a/pricing` | admin | Tariffe, K, parametri, simulatore |
| `/a/users` | admin | Utenti (sola lettura) |

`RequireRole` impedisce l’accesso trasversale; la RLS è la seconda barriera.

## 6. Preventivatore

```
base        = tariffa_€/ha × area_ha
coefficienti = K_pendenza × K_pietrosità × K_coltura × K_accesso
trasferta   = max(0, distanza_km − km_gratuiti) × €/km
totale      = max(base × coefficienti + trasferta, importo_minimo)
fee_client  = totale × 3%
fee_operator= totale × 10%
```

- Distanza = deposito contoterzista più vicino al centroide della particella.
- Accesso “stretto” se `gate_width_m < 2,6`.
- Il preventivo scade dopo `quote_validity_days` (default 7).
- Il client mostra un’anteprima d’area con Turf; la verità resta il calcolo PostGIS.

## 7. Macchina a stati

```
draft ──pay──► open ──accept──► assigned ──start──► in_progress ──complete──► completed
  │              │                  │                                   │
  └─cancel───────┴──cancel──────────┘                                   └──dispute──► disputed
admin: assign (open → assigned), resolve (disputed → completed | cancelled)
```

- `pay` è simulato: `unpaid` → `escrow_held`.
- `complete` genera la fattura mock e porta a `completed`, ma **lascia l’escrow bloccato**: il rilascio avviene solo con l’approvazione del committente (`approve_booking` → `released`). Questo allinea la macchina a stati alla promessa “paghi solo a lavoro verificato”.
- `dispute` non tocca il pagamento; `resolve` decide `released` o `refunded`.
- `start` è bloccato se esiste una surcharge `pending`.
- `approve_booking` è separato da `complete`: il rilascio avviene con l’approvazione; la fattura mock è già stata generata alla chiusura del cantiere.
- Se l’admin risolve una disputa in favore dell’operatore, `resolve` imposta anche `approved_at`: la chiusura amministrativa vale come approvazione finale.

## 8. UI e design system

- Token Solco: superfici `#FAF9F4`, verde ulivo `#163816`, terracotta `#A23E18`, font Fraunces/Overpass/Reddit Mono.
- `StatusPill` è **pieno** con il colore dello stato (non solo contornato).
- Le righe di elenco tengono anteprima, prezzo e azioni sulla stessa linea; le azioni sono icone.
- Gli screen densi sono divisi in sezioni con icona e descrizione.
- La home del committente mostra **una sola decisione**; le azioni secondarie stanno nel menu account.
- Mappe: Esri World Imagery con attribution; editor a clic (tre vertici minimi), area Turf live, controlli GPS/undo/clear.
- PWA: manifest + service worker; tile mappa in cache 14 giorni; chiamate Supabase `NetworkOnly`.

## 9. Sicurezza

- Nessuna pagina di registrazione; `signInWithPassword` soltanto.
- RLS su tutte le tabelle; `revoke update on profiles` + grant per colonna impedisce l’auto-promozione a admin.
- Bucket privati con path legato a particella/prenotazione.
- `service_role` mai nel client.
- La demo non contiene dati personali reali.

## 10. Debito tecnico noto

1. Bundle unico ~860 kB (Leaflet + Supabase + app): lazy loading per rotte.
2. Foto caricate prima del primo salvataggio particella (`p/new`) non visibili all’operatore.
3. Nessuna coda offline per le azioni di campo.
4. Nessun test automatico di UI o RLS (solo typecheck/build).
5. Le fatture sono HTML stampabili, non PDF/SDI reali.
6. Realtime non usato dalla UI (refresh via React Query on action).
7. La demo replica le regole a mano: va tenuta allineata alle migrazioni.