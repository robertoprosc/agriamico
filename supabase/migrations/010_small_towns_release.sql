-- ============================================================
-- 010 · Piccoli comuni: riprogrammazione, meteo, Sono qui,
--       ripeti lavoro, voce, richiesta assistita, stato condiviso
-- ============================================================

-- ------------------------------------------------------------
-- 1. Riprogrammazione con proposta e risposta
-- ------------------------------------------------------------
create table if not exists booking_reschedules (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid not null references bookings(id) on delete cascade,
  proposed_by   uuid not null references profiles(id),
  new_start     date not null,
  new_end       date not null,
  status        text not null default 'pending' check (status in ('pending','accepted','rejected','cancelled')),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz
);
create index if not exists booking_reschedules_booking_idx on booking_reschedules (booking_id, status);

alter table booking_reschedules enable row level security;

drop policy if exists "reschedules: partecipanti o admin" on booking_reschedules;
create policy "reschedules: partecipanti o admin" on booking_reschedules for select
  using (
    is_admin()
    or exists (
      select 1 from bookings b
       where b.id = booking_id
         and (b.client_id = auth.uid() or b.operator_id = auth.uid())
    )
  );

create or replace function propose_reschedule(p_booking uuid, p_start date, p_end date)
returns uuid
language plpgsql security definer set search_path = public as $$
declare b bookings; v_id uuid; v_other uuid;
begin
  select * into b from bookings where id = p_booking;
  if not found then raise exception 'Prenotazione inesistente'; end if;
  if not (b.client_id = auth.uid() or b.operator_id = auth.uid()) then raise exception 'Azione non consentita'; end if;
  if b.status not in ('draft','open','assigned') then raise exception 'Non puoi spostare un lavoro già avviato'; end if;
  if p_end < p_start then raise exception 'Finestra non valida'; end if;
  if p_start < current_date then raise exception 'La finestra non può iniziare nel passato'; end if;
  if exists (select 1 from booking_reschedules where booking_id = b.id and status = 'pending') then
    raise exception 'C''è già una proposta in attesa di risposta';
  end if;

  insert into booking_reschedules (booking_id, proposed_by, new_start, new_end)
  values (b.id, auth.uid(), p_start, p_end) returning id into v_id;

  insert into booking_events (booking_id, actor_id, type, payload)
  values (b.id, auth.uid(), 'reschedule_proposed',
          jsonb_build_object('new_start', p_start, 'new_end', p_end));

  v_other := case when auth.uid() = b.client_id then b.operator_id else b.client_id end;
  if v_other is not null then
    insert into notifications (profile_id, booking_id, type, title, body)
    values (v_other, b.id, 'reschedule', 'Proposta di nuova data',
            format('Proposta di spostare il lavoro al %s – %s.', to_char(p_start, 'DD/MM'), to_char(p_end, 'DD/MM')));
  end if;
  return v_id;
end $$;

grant execute on function propose_reschedule(uuid, date, date) to authenticated;

create or replace function respond_reschedule(p_id uuid, p_accept boolean)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare r booking_reschedules; b bookings; v_proposer uuid;
begin
  select * into r from booking_reschedules where id = p_id for update;
  if not found or r.status <> 'pending' then raise exception 'Proposta non più valida'; end if;
  select * into b from bookings where id = r.booking_id;
  if not (b.client_id = auth.uid() or b.operator_id = auth.uid()) or r.proposed_by = auth.uid() then
    raise exception 'Azione non consentita';
  end if;

  if p_accept then
    if r.new_start < current_date then raise exception 'La data proposta è passata'; end if;
    update bookings set window_start = r.new_start, window_end = r.new_end where id = b.id;
    update booking_reschedules set status = 'accepted', responded_at = now() where id = r.id;
    insert into booking_events (booking_id, actor_id, type, payload)
    values (b.id, auth.uid(), 'reschedule_accepted',
            jsonb_build_object('new_start', r.new_start, 'new_end', r.new_end));
    v_proposer := r.proposed_by;
    insert into notifications (profile_id, booking_id, type, title, body)
    values (v_proposer, b.id, 'reschedule', 'Nuova data accettata',
            format('Il lavoro è stato spostato al %s – %s.', to_char(r.new_start, 'DD/MM'), to_char(r.new_end, 'DD/MM')));
    return jsonb_build_object('status', 'accepted');
  else
    update booking_reschedules set status = 'rejected', responded_at = now() where id = r.id;
    insert into booking_events (booking_id, actor_id, type, payload)
    values (b.id, auth.uid(), 'reschedule_rejected', '{}'::jsonb);
    insert into notifications (profile_id, booking_id, type, title, body)
    values (r.proposed_by, b.id, 'reschedule', 'Proposta rifiutata', 'La nuova data è stata rifiutata: resta quella originale.');
    return jsonb_build_object('status', 'rejected');
  end if;
