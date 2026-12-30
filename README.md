# Solco — Managed Marketplace Agromeccanico

MVP del marketplace per il contoterzismo agricolo in Puglia: preventivo parametrico, escrow simulato, prova di lavoro in campo, fattura mock SDI e back-office admin.

Stack: **React 18 + Vite + TypeScript + Tailwind** · **Supabase** (Postgres/PostGIS, Auth, Storage, RLS) · **Netlify** · **PWA**.

---

## Avvio rapido (modalità demo, nessuna chiave richiesta)

```bash
npm install
npm run dev
```

Apri `http://localhost:5173`. Se `.env` non contiene credenziali Supabase, l’app parte in **modalità demo**: dati salvati in `localStorage`, flusso completo end-to-end, nessun servizio esterno (tile mappa Esri a parte).

### Account demo

Password unica: `demo1234`

| Email | Ruolo | Profilo |
|---|---|---|
| `committente1@test.it` | committente | Marco Leone · Tenuta Leone |
| `committente2@test.it` | committente | Anna De Nicolò · Masseria De Nicolò |
| `operatore1@test.it` | contoterzista | Giuseppe Rizzi · Agromec Bitonto |
| `operatore2@test.it` | contoterzista | Teresa Lorusso · Terlizzi Servizi |
| `admin@test.it` | admin | Back-office Solco |

In pagina di login ci sono i pulsanti di accesso rapido. Dal menu account puoi **ripristinare i dati demo**.

### Cosa provare in 3 minuti

1. **Committente** → Home: c’è già una decisione in evidenza. Apri *I miei terreni* → *Preventivo* su una particella → scegli servizio e finestra → *Prenota e blocca* → *Simula pagamento*.
2. **Contoterzista** (`operatore1`) → *Bacheca*: accetta una richiesta, apri il cantiere, registra arrivo, verifica terreno, avvia e termina il lavoro con foto.
3. **Committente** → apri l’intervento: approva il lavoro oppure apri una contestazione.
4. **Admin** → *Overview* e *Prenotazioni*: assegna manualmente, risolvi una disputa, esporta CSV. *Pricing*: modifica un coefficiente e guarda il simulatore.

---

## Comandi

| Comando | Cosa fa |
|---|---|
| `npm run dev` | Dev server Vite (5173) |
| `npm run typecheck` | TypeScript strict, nessun emit |
| `npm run build` | Typecheck + build produzione + PWA |
| `npm run preview` | Anteprima build locale (4173) |
| `npm run smoke` | Smoke test headless dei flussi (richiede `preview` attivo) |
| `npm run check:offline` | Cantiere senza rete: arrivo, avvio, fine con foto in coda e sincronizzazione al ritorno |
| `npm run check:delega` | Delega familiare: codice invito, «Operi per», uscita dall’azienda |
| `npm run check:funzioni` | Agenda operatore e proposta via link, home in 3 tocchi, calendario campi, quaderno, catasto reale |
| `npm run simulate` | Simulatore multi-utente sui 5 account demo (vedi [`docs/SIMULATORE.md`](docs/SIMULATORE.md)) |
| `npm run icons` | Rigenera icone PWA e favicon |

## Anteprime

| Login | Home committente |
|---|---|
| ![Login](docs/screenshots/00-login.png) | ![Home](docs/screenshots/01-client-home.png) |

| Scheda cantiere | Pricing admin |
|---|---|
| ![Cantiere](docs/screenshots/07-job-in-progress.png) | ![Pricing](docs/screenshots/11-admin-pricing.png) |

Altre immagini in [`docs/screenshots/`](docs/screenshots/), rigenerate da `npm run smoke` su viewport desktop e mobile.

> Su Windows o con un Chrome non in `/usr/bin`, imposta `CHROME_PATH` (es. `C:/Program Files/Google/Chrome/Application/chrome.exe`). Con `SHOTS_DIR` gli screenshot dello smoke vanno in un’altra cartella senza toccare `docs/`.

---

## Struttura

```
├─ src/
│  ├─ auth/                 AuthProvider + RequireRole
│  ├─ components/           Icon, UI kit, AppShell, mappe, timeline, foto
│  ├─ features/
│  │  ├─ client/            home committente
│  │  ├─ parcels/           lista + editor particella (disegno mappa)
│  │  ├─ quotes/            wizard preventivo 3 step
│  │  ├─ bookings/          checkout escrow, lista, dettaglio condiviso
│  │  ├─ invoices/          fatture mock stampabili
│  │  ├─ operator/          bacheca, cantieri, mezzi, incassi
│  │  ├─ admin/             overview, coda, pricing, utenti
│  │  └─ profile/           profilo e base operativa
│  ├─ lib/
│  │  ├─ backend.ts         selezione demo/Supabase
│  │  ├─ demoDb.ts          motore demo persistente (localStorage)
│  │  ├─ supabaseBackend.ts adattatore Supabase
│  │  ├─ pricing.ts         formula preventivo + area/centroide
│  │  └─ types.ts           modello di dominio
│  └─ pages/Login.tsx
├─ supabase/migrations/     001→012 (schema, RLS, funzioni, seed, rilasci successivi)
├─ docs/                    architettura e miglioramenti
├─ public/                  icone PWA, favicon
├─ netlify.toml
└─ .env.example
```

