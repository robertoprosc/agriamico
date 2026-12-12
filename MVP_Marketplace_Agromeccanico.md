# MVP — Managed Marketplace per Contoterzismo Agricolo (Puglia)

> Stack: **Supabase** (Postgres + PostGIS, Auth, Storage, RLS) · **Netlify** (hosting + CI/CD) · **React + Vite + TypeScript** · **PWA**
> Login: solo **account di test** creati a mano da dashboard Supabase (nessuna registrazione pubblica).
> L'interfaccia grafica la fornirai tu: questo documento definisce **dati, logica, contratti API, routing, deploy** e una **libreria di idee per le schermate**.

---

## 0. Indice

1. Obiettivo e perimetro MVP
2. Architettura
3. Setup Supabase (passo passo)
4. Schema database (SQL completo)
5. Sicurezza: RLS e permessi
6. Logica di business in SQL (preventivatore + ciclo prenotazione)
7. Account di test e ruoli
8. Frontend: struttura repo, routing, client Supabase, auth
9. PWA
10. Deploy su Netlify
11. Checklist di deploy e test
12. Idee per le interfacce (da raffinare)
13. Cosa è simulato / cosa viene dopo
14. Rischi e note legali

---

## 1. Obiettivo e perimetro MVP

**Obiettivo:** validare domanda e pricing nell'area pilota (Terra di Bari) con un flusso end-to-end funzionante ma con parti manuali/simulate.

### Dentro l'MVP

| Area | Funzionalità |
|---|---|
| Committente | Login, disegno/salvataggio particella su mappa, parametri terreno (pendenza, pietrosità, coltura, sesto, larghezza accesso, foto), preventivo istantaneo, prenotazione finestra temporale, pagamento **simulato** in escrow, tracking stato, conferma/contestazione |
| Contoterzista | Login, profilo con base operativa e raggio, catalogo servizi/mezzi, bacheca richieste aperte (ordinate per distanza), accetta intervento, avvio/fine lavoro con foto, richiesta integrazione tariffaria |
| Admin (back-office) | Vista di tutte le prenotazioni, assegnazione manuale, modifica coefficienti di prezzo e tariffe, gestione dispute, export CSV |
| Piattaforma | Preventivatore parametrico, fee committente/contoterzista, log eventi, fattura **mock** (PDF/JSON, non SDI) |
| Tecnico | PWA installabile, deploy automatico Netlify, RLS su tutte le tabelle |

### Fuori dall'MVP (fase successiva)

