-- ============================================================
-- 011 · Verso il lancio (senza registrazione, ancora fase test)
--   1. delega familiare multi-utente
--   2. verifica documenti operatori + badge
--   3. termini/privacy accettati per prenotazione
--   4. capacità giornaliera, giorni off, lista d'attesa
--   5. audit log + eventi analytics
--   6. bacheca pubblica degli operatori
-- ============================================================

-- ------------------------------------------------------------
-- 1. DELEGA FAMILIARE
-- ------------------------------------------------------------
create table if not exists company_members (
  owner_id   uuid not null references profiles(id) on delete cascade,
  member_id  uuid not null references profiles(id) on delete cascade,
  role       text not null default 'admin' check (role in ('admin','field')),
  created_at timestamptz not null default now(),
  primary key (owner_id, member_id)
);

create table if not exists company_invites (
  code       text primary key,
  owner_id   uuid not null references profiles(id) on delete cascade,
  role       text not null default 'admin' check (role in ('admin','field')),
  created_at timestamptz not null default now(),
  used_at    timestamptz,
  used_by    uuid references profiles(id)
);

alter table company_members enable row level security;
alter table company_invites enable row level security;

drop policy if exists "members: azienda propria" on company_members;
create policy "members: azienda propria" on company_members for select
  using (owner_id = auth.uid() or member_id = auth.uid() or is_admin());

create or replace function is_company_member(p_owner uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from company_members m
     where m.owner_id = p_owner and m.member_id = auth.uid()
  )
$$;

grant execute on function is_company_member(uuid) to authenticated;

create or replace function company_invite(p_role text default 'admin')
returns text
language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if auth.uid() is null then raise exception 'Sessione scaduta'; end if;
  if coalesce(p_role,'admin') not in ('admin','field') then raise exception 'Ruolo non valido'; end if;
  loop
    v_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from company_invites where code = v_code);
  end loop;
  insert into company_invites (code, owner_id, role) values (v_code, auth.uid(), p_role);
  return v_code;
end $$;

grant execute on function company_invite(text) to authenticated;

