-- ============================================================
-- 008 · Rilascio in-app
--   1. notifiche in-app (tabella + trigger, nessuna email)
--   2. recensioni post-lavoro
--   3. blocco doppia accettazione nella stessa finestra
-- ============================================================

-- ------------------------------------------------------------
-- 1. NOTIFICHE IN-APP
-- ------------------------------------------------------------
create table if not exists notifications (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references profiles(id) on delete cascade,
  booking_id  uuid references bookings(id) on delete cascade,
  type        text not null,
  title       text not null,
  body        text,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists notifications_profile_idx on notifications (profile_id, created_at desc);

alter table notifications enable row level security;

drop policy if exists "notifications: proprie" on notifications;
create policy "notifications: proprie" on notifications for select
  using (profile_id = auth.uid() or is_admin());

drop policy if exists "notifications: segna lette" on notifications;
create policy "notifications: segna lette" on notifications for update
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

-- eventi della prenotazione -> notifica ai destinatari
create or replace function notify_booking_event() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  b bookings;
  v_service text;
  v_parcel  text;
  v_when    text;
begin
  select * into b from bookings where id = new.booking_id;
  if not found then return new; end if;

  select s.name, p.name into v_service, v_parcel
    from services s, parcels p
   where s.id = b.service_id and p.id = b.parcel_id;
  v_when := to_char(b.window_start, 'DD/MM');

  if new.type = 'accept' then
    insert into notifications (profile_id, booking_id, type, title, body)
    values (b.client_id, b.id, 'accepted', 'Richiesta accettata',
            format('%s · %s · %s. Il lavoro è stato preso in carico.', v_service, v_parcel, v_when));

  elsif new.type = 'assign' then
    insert into notifications (profile_id, booking_id, type, title, body)
    values (b.operator_id, b.id, 'assigned', 'Nuovo intervento assegnato',
            format('%s · %s · %s.', v_service, v_parcel, v_when));

  elsif new.type = 'start' then
    insert into notifications (profile_id, booking_id, type, title, body)
    values (b.client_id, b.id, 'started', 'Lavoro iniziato',
            format('Il lavoro su %s è iniziato.', v_parcel));

  elsif new.type = 'complete' then
    insert into notifications (profile_id, booking_id, type, title, body)
    values (b.client_id, b.id, 'completed', 'Lavoro completato',
            format('Controlla foto ed ettari e approva il lavoro del %s.', v_when));

  elsif new.type = 'approved' then
    insert into notifications (profile_id, booking_id, type, title, body)
    values (b.operator_id, b.id, 'approved', 'Importo approvato',
            'Il committente ha approvato: l''importo sarà rilasciato.');

  elsif new.type = 'dispute' then
    insert into notifications (profile_id, booking_id, type, title, body)
    values (b.operator_id, b.id, 'disputed', 'Contestazione aperta',
            format('C''è una contestazione su %s: controlla la timeline.', v_parcel));
    insert into notifications (profile_id, booking_id, type, title, body)
    select p.id, b.id, 'disputed', 'Contestazione da gestire',
           format('Contestazione su %s (%s).', v_parcel, v_service)
      from profiles p where p.role = 'admin';

  elsif new.type = 'resolve' then
    insert into notifications (profile_id, booking_id, type, title, body)
    values (b.client_id, b.id, 'resolved', 'Contestazione risolta',
            format('La contestazione su %s è stata chiusa.', v_parcel));
    insert into notifications (profile_id, booking_id, type, title, body)
    values (b.operator_id, b.id, 'resolved', 'Contestazione risolta',
            format('La contestazione su %s è stata chiusa.', v_parcel));

  elsif new.type = 'cancel' then
    if b.operator_id is not null then
      insert into notifications (profile_id, booking_id, type, title, body)
      values (b.operator_id, b.id, 'cancelled', 'Prenotazione annullata',
              format('La prenotazione del %s è stata annullata.', v_when));
    end if;
  end if;

  return new;
end $$;

drop trigger if exists notifications_on_event on booking_events;
create trigger notifications_on_event
  after insert on booking_events
  for each row execute function notify_booking_event();

-- integrazione richiesta / decisa (la tabella non passa da booking_events)
create or replace function notify_surcharge() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  b bookings;
  v_parcel text;
begin
  select * into b from bookings where id = new.booking_id;
  if not found then return new; end if;
  select name into v_parcel from parcels where id = b.parcel_id;

  if tg_op = 'INSERT' then
    insert into notifications (profile_id, booking_id, type, title, body)
    values (b.client_id, b.id, 'surcharge', 'Integrazione da confermare',
            format('L''operatore ha chiesto %s € in più per %s.', to_char(new.amount, 'FM9999990D00'), v_parcel));
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('accepted','rejected') then
    insert into notifications (profile_id, booking_id, type, title, body)
    values (b.operator_id, b.id,
            case when new.status = 'accepted' then 'surcharge_accepted' else 'surcharge_rejected' end,
            case when new.status = 'accepted' then 'Integrazione accettata' else 'Integrazione rifiutata' end,
            format('Il committente ha %s l''integrazione di %s €.',
                   case when new.status = 'accepted' then 'accettato' else 'rifiutato' end,
                   to_char(new.amount, 'FM9999990D00')));
  end if;
  return new;
end $$;

drop trigger if exists notifications_on_surcharge on surcharge_requests;
create trigger notifications_on_surcharge
  after insert or update on surcharge_requests
  for each row execute function notify_surcharge();

-- fattura emessa -> notifica al committente
create or replace function notify_invoice() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (profile_id, booking_id, type, title, body)
  values (new.issued_to, new.booking_id, 'invoice', 'Fattura emessa',
          format('Fattura %s disponibile.', new.number));
  return new;
end $$;

drop trigger if exists notifications_on_invoice on invoices_mock;
create trigger notifications_on_invoice
  after insert on invoices_mock
  for each row execute function notify_invoice();

-- ------------------------------------------------------------
-- 2. RECENSIONI POST-LAVORO
-- ------------------------------------------------------------
create table if not exists reviews (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null unique references bookings(id) on delete cascade,
  client_id   uuid not null references profiles(id),
  operator_id uuid not null references profiles(id),
  rating      smallint not null check (rating between 1 and 5),
  comment     text,
  created_at  timestamptz not null default now()
);
create index if not exists reviews_operator_idx on reviews (operator_id, created_at desc);

alter table reviews enable row level security;

drop policy if exists "reviews: leggibili ai partecipanti" on reviews;
create policy "reviews: leggibili ai partecipanti" on reviews for select
  using (client_id = auth.uid() or operator_id = auth.uid() or is_admin());

drop policy if exists "reviews: scrive il committente" on reviews;
create policy "reviews: scrive il committente" on reviews for insert
  with check (
    client_id = auth.uid()
    and exists (
      select 1 from bookings b
       where b.id = booking_id
         and b.client_id = auth.uid()
         and b.operator_id = operator_id
         and b.status = 'completed'
    )
  );

-- ------------------------------------------------------------
-- 3. AGENDA: niente due accettazioni sovrapposte per lo stesso
--    operatore. Finestre a estremi semiaperti: +1..+2 e 0..+1
--    sono consecutive e non si sovrappongono.
-- ------------------------------------------------------------
create or replace function bookings_check_overlap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.operator_id is not null
     and new.status in ('assigned', 'in_progress', 'disputed') then
    if exists (
      select 1 from bookings b
       where b.id <> new.id
         and b.operator_id = new.operator_id
         and b.status in ('assigned', 'in_progress', 'disputed')
         and daterange(b.window_start, b.window_end, '[)')
             && daterange(new.window_start, new.window_end, '[)')
    ) then
      raise exception 'Hai già un intervento in questa finestra: scegli un''altra data';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists bookings_overlap_guard on bookings;
create trigger bookings_overlap_guard
  before insert or update on bookings
  for each row execute function bookings_check_overlap();

notify pgrst, 'reload schema';