- Pagamenti reali (Stripe Connect / Mangopay), fatturazione SDI reale
- Import automatico catasto/AGEA (nell'MVP: disegno manuale o inserimento foglio/particella)
- Pendenza automatica da DEM (nell'MVP: dichiarata dall'utente, con default)
- Telemetria ISOBUS, Quaderno di Campagna, assicurazione parametrica
- Registrazione pubblica e onboarding autonomo
- Batching "cluster" automatico (nell'MVP: solo segnalazione manuale dall'admin, vedi §13)

---

## 2. Architettura

```
┌─────────────────────────────┐
│  Browser / PWA (React+Vite) │
│  Leaflet + Geoman + Turf    │
└──────────────┬──────────────┘
               │ HTTPS (supabase-js, JWT)
┌──────────────▼──────────────┐        ┌────────────────────┐
│          SUPABASE           │        │      NETLIFY       │
│  Auth  (email+password)     │        │  Build + CDN + SPA │
│  Postgres + PostGIS + RLS   │◄───────┤  env VITE_*        │
│  RPC: calc_quote,           │ deploy │  branch previews   │
│       create_booking,       │        └────────────────────┘
│       booking_action        │
│  Storage: parcel-photos,    │
│           work-photos       │
│  (Edge Functions: fase 2)   │
└─────────────────────────────┘
```

**Principio chiave:** tutta la logica sensibile (prezzi, fee, cambi di stato) sta in **funzioni Postgres `security definer`**, non nel frontend. Il frontend è sostituibile: puoi cambiare UI senza toccare le regole.

---

## 3. Setup Supabase (passo passo)

1. Crea progetto su [supabase.com](https://supabase.com) → regione **EU (Frankfurt / Paris)** per GDPR.
2. **Authentication → Providers → Email**: abilita Email, **disabilita "Allow new users to sign up"** (Auth → Sign In / Providers → impostazioni signup) così nessuno può registrarsi da solo.
3. **Authentication → URL Configuration**: imposta `Site URL` (poi quella Netlify) e aggiungi in *Redirect URLs*: `http://localhost:5173/**`, `https://TUO-SITO.netlify.app/**` e `https://deploy-preview-*--TUO-SITO.netlify.app/**` (se usi preview).
4. **SQL Editor**: esegui in ordine gli script delle sezioni 4, 5, 6 (consiglio di salvarli come `supabase/migrations/001_schema.sql`, `002_rls.sql`, `003_functions.sql`, `004_seed.sql`).
5. **Settings → API**: copia `Project URL` e `anon public key` (servono al frontend). **Mai** mettere la `service_role` key nel frontend o su Netlify come variabile `VITE_*`.
6. Crea gli utenti di test (§7).

> Opzionale ma consigliato: usa la **Supabase CLI** (`supabase init`, `supabase link`, `supabase db push`) per versionare le migrazioni nel repo.

---

## 4. Schema database (SQL completo)

File: `supabase/migrations/001_schema.sql`

```sql
-- ============ ESTENSIONI ============
create extension if not exists postgis;
create extension if not exists pgcrypto;

-- ============ ENUM ============
create type user_role      as enum ('committente', 'contoterzista', 'admin');
create type crop_type      as enum ('olivo_tradizionale', 'olivo_intensivo', 'vite_tendone', 'vite_spalliera', 'seminativo', 'altro');
create type slope_class    as enum ('pianeggiante', 'lieve', 'media', 'forte');
create type stone_class    as enum ('assente', 'moderata', 'alta');
create type booking_status as enum ('draft', 'open', 'assigned', 'in_progress', 'completed', 'cancelled', 'disputed');
create type payment_status as enum ('unpaid', 'escrow_held', 'released', 'refunded');
create type surcharge_status as enum ('pending', 'accepted', 'rejected');

-- ============ PROFILI ============
create table profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  role          user_role not null default 'committente',
  full_name     text,
  company_name  text,
  vat_number    text,
  phone         text,
  base_location geography(point, 4326),   -- sede/deposito (solo contoterzisti)
  service_radius_km int default 30,
  created_at    timestamptz not null default now()
);

-- crea profilo automaticamente a ogni nuovo utente (creato da dashboard)
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email));
  return new;
end $$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function handle_new_user();

-- ============ IMPOSTAZIONI GLOBALI ============
create table app_settings (
  key   text primary key,
  value numeric not null
);

-- ============ CATALOGO SERVIZI ============
create table services (
  id            uuid primary key default gen_random_uuid(),
  code          text unique not null,            -- es. 'DRONE_TRATT'
  name          text not null,
  category      text not null,                   -- trattamenti | trinciatura | potatura | raccolta | lavorazione
  base_rate_ha  numeric(10,2) not null,          -- tariffa base €/ha
  min_charge    numeric(10,2) not null default 0,
  active        boolean not null default true
);

-- Coefficienti moltiplicativi (K) per fattore/valore
create table pricing_coefficients (
  factor text not null,   -- 'slope' | 'stone' | 'crop' | 'gate' | 'shape'
  value  text not null,
  k      numeric(5,3) not null,
  primary key (factor, value)
);

-- ============ MEZZI ============
create table machines (
  id          uuid primary key default gen_random_uuid(),
  operator_id uuid not null references profiles(id) on delete cascade,
  service_id  uuid not null references services(id),
  name        text not null,
  width_m     numeric(4,2),                 -- larghezza ingombro (limite 2,55 m ecc.)
  tracked     boolean default false,        -- cingolato
  available   boolean not null default true
);

-- ============ PARTICELLE ============
create table parcels (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references profiles(id) on delete cascade,
  name        text not null,
  comune      text,
  provincia   text,
  foglio      text,
  particella  text,
  geom        geography(polygon, 4326) not null,
  area_ha     numeric(10,4) not null,
  crop        crop_type not null default 'olivo_tradizionale',
  slope       slope_class not null default 'pianeggiante',
  stoniness   stone_class not null default 'assente',
  gate_width_m numeric(4,2),
  notes       text,
  photo_paths text[] default '{}',
  created_at  timestamptz not null default now()
);
create index parcels_geom_idx on parcels using gist (geom);
create index parcels_owner_idx on parcels(owner_id);

-- ============ PREVENTIVI ============
create table quotes (
  id            uuid primary key default gen_random_uuid(),
  requester_id  uuid not null references profiles(id),
  parcel_id     uuid not null references parcels(id),
  service_id    uuid not null references services(id),
  area_ha       numeric(10,4) not null,
  breakdown     jsonb not null,                -- dettaglio K, trasferimento, ecc.
  total         numeric(10,2) not null,        -- importo servizio (lato contoterzista)
  client_fee    numeric(10,2) not null,
  operator_fee  numeric(10,2) not null,
  valid_until   timestamptz not null,
  created_at    timestamptz not null default now()
);

-- ============ PRENOTAZIONI ============
create table bookings (
  id             uuid primary key default gen_random_uuid(),
  quote_id       uuid not null references quotes(id),
  parcel_id      uuid not null references parcels(id),
  service_id     uuid not null references services(id),
  client_id      uuid not null references profiles(id),
  operator_id    uuid references profiles(id),
  window_start   date not null,
  window_end     date not null,
  status         booking_status  not null default 'draft',
  payment        payment_status  not null default 'unpaid',
  total          numeric(10,2) not null,
  client_fee     numeric(10,2) not null,
  operator_fee   numeric(10,2) not null,
  cluster_hint   text,                          -- nota admin per batching manuale
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index bookings_status_idx on bookings(status);
create index bookings_operator_idx on bookings(operator_id);

create table booking_events (
  id         bigint generated always as identity primary key,
  booking_id uuid not null references bookings(id) on delete cascade,
  actor_id   uuid references profiles(id),
  type       text not null,
  payload    jsonb default '{}',
  created_at timestamptz not null default now()
);

-- Prova di esecuzione (MVP: input manuale + foto, GPS in fase 2)
create table work_proofs (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null references bookings(id) on delete cascade,
  area_done_ha numeric(10,4),
  started_at   timestamptz,
  ended_at     timestamptz,
  gps_track    jsonb,                 -- GeoJSON LineString (fase 2)
  photo_paths  text[] default '{}',
  notes        text
);

-- Richiesta integrazione tariffaria (difformità in campo)
create table surcharge_requests (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null references bookings(id) on delete cascade,
  amount      numeric(10,2) not null,
  reason      text not null,
  photo_paths text[] default '{}',
  status      surcharge_status not null default 'pending',
  created_at  timestamptz not null default now()
);

-- Fattura mock (sostituita da SDI in fase 2)
create table invoices_mock (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null references bookings(id) on delete cascade,
  number      text not null,
  issued_by   uuid not null references profiles(id),  -- contoterzista
  issued_to   uuid not null references profiles(id),  -- committente
  net_amount  numeric(10,2) not null,
  platform_fee numeric(10,2) not null,
  issued_at   timestamptz not null default now()
);
```

---

## 5. Sicurezza: RLS e permessi

File: `supabase/migrations/002_rls.sql`

```sql
-- ============ HELPER ============
create or replace function auth_role() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from profiles where id = auth.uid()), false)
$$;

-- ============ ABILITA RLS ============
alter table profiles            enable row level security;
alter table app_settings        enable row level security;
alter table services            enable row level security;
alter table pricing_coefficients enable row level security;
alter table machines            enable row level security;
alter table parcels             enable row level security;
alter table quotes              enable row level security;
alter table bookings            enable row level security;
alter table booking_events      enable row level security;
alter table work_proofs         enable row level security;
alter table surcharge_requests  enable row level security;
alter table invoices_mock       enable row level security;

-- ============ PROFILES ============
create policy "profilo: leggi il tuo o admin"
  on profiles for select using (id = auth.uid() or is_admin());

-- il committente vede nome/azienda del contoterzista assegnato e viceversa
create policy "profilo: controparte di una prenotazione"
  on profiles for select using (
    exists (select 1 from bookings b
            where (b.client_id = auth.uid() and b.operator_id = profiles.id)
               or (b.operator_id = auth.uid() and b.client_id = profiles.id))
  );

create policy "profilo: aggiorna il tuo"
  on profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- impedisce l'auto-promozione di ruolo
revoke update on profiles from authenticated;
grant update (full_name, company_name, vat_number, phone, base_location, service_radius_km)
  on profiles to authenticated;

-- ============ CATALOGHI (lettura per tutti gli autenticati, scrittura admin) ============
create policy "services: read"  on services for select to authenticated using (true);
create policy "services: admin" on services for all using (is_admin()) with check (is_admin());

create policy "coeff: read"  on pricing_coefficients for select to authenticated using (true);
create policy "coeff: admin" on pricing_coefficients for all using (is_admin()) with check (is_admin());

create policy "settings: admin" on app_settings for all using (is_admin()) with check (is_admin());

-- ============ MACCHINE ============
create policy "machines: owner"  on machines for all
  using (operator_id = auth.uid() or is_admin())
  with check (operator_id = auth.uid() or is_admin());

-- ============ PARTICELLE ============
create policy "parcels: owner" on parcels for all
  using (owner_id = auth.uid() or is_admin())
  with check (owner_id = auth.uid());

-- il contoterzista vede le particelle di prenotazioni aperte o sue
create policy "parcels: operatori su prenotazioni"
  on parcels for select using (
    auth_role() = 'contoterzista' and exists (
      select 1 from bookings b
      where b.parcel_id = parcels.id
        and (b.operator_id = auth.uid() or (b.operator_id is null and b.status = 'open'))
    )
  );

-- ============ QUOTES ============
create policy "quotes: requester" on quotes for select
  using (requester_id = auth.uid() or is_admin());
-- insert solo via calc_quote (security definer)

-- ============ BOOKINGS ============
create policy "bookings: client"   on bookings for select using (client_id = auth.uid());
create policy "bookings: operator" on bookings for select using (
  auth_role() = 'contoterzista'
  and (operator_id = auth.uid() or (operator_id is null and status = 'open'))
);
create policy "bookings: admin"    on bookings for all using (is_admin()) with check (is_admin());
-- modifiche di stato solo via booking_action()

-- ============ EVENTI / PROOF / SURCHARGE / INVOICES ============
create policy "events: partecipanti" on booking_events for select using (
  is_admin() or exists (select 1 from bookings b where b.id = booking_id
                        and (b.client_id = auth.uid() or b.operator_id = auth.uid()))
);

create policy "proofs: partecipanti" on work_proofs for select using (
  is_admin() or exists (select 1 from bookings b where b.id = booking_id
                        and (b.client_id = auth.uid() or b.operator_id = auth.uid()))
);
create policy "proofs: operatore scrive" on work_proofs for insert with check (
  exists (select 1 from bookings b where b.id = booking_id and b.operator_id = auth.uid())
);

create policy "surcharge: partecipanti" on surcharge_requests for select using (
  is_admin() or exists (select 1 from bookings b where b.id = booking_id
                        and (b.client_id = auth.uid() or b.operator_id = auth.uid()))
);
create policy "surcharge: operatore crea" on surcharge_requests for insert with check (
  exists (select 1 from bookings b where b.id = booking_id
          and b.operator_id = auth.uid() and b.status = 'assigned')
);
create policy "surcharge: committente decide" on surcharge_requests for update using (
  exists (select 1 from bookings b where b.id = booking_id and b.client_id = auth.uid())
) with check (status in ('accepted','rejected'));

create policy "invoices: partecipanti" on invoices_mock for select using (
  is_admin() or issued_by = auth.uid() or issued_to = auth.uid()
);

-- ============ STORAGE ============
insert into storage.buckets (id, name, public)
values ('parcel-photos', 'parcel-photos', false),
       ('work-photos',   'work-photos',   false)
on conflict do nothing;

-- Convenzione path: <user_id>/<booking_o_parcel_id>/<file>
create policy "storage: upload proprio folder"
  on storage.objects for insert to authenticated
  with check (bucket_id in ('parcel-photos','work-photos')
              and (storage.foldername(name))[1] = auth.uid()::text);

create policy "storage: leggi proprio folder o admin"
  on storage.objects for select to authenticated
  using (bucket_id in ('parcel-photos','work-photos')
         and ((storage.foldername(name))[1] = auth.uid()::text or is_admin()));
```

> **Nota:** per far vedere le foto di una particella al contoterzista assegnato, in MVP usa **signed URL generate da una RPC** (o semplicemente concedi lettura alle foto delle prenotazioni assegnate in fase 2). Per ora le foto sono visibili a proprietario e admin; l'operatore le vede tramite la RPC `get_booking_photos` (da aggiungere se serve).

---

## 6. Logica di business in SQL

File: `supabase/migrations/003_functions.sql`

### 6.1 Preventivatore parametrico

Formula (dal documento di idea):

```
Prezzo = (Tariffa_base/ha × Superficie) × K_pendenza × K_pietrosità × K_coltura × K_accesso
         + Costo_trasferimento
Costo_trasferimento = max(0, distanza_km_dal_deposito_più_vicino − km_gratuiti) × €/km
Importo minimo: max(Prezzo, min_charge)
Fee committente = Prezzo × fee_client_pct   |   Fee contoterzista = Prezzo × fee_operator_pct
```

```sql
create or replace function calc_quote(p_parcel uuid, p_service uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_parcel   parcels;
  v_service  services;
  v_k_slope  numeric; v_k_stone numeric; v_k_crop numeric; v_k_gate numeric;
  v_subtotal numeric; v_dist_km numeric; v_transfer numeric;
  v_total numeric; v_cfee numeric; v_ofee numeric;
  v_free_km numeric; v_eur_km numeric; v_pc_c numeric; v_pc_o numeric; v_valid int;
  v_breakdown jsonb; v_quote_id uuid;
begin
  select * into v_parcel from parcels where id = p_parcel and owner_id = auth.uid();
  if not found then raise exception 'Particella non trovata o non tua'; end if;

  select * into v_service from services where id = p_service and active;
  if not found then raise exception 'Servizio non disponibile'; end if;

  select coalesce(k,1) into v_k_slope from pricing_coefficients
    where factor='slope' and value = v_parcel.slope::text;
  select coalesce(k,1) into v_k_stone from pricing_coefficients
    where factor='stone' and value = v_parcel.stoniness::text;
  select coalesce(k,1) into v_k_crop  from pricing_coefficients
    where factor='crop'  and value = v_parcel.crop::text;
  select coalesce(k,1) into v_k_gate  from pricing_coefficients
    where factor='gate'  and value = case when v_parcel.gate_width_m is not null
                                          and v_parcel.gate_width_m < 2.6 then 'stretto' else 'ok' end;

  v_k_slope := coalesce(v_k_slope,1); v_k_stone := coalesce(v_k_stone,1);
  v_k_crop  := coalesce(v_k_crop,1);  v_k_gate  := coalesce(v_k_gate,1);

  select value into v_free_km from app_settings where key='transfer_free_km';
  select value into v_eur_km  from app_settings where key='transfer_eur_per_km';
  select value into v_pc_c    from app_settings where key='fee_client_pct';
  select value into v_pc_o    from app_settings where key='fee_operator_pct';
  select value into v_valid   from app_settings where key='quote_validity_days';

  -- distanza dal deposito più vicino di un contoterzista
  select min(st_distance(p.base_location, st_centroid(v_parcel.geom::geometry)::geography)) / 1000
    into v_dist_km
  from profiles p
  where p.role = 'contoterzista' and p.base_location is not null;

  v_dist_km  := coalesce(v_dist_km, 0);
  v_transfer := greatest(0, v_dist_km - coalesce(v_free_km,5)) * coalesce(v_eur_km,1.2);

  v_subtotal := v_service.base_rate_ha * v_parcel.area_ha
                * v_k_slope * v_k_stone * v_k_crop * v_k_gate;
  v_total := round(greatest(v_subtotal + v_transfer, v_service.min_charge), 2);
  v_cfee  := round(v_total * coalesce(v_pc_c,3)  / 100, 2);
  v_ofee  := round(v_total * coalesce(v_pc_o,10) / 100, 2);

  v_breakdown := jsonb_build_object(
    'base_rate_ha', v_service.base_rate_ha, 'area_ha', v_parcel.area_ha,
    'k_slope', v_k_slope, 'k_stone', v_k_stone, 'k_crop', v_k_crop, 'k_gate', v_k_gate,
    'subtotal', round(v_subtotal,2), 'distance_km', round(v_dist_km,1),
    'transfer_cost', round(v_transfer,2), 'min_charge', v_service.min_charge
  );

  insert into quotes (requester_id, parcel_id, service_id, area_ha, breakdown,
                      total, client_fee, operator_fee, valid_until)
  values (auth.uid(), p_parcel, p_service, v_parcel.area_ha, v_breakdown,
          v_total, v_cfee, v_ofee, now() + make_interval(days => coalesce(v_valid,7)))
  returning id into v_quote_id;

  return jsonb_build_object('quote_id', v_quote_id, 'total', v_total,
                            'client_fee', v_cfee, 'client_pays', v_total + v_cfee,
                            'operator_net', v_total - v_ofee, 'breakdown', v_breakdown);
end $$;

grant execute on function calc_quote(uuid, uuid) to authenticated;
```

### 6.2 Creazione prenotazione

```sql
create or replace function create_booking(p_quote uuid, p_start date, p_end date)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_q quotes; v_id uuid;
begin
  select * into v_q from quotes where id = p_quote and requester_id = auth.uid();
  if not found then raise exception 'Preventivo non trovato'; end if;
  if v_q.valid_until < now() then raise exception 'Preventivo scaduto'; end if;
  if p_end < p_start then raise exception 'Finestra non valida'; end if;

  insert into bookings (quote_id, parcel_id, service_id, client_id, window_start, window_end,
                        total, client_fee, operator_fee)
  values (v_q.id, v_q.parcel_id, v_q.service_id, auth.uid(), p_start, p_end,
          v_q.total, v_q.client_fee, v_q.operator_fee)
  returning id into v_id;

  insert into booking_events (booking_id, actor_id, type) values (v_id, auth.uid(), 'created');
  return v_id;
end $$;

grant execute on function create_booking(uuid, date, date) to authenticated;
```

### 6.3 Macchina a stati: `booking_action`

```
draft ──pay──► open ──accept──► assigned ──start──► in_progress ──complete──► completed
  │              │                  │                                   │
  └─cancel───────┴──cancel──────────┘                                   └──dispute──► disputed
admin: assign (open → assigned a operatore scelto), resolve (disputed → completed | cancelled)
```

```sql
create or replace function booking_action(p_booking uuid, p_action text, p_payload jsonb default '{}')
returns booking_status
language plpgsql security definer set search_path = public as $$
declare
  b bookings; v_role user_role := auth_role();
  v_new booking_status; v_num text;
begin
  select * into b from bookings where id = p_booking for update;
  if not found then raise exception 'Prenotazione inesistente'; end if;

  case p_action
    -- COMMITTENTE: paga (SIMULATO) -> escrow
    when 'pay' then
      if b.client_id <> auth.uid() or b.status <> 'draft' then raise exception 'Azione non consentita'; end if;
      update bookings set status='open', payment='escrow_held' where id=b.id;
      v_new := 'open';

    -- COMMITTENTE: annulla (prima dell'avvio)
    when 'cancel' then
      if not (b.client_id = auth.uid() or v_role = 'admin') or b.status not in ('draft','open','assigned')
        then raise exception 'Azione non consentita'; end if;
      update bookings set status='cancelled',
             payment = case when b.payment='escrow_held' then 'refunded' else b.payment end
       where id=b.id;
      v_new := 'cancelled';

    -- CONTOTERZISTA: accetta
    when 'accept' then
      if v_role <> 'contoterzista' or b.status <> 'open' or b.operator_id is not null
        then raise exception 'Azione non consentita'; end if;
      update bookings set status='assigned', operator_id=auth.uid() where id=b.id;
      v_new := 'assigned';

    -- ADMIN: assegna manualmente (p_payload: {"operator_id": "..."})
    when 'assign' then
      if v_role <> 'admin' or b.status <> 'open' then raise exception 'Azione non consentita'; end if;
      update bookings set status='assigned', operator_id=(p_payload->>'operator_id')::uuid where id=b.id;
      v_new := 'assigned';

    -- CONTOTERZISTA: avvia
    when 'start' then
      if b.operator_id <> auth.uid() or b.status <> 'assigned' then raise exception 'Azione non consentita'; end if;
      if exists (select 1 from surcharge_requests where booking_id=b.id and status='pending')
        then raise exception 'Integrazione tariffaria in attesa di risposta'; end if;
      update bookings set status='in_progress' where id=b.id;
      insert into work_proofs (booking_id, started_at) values (b.id, now());
      v_new := 'in_progress';

    -- CONTOTERZISTA: completa (p_payload: {"area_done_ha": 1.8, "notes": "..."})
    when 'complete' then
      if b.operator_id <> auth.uid() or b.status <> 'in_progress' then raise exception 'Azione non consentita'; end if;
      update work_proofs
         set ended_at = now(),
             area_done_ha = coalesce((p_payload->>'area_done_ha')::numeric, area_done_ha),
             notes = p_payload->>'notes'
       where booking_id = b.id;
      update bookings set status='completed', payment='released' where id=b.id;
      v_num := to_char(now(),'YYYY') || '-' || lpad((select count(*)+1 from invoices_mock)::text, 5, '0');
      insert into invoices_mock (booking_id, number, issued_by, issued_to, net_amount, platform_fee)
      values (b.id, v_num, b.operator_id, b.client_id, b.total - b.operator_fee, b.operator_fee + b.client_fee);
      v_new := 'completed';

    -- COMMITTENTE: contesta
    when 'dispute' then
      if b.client_id <> auth.uid() or b.status not in ('in_progress','completed')
        then raise exception 'Azione non consentita'; end if;
      update bookings set status='disputed' where id=b.id;
      v_new := 'disputed';

    -- ADMIN: risolve disputa (p_payload: {"outcome": "completed"|"cancelled"})
    when 'resolve' then
      if v_role <> 'admin' or b.status <> 'disputed' then raise exception 'Azione non consentita'; end if;
      v_new := (p_payload->>'outcome')::booking_status;
      update bookings set status = v_new,
             payment = case when v_new='cancelled' then 'refunded' else 'released' end
       where id=b.id;

    else raise exception 'Azione sconosciuta: %', p_action;
  end case;

  update bookings set updated_at = now() where id = b.id;
  insert into booking_events (booking_id, actor_id, type, payload)
  values (b.id, auth.uid(), p_action, p_payload);
  return v_new;
end $$;

grant execute on function booking_action(uuid, text, jsonb) to authenticated;
```

### 6.4 Seed (catalogo, coefficienti, settings)

File: `supabase/migrations/004_seed.sql`

```sql
insert into app_settings (key, value) values
  ('fee_client_pct', 3), ('fee_operator_pct', 10),
  ('transfer_eur_per_km', 1.2), ('transfer_free_km', 5),
  ('quote_validity_days', 7);

insert into services (code, name, category, base_rate_ha, min_charge) values
  ('DRONE_TRATT',  'Trattamento con drone',             'trattamenti', 60,  80),
  ('TRINCIATURA',  'Trinciatura infestanti/sarmenti',   'trinciatura', 110, 120),
  ('POTA_MECC',    'Potatura meccanica',                'potatura',    220, 200),
  ('RACCOLTA_OLI', 'Raccolta olive con scuotitore',     'raccolta',    380, 300),
  ('ARATURA',      'Aratura / fresatura',               'lavorazione', 150, 140);

insert into pricing_coefficients (factor, value, k) values
  ('slope','pianeggiante',1.00), ('slope','lieve',1.05), ('slope','media',1.15), ('slope','forte',1.25),
  ('stone','assente',1.00), ('stone','moderata',1.10), ('stone','alta',1.25),
  ('crop','olivo_tradizionale',1.10), ('crop','olivo_intensivo',1.00),
  ('crop','vite_tendone',1.15), ('crop','vite_spalliera',1.00),
  ('crop','seminativo',0.90), ('crop','altro',1.00),
  ('gate','ok',1.00), ('gate','stretto',1.10);
```

> I valori sono **placeholder** da calibrare con 5–10 contoterzisti reali prima del lancio: l'admin li modifica da tabella senza rilasciare codice.

---

## 7. Account di test e ruoli

Nessuna registrazione pubblica: crei tu gli utenti.

1. **Dashboard → Authentication → Users → Add user → Create new user**
   Spunta **Auto Confirm User**. Crea, ad esempio:

   | Email | Password | Ruolo |
   |---|---|---|
   | `committente1@test.it` | (a scelta) | committente |
   | `committente2@test.it` | (a scelta) | committente |
   | `operatore1@test.it` | (a scelta) | contoterzista |
   | `operatore2@test.it` | (a scelta) | contoterzista |
   | `admin@test.it` | (a scelta) | admin |

2. Il trigger crea il profilo con ruolo `committente`. Assegna i ruoli (SQL Editor, esegui come postgres):

```sql
update profiles set role = 'contoterzista', company_name = 'Agromec Bitonto Srl',
  base_location = st_setsrid(st_makepoint(16.6906, 41.1085), 4326)::geography  -- Bitonto
where id = (select id from auth.users where email = 'operatore1@test.it');

update profiles set role = 'contoterzista', company_name = 'Terlizzi Servizi Agricoli',
  base_location = st_setsrid(st_makepoint(16.5498, 41.1319), 4326)::geography  -- Terlizzi
where id = (select id from auth.users where email = 'operatore2@test.it');

update profiles set role = 'admin', full_name = 'Admin Test'
where id = (select id from auth.users where email = 'admin@test.it');
```

3. (Facoltativo) Seed di una particella di test per `committente1` (poligono ~1,5 ha vicino a Bitetto):

```sql
insert into parcels (owner_id, name, comune, provincia, geom, area_ha, crop, slope, stoniness, gate_width_m)
select id, 'Uliveto Bitetto', 'Bitetto', 'BA',
  st_geogfromtext('POLYGON((16.7380 41.0405, 16.7400 41.0405, 16.7400 41.0420, 16.7380 41.0420, 16.7380 41.0405))'),
  1.5, 'olivo_tradizionale', 'lieve', 'moderata', 3.0
from auth.users where email = 'committente1@test.it';
```

> Il frontend **non** ha pagina di registrazione né "password dimenticata" nell'MVP: solo `signInWithPassword`.

---

## 8. Frontend

### 8.1 Stack

| Pacchetto | Uso |
|---|---|
| `react`, `react-dom`, `react-router-dom` | UI + routing |
| `@supabase/supabase-js` | Auth, DB, Storage, RPC |
| `leaflet`, `react-leaflet`, `@geoman-io/leaflet-geoman-free` | Mappa e disegno poligoni |
| `@turf/area`, `@turf/centroid` | Calcolo ettari lato client (anteprima) |
| `@tanstack/react-query` | Cache e refetch dati |
| `vite-plugin-pwa` | PWA |

Mappa satellitare: tile **Esri World Imagery** (gratuite per uso moderato, con attribution) o **Mapbox/MapTiler** con chiave in env.

```bash
npm create vite@latest agromec -- --template react-ts
cd agromec
npm i react-router-dom @supabase/supabase-js @tanstack/react-query leaflet react-leaflet \
      @geoman-io/leaflet-geoman-free @turf/area @turf/centroid
npm i -D vite-plugin-pwa @types/leaflet
```

### 8.2 Struttura repo

```
agromec/
├─ netlify.toml
├─ .env.example
├─ package.json
├─ vite.config.ts
├─ public/
│  ├─ icons/ (192, 512, maskable-512)
│  └─ favicon.svg
├─ supabase/
│  └─ migrations/ 001_schema.sql … 004_seed.sql
└─ src/
   ├─ main.tsx
   ├─ App.tsx                    # router
   ├─ lib/
   │  ├─ supabase.ts             # client
   │  ├─ api.ts                  # wrapper RPC/query tipizzati
   │  └─ types.ts                # tipi (generabili con supabase gen types)
   ├─ auth/
   │  ├─ AuthProvider.tsx
   │  └─ RequireRole.tsx
   ├─ features/
   │  ├─ parcels/                # lista, editor mappa
   │  ├─ quotes/                 # preventivatore
   │  ├─ bookings/               # lista, dettaglio, timeline
   │  ├─ operator/               # bacheca, agenda, mezzi
   │  └─ admin/                  # back-office
   ├─ components/                # UI che fornirai tu
   └─ pages/                     # una per route
```

### 8.3 Variabili d'ambiente

`.env.example`

```bash
VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
# opzionale
VITE_MAP_TILES_URL=https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}
```

### 8.4 Client Supabase

`src/lib/supabase.ts`

```ts
import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  { auth: { persistSession: true, autoRefreshToken: true } }
)
```

### 8.5 Auth + ruoli

`src/auth/AuthProvider.tsx`

```tsx
import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

type Role = 'committente' | 'contoterzista' | 'admin'
type Profile = { id: string; role: Role; full_name: string | null; company_name: string | null }

type Ctx = {
  session: Session | null
  profile: Profile | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
}
const AuthCtx = createContext<Ctx>(null!)
export const useAuth = () => useContext(AuthCtx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  async function loadProfile(uid: string | undefined) {
    if (!uid) { setProfile(null); return }
    const { data } = await supabase.from('profiles')
      .select('id, role, full_name, company_name').eq('id', uid).single()
    setProfile(data as Profile | null)
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session)
      await loadProfile(data.session?.user.id)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s)
      // evita chiamate Supabase dentro il callback: rimanda al tick successivo
      setTimeout(() => loadProfile(s?.user.id), 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return error?.message ?? null
  }
  const signOut = async () => { await supabase.auth.signOut() }

  return <AuthCtx.Provider value={{ session, profile, loading, signIn, signOut }}>{children}</AuthCtx.Provider>
}
```

`src/auth/RequireRole.tsx`

```tsx
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from './AuthProvider'

export default function RequireRole({ roles }: { roles: string[] }) {
  const { session, profile, loading } = useAuth()
  if (loading) return null // sostituisci con il tuo loader
  if (!session || !profile) return <Navigate to="/login" replace />
  if (!roles.includes(profile.role)) return <Navigate to="/" replace />
  return <Outlet />
}
```

### 8.6 Routing

`src/App.tsx`

```tsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import RequireRole from './auth/RequireRole'
// import delle tue pagine...

function Home() {
  const { profile } = useAuth()
  if (!profile) return <Navigate to="/login" />
  return <Navigate to={{
    committente: '/c', contoterzista: '/o', admin: '/a'
  }[profile.role]} />
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<Home />} />

          <Route element={<RequireRole roles={['committente']} />}>
            <Route path="/c" element={<ClientDashboard />} />
            <Route path="/c/parcels" element={<ParcelList />} />
            <Route path="/c/parcels/new" element={<ParcelEditor />} />
            <Route path="/c/parcels/:id" element={<ParcelEditor />} />
            <Route path="/c/quote/:parcelId" element={<QuoteWizard />} />
            <Route path="/c/bookings" element={<ClientBookings />} />
            <Route path="/c/bookings/:id" element={<BookingDetail />} />
          </Route>

          <Route element={<RequireRole roles={['contoterzista']} />}>
            <Route path="/o" element={<OperatorBoard />} />
            <Route path="/o/jobs" element={<OperatorJobs />} />
            <Route path="/o/jobs/:id" element={<OperatorJobDetail />} />
            <Route path="/o/machines" element={<OperatorMachines />} />
            <Route path="/o/profile" element={<OperatorProfile />} />
          </Route>

          <Route element={<RequireRole roles={['admin']} />}>
            <Route path="/a" element={<AdminOverview />} />
            <Route path="/a/bookings" element={<AdminBookings />} />
            <Route path="/a/bookings/:id" element={<AdminBookingDetail />} />
            <Route path="/a/pricing" element={<AdminPricing />} />
            <Route path="/a/users" element={<AdminUsers />} />
          </Route>

          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
```

### 8.7 Contratto API (da usare nell'interfaccia)

`src/lib/api.ts`

```ts
import { supabase } from './supabase'

// --- PARTICELLE ---
// geom va passato come WKT/EWKT: 'SRID=4326;POLYGON((lng lat, ...))'
export async function saveParcel(p: {
  name: string; comune?: string; provincia?: string; wkt: string; area_ha: number
  crop: string; slope: string; stoniness: string; gate_width_m?: number; notes?: string
}) {
  const { data: u } = await supabase.auth.getUser()
  return supabase.from('parcels').insert({
    owner_id: u.user!.id, name: p.name, comune: p.comune, provincia: p.provincia,
    geom: p.wkt, area_ha: p.area_ha, crop: p.crop, slope: p.slope,
    stoniness: p.stoniness, gate_width_m: p.gate_width_m, notes: p.notes
  }).select().single()
}
export const listParcels = () => supabase.from('parcels')
  .select('id,name,comune,area_ha,crop,slope,stoniness,created_at').order('created_at', { ascending: false })

// --- SERVIZI & PREVENTIVO ---
export const listServices = () => supabase.from('services').select('*').eq('active', true)
export const calcQuote = (parcelId: string, serviceId: string) =>
  supabase.rpc('calc_quote', { p_parcel: parcelId, p_service: serviceId })

// --- PRENOTAZIONI ---
export const createBooking = (quoteId: string, start: string, end: string) =>
  supabase.rpc('create_booking', { p_quote: quoteId, p_start: start, p_end: end })

export type BookingAction =
  | 'pay' | 'cancel' | 'accept' | 'assign' | 'start' | 'complete' | 'dispute' | 'resolve'
export const bookingAction = (id: string, action: BookingAction, payload: object = {}) =>
  supabase.rpc('booking_action', { p_booking: id, p_action: action, p_payload: payload })

export const myBookings = () => supabase.from('bookings')
  .select('*, parcels(name,comune,area_ha), services(name)').order('created_at', { ascending: false })
export const openBookings = () => supabase.from('bookings')
  .select('*, parcels(name,comune,area_ha,geom), services(name)').eq('status', 'open')
export const bookingEvents = (id: string) =>
  supabase.from('booking_events').select('*').eq('booking_id', id).order('created_at')

// --- FOTO ---
export async function uploadPhoto(bucket: 'parcel-photos'|'work-photos', ownerId: string, refId: string, file: File) {
  const path = `${ownerId}/${refId}/${crypto.randomUUID()}-${file.name}`
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type })
  return { path, error }
}
export const signedPhotoUrl = (bucket: string, path: string) =>
  supabase.storage.from(bucket).createSignedUrl(path, 3600)

// --- REALTIME (stato prenotazione live) ---
export const watchBooking = (id: string, cb: () => void) =>
  supabase.channel(`booking-${id}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `id=eq.${id}` }, cb)
    .subscribe()
