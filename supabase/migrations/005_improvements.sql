-- ============================================================
-- 005 · Correzioni e miglioramenti rispetto al documento MVP
--
--  1. centroidi particella salvati (niente parsing WKB lato client)
--  2. base operativa lat/lng sincronizzata con la geography
--  3. vista parcels_public con GeoJSON + RLS security_invoker
--  4. approvazione esplicita del committente (approved_at + RPC)
--  5. eventi di campo "arrived" / "terrain_confirmed" via RPC
--  6. integrazione tariffaria accettata: totale e fee aggiornati
--  7. numerazione fatture atomica (sequenza, niente race)
--  8. policy foto: operatori vedono le foto della particella,
--     le parti vedono le foto di lavoro
--  9. indice finestre temporali + funzione cluster admin
-- 10. trigger updated_at uniforme
-- ============================================================

-- ------------------------------------------------------------
-- 1. Centroidi particella
-- ------------------------------------------------------------
alter table parcels add column if not exists centroid_lat numeric(9,6);
alter table parcels add column if not exists centroid_lng numeric(9,6);

update parcels
   set centroid_lat = st_y(st_centroid(geom::geometry)),
       centroid_lng = st_x(st_centroid(geom::geometry))
 where geom is not null
   and (centroid_lat is null or centroid_lng is null);

create or replace function parcels_set_centroid() returns trigger
language plpgsql as $$
begin
  if new.geom is not null then
    new.centroid_lat := st_y(st_centroid(new.geom::geometry));
    new.centroid_lng := st_x(st_centroid(new.geom::geometry));
  end if;
  return new;
end $$;

drop trigger if exists parcels_centroid on parcels;
create trigger parcels_centroid
before insert or update of geom on parcels
for each row execute function parcels_set_centroid();

-- ------------------------------------------------------------
-- 2. Base operativa: lat/lng + geography sincronizzate
-- ------------------------------------------------------------
alter table profiles add column if not exists email text;
alter table profiles add column if not exists base_lat numeric(9,6);
alter table profiles add column if not exists base_lng numeric(9,6);

update profiles p
   set email = u.email
  from auth.users u
 where p.id = u.id and p.email is null;

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email), new.email);
  return new;
end $$;

update profiles
   set base_lat = st_y(base_location::geometry),
       base_lng = st_x(base_location::geometry)
 where base_location is not null
   and (base_lat is null or base_lng is null);

create or replace function profiles_sync_base() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.base_location is not null then
      new.base_lat := st_y(new.base_location::geometry);
      new.base_lng := st_x(new.base_location::geometry);
    elsif new.base_lat is not null and new.base_lng is not null then
      new.base_location := st_setsrid(st_makepoint(new.base_lng, new.base_lat), 4326)::geography;
    end if;
    return new;
  end if;

  if new.base_lat is distinct from old.base_lat
     or new.base_lng is distinct from old.base_lng then
    if new.base_lat is not null and new.base_lng is not null then
      new.base_location := st_setsrid(st_makepoint(new.base_lng, new.base_lat), 4326)::geography;
    else
      new.base_location := null;
    end if;
  elsif new.base_location is distinct from old.base_location then
    if new.base_location is not null then
      new.base_lat := st_y(new.base_location::geometry);
      new.base_lng := st_x(new.base_location::geometry);
    else
      new.base_lat := null;
      new.base_lng := null;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists profiles_sync_base_trg on profiles;
create trigger profiles_sync_base_trg
before insert or update on profiles
for each row execute function profiles_sync_base();

grant update (base_lat, base_lng) on profiles to authenticated;

-- ------------------------------------------------------------
-- 3. Vista particelle con GeoJSON (RLS della tabella base)
-- ------------------------------------------------------------
create or replace view parcels_public
with (security_invoker = true) as
select
  id,
  owner_id,
  name,
  comune,
  provincia,
  foglio,
  particella,
  st_asgeojson(geom::geometry)::jsonb as geojson,
  area_ha,
  crop,
  slope,
  stoniness,
  gate_width_m,
  notes,
  photo_paths,
  centroid_lat,
  centroid_lng,
  created_at
from parcels;

grant select on parcels_public to authenticated;

-- ------------------------------------------------------------
-- 4. Approvazione del committente
-- ------------------------------------------------------------
alter table bookings add column if not exists approved_at timestamptz;

