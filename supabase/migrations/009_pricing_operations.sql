-- ============================================================
-- 009 · Requisiti di pricing e operatività (dicembre 2026)
--   1. sconto raggruppamento 10% (2° campo) / 15% (dal 3°),
--      cap in euro, confermato dall'operatore
--   2. rifiuto motivato della richiesta (anche "mezzo non
--      disponibile") senza perdere la richiesta
--   3. registro dei costi reali per lavoro e margine
--   4. il blocco agenda non deve scattare sui soli aggiornamenti
--      di prezzo (sconto)
-- ============================================================

-- ------------------------------------------------------------
-- 1. Impostazioni di pricing
-- ------------------------------------------------------------
insert into app_settings (key, value) values
  ('fee_client_pct', 3),
  ('cluster_discount_second_pct', 10),
  ('cluster_discount_third_pct', 15),
  ('cluster_discount_cap_eur', 40)
on conflict (key) do nothing;

alter table bookings add column if not exists cluster_discount_eur numeric(10,2) not null default 0;
alter table bookings add column if not exists cluster_discount_pct numeric(5,2);
alter table bookings add column if not exists cluster_confirmed_at timestamptz;

-- ------------------------------------------------------------
-- 2. Rifiuto motivato
-- ------------------------------------------------------------
create table if not exists booking_declines (
  booking_id  uuid not null references bookings(id) on delete cascade,
  operator_id uuid not null references profiles(id) on delete cascade,
  reason      text not null check (reason in ('no_machine','too_far','not_available','other')),
  note        text,
  created_at  timestamptz not null default now(),
  primary key (booking_id, operator_id)
);

alter table booking_declines enable row level security;

drop policy if exists "declines: operatore o admin" on booking_declines;
create policy "declines: operatore o admin" on booking_declines for select
  using (operator_id = auth.uid() or is_admin());

create or replace function decline_booking(p_booking uuid, p_reason text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  b bookings;
begin
  select * into b from bookings where id = p_booking;
  if not found then raise exception 'Prenotazione inesistente'; end if;
  if auth_role() <> 'contoterzista' then raise exception 'Solo un contoterzista può rifiutare'; end if;
  if b.status <> 'open' or b.operator_id is not null then raise exception 'La richiesta non è più aperta'; end if;
  if p_reason not in ('no_machine','too_far','not_available','other') then
    raise exception 'Motivo non valido';
  end if;

  insert into booking_declines (booking_id, operator_id, reason, note)
  values (p_booking, auth.uid(), p_reason, nullif(btrim(coalesce(p_note, '')), ''))
  on conflict (booking_id, operator_id) do nothing;

  insert into booking_events (booking_id, actor_id, type, payload)
  values (p_booking, auth.uid(), 'decline', jsonb_build_object('reason', p_reason));
end $$;

grant execute on function decline_booking(uuid, text, text) to authenticated;

-- ------------------------------------------------------------
-- 3. Registro costi per lavoro (solo admin)
-- ------------------------------------------------------------
create table if not exists booking_costs (
  booking_id   uuid primary key references bookings(id) on delete cascade,
  psp_fee      numeric(10,2) not null default 0,
  sdi_fee      numeric(10,2) not null default 0,
  support_fee  numeric(10,2) not null default 0,
  other_fee    numeric(10,2) not null default 0,
  notes        text,
  updated_at   timestamptz not null default now(),
  updated_by   uuid references profiles(id)
);

alter table booking_costs enable row level security;

drop policy if exists "costs: solo admin" on booking_costs;
create policy "costs: solo admin" on booking_costs for all
  using (is_admin()) with check (is_admin());

-- ------------------------------------------------------------
-- 4. Agenda: controlla solo quando cambiano operatore/stato/date
-- ------------------------------------------------------------
create or replace function bookings_check_overlap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE'
     and new.operator_id is not distinct from old.operator_id
     and new.status      is not distinct from old.status
     and new.window_start is not distinct from old.window_start
     and new.window_end   is not distinct from old.window_end then
    return new;
  end if;

  if new.operator_id is not null
     and new.status in ('assigned', 'in_progress', 'disputed') then
    if exists (
      select 1
        from bookings b
        join parcels pb on pb.id = b.parcel_id
        join parcels pn on pn.id = new.parcel_id
       where b.id <> new.id
         and b.operator_id = new.operator_id
         and b.status in ('assigned', 'in_progress', 'disputed')
         and daterange(b.window_start, b.window_end, '[)')
             && daterange(new.window_start, new.window_end, '[)')
         and not st_dwithin(pb.geom, pn.geom, 3000)
    ) then
      raise exception 'Hai già un intervento in questa finestra: scegli un''altra data';
    end if;
  end if;
  return new;
end $$;

-- ------------------------------------------------------------
-- 5. Sconto raggruppamento: proposta e conferma
-- ------------------------------------------------------------
create or replace function cluster_offer(p_booking uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  b bookings;
  v_transfer numeric := 0;
  v_second numeric := 10;
  v_third  numeric := 15;
  v_cap    numeric := 40;
  v_rank   int := 1;
  v_pct    numeric := 0;
  v_discount numeric := 0;
begin
  select * into b from bookings where id = p_booking;
  if not found then raise exception 'Prenotazione inesistente'; end if;
  if b.operator_id is null or b.operator_id <> auth.uid() then
    raise exception 'Sconto riservato all''operatore assegnato';
  end if;

  select coalesce((select value from app_settings where key = 'cluster_discount_second_pct'), 10),
         coalesce((select value from app_settings where key = 'cluster_discount_third_pct'), 15),
         coalesce((select value from app_settings where key = 'cluster_discount_cap_eur'), 40)
    into v_second, v_third, v_cap;

  -- trasferta risparmiata dall'operatore che accetta (non quella del preventivo,
  -- che è calcolata sul deposito più vicino in assoluto)
  select coalesce(
           greatest(
             0,
             st_distance(pr.base_location, st_centroid(p.geom::geometry)::geography) / 1000
               - coalesce((select value from app_settings where key = 'transfer_free_km'), 5)
           ) * coalesce((select value from app_settings where key = 'transfer_eur_per_km'), 1.2),
           0
         )
    into v_transfer
    from profiles pr
    join parcels p on p.id = b.parcel_id
   where pr.id = b.operator_id
     and pr.base_location is not null;

  v_transfer := coalesce(v_transfer, 0);

  select count(*) + 1
    into v_rank
    from bookings b2
    join parcels p2 on p2.id = b2.parcel_id
    join parcels p  on p.id  = b.parcel_id
    left join lateral (
      select min(e.created_at) as accepted_at
        from booking_events e
       where e.booking_id = b2.id and e.type = 'accept'
    ) a2 on true
   where b2.id <> b.id
     and b2.operator_id = b.operator_id
     and b2.status in ('assigned','in_progress')
     and daterange(b2.window_start, b2.window_end, '[)')
         && daterange(b.window_start, b.window_end, '[)')
     and st_dwithin(p2.geom, p.geom, 3000)
     and (coalesce(a2.accepted_at, b2.created_at), b2.id)
         < (coalesce((select min(e.created_at) from booking_events e
                       where e.booking_id = b.id and e.type = 'accept'), b.created_at), b.id);

  if v_rank >= 3 then v_pct := v_third;
  elsif v_rank = 2 then v_pct := v_second;
  else v_pct := 0;
  end if;

  if v_pct > 0 and v_transfer > 0 then
    v_discount := round(least((b.total - v_transfer) * v_pct / 100, v_transfer, v_cap), 2);
    if v_discount < 1 then v_discount := 0; end if;
  end if;

  return jsonb_build_object(
    'eligible',      v_discount > 0 and b.cluster_confirmed_at is null,
    'applied',       b.cluster_confirmed_at is not null,
    'rank',          v_rank,
    'pct',           v_pct,
    'discount',      v_discount,
    'transfer',      v_transfer,
    'cap',           v_cap,
    'already',       b.cluster_discount_eur
  );
end $$;

grant execute on function cluster_offer(uuid) to authenticated;

create or replace function confirm_cluster_discount(p_booking uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  b bookings;
  v_offer jsonb;
  v_discount numeric;
  v_pct numeric;
  v_fee_client numeric;
  v_fee_operator numeric;
  v_new_total numeric;
begin
  select * into b from bookings where id = p_booking;
  if not found then raise exception 'Prenotazione inesistente'; end if;
  if b.operator_id is null or b.operator_id <> auth.uid() then
    raise exception 'Sconto riservato all''operatore assegnato';
  end if;
  if b.cluster_confirmed_at is not null then
    return jsonb_build_object('applied', true, 'discount', b.cluster_discount_eur, 'pct', b.cluster_discount_pct);
  end if;

  v_offer := cluster_offer(p_booking);
  v_discount := (v_offer ->> 'discount')::numeric;
  v_pct := (v_offer ->> 'pct')::numeric;

  if v_discount is null or v_discount <= 0 then
    raise exception 'Nessun risparmio di trasferta da confermare';
  end if;

  select coalesce((select value from app_settings where key = 'fee_client_pct'), 3),
         coalesce((select value from app_settings where key = 'fee_operator_pct'), 10)
    into v_fee_client, v_fee_operator;

  v_new_total := round(b.total - v_discount, 2);

  update bookings
     set total = v_new_total,
         client_fee = round(v_new_total * v_fee_client / 100, 2),
         operator_fee = round(v_new_total * v_fee_operator / 100, 2),
         cluster_discount_eur = v_discount,
         cluster_discount_pct = v_pct,
         cluster_confirmed_at = now()
   where id = b.id;

  insert into booking_events (booking_id, actor_id, type, payload)
  values (b.id, auth.uid(), 'cluster_discount',
          jsonb_build_object('pct', v_pct, 'discount', v_discount));

  insert into notifications (profile_id, booking_id, type, title, body)
  values (b.client_id, b.id, 'discount', 'Sconto raggruppamento applicato',
          format('Risparmio di trasferta condiviso: %s € in meno sul lavoro del %s.',
                 to_char(v_discount, 'FM9999990D00'), to_char(b.window_start, 'DD/MM')));

  return jsonb_build_object('applied', true, 'discount', v_discount, 'pct', v_pct, 'total', v_new_total);
end $$;

grant execute on function confirm_cluster_discount(uuid) to authenticated;

-- ------------------------------------------------------------
-- 6. Bacheca: nasconde le richieste già rifiutate da me
-- ------------------------------------------------------------
create or replace function open_board()
returns setof jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth_role() <> 'contoterzista' then
    return;
  end if;

  return query
  select jsonb_build_object(
    'booking', to_jsonb(b) - 'client_id',
    'service', to_jsonb(s),
    'parcel', jsonb_build_object(
      'id', p.id,
      'owner_id', null,
      'name', 'Zona ' || coalesce(p.comune, ''),
      'comune', p.comune,
      'provincia', p.provincia,
      'foglio', null,
      'particella', null,
      'geojson', null,
      'centroid_lat', z.lat,
      'centroid_lng', z.lng,
      'area_ha', p.area_ha,
      'crop', p.crop,
      'slope', p.slope,
      'stoniness', p.stoniness,
      'gate_width_m', p.gate_width_m,
      'notes', p.notes,
      'photo_paths', p.photo_paths,
      'created_at', p.created_at
    ),
    'zone_radius_m', r.m,
    'distance_km', coalesce(round(d.km::numeric, 1), 0),
    'cluster_count', cl.n
  )
  from bookings b
  join parcels p on p.id = b.parcel_id
  join services s on s.id = b.service_id
  cross join (
    select coalesce(
      (select value from app_settings where key = 'board_zone_radius_m'),
      1500
    )::numeric as m
  ) r
  cross join lateral (
    select
      p.centroid_lat
        + ((((hashtext(p.id::text || ':la')::bigint % 2001) + 2001) % 2001)::numeric / 1000.0 - 1)
          * r.m * 0.7 / 111320.0 as lat,
      p.centroid_lng
        + ((((hashtext(p.id::text || ':ln')::bigint % 2001) + 2001) % 2001)::numeric / 1000.0 - 1)
          * r.m * 0.7 / (111320.0 * cos(radians(p.centroid_lat))) as lng
  ) z
  left join lateral (
    select st_distance(
             pr.base_location,
             st_setsrid(st_makepoint(z.lng, z.lat), 4326)::geography
           ) / 1000 as km
      from profiles pr
     where pr.id = auth.uid()
       and pr.base_location is not null
  ) d on true
  cross join lateral (
    select count(*)::int as n
      from bookings b2
      join parcels p2 on p2.id = b2.parcel_id
     where b2.status = 'open'
       and b2.id <> b.id
       and b2.service_id = b.service_id
       and daterange(b2.window_start, b2.window_end, '[]')
           && daterange(b.window_start, b.window_end, '[]')
       and st_dwithin(p.geom, p2.geom, 3000)
  ) cl
  where b.status = 'open'
    and b.operator_id is null
    and not exists (
      select 1 from booking_declines dcl
       where dcl.booking_id = b.id and dcl.operator_id = auth.uid()
    )
  order by d.km nulls last, b.created_at desc;
end $$;

grant execute on function open_board() to authenticated;

notify pgrst, 'reload schema';