end $$;

grant execute on function respond_reschedule(uuid, boolean) to authenticated;

-- ------------------------------------------------------------
-- 2. Sono qui: arrivo con coordinate
-- ------------------------------------------------------------
create or replace function arrived_here(p_booking uuid, p_lat double precision, p_lng double precision)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; v_dist double precision;
begin
  select * into b from bookings where id = p_booking;
  if not found then raise exception 'Prenotazione inesistente'; end if;
  if b.operator_id is null or b.operator_id <> auth.uid() then raise exception 'Solo l''operatore assegnato può segnare l''arrivo'; end if;
  if b.status not in ('assigned','in_progress') then raise exception 'Prenotazione non in corso'; end if;

  select st_distance(st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography,
                     st_centroid(p.geom::geometry)::geography)
    into v_dist
    from parcels p where p.id = b.parcel_id;

  if not exists (
    select 1 from booking_events e where e.booking_id = b.id and e.type = 'arrived'
  ) then
    insert into booking_events (booking_id, actor_id, type, payload)
    values (b.id, auth.uid(), 'arrived',
            jsonb_build_object('lat', p_lat, 'lng', p_lng, 'distance_m', round(v_dist::numeric)));
  end if;

  return jsonb_build_object('distance_m', round(coalesce(v_dist, 0)::numeric), 'already', false);
end $$;

grant execute on function arrived_here(uuid, double precision, double precision) to authenticated;

