-- ============================================================
-- 013 · Gestionale contoterzista, proposta via link, quaderno
--   1. clienti propri del contoterzista (anche fuori piattaforma)
--   2. lavori diretti con conferma del cliente da link, senza account
--   3. quaderno di campagna del committente
-- Fase di test: nessun incasso reale, «incassato» è solo un segno.
-- Idempotente: si può rieseguire. Richiede 001→012.
-- ============================================================

-- ------------------------------------------------------------
-- 1. CLIENTI PROPRI
-- ------------------------------------------------------------
create table if not exists own_clients (
  id          uuid primary key default gen_random_uuid(),
  operator_id uuid not null references profiles(id) on delete cascade,
  name        text not null check (length(btrim(name)) >= 2),
  phone       text,
  comune      text,
  notes       text,
  created_at  timestamptz not null default now()
);
create index if not exists own_clients_operator_idx on own_clients (operator_id, name);

alter table own_clients enable row level security;

drop policy if exists "own_clients: operatore proprio" on own_clients;
create policy "own_clients: operatore proprio" on own_clients for all
  using (operator_id = auth.uid() or is_admin())
  with check (operator_id = auth.uid());

-- ------------------------------------------------------------
-- 2. LAVORI DIRETTI
-- ------------------------------------------------------------
create table if not exists direct_jobs (
  id              uuid primary key default gen_random_uuid(),
  operator_id     uuid not null references profiles(id) on delete cascade,
  client_id       uuid references own_clients(id) on delete set null,
  service_name    text not null check (length(btrim(service_name)) >= 2),
  place           text,
  area_ha         numeric(8,2) check (area_ha is null or area_ha >= 0),
  job_date        date not null,
  price           numeric(10,2) check (price is null or price >= 0),
  status          text not null default 'proposed'
                  check (status in ('proposed','confirmed','done','paid','cancelled')),
  hours           numeric(6,2) check (hours is null or hours >= 0),
  fuel_eur        numeric(10,2) check (fuel_eur is null or fuel_eur >= 0),
  notes           text,
  token           uuid not null default gen_random_uuid() unique,
  client_response text check (client_response in ('accepted','declined','other_date')),
  client_note     text,
  responded_at    timestamptz,
  done_at         timestamptz,
  paid_at         timestamptz,
  created_at      timestamptz not null default now()
);
create index if not exists direct_jobs_operator_idx on direct_jobs (operator_id, job_date);

alter table direct_jobs enable row level security;

drop policy if exists "direct_jobs: operatore proprio" on direct_jobs;
create policy "direct_jobs: operatore proprio" on direct_jobs for all
  using (operator_id = auth.uid() or is_admin())
  with check (operator_id = auth.uid());

-- Il cliente collegato deve essere dello stesso operatore; se cambiano data o
-- prezzo dopo la conferma, la proposta torna da riconfermare.
create or replace function direct_jobs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.client_id is not null and not exists (
    select 1 from own_clients c where c.id = new.client_id and c.operator_id = new.operator_id
  ) then
    raise exception 'Cliente non valido';
  end if;
  if tg_op = 'UPDATE' then
    new.token := old.token;
    new.operator_id := old.operator_id;
    if old.status = 'confirmed'
       and (old.job_date is distinct from new.job_date or old.price is distinct from new.price)
       and new.status = 'confirmed' then
      new.status := 'proposed';
      new.client_response := null;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists direct_jobs_guard on direct_jobs;
create trigger direct_jobs_guard
  before insert or update on direct_jobs
  for each row execute function direct_jobs_guard();

create or replace function direct_job_set_status(p_id uuid, p_status text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('proposed','confirmed','done','paid','cancelled') then
    raise exception 'Stato non valido';
  end if;
  update direct_jobs
     set status  = p_status,
         done_at = case when p_status in ('done','paid') then coalesce(done_at, now()) else done_at end,
         paid_at = case when p_status = 'paid' then now() else null end
   where id = p_id and operator_id = auth.uid();
  if not found then raise exception 'Lavoro non trovato'; end if;
end $$;

grant execute on function direct_job_set_status(uuid, text) to authenticated;

-- Pagina pubblica della proposta: solo ciò che serve al cliente, niente altro.
create or replace function direct_proposal(p_token uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'token', j.token,
    'operator_name', coalesce(o.company_name, o.full_name),
    'operator_phone', o.phone,
    'client_name', split_part(coalesce(c.name, ''), ' ', 1),
    'service_name', j.service_name,
    'place', j.place,
    'area_ha', j.area_ha,
    'job_date', j.job_date,
    'price', j.price,
    'status', j.status,
    'client_response', j.client_response,
    'client_note', j.client_note
  )
  from direct_jobs j
  join profiles o on o.id = j.operator_id
  left join own_clients c on c.id = j.client_id
  where j.token = p_token
$$;

grant execute on function direct_proposal(uuid) to anon, authenticated;

create or replace function direct_proposal_respond(p_token uuid, p_response text, p_note text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare j direct_jobs; v_who text; v_title text;
begin
  select * into j from direct_jobs where token = p_token for update;
  if not found then raise exception 'Link non valido o scaduto'; end if;
  if j.status not in ('proposed','confirmed') then
    raise exception 'Questo lavoro non si può più modificare: chiama il contoterzista';
  end if;
  if p_response not in ('accepted','declined','other_date') then raise exception 'Risposta non valida'; end if;
  if p_response = 'other_date' and length(btrim(coalesce(p_note, ''))) = 0 then
    raise exception 'Scrivi quale giorno ti va meglio';
  end if;

  update direct_jobs
     set client_response = p_response,
         client_note = nullif(left(btrim(coalesce(p_note, '')), 500), ''),
         responded_at = now(),
         status = case p_response when 'accepted' then 'confirmed' when 'declined' then 'cancelled' else 'proposed' end
   where id = j.id;

  select coalesce(name, 'Il cliente') into v_who from own_clients where id = j.client_id;
  v_title := coalesce(v_who, 'Il cliente') || case p_response
    when 'accepted' then ' ha confermato'
    when 'declined' then ' ha rifiutato'
    else ' chiede un altro giorno' end;

  insert into notifications (profile_id, type, title, body)
  values (j.operator_id, 'direct_response', v_title,
          j.service_name || ' del ' || to_char(j.job_date, 'DD/MM/YYYY')
          || coalesce(' · «' || nullif(btrim(coalesce(p_note, '')), '') || '»', ''));
end $$;

grant execute on function direct_proposal_respond(uuid, text, text) to anon, authenticated;

-- ------------------------------------------------------------
-- 3. QUADERNO DI CAMPAGNA
-- ------------------------------------------------------------
create table if not exists field_log (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references profiles(id) on delete cascade,
  parcel_id     uuid references parcels(id) on delete set null,
  booking_id    uuid references bookings(id) on delete set null,
  entry_date    date not null,
  activity      text not null check (length(btrim(activity)) >= 2),
  product       text,
  dose          text,
  adversity     text,
  operator_name text,
  notes         text,
  created_at    timestamptz not null default now()
);
create index if not exists field_log_owner_idx on field_log (owner_id, entry_date desc);

alter table field_log enable row level security;

drop policy if exists "field_log: lettura azienda" on field_log;
create policy "field_log: lettura azienda" on field_log for select
  using (owner_id = auth.uid() or is_admin() or is_company_member(owner_id));

drop policy if exists "field_log: scrittura" on field_log;
create policy "field_log: scrittura" on field_log for all
  using (owner_id = auth.uid() or is_company_admin(owner_id))
  with check (owner_id = auth.uid() or is_company_admin(owner_id));

notify pgrst, 'reload schema';