---

## Modalità Supabase (dati reali)

1. Crea un progetto su [supabase.com](https://supabase.com) in regione **UE**.
2. Authentication → Email: abilita email/password e **disabilita la registrazione pubblica**.
3. Esegui in ordine, nel SQL Editor:
   tutti i file di `supabase/migrations/` in ordine numerico, da `001_schema.sql` a **`013_operator_tools_field_log.sql`** (la 012 corregge delega e capacità, la 013 aggiunge agenda dell’operatore, proposte via link e quaderno di campagna).
4. Copia `.env.example` in `.env` e compila:
   ```bash
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
   Riavvia `npm run dev`: il badge “Demo locale” sparisce e l’app usa Supabase.
5. Crea gli utenti da **Authentication → Users → Add user** con *Auto Confirm User*.
6. Assegna ruoli e basi operative (la geography viene sincronizzata da `base_lat/base_lng` dal trigger 005):

```sql
update profiles
   set role = 'contoterzista',
       company_name = 'Agromec Bitonto Srl',
       base_location = st_setsrid(st_makepoint(16.6906, 41.1085), 4326)::geography
 where id = (select id from auth.users where email = 'operatore1@test.it');

update profiles
   set role = 'admin', full_name = 'Admin Test'
 where id = (select id from auth.users where email = 'admin@test.it');
```

7. Bucket privati `parcel-photos` e `work-photos` creati da 002. Abilita Realtime su `bookings` se vuoi aggiornamenti live (opzionale).

> ⚠️ **Mai** mettere la `service_role` key nel frontend o in variabili `VITE_*`.

### Deploy Netlify

1. Push su GitHub, importa il repo su Netlify (build `npm run build`, publish `dist` — già in `netlify.toml`).
2. Environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
3. Aggiorna su Supabase *Site URL* e *Redirect URLs* con il dominio Netlify.
4. Le preview deploy possono puntare a un progetto Supabase di staging.

---

## Modello di business e stato

```
draft ──pay──► open ──accept/assign──► assigned ──start──► in_progress ──complete──► completed
  │              │                        │                                      │
  └─cancel───────┴────────cancel──────────┘                                      └─dispute──► disputed
admin: resolve disputed → completed | cancelled
```

- `calc_quote`: (tariffa × ha) × K pendenza × K pietrosità × K coltura × K accesso + trasferta, minimo tariffa.
- Fee committente 3%, fee contoterzista 10%, trasferta 1,20 €/km oltre 5 km (parametri editabili da admin).
- Escrow: simulato nell’MVP (`escrow_held` → `released`/`refunded`), stessa macchina a stati di un PSP reale.
- Integrazione tariffaria accettata: trigger 005 aggiorna totale e fee; prima era il gap noto del documento.

---

## Verifiche

```bash
npm run typecheck   # 0 errori
npm run build       # build ok + service worker
```

Smoke test headless (Chrome/Playwright) su tutti i ruoli:

```bash
# terminale 1
npm run preview -- --port 4173
# terminale 2
npm run smoke
```

Copre: login demo, creazione preventivo, checkout, accettazione operatore, arrivo/verifica/avvio/fine lavoro, accettazione integrazione, approvazione committente, risoluzione disputa admin, assegnazione manuale, simulatore pricing e layout mobile. Gli screenshot finiscono in `docs/screenshots/`.

Test manuale consigliato (scenario §11 del documento MVP):

- committente disegna particella → preventivo → prenota → paga → vede “Cerchiamo un operatore”
- operatore accetta → arriva → verifica → avvia → termina → fattura mock
- committente approva / contesta
- admin assegna, modifica K, risolve disputa, esporta CSV
- RLS: un secondo committente non vede le prenotazioni del primo (verificare via REST con la anon key)

---

## Limiti noti (MVP)

- Pagamenti, escrow, SDI e Quaderno di Campagna sono **simulati**.
- Nessuna registrazione pubblica: utenti creati da dashboard.
- Foto caricate prima del primo salvataggio di una particella restano nella cartella `p/new` e non sono visibili all’operatore (in Supabase). Vedi `docs/MIGLIORAMENTI.md`.
- Nessuna coda offline per le azioni di campo (solo banner offline).
- Le tile mappa richiedono rete; Esri World Imagery con attribution.
- Il bundle supera 500 kB: code splitting previsto.

Vedi [`docs/MIGLIORAMENTI.md`](docs/MIGLIORAMENTI.md) per la lista prioritaria e [`docs/ARCHITETTURA.md`](docs/ARCHITETTURA.md) per le scelte tecniche.