```

> Per Realtime abilita la replica sulla tabella `bookings`: **Database → Replication** (oppure `alter publication supabase_realtime add table bookings;`).

### 8.8 Editor particella (logica essenziale)

```tsx
// Pseudocodice: con react-leaflet + Geoman
// 1. map.pm.addControls({ drawPolygon: true, editMode: true, removalMode: true })
// 2. on 'pm:create' → const gj = layer.toGeoJSON()
// 3. area_ha = turfArea(gj) / 10000
// 4. WKT: 'SRID=4326;POLYGON((' + coords.map(([lng,lat]) => `${lng} ${lat}`).join(',') + '))'
//    (il primo e l'ultimo punto devono coincidere: Leaflet-Geoman lo garantisce)
// 5. mostra anteprima area e blocca il salvataggio se area_ha < 0.05 o > 50
```

---

## 9. PWA

`vite.config.ts`

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Agromec — Servizi agromeccanici',
        short_name: 'Agromec',
        description: 'Prenota servizi agromeccanici con operatore',
        lang: 'it',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#ffffff',
        theme_color: '#2f6f3e',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        navigateFallback: '/index.html',
        // NON mettere in cache le chiamate Supabase (dati sempre freschi + sicurezza)
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.hostname.endsWith('supabase.co'),
            handler: 'NetworkOnly'
          },
          {
            // tile mappa: cache con scadenza
            urlPattern: ({ url }) => url.hostname.includes('arcgisonline.com'),
            handler: 'CacheFirst',
            options: { cacheName: 'map-tiles', expiration: { maxEntries: 500, maxAgeSeconds: 60 * 60 * 24 * 14 } }
          }
        ]
      }
    })
  ]
})
```

