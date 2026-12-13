-- ============================================================
-- 006 · Privacy posizione: bacheca a zona, dettaglio esatto
--       solo dopo l'accettazione (modello Airbnb)
--
--  1. la geometria esatta non è più leggibile dagli operatori
--     sulle richieste aperte: serve un'assegnazione
--  2. la bacheca riceve una zona (cerchio deterministico) al
--     posto del punto esatto, con comune e dati dichiarati
--  3. il conteggio cluster è calcolato lato server sulla
--     geometria reale, così non diventa un canale di fuga
-- ============================================================

-- ------------------------------------------------------------
-- 1. Accesso alla particella: proprietario, admin o operatore
--    assegnato (e non su un lavoro annullato prima dell'avvio)
-- ------------------------------------------------------------
drop policy if exists "parcels: operatori su prenotazioni" on parcels;

drop policy if exists "parcels: operatore assegnato" on parcels;
create policy "parcels: operatore assegnato"
  on parcels for select using (
    owner_id = auth.uid()
    or is_admin()
    or exists (
      select 1
        from bookings b
       where b.parcel_id = parcels.id
         and b.operator_id = auth.uid()
         and (
           b.status in ('assigned', 'in_progress', 'completed', 'disputed')
           or exists (
             select 1 from work_proofs w
              where w.booking_id = b.id and w.started_at is not null
           )
         )
    )
  );

-- ------------------------------------------------------------
-- 2. Raggio della zona mostrata in bacheca (configurabile admin)
-- ------------------------------------------------------------
insert into app_settings (key, value)
values ('board_zone_radius_m', 1500)
on conflict (key) do nothing;

-- ------------------------------------------------------------
-- 3. Bacheca: solo zona, mai la geometria
--    - centro offuscato in modo deterministico (hash id, niente
--      random: altrimenti la zona "salta" e si triangola)
--    - scostamento max 0,7 × raggio, quindi il punto vero resta
--      dentro il cerchio mostrato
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
  order by d.km nulls last, b.created_at desc;
end $$;

grant execute on function open_board() to authenticated;

notify pgrst, 'reload schema';