create or replace function approve_booking(p_booking uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  select * into b from bookings where id = p_booking for update;
  if not found then raise exception 'Prenotazione inesistente'; end if;
  if b.client_id <> auth.uid() then raise exception 'Azione non consentita'; end if;
  if b.status <> 'completed' then raise exception 'Puoi approvare solo un intervento completato'; end if;

  update bookings
     set approved_at = now(),
         payment = 'released',
         updated_at = now()
   where id = b.id;
  insert into booking_events (booking_id, actor_id, type)
  values (b.id, auth.uid(), 'approved');
end $$;

grant execute on function approve_booking(uuid) to authenticated;

-- ------------------------------------------------------------
-- 5. Eventi di campo consentiti (arrivo, terreno verificato)
-- ------------------------------------------------------------
create or replace function log_booking_event(p_booking uuid, p_type text, p_payload jsonb default '{}')
returns void
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  select * into b from bookings where id = p_booking for update;
  if not found then raise exception 'Prenotazione inesistente'; end if;
  if b.operator_id is null or b.operator_id <> auth.uid() then
    raise exception 'Solo l''operatore assegnato può registrare eventi di campo';
  end if;
  if p_type not in ('arrived','terrain_confirmed') then
    raise exception 'Tipo evento non consentito';
  end if;

  insert into booking_events (booking_id, actor_id, type, payload)
  values (b.id, auth.uid(), p_type, coalesce(p_payload, '{}'));
end $$;

grant execute on function log_booking_event(uuid, text, jsonb) to authenticated;

-- ------------------------------------------------------------
-- 6. Integrazione tariffaria accettata => totale + fee
--    (chiude il gap noto del documento MVP)
-- ------------------------------------------------------------
create or replace function apply_accepted_surcharge() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_fee_c numeric;
  v_fee_o numeric;
begin
  if new.status = 'accepted' and old.status = 'pending' then
    select value into v_fee_c from app_settings where key = 'fee_client_pct';
    select value into v_fee_o from app_settings where key = 'fee_operator_pct';

    update bookings
       set total = round(total + new.amount, 2),
           client_fee = round((total + new.amount) * coalesce(v_fee_c, 3) / 100, 2),
           operator_fee = round((total + new.amount) * coalesce(v_fee_o, 10) / 100, 2),
           updated_at = now()
     where id = new.booking_id;
  end if;
  return new;
end $$;

drop trigger if exists surcharge_apply on surcharge_requests;
create trigger surcharge_apply
after update on surcharge_requests
for each row execute function apply_accepted_surcharge();

-- ------------------------------------------------------------
-- 7. Numerazione fatture atomica
-- ------------------------------------------------------------
create sequence if not exists invoice_number_seq;
select setval(
  'invoice_number_seq',
  greatest(1, (select count(*) from invoices_mock) + 1),
  false
);

create or replace function invoices_set_number() returns trigger
language plpgsql as $$
begin
  new.number := to_char(now(), 'YYYY') || '-' ||
                lpad(nextval('invoice_number_seq')::text, 5, '0');
  return new;
end $$;

drop trigger if exists invoices_number on invoices_mock;
create trigger invoices_number
before insert on invoices_mock
for each row execute function invoices_set_number();

-- ------------------------------------------------------------
-- 8. Prova di lavoro aggiornabile dall'operatore (foto)
-- ------------------------------------------------------------
create policy "proofs: operatore aggiorna"
  on work_proofs for update
  using (exists (select 1 from bookings b
                 where b.id = booking_id and b.operator_id = auth.uid()))
  with check (exists (select 1 from bookings b
                      where b.id = booking_id and b.operator_id = auth.uid()));

-- Il committente può decidere solo una richiesta ancora pending
drop policy if exists "surcharge: committente decide" on surcharge_requests;
create policy "surcharge: committente decide"
  on surcharge_requests for update
  using (
    status = 'pending'
    and exists (select 1 from bookings b
                where b.id = booking_id and b.client_id = auth.uid())
  )
  with check (status in ('accepted','rejected'));

-- Foto particella: l'operatore con richiesta aperta/assegnata può leggerle
create policy "storage: foto particella a operatori"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'parcel-photos'
    and exists (
      select 1 from bookings b
      where b.parcel_id::text = (storage.foldername(name))[3]
        and (b.operator_id = auth.uid()
             or (b.operator_id is null and b.status = 'open'))
    )
  );

-- Foto di lavoro: committente, operatore e admin
create policy "storage: foto lavoro ai partecipanti"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'work-photos'
    and exists (
      select 1 from bookings b
      where b.id::text = (storage.foldername(name))[3]
        and (b.client_id = auth.uid() or b.operator_id = auth.uid())
    )
  );

-- ------------------------------------------------------------
-- 9. Indici e cluster admin
-- ------------------------------------------------------------
create index if not exists bookings_window_idx
  on bookings using gist (daterange(window_start, window_end, '[]'));
create index if not exists bookings_client_idx on bookings(client_id);
create index if not exists surcharge_booking_idx on surcharge_requests(booking_id);
create index if not exists events_booking_idx on booking_events(booking_id);
create index if not exists proofs_booking_idx on work_proofs(booking_id);

create or replace function cluster_candidates(p_booking uuid)
returns table (booking_id uuid, distance_m double precision)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then
    raise exception 'Funzione riservata all''amministratore';
  end if;

  return query
    select b2.id, st_distance(p1.geom, p2.geom)
    from bookings b1
    join parcels p1 on p1.id = b1.parcel_id
    join bookings b2
      on b2.id <> b1.id
     and b2.status = 'open'
     and b2.service_id = b1.service_id
     and daterange(b1.window_start, b1.window_end, '[]')
         && daterange(b2.window_start, b2.window_end, '[]')
    join parcels p2 on p2.id = b2.parcel_id
    where b1.id = p_booking
      and st_dwithin(p1.geom, p2.geom, 3000)
    order by 2 asc;
end $$;

grant execute on function cluster_candidates(uuid) to authenticated;

-- ------------------------------------------------------------
-- 10. updated_at uniforme
-- ------------------------------------------------------------
create or replace function touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists bookings_touch on bookings;
create trigger bookings_touch
before update on bookings
for each row execute function touch_updated_at();

-- Ricarica la cache dello schema PostgREST
notify pgrst, 'reload schema';