-- ------------------------------------------------------------
-- 3. Ripeti l'ultimo lavoro
-- ------------------------------------------------------------
create or replace function repeat_booking(p_booking uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare b bookings; v_quote jsonb; v_start date; v_end date; v_days int; v_id uuid;
begin
  select * into b from bookings where id = p_booking;
  if not found then raise exception 'Prenotazione inesistente'; end if;
  if b.client_id <> auth.uid() then raise exception 'Azione non consentita'; end if;
  if b.status not in ('completed','disputed','cancelled') then raise exception 'Puoi ripetere solo un lavoro concluso'; end if;

  v_days := greatest(1, b.window_end - b.window_start);
  v_start := current_date + 7;
  v_end := v_start + v_days;

  v_quote := calc_quote(b.parcel_id, b.service_id);
  v_id := create_booking((v_quote ->> 'quote_id')::uuid, v_start, v_end);
  return v_id;
end $$;

grant execute on function repeat_booking(uuid) to authenticated;

-- ------------------------------------------------------------
-- 4. Voce nel rapportino
-- ------------------------------------------------------------
alter table work_proofs add column if not exists voice_note text;

-- ------------------------------------------------------------
-- 5. Stato condivisibile (link in sola lettura)
-- ------------------------------------------------------------
alter table bookings add column if not exists share_token uuid not null default gen_random_uuid();
create unique index if not exists bookings_share_token_idx on bookings (share_token);

create or replace function shared_booking(p_token uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b bookings; s services; p parcels; op profiles; cl profiles; v_events jsonb;
begin
  select * into b from bookings where share_token = p_token;
  if not found then raise exception 'Link non valido o scaduto';
  end if;
  select * into s from services where id = b.service_id;
  select * into p from parcels where id = b.parcel_id;
  select * into op from profiles where id = b.operator_id;
  select * into cl from profiles where id = b.client_id;

  select coalesce(jsonb_agg(jsonb_build_object('type', e.type, 'created_at', e.created_at) order by e.created_at), '[]'::jsonb)
    into v_events from booking_events e where e.booking_id = b.id;

  return jsonb_build_object(
    'id', b.id,
    'status', b.status,
    'payment', b.payment,
    'window_start', b.window_start,
    'window_end', b.window_end,
    'total', b.total,
    'service', s.name,
    'comune', p.comune,
    'area_ha', p.area_ha,
    'crop', p.crop,
    'operator_name', coalesce(op.company_name, op.full_name),
    'operator_phone', op.phone,
    'client_first_name', split_part(coalesce(cl.full_name, ''), ' ', 1),
    'events', v_events
  );
end $$;

grant execute on function shared_booking(uuid) to anon, authenticated;

-- ------------------------------------------------------------
-- 6. Richiesta assistita "ti richiamiamo noi"
-- ------------------------------------------------------------
create table if not exists assisted_requests (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  phone              text not null,
  comune             text,
  service            text,
  note               text,
  status             text not null default 'new' check (status in ('new','contacted','done')),
  created_at         timestamptz not null default now(),
  handled_by         uuid references profiles(id),
  created_booking_id uuid references bookings(id) on delete set null
);
create index if not exists assisted_requests_status_idx on assisted_requests (status, created_at);

alter table assisted_requests enable row level security;

drop policy if exists "assisted: solo admin" on assisted_requests;
create policy "assisted: solo admin" on assisted_requests for all
  using (is_admin()) with check (is_admin());

create or replace function assisted_request(p_name text, p_phone text, p_comune text, p_service text, p_note text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if length(btrim(coalesce(p_name, ''))) < 2 then raise exception 'Scrivi il tuo nome'; end if;
  if length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) < 8 then raise exception 'Numero di telefono non valido'; end if;

  insert into assisted_requests (name, phone, comune, service, note)
  values (btrim(p_name), btrim(p_phone), btrim(coalesce(p_comune, '')), btrim(coalesce(p_service, '')),
          nullif(btrim(coalesce(p_note, '')), ''))
  returning id into v_id;

  insert into notifications (profile_id, type, title, body)
  select id, 'assisted', 'Richiesta di richiamare',
         format('%s (%s) · %s · %s', btrim(p_name), btrim(p_phone), btrim(coalesce(p_comune, '')), btrim(coalesce(p_service, '')))
    from profiles where role = 'admin';

  return v_id;
end $$;

grant execute on function assisted_request(text, text, text, text, text) to anon, authenticated;

create or replace function assisted_contacted(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Riservato all''amministratore'; end if;
  update assisted_requests set status = 'contacted', handled_by = auth.uid() where id = p_id and status = 'new';
end $$;

grant execute on function assisted_contacted(uuid) to authenticated;

create or replace function admin_create_booking_for(
  p_assisted uuid,
  p_client uuid,
  p_parcel uuid,
  p_service uuid,
  p_start date,
  p_end date
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_old text := current_setting('request.jwt.claims', true);
  v_old_sub text := current_setting('request.jwt.claim.sub', true);
  v_quote jsonb;
  v_booking uuid;
begin
  if not is_admin() then raise exception 'Riservato all''amministratore'; end if;
  if not exists (select 1 from parcels where id = p_parcel and owner_id = p_client) then
    raise exception 'La particella non appartiene al committente scelto';
  end if;

  -- si opera per conto del committente per riusare le stesse regole
  -- (entrambe le variabili: le versioni di GoTrue leggono l'una o l'altra)
  perform set_config('request.jwt.claim.sub', p_client::text, true);
  perform set_config('request.jwt.claims',
                     jsonb_set(coalesce(v_old, '{}')::jsonb, '{sub}', to_jsonb(p_client::text))::text, true);
  v_quote := calc_quote(p_parcel, p_service);
  v_booking := create_booking((v_quote ->> 'quote_id')::uuid, p_start, p_end);
  perform booking_action(v_booking, 'pay', '{}'::jsonb);
  perform set_config('request.jwt.claim.sub', coalesce(v_old_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(v_old, '{}'), true);

  update assisted_requests
     set status = 'done', handled_by = auth.uid(), created_booking_id = v_booking
   where id = p_assisted;

  return v_booking;
end $$;

grant execute on function admin_create_booking_for(uuid, uuid, uuid, uuid, date, date) to authenticated;

notify pgrst, 'reload schema';