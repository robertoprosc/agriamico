-- ============================================================
-- 001 · Schema base — Solco MVP
-- Eseguire nel SQL Editor di Supabase (progetto UE) in ordine.
-- ============================================================

create extension if not exists postgis;
create extension if not exists pgcrypto;

-- ---------------- ENUM ----------------
create type user_role      as enum ('committente', 'contoterzista', 'admin');
create type crop_type      as enum ('olivo_tradizionale', 'olivo_intensivo', 'vite_tendone', 'vite_spalliera', 'seminativo', 'altro');
create type slope_class    as enum ('pianeggiante', 'lieve', 'media', 'forte');
create type stone_class    as enum ('assente', 'moderata', 'alta');
create type booking_status as enum ('draft', 'open', 'assigned', 'in_progress', 'completed', 'cancelled', 'disputed');
create type payment_status as enum ('unpaid', 'escrow_held', 'released', 'refunded');
create type surcharge_status as enum ('pending', 'accepted', 'rejected');

-- ---------------- PROFILI ----------------
create table profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  role          user_role not null default 'committente',
  full_name     text,
  company_name  text,
  vat_number    text,
  phone         text,
  base_location geography(point, 4326),
  service_radius_km int default 30,
  created_at    timestamptz not null default now()
);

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

-- ---------------- IMPOSTAZIONI GLOBALI ----------------
create table app_settings (
  key   text primary key,
  value numeric not null
);

-- ---------------- CATALOGO SERVIZI ----------------
create table services (
  id            uuid primary key default gen_random_uuid(),
  code          text unique not null,
  name          text not null,
  category      text not null,
  base_rate_ha  numeric(10,2) not null,
  min_charge    numeric(10,2) not null default 0,
  active        boolean not null default true
);

create table pricing_coefficients (
  factor text not null,
  value  text not null,
  k      numeric(5,3) not null,
  primary key (factor, value)
);

-- ---------------- MEZZI ----------------
create table machines (
  id          uuid primary key default gen_random_uuid(),
  operator_id uuid not null references profiles(id) on delete cascade,
  service_id  uuid not null references services(id),
  name        text not null,
  width_m     numeric(4,2),
  tracked     boolean default false,
  available   boolean not null default true
);

-- ---------------- PARTICELLE ----------------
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

-- ---------------- PREVENTIVI ----------------
create table quotes (
  id            uuid primary key default gen_random_uuid(),
  requester_id  uuid not null references profiles(id),
  parcel_id     uuid not null references parcels(id),
  service_id    uuid not null references services(id),
  area_ha       numeric(10,4) not null,
  breakdown     jsonb not null,
  total         numeric(10,2) not null,
  client_fee    numeric(10,2) not null,
  operator_fee  numeric(10,2) not null,
  valid_until   timestamptz not null,
  created_at    timestamptz not null default now()
);

-- ---------------- PRENOTAZIONI ----------------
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
  cluster_hint   text,
  approved_at    timestamptz,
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

create table work_proofs (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null references bookings(id) on delete cascade,
  area_done_ha numeric(10,4),
  started_at   timestamptz,
  ended_at     timestamptz,
  gps_track    jsonb,
  photo_paths  text[] default '{}',
  notes        text
);

create table surcharge_requests (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null references bookings(id) on delete cascade,
  amount      numeric(10,2) not null,
  reason      text not null,
  photo_paths text[] default '{}',
  status      surcharge_status not null default 'pending',
  created_at  timestamptz not null default now()
);

create table invoices_mock (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null references bookings(id) on delete cascade,
  number      text not null,
  issued_by   uuid not null references profiles(id),
  issued_to   uuid not null references profiles(id),
  net_amount  numeric(10,2) not null,
  platform_fee numeric(10,2) not null,
  issued_at   timestamptz not null default now()
);