**Note PWA per il contesto agricolo:**
- In campagna la connettività è scarsa: nell'MVP l'app funziona **online-first**; mostra un banner "Sei offline" (`navigator.onLine`) e disabilita le azioni di stato.
- Fase 2: coda offline (IndexedDB) per "Avvio/Fine lavoro" e foto, con sync al ritorno della rete (Background Sync).
- iOS: l'installazione è manuale (Condividi → Aggiungi a Home); prevedi un piccolo hint nell'UI.
- Geolocalizzazione dell'operatore: `navigator.geolocation.watchPosition` (solo con app aperta su iOS).

---

## 10. Deploy su Netlify

### 10.1 `netlify.toml`

```toml
[build]
  command = "npm run build"
  publish = "dist"

[build.environment]
  NODE_VERSION = "20"

# SPA fallback (React Router)
[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200

# Header di sicurezza
[[headers]]
  for = "/*"
  [headers.values]
    X-Frame-Options = "DENY"
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "strict-origin-when-cross-origin"
    Permissions-Policy = "geolocation=(self), camera=(self)"

# Service worker e manifest mai in cache aggressiva
[[headers]]
  for = "/sw.js"
  [headers.values]
    Cache-Control = "no-cache"

[[headers]]
  for = "/manifest.webmanifest"
  [headers.values]
    Cache-Control = "no-cache"

[[headers]]
  for = "/assets/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"

# Contesti: preview e branch
[context.deploy-preview.environment]
  VITE_SUPABASE_URL = "https://PROGETTO-STAGING.supabase.co"
```

