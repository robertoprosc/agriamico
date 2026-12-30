-- ============================================================
-- 012 · Correzioni a delega, capacità e lista d'attesa (dopo 011)
--   1. ruolo del delegato: «admin» prenota/paga/approva, «field» solo consulta
--   2. le particelle restano del titolare anche se le modifica un delegato
--   3. «per conto di» solo per le azioni del committente
--   4. uscire da UNA azienda, non da tutte
--   5. notifiche dell'azienda segnabili come lette dal delegato
--   6. capacità: controllo solo su accettazione/assegnazione o cambio data
--   7. conteggio lista d'attesa visibile a tutti gli operatori
--   8. audit scrivibile solo dall'admin; alias SQL non riservato
-- Idempotente: si può rieseguire.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Ruolo del delegato
-- ------------------------------------------------------------
create or replace function is_company_admin(p_owner uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from company_members m
     where m.owner_id = p_owner and m.member_id = auth.uid() and m.role = 'admin'
  )
$$;

grant execute on function is_company_admin(uuid) to authenticated;

create or replace function calc_quote_as(p_owner uuid, p_parcel uuid, p_service uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_out jsonb;
        v_old text := current_setting('request.jwt.claims', true);
        v_old_sub text := current_setting('request.jwt.claim.sub', true);
begin
  if not is_company_admin(p_owner) then raise exception 'Il tuo accesso a questa azienda non permette di chiedere preventivi'; end if;
  perform set_config('request.jwt.claim.sub', p_owner::text, true);
  perform set_config('request.jwt.claims',
                     jsonb_set(coalesce(v_old, '{}')::jsonb, '{sub}', to_jsonb(p_owner::text))::text, true);
  v_out := calc_quote(p_parcel, p_service);
  perform set_config('request.jwt.claim.sub', coalesce(v_old_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(v_old, '{}'), true);
  update quotes set requester_id = p_owner where id = (v_out ->> 'quote_id')::uuid;
  return v_out;
end $$;

create or replace function create_booking_as(p_owner uuid, p_quote uuid, p_start date, p_end date)
returns uuid
language plpgsql security definer set search_path = public as $$
declare q quotes; v_id uuid;
begin
  if not is_company_admin(p_owner) then raise exception 'Il tuo accesso a questa azienda non permette di prenotare'; end if;
  select * into q from quotes where id = p_quote;
  if not found or q.requester_id <> p_owner then raise exception 'Preventivo non valido'; end if;
  if q.valid_until < now() then raise exception 'Preventivo scaduto'; end if;
  if p_end < p_start then raise exception 'Finestra non valida'; end if;
  if p_start < current_date then raise exception 'La finestra non può iniziare nel passato'; end if;
  insert into bookings (quote_id, parcel_id, service_id, client_id, window_start, window_end,
                        status, payment, total, client_fee, operator_fee)
  values (q.id, q.parcel_id, q.service_id, p_owner, p_start, p_end,
          'draft', 'unpaid', q.total, q.client_fee, q.operator_fee)
  returning id into v_id;
  insert into booking_events (booking_id, actor_id, type, payload)
  values (v_id, auth.uid(), 'created', jsonb_build_object('window_start', p_start, 'window_end', p_end, 'on_behalf', true));
  return v_id;
end $$;

-- ------------------------------------------------------------
-- 3. «Per conto di» solo per pagare, annullare, contestare
-- ------------------------------------------------------------
create or replace function booking_action_as(p_owner uuid, p_booking uuid, p_action text, p_payload jsonb default '{}'::jsonb)
returns booking_status
language plpgsql security definer set search_path = public as $$
declare v_old text := current_setting('request.jwt.claims', true);
        v_old_sub text := current_setting('request.jwt.claim.sub', true);
        v_status booking_status;
begin
  if p_action not in ('pay','cancel','dispute') then
    raise exception 'Questa azione si fa a nome proprio, non per conto dell''azienda';
  end if;
  if not is_company_admin(p_owner) then raise exception 'Il tuo accesso a questa azienda non permette questa azione'; end if;
  perform set_config('request.jwt.claim.sub', p_owner::text, true);
  perform set_config('request.jwt.claims',
                     jsonb_set(coalesce(v_old, '{}')::jsonb, '{sub}', to_jsonb(p_owner::text))::text, true);
  v_status := booking_action(p_booking, p_action, p_payload);
  perform set_config('request.jwt.claim.sub', coalesce(v_old_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(v_old, '{}'), true);
  return v_status;
end $$;

create or replace function approve_booking_as(p_owner uuid, p_booking uuid)
returns booking_status
language plpgsql security definer set search_path = public as $$
declare v_old text := current_setting('request.jwt.claims', true);
        v_old_sub text := current_setting('request.jwt.claim.sub', true);
        v_status booking_status;
begin
  if not is_company_admin(p_owner) then raise exception 'Il tuo accesso a questa azienda non permette di approvare'; end if;
  perform set_config('request.jwt.claim.sub', p_owner::text, true);
  perform set_config('request.jwt.claims',
                     jsonb_set(coalesce(v_old, '{}')::jsonb, '{sub}', to_jsonb(p_owner::text))::text, true);
  v_status := approve_booking(p_booking);
  perform set_config('request.jwt.claim.sub', coalesce(v_old_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(v_old, '{}'), true);
  return v_status;
end $$;

create or replace function repeat_booking_as(p_owner uuid, p_booking uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_old text := current_setting('request.jwt.claims', true);
        v_old_sub text := current_setting('request.jwt.claim.sub', true);
        v_id uuid;
begin
  if not is_company_admin(p_owner) then raise exception 'Il tuo accesso a questa azienda non permette di prenotare'; end if;
  perform set_config('request.jwt.claim.sub', p_owner::text, true);
  perform set_config('request.jwt.claims',
                     jsonb_set(coalesce(v_old, '{}')::jsonb, '{sub}', to_jsonb(p_owner::text))::text, true);
  v_id := repeat_booking(p_booking);
  perform set_config('request.jwt.claim.sub', coalesce(v_old_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(v_old, '{}'), true);
  return v_id;
end $$;

-- ------------------------------------------------------------
-- 2. Particelle: lettura per tutti i membri, scrittura per titolare e delegati «admin»
-- ------------------------------------------------------------
drop policy if exists "parcels: owner" on parcels;
drop policy if exists "parcels: lettura azienda" on parcels;
drop policy if exists "parcels: inserimento" on parcels;
drop policy if exists "parcels: modifica" on parcels;
drop policy if exists "parcels: eliminazione" on parcels;

create policy "parcels: lettura azienda" on parcels for select
  using (owner_id = auth.uid() or is_admin() or is_company_member(owner_id));
create policy "parcels: inserimento" on parcels for insert
  with check (owner_id = auth.uid() or is_company_admin(owner_id));
create policy "parcels: modifica" on parcels for update
  using (owner_id = auth.uid() or is_admin() or is_company_admin(owner_id))
  with check (owner_id = auth.uid() or is_admin() or is_company_admin(owner_id));
create policy "parcels: eliminazione" on parcels for delete
  using (owner_id = auth.uid() or is_admin() or is_company_admin(owner_id));

-- Il proprietario di una particella non cambia mai con un UPDATE.
create or replace function parcels_keep_owner() returns trigger
language plpgsql as $$
begin
  new.owner_id := old.owner_id;
  return new;
end $$;

drop trigger if exists parcels_keep_owner on parcels;
create trigger parcels_keep_owner
  before update on parcels
  for each row execute function parcels_keep_owner();

-- ------------------------------------------------------------
-- 4. Uscire da una sola azienda
-- ------------------------------------------------------------
drop function if exists company_remove(uuid);
create or replace function company_remove(p_member uuid, p_owner uuid default null)
returns void
language plpgsql security definer set search_path = public as $$
declare v_owner uuid := coalesce(p_owner, auth.uid());
begin
  if auth.uid() is null then raise exception 'Sessione scaduta'; end if;
  -- il titolare revoca un suo delegato, oppure il delegato esce da quella azienda
  if v_owner <> auth.uid() and p_member <> auth.uid() then
    raise exception 'Azione non consentita';
  end if;
  delete from company_members where owner_id = v_owner and member_id = p_member;
end $$;

grant execute on function company_remove(uuid, uuid) to authenticated;

-- ------------------------------------------------------------
-- 5. Notifiche dell'azienda: il delegato le può segnare come lette
-- ------------------------------------------------------------
drop policy if exists "notifications: segna lette" on notifications;
create policy "notifications: segna lette" on notifications for update
  using (profile_id = auth.uid() or is_company_member(profile_id))
  with check (profile_id = auth.uid() or is_company_member(profile_id));

-- ------------------------------------------------------------
-- 6. Capacità: non bloccare l'avvio di un lavoro già accettato
-- ------------------------------------------------------------
create or replace function bookings_check_capacity() returns trigger
language plpgsql security definer set search_path = public as $$
declare d date;
begin
  if new.operator_id is null or new.status not in ('assigned','in_progress') then
    return new;
  end if;
  -- si controlla solo quando cambia l'operatore, si passa ad «assegnato» o si sposta la finestra
  if tg_op = 'UPDATE'
     and old.operator_id is not distinct from new.operator_id
     and not (new.status = 'assigned' and old.status is distinct from 'assigned')
     and old.window_start = new.window_start
     and old.window_end = new.window_end then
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

-- ------------------------------------------------------------
-- 7. Lista d'attesa: conteggio per tutti, uscita dalla lista
-- ------------------------------------------------------------
create or replace function waitlist_count(p_booking uuid)
returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from booking_waitlist where booking_id = p_booking
$$;

grant execute on function waitlist_count(uuid) to authenticated;

drop policy if exists "waitlist: operatore esce" on booking_waitlist;
create policy "waitlist: operatore esce" on booking_waitlist for delete
  using (profile_id = auth.uid() or is_admin());

-- ------------------------------------------------------------
-- 8. Audit solo admin; bacheca pubblica senza alias riservati
-- ------------------------------------------------------------
create or replace function audit(p_action text, p_entity text, p_entity_id text default null, p_payload jsonb default '{}'::jsonb)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Riservato all''amministratore'; end if;
  insert into audit_log (actor_id, action, entity, entity_id, payload)
  values (auth.uid(), p_action, p_entity, p_entity_id, p_payload);
end $$;

create or replace function public_operators()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(t.op order by t.op->>'name'), '[]'::jsonb)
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
    ) as op
    from profiles p
    where p.role = 'contoterzista'
  ) t
$$;

grant execute on function public_operators() to anon, authenticated;

notify pgrst, 'reload schema';