create or replace function company_accept(p_code text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_inv company_invites;
begin
  select * into v_inv from company_invites where code = upper(btrim(coalesce(p_code,'')));
  if not found then raise exception 'Codice invito non valido'; end if;
  if v_inv.used_at is not null then raise exception 'Codice già utilizzato'; end if;
  if v_inv.owner_id = auth.uid() then raise exception 'Non puoi unirti alla tua stessa azienda'; end if;
  if exists (select 1 from company_members where owner_id = v_inv.owner_id and member_id = auth.uid()) then
    raise exception 'Sei già collegato a questa azienda';
  end if;
  insert into company_members (owner_id, member_id, role) values (v_inv.owner_id, auth.uid(), v_inv.role);
  update company_invites set used_at = now(), used_by = auth.uid() where code = v_inv.code;
  return v_inv.owner_id;
end $$;

grant execute on function company_accept(text) to authenticated;

create or replace function company_remove(p_member uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from company_members
   where member_id = p_member
     and (owner_id = auth.uid() or (member_id = auth.uid()));
end $$;

grant execute on function company_remove(uuid) to authenticated;

create or replace function company_people()
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'owner', (select jsonb_build_object('id', p.id, 'name', coalesce(p.company_name, p.full_name), 'role', p.role)
                from profiles p where p.id = auth.uid()),
    'companies', (select coalesce(jsonb_agg(jsonb_build_object(
                    'owner_id', m.owner_id,
                    'owner_name', coalesce(o.company_name, o.full_name),
                    'role', m.role) order by m.created_at), '[]'::jsonb)
                 from company_members m join profiles o on o.id = m.owner_id
                where m.member_id = auth.uid()),
    'members', (select coalesce(jsonb_agg(jsonb_build_object(
                    'id', m.member_id,
                    'name', coalesce(p.company_name, p.full_name),
                    'role', m.role) order by m.created_at), '[]'::jsonb)
                from company_members m join profiles p on p.id = m.member_id
               where m.owner_id = auth.uid())
  )
$$;

grant execute on function company_people() to authenticated;

-- letture estese ai membri dell'azienda
drop policy if exists "events: partecipanti o admin" on booking_events;
create policy "events: partecipanti o admin" on booking_events for select
  using (
    is_admin()
    or exists (
      select 1 from bookings b
       where b.id = booking_id
         and (
           b.client_id = auth.uid()
           or b.operator_id = auth.uid()
           or is_company_member(b.client_id)
           or is_company_member(b.operator_id)
         )
    )
  );

drop policy if exists "parcels: owner" on parcels;
create policy "parcels: owner" on parcels for all
  using (owner_id = auth.uid() or is_admin() or is_company_member(owner_id))
  with check (owner_id = auth.uid() or is_company_member(owner_id));

drop policy if exists "quotes: requester" on quotes;
create policy "quotes: requester" on quotes for select
  using (requester_id = auth.uid() or is_admin() or is_company_member(requester_id));

drop policy if exists "bookings: client" on bookings;
create policy "bookings: client" on bookings for select
  using (
    client_id = auth.uid()
    or operator_id = auth.uid()
    or is_admin()
    or is_company_member(client_id)
    or is_company_member(operator_id)
  );

drop policy if exists "notifications: proprie" on notifications;
create policy "notifications: proprie" on notifications for select
  using (profile_id = auth.uid() or is_company_member(profile_id));

-- azioni per conto dell'azienda
create or replace function calc_quote_as(p_owner uuid, p_parcel uuid, p_service uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_out jsonb;
        v_old text := current_setting('request.jwt.claims', true);
        v_old_sub text := current_setting('request.jwt.claim.sub', true);
begin
  if not is_company_member(p_owner) then raise exception 'Non operi per questa azienda'; end if;
  perform set_config('request.jwt.claim.sub', p_owner::text, true);
  perform set_config('request.jwt.claims',
                     jsonb_set(coalesce(v_old, '{}')::jsonb, '{sub}', to_jsonb(p_owner::text))::text, true);
  v_out := calc_quote(p_parcel, p_service);
  perform set_config('request.jwt.claim.sub', coalesce(v_old_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(v_old, '{}'), true);
  update quotes set requester_id = p_owner where id = (v_out ->> 'quote_id')::uuid;
  return v_out;
end $$;

grant execute on function calc_quote_as(uuid, uuid, uuid) to authenticated;

create or replace function create_booking_as(p_owner uuid, p_quote uuid, p_start date, p_end date)
returns uuid
language plpgsql security definer set search_path = public as $$
declare q quotes; v_id uuid;
begin
  if not is_company_member(p_owner) then raise exception 'Non operi per questa azienda'; end if;
  select * into q from quotes where id = p_quote;
  if not found or q.requester_id <> p_owner then raise exception 'Preventivo non valido'; end if;
  if q.valid_until < now() then raise exception 'Preventivo scaduto'; end if;
  if p_end < p_start then raise exception 'Finestra non valida'; end if;
  insert into bookings (quote_id, parcel_id, service_id, client_id, window_start, window_end,
                        status, payment, total, client_fee, operator_fee)
  values (q.id, q.parcel_id, q.service_id, p_owner, p_start, p_end,
          'draft', 'unpaid', q.total, q.client_fee, q.operator_fee)
  returning id into v_id;
  insert into booking_events (booking_id, actor_id, type, payload)
  values (v_id, auth.uid(), 'created', jsonb_build_object('window_start', p_start, 'window_end', p_end, 'on_behalf', true));
  return v_id;
end $$;

grant execute on function create_booking_as(uuid, uuid, date, date) to authenticated;

create or replace function booking_action_as(p_owner uuid, p_booking uuid, p_action text, p_payload jsonb default '{}'::jsonb)
returns booking_status
language plpgsql security definer set search_path = public as $$
declare v_old text := current_setting('request.jwt.claims', true);
        v_old_sub text := current_setting('request.jwt.claim.sub', true);
        v_status booking_status;
begin
  if not is_company_member(p_owner) then raise exception 'Non operi per questa azienda'; end if;
  perform set_config('request.jwt.claim.sub', p_owner::text, true);
  perform set_config('request.jwt.claims',
                     jsonb_set(coalesce(v_old, '{}')::jsonb, '{sub}', to_jsonb(p_owner::text))::text, true);
  v_status := booking_action(p_booking, p_action, p_payload);
  perform set_config('request.jwt.claim.sub', coalesce(v_old_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(v_old, '{}'), true);
  return v_status;
end $$;

grant execute on function booking_action_as(uuid, uuid, text, jsonb) to authenticated;

create or replace function approve_booking_as(p_owner uuid, p_booking uuid)
returns booking_status
language plpgsql security definer set search_path = public as $$
declare v_old text := current_setting('request.jwt.claims', true);
        v_old_sub text := current_setting('request.jwt.claim.sub', true);
        v_status booking_status;
begin
  if not is_company_member(p_owner) then raise exception 'Non operi per questa azienda'; end if;
  perform set_config('request.jwt.claim.sub', p_owner::text, true);
  perform set_config('request.jwt.claims',
                     jsonb_set(coalesce(v_old, '{}')::jsonb, '{sub}', to_jsonb(p_owner::text))::text, true);
  v_status := approve_booking(p_booking);
  perform set_config('request.jwt.claim.sub', coalesce(v_old_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(v_old, '{}'), true);
  return v_status;
end $$;

grant execute on function approve_booking_as(uuid, uuid) to authenticated;

create or replace function repeat_booking_as(p_owner uuid, p_booking uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_old text := current_setting('request.jwt.claims', true);
        v_old_sub text := current_setting('request.jwt.claim.sub', true);
        v_id uuid;
begin
  if not is_company_member(p_owner) then raise exception 'Non operi per questa azienda'; end if;
  perform set_config('request.jwt.claim.sub', p_owner::text, true);
  perform set_config('request.jwt.claims',
                     jsonb_set(coalesce(v_old, '{}')::jsonb, '{sub}', to_jsonb(p_owner::text))::text, true);
  v_id := repeat_booking(p_booking);
  perform set_config('request.jwt.claim.sub', coalesce(v_old_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(v_old, '{}'), true);
  return v_id;
end $$;

grant execute on function repeat_booking_as(uuid, uuid) to authenticated;

-- ------------------------------------------------------------
-- 2. VERIFICA DOCUMENTI OPERATORI
-- ------------------------------------------------------------
create table if not exists operator_documents (
  id           uuid primary key default gen_random_uuid(),
  operator_id  uuid not null references profiles(id) on delete cascade,
  kind         text not null check (kind in ('visura','rc','durc','patentino')),
  file_name    text,
  storage_path text,
  data_url     text,
  expires_at   date,
  status       text not null default 'pending' check (status in ('pending','verified','rejected')),
  note         text,
  uploaded_at  timestamptz not null default now(),
  reviewed_at  timestamptz,
  reviewed_by  uuid references profiles(id)
);
create index if not exists operator_documents_operator_idx on operator_documents (operator_id, status);

alter table operator_documents enable row level security;

drop policy if exists "docs: operatore proprio" on operator_documents;
create policy "docs: operatore proprio" on operator_documents for select
  using (operator_id = auth.uid() or is_admin());

drop policy if exists "docs: caricamento operatore" on operator_documents;
create policy "docs: caricamento operatore" on operator_documents for insert
  with check (operator_id = auth.uid() and status = 'pending');

do $$
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'storage' and table_name = 'buckets' and column_name = 'public'
  ) then
    insert into storage.buckets (id, name, public) values ('operator-docs', 'operator-docs', false)
    on conflict (id) do nothing;
  else
    insert into storage.buckets (id, name) values ('operator-docs', 'operator-docs')
    on conflict (id) do nothing;
  end if;
end $$;

drop policy if exists "storage: documenti operatore upload" on storage.objects;
create policy "storage: documenti operatore upload" on storage.objects for insert
  with check (bucket_id = 'operator-docs' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "storage: documenti operatore lettura" on storage.objects;
create policy "storage: documenti operatore lettura" on storage.objects for select
  using (bucket_id = 'operator-docs' and ((storage.foldername(name))[1] = auth.uid()::text or is_admin()));

create or replace function operator_verified(p_operator uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from operator_documents d
     where d.operator_id = p_operator
       and d.kind in ('visura','rc')
       and d.status = 'verified'
       and (d.expires_at is null or d.expires_at > current_date)
  )
$$;

grant execute on function operator_verified(uuid) to authenticated, anon;

create or replace function review_document(p_id uuid, p_status text, p_note text default null)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Riservato all''amministratore'; end if;
  if p_status not in ('verified','rejected') then raise exception 'Stato non valido'; end if;
  update operator_documents
     set status = p_status, note = nullif(btrim(coalesce(p_note,'')),''),
         reviewed_at = now(), reviewed_by = auth.uid()
   where id = p_id;
  insert into audit_log (actor_id, action, entity, entity_id, payload)
  values (auth.uid(), 'document_review', 'operator_documents', p_id::text, jsonb_build_object('status', p_status));
end $$;

grant execute on function review_document(uuid, text, text) to authenticated;

-- ------------------------------------------------------------
-- 3. TERMINI ACCETTATI
-- ------------------------------------------------------------
alter table bookings add column if not exists terms_accepted_at timestamptz;

create or replace function accept_terms(p_booking uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update bookings set terms_accepted_at = now()
   where id = p_booking
     and (client_id = auth.uid() or is_company_member(client_id));
end $$;

grant execute on function accept_terms(uuid) to authenticated;

-- ------------------------------------------------------------
-- 4. CAPACITÀ, GIORNI OFF, LISTA D'ATTESA
-- ------------------------------------------------------------
insert into app_settings (key, value) values ('operator_daily_capacity', 2)
on conflict (key) do nothing;

create table if not exists operator_day_off (
  operator_id uuid not null references profiles(id) on delete cascade,
  day         date not null,
  note        text,
  primary key (operator_id, day)
);

alter table operator_day_off enable row level security;

drop policy if exists "dayoff: operatore proprio o admin" on operator_day_off;
create policy "dayoff: operatore proprio o admin" on operator_day_off for all
  using (operator_id = auth.uid() or is_admin())
  with check (operator_id = auth.uid());

create table if not exists booking_waitlist (
  id         uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  note       text,
  created_at timestamptz not null default now(),
  unique (booking_id, profile_id)
);

alter table booking_waitlist enable row level security;

drop policy if exists "waitlist: partecipanti o admin" on booking_waitlist;
create policy "waitlist: partecipanti o admin" on booking_waitlist for select
  using (profile_id = auth.uid() or is_admin()
         or exists (select 1 from bookings b where b.id = booking_id and (b.client_id = auth.uid() or b.operator_id = auth.uid())));

drop policy if exists "waitlist: operatore entra" on booking_waitlist;
create policy "waitlist: operatore entra" on booking_waitlist for insert
  with check (profile_id = auth.uid());

create or replace function operator_capacity_left(p_operator uuid, p_day date)
returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select value::int from app_settings where key = 'operator_daily_capacity'), 2)
       - (select count(*) from bookings b
           where b.operator_id = p_operator
             and b.status in ('assigned','in_progress','disputed')
             and b.window_start <= p_day and p_day <= b.window_end)
$$;

grant execute on function operator_capacity_left(uuid, date) to authenticated;

create or replace function bookings_check_capacity() returns trigger
language plpgsql security definer set search_path = public as $$
declare d date;
begin
  if new.operator_id is null or new.status not in ('assigned','in_progress') then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and old.status = new.status
     and old.operator_id = new.operator_id then
    return new;
  end if;
  if exists (select 1 from operator_day_off o
              where o.operator_id = new.operator_id
                and o.day between new.window_start and new.window_end) then
    raise exception 'Operatore non disponibile in questa data';
  end if;
  for d in select generate_series(new.window_start, new.window_end, interval '1 day')::date loop
    if (select count(*) from bookings b
         where b.id <> new.id
           and b.operator_id = new.operator_id
           and b.status in ('assigned','in_progress','disputed')
           and b.window_start <= d and d <= b.window_end)
       >= coalesce((select value::int from app_settings where key = 'operator_daily_capacity'), 2) then
      raise exception 'Capacità giornaliera dell''operatore raggiunta per il %', to_char(d, 'DD/MM');
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists bookings_capacity_guard on bookings;
create trigger bookings_capacity_guard
  before insert or update on bookings
  for each row execute function bookings_check_capacity();

-- ------------------------------------------------------------
-- 5. AUDIT + ANALYTICS
-- ------------------------------------------------------------
create table if not exists audit_log (
  id         bigserial primary key,
  actor_id   uuid references profiles(id),
  action     text not null,
  entity     text not null,
  entity_id  text,
  payload    jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_log_created_idx on audit_log (created_at desc);

alter table audit_log enable row level security;

drop policy if exists "audit: solo admin" on audit_log;
create policy "audit: solo admin" on audit_log for select using (is_admin());

create or replace function audit(p_action text, p_entity text, p_entity_id text default null, p_payload jsonb default '{}'::jsonb)
returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log (actor_id, action, entity, entity_id, payload)
  values (auth.uid(), p_action, p_entity, p_entity_id, p_payload);
end $$;

grant execute on function audit(text, text, text, jsonb) to authenticated;

create table if not exists analytics_events (
  id         bigserial primary key,
  profile_id uuid,
  type       text not null,
  payload    jsonb,
  created_at timestamptz not null default now()
);
create index if not exists analytics_events_type_idx on analytics_events (type, created_at desc);

alter table analytics_events enable row level security;

drop policy if exists "analytics: scrittura propria" on analytics_events;
create policy "analytics: scrittura propria" on analytics_events for insert
  with check (profile_id = auth.uid());

drop policy if exists "analytics: lettura admin" on analytics_events;
create policy "analytics: lettura admin" on analytics_events for select using (is_admin());

create or replace function track_event(p_type text, p_payload jsonb default '{}'::jsonb)
returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into analytics_events (profile_id, type, payload) values (auth.uid(), p_type, p_payload);
end $$;

grant execute on function track_event(text, jsonb) to authenticated, anon;

-- audit automatico su impostazioni e ruoli
create or replace function audit_settings_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log (actor_id, action, entity, entity_id, payload)
  values (auth.uid(), 'settings_change', 'app_settings', new.key, jsonb_build_object('value', new.value));
  return new;
end $$;

drop trigger if exists audit_settings_update on app_settings;
create trigger audit_settings_update after update on app_settings
  for each row execute function audit_settings_change();

-- ------------------------------------------------------------
-- 6. BACHECA PUBBLICA OPERATORI (senza coordinate)
-- ------------------------------------------------------------
create or replace function public_operators()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(row order by row->>'name'), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'name', coalesce(p.company_name, p.full_name),
      'verified', operator_verified(p.id),
      'jobs_done', (select count(*) from bookings b where b.operator_id = p.id and b.status = 'completed'),
      'rating', (select round(avg(r.rating)::numeric, 1) from reviews r where r.operator_id = p.id),
      'reviews', (select count(*) from reviews r where r.operator_id = p.id),
      'services', (select coalesce(jsonb_agg(distinct s.name), '[]'::jsonb)
                     from machines m join services s on s.id = m.service_id
                    where m.operator_id = p.id)
    ) as row
    from profiles p
    where p.role = 'contoterzista'
  ) t
$$;

grant execute on function public_operators() to anon, authenticated;

notify pgrst, 'reload schema';