> Se aggiungi una CSP, ricorda di consentire `*.supabase.co` (connect-src, anche `wss:` per Realtime), `*.arcgisonline.com` / il provider tile (img-src) e `blob:` / `data:` per le immagini.

### 10.2 Procedura

1. Pusha il repo su **GitHub** (o GitLab/Bitbucket).
2. Netlify → **Add new site → Import an existing project** → seleziona il repo.
3. Build command `npm run build`, publish dir `dist` (già letti da `netlify.toml`).
4. **Site configuration → Environment variables**: aggiungi `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (+ `VITE_MAP_TILES_URL` se usi un provider diverso).
5. Deploy. Copia l'URL (`https://xxx.netlify.app`).
6. Torna su **Supabase → Authentication → URL Configuration** e imposta `Site URL` + Redirect URLs con l'URL Netlify (§3).
7. (Facoltativo) Dominio personalizzato: Netlify → Domain management → aggiungi dominio, abilita HTTPS (Let's Encrypt automatico), poi aggiorna di nuovo gli URL su Supabase.

### 10.3 Ambienti consigliati

| Ambiente | Frontend | Supabase |
|---|---|---|
| Locale | `npm run dev` (5173) | progetto **dev** (o `supabase start` con Docker) |
| Staging | Netlify deploy preview / branch `staging` | progetto **staging** |
| Produzione | Netlify branch `main` | progetto **prod** |

Per l'MVP puoi partire con **un solo progetto Supabase** e un solo sito Netlify, purché gli utenti siano di test.

---

## 11. Checklist di deploy e test

### Pre-deploy

- [ ] Migrazioni 001→004 eseguite senza errori
- [ ] Signup pubblico **disattivato** su Supabase Auth
- [ ] 5 utenti di test creati e ruoli assegnati (§7)
- [ ] RLS **abilitata su tutte le tabelle** (verifica: Database → Tables, nessun badge "RLS disabled")
- [ ] `service_role` key **non** presente nel repo né in variabili `VITE_*`
- [ ] Bucket Storage `parcel-photos` e `work-photos` **privati**
- [ ] Realtime abilitato su `bookings`
- [ ] Icone PWA (192, 512, maskable) in `public/icons/`
- [ ] `.env` nel `.gitignore`; `.env.example` committato
- [ ] `Site URL` e Redirect URLs aggiornati con dominio Netlify

### Test end-to-end (scenario di accettazione)

| # | Attore | Azione | Esito atteso |
|---|---|---|---|
| 1 | committente1 | Login | Redirect a `/c` |
| 2 | committente1 | Disegna particella 1,5 ha, olivo tradizionale | Salvata, area calcolata |
| 3 | committente1 | Richiede preventivo "Trinciatura" | Totale + dettaglio K + fee |
| 4 | committente1 | Prenota finestra 48 h | Booking `draft` |
| 5 | committente1 | Paga (simulato) | `open`, `escrow_held` |
| 6 | operatore1 | Vede richiesta in bacheca | Visibile; committente2 e operatore2 senza accesso ai dati altrui |
| 7 | operatore1 | Accetta | `assigned` |
| 8 | operatore1 | (opz.) Richiede integrazione tariffaria | Riga `pending`; "Avvia" bloccato |
| 9 | committente1 | Accetta/rifiuta integrazione | Sblocca/annulla |
| 10 | operatore1 | Avvia → Completa (area, foto) | `completed`, `released`, fattura mock |
| 11 | admin | Vede tutto, modifica un coefficiente | Nuovo preventivo cambia |
| 12 | committente2 | Prova a leggere booking di committente1 via API | 0 righe (RLS) |
| 13 | Qualsiasi | `update profiles set role='admin'` dal client | Rifiutato |
| 14 | Mobile | Installa PWA, rilogga | Sessione persistente |

> Gap noto da chiudere prima di usare l'MVP con dati reali: la **surcharge accettata non aggiorna ancora l'importo** della prenotazione. Aggiungi un trigger su `surcharge_requests` (update → `accepted`) che somma `amount` a `bookings.total` e ricalcola le fee.

---

## 12. Idee per le interfacce (da raffinare)

Principi: **mobile-first** (committenti e operatori usano lo smartphone), pulsanti grandi (uso con guanti/sole), pochi campi per schermata, linguaggio semplice, stati sempre visibili.

### 12.1 Comune

| Schermata | Contenuto / idee |
|---|---|
| **Login** | Email + password, logo, nessun link di registrazione. Messaggio "Accesso riservato agli account abilitati". Selettore rapido account di test (solo in `dev`) per velocizzare le demo |
| **Shell app** | Bottom-nav su mobile (3–4 voci per ruolo), sidebar su desktop; badge numerico su notifiche; indicatore online/offline |
| **Profilo** | Dati anagrafici, P.IVA, logout; per operatore: base operativa su mappa + raggio |
| **Notifiche (in-app)** | Feed dagli eventi `booking_events` ("Un operatore ha accettato…"); in fase 2 web push |

### 12.2 Committente

1. **Home / Dashboard**
   - CTA enorme "Prenota un intervento"
   - Prossimi interventi (card con stato a colori)
   - Le mie particelle (mini-mappa con poligoni)
2. **Editor particella** (schermata chiave)
   - Mappa satellitare a tutto schermo, strumenti disegno in basso
   - Bottom sheet con: area (ha) live, nome, coltura (chip), pendenza (4 icone: piatto/lieve/media/forte con %), pietrosità (3 foto di esempio da toccare), larghezza accesso (slider + "più di 2,55 m"), foto obbligatorie (cancello, terreno, vegetazione)
   - Ricerca per comune / "usa la mia posizione"; fase 2: "clicca la particella catastale"
3. **Wizard preventivo (3 step)**
   - Step 1 Servizio (card con icona, "da €xx/ha") → Step 2 Finestra temporale (calendario con indicazione "alta richiesta") → Step 3 Riepilogo prezzo
   - **Riepilogo trasparente**: totale grande, accordion "Come abbiamo calcolato" (base × coefficienti, trasferimento, fee), validità preventivo con countdown
4. **Pagamento (simulato)** — schermata "Blocca importo in sicurezza" con spiegazione escrow; in MVP bottone "Simula pagamento" ben marcato come TEST
5. **Dettaglio prenotazione**
   - Timeline verticale (Richiesta → Pagata → Assegnata → In corso → Completata) alimentata da `booking_events`
   - Card operatore (nome azienda, contatto) dopo l'assegnazione
   - Banner "Integrazione tariffaria richiesta" con foto, importo, **Accetta / Rifiuta (paga solo uscita)**
   - Al completamento: foto lavoro, ettari eseguiti vs. richiesti, fattura, bottoni "Tutto ok" / "Segnala problema"
6. **Storico & fatture** — lista con filtri, download fattura mock

### 12.3 Contoterzista

1. **Bacheca richieste** (schermata chiave)
   - Toggle Lista ⇄ Mappa; pin con prezzo; filtri per servizio, distanza, data
   - Card: servizio, comune, ha, finestra, **guadagno netto** (dopo fee), distanza dal deposito, badge "Cluster: 2 richieste entro 3 km"
   - Dettaglio con mini-mappa, parametri terreno e **foto** prima di accettare
2. **Agenda** — calendario settimanale con lavori assegnati; evidenzia buchi e tratte a vuoto
3. **Scheda intervento "in campo"** (usata col sole e con i guanti)
   - Bottone gigante **Naviga** (apre Google/Apple Maps), poi **Arrivato → Verifica terreno**
   - Check difformità: "Terreno come dichiarato" ✓ / "Difformità" → modulo con foto + importo richiesto + motivazione
   - **Avvia lavoro** → timer attivo → **Termina** (ettari eseguiti, foto, nota)
4. **Mezzi & servizi** — elenco mezzi, larghezza ingombro, servizi offerti, disponibilità on/off
5. **Guadagni** — transato per mese, in attesa di rilascio escrow, fee piattaforma, fatture emesse

### 12.4 Admin (back-office, desktop-first)

1. **Overview** — KPI: prenotazioni per stato, GMV, ricavi fee, tempo medio di assegnazione, % richieste senza operatore
2. **Coda prenotazioni** — tabella con filtri (stato, comune, servizio, finestra); azione rapida "Assegna a…" con suggerimento dell'operatore più vicino
3. **Mappa operativa** — particelle richieste + basi operatori + raggio; selezione multipla per creare "cluster" (scrive `cluster_hint`)
4. **Dettaglio booking** — timeline completa, foto, prova di lavoro, azioni (assegna, annulla, risolvi disputa)
5. **Pricing** — editor tabella tariffe e coefficienti K con **simulatore** ("particella X, servizio Y → prezzo") prima di salvare
6. **Utenti** — elenco (sola lettura nell'MVP) con ruolo e ultima attività
7. **Export CSV** — prenotazioni, transato, fee (per validazione investitori)

### 12.5 Wireframe di riferimento (ASCII)

```
Wizard preventivo — step 3          Scheda intervento operatore
┌───────────────────────────┐       ┌───────────────────────────┐
│ ← Riepilogo               │       │ Trinciatura · Bitetto     │
│ Trinciatura · 1,5 ha      │       │ 1,5 ha · oggi 08:00       │
│ ┌───────────────────────┐ │       │ ┌───────────────────────┐ │
│ │      € 214,50         │ │       │ │   [mini-mappa]        │ │
│ │ +€ 6,44 servizio      │ │       │ └───────────────────────┘ │
│ └───────────────────────┘ │       │ [  📍  NAVIGA  ]         │
│ ▸ Come calcoliamo         │       │ [  ✓  ARRIVATO ]         │
│ Valido fino al 19/12      │       │ Terreno come dichiarato?  │
│ [ Prenota e blocca € ]    │       │ (Sì)  (No → segnala)      │
└───────────────────────────┘       └───────────────────────────┘
```

### 12.6 Stati e colori suggeriti

| Stato | Etichetta utente | Colore |
|---|---|---|
| draft | In attesa di pagamento | grigio |
| open | Cerchiamo un operatore | giallo |
| assigned | Operatore assegnato | blu |
| in_progress | Lavoro in corso | arancio |
| completed | Completato | verde |
| disputed | In verifica | rosso |
| cancelled | Annullato | grigio scuro |

### 12.7 Stati vuoti, errori, accessibilità

- Stati vuoti con illustrazione e CTA ("Non hai ancora particelle: disegna la prima")
- Errori in italiano chiaro, mai messaggi tecnici (mappare gli `exception` delle RPC)
- Contrasto alto, testo ≥ 16 px, target touch ≥ 48 px
- Skeleton loader al posto degli spinner

---

## 13. Cosa è simulato / cosa viene dopo

| Funzione | MVP | Fase successiva |
|---|---|---|
| Pagamento escrow | Cambio stato `escrow_held` (simulato) | Stripe Connect / Mangopay con pre-autorizzazione |
| Fattura | Riga `invoices_mock` | Provider SDI (Fatture in Cloud / Aruba) via **Edge Function** |
| Particella | Disegno su mappa | Click su particella catastale (WMS Catasto + AGEA) |
| Pendenza | Dichiarata | DEM automatico (Copernicus / TINITALY) via Edge Function |
| Matching | Bacheca + assegnazione admin | Notifiche push + auto-assegnazione per distanza/disponibilità |
| Batching "cluster" | `cluster_hint` manuale | Query PostGIS `st_dwithin(…, 3000)` + sconto automatico |
| Prova di lavoro | Ettari + foto manuali | Traccia GPS, telemetria ISOBUS/xFarm |
| Notifiche | Feed in-app | Web Push / email (Resend) |
| Registrazione | Solo account di test | Invito su richiesta + KYC leggero (P.IVA, visura, RC) |
| Quaderno di Campagna | — | Export automatico dai trattamenti |

Query di esempio per il batching (da usare in admin già nell'MVP):

```sql
-- prenotazioni aperte entro 3 km da una data prenotazione, finestre sovrapposte
select b2.id, st_distance(p1.geom, p2.geom) as metri
from bookings b1
join parcels p1 on p1.id = b1.parcel_id
join bookings b2 on b2.id <> b1.id and b2.status = 'open'
                and daterange(b1.window_start, b1.window_end, '[]') && daterange(b2.window_start, b2.window_end, '[]')
                and b2.service_id = b1.service_id
join parcels p2 on p2.id = b2.parcel_id
where b1.id = :booking_id and st_dwithin(p1.geom, p2.geom, 3000)
order by metri;
```

---

## 14. Rischi e note legali

- **Natura del servizio:** l'interfaccia deve sempre parlare di *servizio chiavi in mano con mezzo e operatore* (appalto/contratto d'opera), mai di "braccianti a chiamata". Evita qualsiasi campo che permetta di prenotare solo manodopera.
- **Verifica operatori:** anche con soli account di test, predisponi nel profilo i campi P.IVA e (fase 2) upload di visura, RC conto terzi, patentino droni/fitosanitari: servono prima dell'apertura a utenti reali.
- **Dati personali (GDPR):** progetto Supabase in UE, informativa privacy e termini prima del primo utente reale, nessun dato reale negli account di test.
- **Preventivo vincolante:** l'MVP mitiga il rischio contenziosi con foto obbligatorie + integrazione tariffaria; calibra i coefficienti con operatori reali e ricorda che i valori in seed sono **esempi**.
- **Escrow reale:** il "pagamento simulato" non va mai presentato come reale; l'escrow vero richiede un PSP autorizzato.
- **Sicurezza:** non esporre mai la `service_role` key; ogni nuova tabella nasce con RLS attiva; testa le policy con più utenti (test #12–13).
- **Disclaimer:** questo documento è un'impostazione tecnica, non una consulenza legale o fiscale: fai validare contratti, termini e fatturazione da un professionista.

---

### Ordine di lavoro consigliato (≈ 2–3 settimane per una persona)

| Giorni | Attività |
|---|---|
| 1–2 | Setup Supabase, migrazioni, utenti di test, repo + Netlify "hello world" con login funzionante |
| 3–6 | Editor particella + salvataggio + lista |
| 7–9 | Preventivatore + prenotazione + pagamento simulato |
| 10–12 | Lato operatore: bacheca, accetta, avvia/termina, foto |
| 13–14 | Admin: coda, assegna, pricing |
| 15 | PWA, rifinitura UI con le tue interfacce, test scenario §11, deploy produzione |
