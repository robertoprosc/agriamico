-- ============================================================
-- Solco · dati demo completi sui 5 account @solco.test
--
-- Cosa crea (tutto riconducibile ai 5 utenti demo):
--   • 6 particelle con poligoni reali tra Bitetto, Bitonto,
--     Palo del Colle, Terlizzi e Rutigliano (foto incluse)
--   • 6 mezzi dei due contoterzisti
--   • 9 preventivi calcolati con la STESSA formula di calc_quote()
--   • 9 prenotazioni in tutti gli stati: draft, open (2, in
--     cluster), assigned, in_progress, completed (2),
--     disputed, cancelled
--   • timeline eventi, prove di lavoro, integrazioni tariffarie
--     (una pending, una rifiutata, una accettata) e 3 fatture
--
-- Prerequisiti:
--   1. migrazioni 001 → 005 eseguite
--   2. seed_demo_users.sql eseguito (i 5 account devono esistere)
--   3. catalogo 004 presente (servizi e coefficienti)
--
-- Eseguire nel SQL Editor di Supabase. È rieseguibile: prima
-- cancella i record demo con gli id fissi qui sotto e i
-- preventivi/prenotazioni che puntano alle particelle demo, poi
-- li ricrea. Non tocca nient'altro: utenti, particelle e mezzi
-- creati a mano restano.
-- ============================================================

do $seed$
declare
  v_c1    constant uuid := '11111111-1111-4111-8111-111111111111'; -- Marco Leone
  v_c2    constant uuid := '22222222-2222-4222-8222-222222222222'; -- Anna De Nicolò
  v_o1    constant uuid := '33333333-3333-4333-8333-333333333333'; -- Agromec Bitonto
  v_o2    constant uuid := '44444444-4444-4444-8444-444444444444'; -- Terlizzi Servizi Agricoli
  v_admin constant uuid := '55555555-5555-4555-8555-555555555555';

  v_parcels constant uuid[] := array[
    'a0000000-0000-4000-8000-000000000001'::uuid,
    'a0000000-0000-4000-8000-000000000002'::uuid,
    'a0000000-0000-4000-8000-000000000003'::uuid,
    'a0000000-0000-4000-8000-000000000004'::uuid,
    'a0000000-0000-4000-8000-000000000005'::uuid,
    'a0000000-0000-4000-8000-000000000006'::uuid
  ];
  v_bookings constant uuid[] := array[
    'c0000000-0000-4000-8000-000000000001'::uuid,
    'c0000000-0000-4000-8000-000000000002'::uuid,
    'c0000000-0000-4000-8000-000000000003'::uuid,
    'c0000000-0000-4000-8000-000000000004'::uuid,
    'c0000000-0000-4000-8000-000000000005'::uuid,
    'c0000000-0000-4000-8000-000000000006'::uuid,
    'c0000000-0000-4000-8000-000000000007'::uuid,
    'c0000000-0000-4000-8000-000000000008'::uuid,
    'c0000000-0000-4000-8000-000000000009'::uuid
  ];

  v_fee_c       numeric;
  v_fee_o       numeric;
  v_free_km     numeric;
  v_eur_km      numeric;
  v_valid_days  int;
begin
  -- Il catalogo deve esserci, altrimenti i preventivi non hanno basi.
  if not exists (select 1 from services where code = 'TRINCIATURA') then
    raise exception 'Catalogo servizi mancante: esegui prima 004_seed.sql';
  end if;
  if not exists (select 1 from profiles where id = v_c1) then
    raise exception 'Utenti demo mancanti: esegui prima seed_demo_users.sql';
  end if;

  select coalesce((select value from app_settings where key = 'fee_client_pct'), 3),
         coalesce((select value from app_settings where key = 'fee_operator_pct'), 10),
         coalesce((select value from app_settings where key = 'transfer_free_km'), 5),
         coalesce((select value from app_settings where key = 'transfer_eur_per_km'), 1.2),
         coalesce((select value from app_settings where key = 'quote_validity_days'), 7)::int
    into v_fee_c, v_fee_o, v_free_km, v_eur_km, v_valid_days;

  -- --------------------------------------------------------
  -- 0. Pulizia dei soli record demo (id fissi)
  -- --------------------------------------------------------
  delete from invoices_mock
   where booking_id in (
     select id from bookings
      where client_id = any(array[v_c1, v_c2, v_o1, v_o2, v_admin])
         or operator_id = any(array[v_c1, v_c2, v_o1, v_o2, v_admin])
         or parcel_id = any(v_parcels)
         or id = any(v_bookings)
   );
  delete from surcharge_requests
   where booking_id in (
     select id from bookings
      where client_id = any(array[v_c1, v_c2, v_o1, v_o2, v_admin])
         or operator_id = any(array[v_c1, v_c2, v_o1, v_o2, v_admin])
         or parcel_id = any(v_parcels)
         or id = any(v_bookings)
   );
  delete from work_proofs
   where booking_id in (
     select id from bookings
      where client_id = any(array[v_c1, v_c2, v_o1, v_o2, v_admin])
         or operator_id = any(array[v_c1, v_c2, v_o1, v_o2, v_admin])
         or parcel_id = any(v_parcels)
         or id = any(v_bookings)
   );
  delete from booking_events
   where booking_id in (
     select id from bookings
      where client_id = any(array[v_c1, v_c2, v_o1, v_o2, v_admin])
         or operator_id = any(array[v_c1, v_c2, v_o1, v_o2, v_admin])
         or parcel_id = any(v_parcels)
         or id = any(v_bookings)
   );
  delete from bookings
   where client_id = any(array[v_c1, v_c2, v_o1, v_o2, v_admin])
      or operator_id = any(array[v_c1, v_c2, v_o1, v_o2, v_admin])
      or parcel_id = any(v_parcels)
      or id = any(v_bookings);
  delete from quotes
   where requester_id = any(array[v_c1, v_c2, v_o1, v_o2, v_admin])
      or parcel_id = any(v_parcels)
      or id in (
        'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002',
        'b0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000004',
        'b0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000006',
        'b0000000-0000-4000-8000-000000000007', 'b0000000-0000-4000-8000-000000000008',
        'b0000000-0000-4000-8000-000000000009'
      );
  delete from parcels where owner_id = any(array[v_c1, v_c2, v_o1, v_o2, v_admin])
                       or id = any(v_parcels);
  delete from machines
   where operator_id = any(array[v_c1, v_c2, v_o1, v_o2, v_admin])
     and id::text like 'd0000000-0000-4000-8000-%';

  -- --------------------------------------------------------
  -- 1. Profili: partita IVA degli account che fatturano
  -- --------------------------------------------------------
  update profiles p
     set vat_number = v.vat
    from (values
      (v_c1, '07214580721'),
      (v_c2, '08123456789'),
      (v_o1, '09012345678'),
      (v_o2, '09123456780')
    ) as v(id, vat)
   where p.id = v.id;

  -- --------------------------------------------------------
  -- 2. Particelle (poligoni WGS84, area calcolata da PostGIS)
  -- --------------------------------------------------------
  insert into parcels
    (id, owner_id, name, comune, provincia, foglio, particella, geom, area_ha,
     crop, slope, stoniness, gate_width_m, notes, photo_paths, created_at)
  select d.id, d.owner_id, d.name, d.comune, 'BA', d.foglio, d.particella,
         g.geog,
         round((st_area(g.geog) / 10000)::numeric, 2),
         d.crop::crop_type, d.slope::slope_class, d.stoniness::stone_class,
         d.gate_width_m, d.notes, d.photos, d.created_at
    from (values
      ('a0000000-0000-4000-8000-000000000001'::uuid, v_c1,
       'Uliveto Bitetto Nord', 'Bitetto', '14', '302',
       'POLYGON((16.736200 41.041600, 16.739800 41.041600, 16.739620 41.039400, 16.736560 41.039400, 16.736200 41.041600))',
       'olivo_tradizionale', 'lieve', 'moderata', 3.1,
       $n$Muretto a secco sul lato est, varco carrabile 3,10 m.$n$,
       array[$p$data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='120'%3E%3Crect width='160' height='120' fill='%23e7e0cb'/%3E%3Cg fill='%236f7f4a'%3E%3Ccircle cx='22' cy='24' r='8'/%3E%3Ccircle cx='62' cy='24' r='8'/%3E%3Ccircle cx='102' cy='24' r='8'/%3E%3Ccircle cx='142' cy='24' r='8'/%3E%3Ccircle cx='22' cy='62' r='8'/%3E%3Ccircle cx='62' cy='62' r='8'/%3E%3Ccircle cx='102' cy='62' r='8'/%3E%3Ccircle cx='142' cy='62' r='8'/%3E%3Ccircle cx='22' cy='100' r='8'/%3E%3Ccircle cx='62' cy='100' r='8'/%3E%3Ccircle cx='102' cy='100' r='8'/%3E%3Ccircle cx='142' cy='100' r='8'/%3E%3C/g%3E%3C/svg%3E$p$]::text[],
       now() - interval '60 days'),

      ('a0000000-0000-4000-8000-000000000002'::uuid, v_c1,
       'Uliveto Intensivo Bitonto', 'Bitonto', '22', '118',
       'POLYGON((16.689900 41.108700, 16.692100 41.108700, 16.691990 41.107300, 16.690120 41.107300, 16.689900 41.108700))',
       'olivo_intensivo', 'pianeggiante', 'assente', 4.2,
       $n$Sesto 6x3, impianto a goccia.$n$,
       '{}'::text[],
       now() - interval '52 days'),

      ('a0000000-0000-4000-8000-000000000003'::uuid, v_c1,
       'Fondo Murgia Palo del Colle', 'Palo del Colle', '7', '45',
       'POLYGON((16.697800 41.056500, 16.702200 41.056500, 16.701980 41.053500, 16.698240 41.053500, 16.697800 41.056500))',
       'seminativo', 'media', 'alta', 2.4,
       $n$Affioramenti calcarei nell'angolo sud.$n$,
       '{}'::text[],
       now() - interval '40 days'),

      ('a0000000-0000-4000-8000-000000000004'::uuid, v_c2,
       'Masseria De Nicolò — Terlizzi', 'Terlizzi', '3', '77',
       'POLYGON((16.546700 41.130800, 16.549300 41.130800, 16.549170 41.129200, 16.546960 41.129200, 16.546700 41.130800))',
       'vite_spalliera', 'lieve', 'moderata', 3.6,
       $n$Vigneto a spalliera, impianto nuovo 2022.$n$,
       array[$p$data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='120'%3E%3Crect width='160' height='120' fill='%23ddcf9f'/%3E%3Cg stroke='%234c6b32' stroke-width='4'%3E%3Cpath d='M16 10v100M44 10v100M72 10v100M100 10v100M128 10v100'/%3E%3C/g%3E%3C/svg%3E$p$]::text[],
       now() - interval '45 days'),

      ('a0000000-0000-4000-8000-000000000005'::uuid, v_c2,
       'Oliveto Terlizzi Sud', 'Terlizzi', '3', '81',
       'POLYGON((16.556400 41.143000, 16.559600 41.143000, 16.559440 41.141000, 16.556720 41.141000, 16.556400 41.143000))',
       'olivo_tradizionale', 'media', 'alta', 2.5,
       $n$Particella confinante con il vigneto.$n$,
       array[$p$data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='120'%3E%3Crect width='160' height='120' fill='%23e7e0cb'/%3E%3Cg fill='%236f7f4a'%3E%3Ccircle cx='22' cy='24' r='8'/%3E%3Ccircle cx='62' cy='24' r='8'/%3E%3Ccircle cx='102' cy='24' r='8'/%3E%3Ccircle cx='142' cy='24' r='8'/%3E%3Ccircle cx='22' cy='62' r='8'/%3E%3Ccircle cx='62' cy='62' r='8'/%3E%3Ccircle cx='102' cy='62' r='8'/%3E%3Ccircle cx='142' cy='62' r='8'/%3E%3Ccircle cx='22' cy='100' r='8'/%3E%3Ccircle cx='62' cy='100' r='8'/%3E%3Ccircle cx='102' cy='100' r='8'/%3E%3Ccircle cx='142' cy='100' r='8'/%3E%3C/g%3E%3C/svg%3E$p$]::text[],
       now() - interval '38 days'),

      ('a0000000-0000-4000-8000-000000000006'::uuid, v_c2,
       'Seminativo Rutigliano', 'Rutigliano', '9', '210',
       'POLYGON((17.008000 41.011200, 17.012000 41.011200, 17.011800 41.008800, 17.008400 41.008800, 17.008000 41.011200))',
       'seminativo', 'pianeggiante', 'assente', 4.5,
       $n$Campo aperto, accesso da strada provinciale.$n$,
       array[$p$data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='120'%3E%3Crect width='160' height='120' fill='%23e3c766'/%3E%3Cg stroke='%23b8933a' stroke-width='2'%3E%3Cpath d='M8 110l12-60M28 110l12-60M48 110l12-60M68 110l12-60M88 110l12-60M108 110l12-60M128 110l12-60M148 110l12-60'/%3E%3C/g%3E%3C/svg%3E$p$]::text[],
       now() - interval '30 days')
    ) as d(id, owner_id, name, comune, foglio, particella, wkt, crop, slope, stoniness,
           gate_width_m, notes, photos, created_at)
    cross join lateral (
      select st_setsrid(st_geomfromtext(d.wkt), 4326)::geography as geog
    ) as g;

  -- --------------------------------------------------------
  -- 3. Mezzi dei contoterzisti
  -- --------------------------------------------------------
  insert into machines (id, operator_id, service_id, name, width_m, tracked, available)
  select d.id, d.operator_id, s.id, d.name, d.width_m, d.tracked, d.available
    from (values
      ('d0000000-0000-4000-8000-000000000001'::uuid, v_o1, 'TRINCIATURA',
       $n$Trincia Berti TFB 260$n$, 2.6, false, true),
      ('d0000000-0000-4000-8000-000000000002'::uuid, v_o1, 'DRONE_TRATT',
       $n$DJI Agras T40$n$, null, false, true),
      ('d0000000-0000-4000-8000-000000000003'::uuid, v_o1, 'POTA_MECC',
       $n$Potatrice meccanica Pellenc$n$, 2.2, true, false),
      ('d0000000-0000-4000-8000-000000000004'::uuid, v_o2, 'RACCOLTA_OLI',
       $n$Scuotitore Monchiero$n$, 2.4, true, true),
      ('d0000000-0000-4000-8000-000000000005'::uuid, v_o2, 'TRINCIATURA',
       $n$Trincia Sicma 250$n$, 2.5, false, true)
    ) as d(id, operator_id, service_code, name, width_m, tracked, available)
    join services s on s.code = d.service_code;

  -- --------------------------------------------------------
  -- 4. Preventivi — stessa formula di calc_quote()
  -- --------------------------------------------------------
  insert into quotes
    (id, requester_id, parcel_id, service_id, area_ha, breakdown,
     total, client_fee, operator_fee, valid_until, created_at)
  select
    d.id, d.requester_id, d.parcel_id, s.id, p.area_ha,
    jsonb_build_object(
      'baseRateHa',  s.base_rate_ha,
      'areaHa',      p.area_ha,
      'kSlope',      c.k_slope,
      'kStone',      c.k_stone,
      'kCrop',       c.k_crop,
      'kGate',       c.k_gate,
      'subtotal',    round(m.raw_sub, 2),
      'distanceKm',  round(c.dist_km, 1),
      'transferCost', round(m.transfer, 2),
      'minCharge',   s.min_charge
    ),
    m.total,
    round(m.total * v_fee_c / 100, 2),
    round(m.total * v_fee_o / 100, 2),
    d.created_at + make_interval(days => v_valid_days),
    d.created_at
  from (values
    ('b0000000-0000-4000-8000-000000000001'::uuid, v_c1,
     'a0000000-0000-4000-8000-000000000001'::uuid, 'TRINCIATURA', now() - interval '14 days 3 hours'),
    ('b0000000-0000-4000-8000-000000000002'::uuid, v_c2,
     'a0000000-0000-4000-8000-000000000004'::uuid, 'TRINCIATURA', now() - interval '2 days 5 hours'),
    ('b0000000-0000-4000-8000-000000000003'::uuid, v_c2,
     'a0000000-0000-4000-8000-000000000005'::uuid, 'TRINCIATURA', now() - interval '2 days 4 hours'),
    ('b0000000-0000-4000-8000-000000000004'::uuid, v_c1,
     'a0000000-0000-4000-8000-000000000002'::uuid, 'POTA_MECC', now() - interval '1 day 5 hours'),
    ('b0000000-0000-4000-8000-000000000005'::uuid, v_c1,
     'a0000000-0000-4000-8000-000000000003'::uuid, 'TRINCIATURA', now() - interval '6 hours'),
    ('b0000000-0000-4000-8000-000000000006'::uuid, v_c1,
     'a0000000-0000-4000-8000-000000000001'::uuid, 'RACCOLTA_OLI', now() - interval '22 days 3 hours'),
    ('b0000000-0000-4000-8000-000000000007'::uuid, v_c2,
     'a0000000-0000-4000-8000-000000000006'::uuid, 'RACCOLTA_OLI', now() - interval '3 hours'),
    ('b0000000-0000-4000-8000-000000000008'::uuid, v_c2,
     'a0000000-0000-4000-8000-000000000004'::uuid, 'TRINCIATURA', now() - interval '30 days 3 hours'),
    ('b0000000-0000-4000-8000-000000000009'::uuid, v_c1,
     'a0000000-0000-4000-8000-000000000003'::uuid, 'ARATURA', now() - interval '9 days 4 hours')
  ) as d(id, requester_id, parcel_id, service_code, created_at)
  join services s on s.code = d.service_code
  join parcels p on p.id = d.parcel_id
  cross join lateral (
    select
      coalesce((select pc.k from pricing_coefficients pc
                 where pc.factor = 'slope' and pc.value = p.slope::text), 1) as k_slope,
      coalesce((select pc.k from pricing_coefficients pc
                 where pc.factor = 'stone' and pc.value = p.stoniness::text), 1) as k_stone,
      coalesce((select pc.k from pricing_coefficients pc
                 where pc.factor = 'crop' and pc.value = p.crop::text), 1) as k_crop,
      coalesce((select pc.k from pricing_coefficients pc
                 where pc.factor = 'gate'
                   and pc.value = case when p.gate_width_m is not null and p.gate_width_m < 2.6
                                       then 'stretto' else 'ok' end), 1) as k_gate,
      coalesce((
        select min(st_distance(pr.base_location, st_centroid(p.geom::geometry)::geography)) / 1000
          from profiles pr
         where pr.role = 'contoterzista' and pr.base_location is not null
      ), 0)::numeric as dist_km
  ) as c
  cross join lateral (
    select
      s.base_rate_ha * p.area_ha * c.k_slope * c.k_stone * c.k_crop * c.k_gate as raw_sub,
      greatest(0, c.dist_km - v_free_km) * v_eur_km as transfer
  ) as m0
  cross join lateral (
    select
      m0.raw_sub,
      m0.transfer,
      round(greatest(m0.raw_sub + m0.transfer, s.min_charge), 2) as total
  ) as m;

  -- --------------------------------------------------------
  -- 5. Prenotazioni
  --    extra = importo integrazione già accettata (b8 +60)
  -- --------------------------------------------------------
  insert into bookings
    (id, quote_id, parcel_id, service_id, client_id, operator_id,
     window_start, window_end, status, payment, total, client_fee, operator_fee,
     cluster_hint, approved_at, created_at, updated_at)
  select
    d.id, q.id, q.parcel_id, q.service_id, d.client_id, d.operator_id,
    d.window_start, d.window_end, d.status, d.payment,
    round(q.total + d.extra, 2),
    round((q.total + d.extra) * v_fee_c / 100, 2),
    round((q.total + d.extra) * v_fee_o / 100, 2),
    d.cluster_hint, d.approved_at, d.created_at, d.created_at
  from (values
    ('c0000000-0000-4000-8000-000000000001'::uuid, 'b0000000-0000-4000-8000-000000000001'::uuid,
     v_c1, v_o1, current_date - 12, current_date - 11,
     'completed'::booking_status, 'released'::payment_status, 0::numeric,
     null::text, (now() - interval '10 days 1 hour'), (now() - interval '14 days 3 hours')),

    ('c0000000-0000-4000-8000-000000000002'::uuid, 'b0000000-0000-4000-8000-000000000002'::uuid,
     v_c2, null, current_date + 3, current_date + 4,
     'open'::booking_status, 'escrow_held'::payment_status, 0,
     $n$Due richieste vicine: possibile passaggio unico.$n$, null,
     (now() - interval '2 days 5 hours')),

    ('c0000000-0000-4000-8000-000000000003'::uuid, 'b0000000-0000-4000-8000-000000000003'::uuid,
     v_c2, null, current_date + 3, current_date + 5,
     'open'::booking_status, 'escrow_held'::payment_status, 0,
     $n$Due richieste vicine: possibile passaggio unico.$n$, null,
     (now() - interval '2 days 4 hours')),

    ('c0000000-0000-4000-8000-000000000004'::uuid, 'b0000000-0000-4000-8000-000000000004'::uuid,
     v_c1, v_o1, current_date + 1, current_date + 2,
     'assigned'::booking_status, 'escrow_held'::payment_status, 0,
     null, null, (now() - interval '1 day 5 hours')),

    ('c0000000-0000-4000-8000-000000000005'::uuid, 'b0000000-0000-4000-8000-000000000005'::uuid,
     v_c1, v_o1, current_date, current_date + 1,
     'in_progress'::booking_status, 'escrow_held'::payment_status, 0,
     null, null, (now() - interval '6 hours')),

    ('c0000000-0000-4000-8000-000000000006'::uuid, 'b0000000-0000-4000-8000-000000000006'::uuid,
     v_c1, v_o1, current_date - 22, current_date - 21,
     'disputed'::booking_status, 'escrow_held'::payment_status, 0,
     null, null, (now() - interval '22 days 3 hours')),

    ('c0000000-0000-4000-8000-000000000007'::uuid, 'b0000000-0000-4000-8000-000000000007'::uuid,
     v_c2, null, current_date + 10, current_date + 12,
     'draft'::booking_status, 'unpaid'::payment_status, 0,
     null, null, (now() - interval '3 hours')),

    ('c0000000-0000-4000-8000-000000000008'::uuid, 'b0000000-0000-4000-8000-000000000008'::uuid,
     v_c2, v_o2, current_date - 30, current_date - 29,
     'completed'::booking_status, 'escrow_held'::payment_status, 60,
     null, null, (now() - interval '30 days 3 hours')),

    ('c0000000-0000-4000-8000-000000000009'::uuid, 'b0000000-0000-4000-8000-000000000009'::uuid,
     v_c1, null, current_date + 6, current_date + 7,
     'cancelled'::booking_status, 'refunded'::payment_status, 0,
     null, null, (now() - interval '9 days 4 hours'))
  ) as d(id, quote_id, client_id, operator_id, window_start, window_end,
         status, payment, extra, cluster_hint, approved_at, created_at)
  join quotes q on q.id = d.quote_id;

  -- --------------------------------------------------------
  -- 6. Timeline
  -- --------------------------------------------------------
  insert into booking_events (booking_id, actor_id, type, payload, created_at)
  select d.booking_id, d.actor_id, d.type, d.payload, d.created_at
  from (values
    -- b1 completata e approvata
    ('c0000000-0000-4000-8000-000000000001'::uuid, v_c1, 'created',   '{}'::jsonb, now() - interval '14 days 3 hours'),
    ('c0000000-0000-4000-8000-000000000001'::uuid, v_c1, 'pay',       '{"simulated": true}'::jsonb, now() - interval '14 days 3 hours'),
    ('c0000000-0000-4000-8000-000000000001'::uuid, v_o1, 'accept',    '{}'::jsonb, now() - interval '13 days 1 hour'),
    ('c0000000-0000-4000-8000-000000000001'::uuid, v_o1, 'start',     '{}'::jsonb, now() - interval '12 days 2 hours'),
    ('c0000000-0000-4000-8000-000000000001'::uuid, v_o1, 'complete',  '{"area_done_ha": 2.9}'::jsonb, now() - interval '11 days 2 hours'),
    ('c0000000-0000-4000-8000-000000000001'::uuid, v_c1, 'approved',  '{}'::jsonb, now() - interval '10 days 1 hour'),

    -- b2 e b3 aperte, in cluster
    ('c0000000-0000-4000-8000-000000000002'::uuid, v_c2, 'created', '{}'::jsonb, now() - interval '2 days 5 hours'),
    ('c0000000-0000-4000-8000-000000000002'::uuid, v_c2, 'pay',     '{"simulated": true}'::jsonb, now() - interval '2 days 5 hours'),
    ('c0000000-0000-4000-8000-000000000003'::uuid, v_c2, 'created', '{}'::jsonb, now() - interval '2 days 4 hours'),
    ('c0000000-0000-4000-8000-000000000003'::uuid, v_c2, 'pay',     '{"simulated": true}'::jsonb, now() - interval '2 days 4 hours'),

    -- b4 assegnata con integrazione pending
    ('c0000000-0000-4000-8000-000000000004'::uuid, v_c1, 'created', '{}'::jsonb, now() - interval '1 day 5 hours'),
    ('c0000000-0000-4000-8000-000000000004'::uuid, v_c1, 'pay',     '{"simulated": true}'::jsonb, now() - interval '1 day 5 hours'),
    ('c0000000-0000-4000-8000-000000000004'::uuid, v_o1, 'accept',  '{}'::jsonb, now() - interval '1 day 2 hours'),
    ('c0000000-0000-4000-8000-000000000004'::uuid, v_o1, 'surcharge_requested',
     '{"amount": 45, "reason": "Accesso ostruito da rami e varco piu stretto del dichiarato."}'::jsonb,
     now() - interval '2 hours'),

    -- b5 in corso
    ('c0000000-0000-4000-8000-000000000005'::uuid, v_c1, 'created', '{}'::jsonb, now() - interval '6 hours'),
    ('c0000000-0000-4000-8000-000000000005'::uuid, v_c1, 'pay',     '{"simulated": true}'::jsonb, now() - interval '6 hours'),
    ('c0000000-0000-4000-8000-000000000005'::uuid, v_o1, 'accept',  '{}'::jsonb, now() - interval '5 hours'),
    ('c0000000-0000-4000-8000-000000000005'::uuid, v_o1, 'arrived', '{}'::jsonb, now() - interval '4 hours'),
    ('c0000000-0000-4000-8000-000000000005'::uuid, v_o1, 'start',   '{}'::jsonb, now() - interval '4 hours'),

    -- b6 contestata (integrazione richiesta e rifiutata)
    ('c0000000-0000-4000-8000-000000000006'::uuid, v_c1, 'created', '{}'::jsonb, now() - interval '22 days 3 hours'),
    ('c0000000-0000-4000-8000-000000000006'::uuid, v_c1, 'pay',     '{"simulated": true}'::jsonb, now() - interval '22 days 3 hours'),
    ('c0000000-0000-4000-8000-000000000006'::uuid, v_o1, 'accept',  '{}'::jsonb, now() - interval '22 days 1 hour'),
    ('c0000000-0000-4000-8000-000000000006'::uuid, v_o1, 'start',   '{}'::jsonb, now() - interval '22 days'),
    ('c0000000-0000-4000-8000-000000000006'::uuid, v_o1, 'surcharge_requested',
     '{"amount": 30, "reason": "Tempo di lavoro superiore al preventivato per roccia affiorante."}'::jsonb,
     now() - interval '21 days 2 hours'),
    ('c0000000-0000-4000-8000-000000000006'::uuid, v_o1, 'complete', '{"area_done_ha": 3.1}'::jsonb, now() - interval '21 days 1 hour'),
    ('c0000000-0000-4000-8000-000000000006'::uuid, v_c1, 'surcharge_rejected', '{"amount": 30}'::jsonb, now() - interval '19 days 3 hours'),
    ('c0000000-0000-4000-8000-000000000006'::uuid, v_c1, 'dispute',
     '{"reason": "Affioramenti rocciosi non segnalati sul lato est"}'::jsonb,
     now() - interval '19 days 1 hour'),

    -- b7 bozza
    ('c0000000-0000-4000-8000-000000000007'::uuid, v_c2, 'created', '{}'::jsonb, now() - interval '3 hours'),

    -- b8 completata, in attesa di approvazione (integrazione accettata)
    ('c0000000-0000-4000-8000-000000000008'::uuid, v_c2, 'created', '{}'::jsonb, now() - interval '30 days 3 hours'),
    ('c0000000-0000-4000-8000-000000000008'::uuid, v_c2, 'pay',     '{"simulated": true}'::jsonb, now() - interval '30 days 3 hours'),
    ('c0000000-0000-4000-8000-000000000008'::uuid, v_o2, 'accept',  '{}'::jsonb, now() - interval '30 days 1 hour'),
    ('c0000000-0000-4000-8000-000000000008'::uuid, v_o2, 'start',   '{}'::jsonb, now() - interval '30 days'),
    ('c0000000-0000-4000-8000-000000000008'::uuid, v_o2, 'surcharge_requested',
     '{"amount": 60, "reason": "Superficie reale superiore di 0,18 ha e seconda passata sul filare."}'::jsonb,
     now() - interval '29 days 3 hours'),
    ('c0000000-0000-4000-8000-000000000008'::uuid, v_c2, 'surcharge_accepted', '{"amount": 60}'::jsonb, now() - interval '29 days 2 hours'),
    ('c0000000-0000-4000-8000-000000000008'::uuid, v_o2, 'complete', '{"area_done_ha": 1.65}'::jsonb, now() - interval '29 days 1 hour'),

    -- b9 annullata e rimborsata
    ('c0000000-0000-4000-8000-000000000009'::uuid, v_c1, 'created', '{}'::jsonb, now() - interval '9 days 4 hours'),
    ('c0000000-0000-4000-8000-000000000009'::uuid, v_c1, 'pay',     '{"simulated": true}'::jsonb, now() - interval '9 days 4 hours'),
    ('c0000000-0000-4000-8000-000000000009'::uuid, v_c1, 'cancel',  '{}'::jsonb, now() - interval '8 days 6 hours')
  ) as d(booking_id, actor_id, type, payload, created_at);

  -- --------------------------------------------------------
  -- 7. Prove di lavoro (foto incluse, data URI così si vedono)
  -- --------------------------------------------------------
  insert into work_proofs
    (id, booking_id, area_done_ha, started_at, ended_at, photo_paths, notes)
  values
    ('e0000000-0000-4000-8000-000000000001'::uuid,
     'c0000000-0000-4000-8000-000000000001'::uuid, 2.9,
     now() - interval '12 days 2 hours', now() - interval '11 days 2 hours',
     array[
       $p$data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='120'%3E%3Crect width='160' height='120' fill='%238a6a42'/%3E%3Cg stroke='%236c8a3f' stroke-width='6'%3E%3Cpath d='M0 30h160M0 60h160M0 90h160'/%3E%3C/g%3E%3C/svg%3E$p$,
       $p$data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='120'%3E%3Crect width='160' height='120' fill='%23dfe4d2'/%3E%3Crect x='25' y='55' width='70' height='30' rx='6' fill='%23a5401f'/%3E%3Ccircle cx='45' cy='92' r='14' fill='%23333333'/%3E%3Ccircle cx='105' cy='95' r='11' fill='%23333333'/%3E%3Crect x='95' y='48' width='30' height='22' rx='4' fill='%23a5401f'/%3E%3C/svg%3E$p$
     ]::text[],
     $n$Trinciatura completata, residui raccolti in andana.$n$),

    ('e0000000-0000-4000-8000-000000000002'::uuid,
     'c0000000-0000-4000-8000-000000000005'::uuid, null,
     now() - interval '4 hours', null,
     '{}'::text[],
     ''),

    ('e0000000-0000-4000-8000-000000000003'::uuid,
     'c0000000-0000-4000-8000-000000000006'::uuid, 3.1,
     now() - interval '22 days', now() - interval '21 days 1 hour',
     array[
       $p$data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='120'%3E%3Crect width='160' height='120' fill='%23a89275'/%3E%3Cg fill='%23707070'%3E%3Cpath d='M20 90l18-22 16 22zM70 95l22-30 20 30zM120 92l14-18 14 18z'/%3E%3C/g%3E%3C/svg%3E$p$
     ]::text[],
     $n$Presenza di roccia affiorante, due passate parziali.$n$),

    ('e0000000-0000-4000-8000-000000000004'::uuid,
     'c0000000-0000-4000-8000-000000000008'::uuid, 1.65,
     now() - interval '30 days', now() - interval '29 days 1 hour',
     array[
       $p$data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='120'%3E%3Crect width='160' height='120' fill='%23dfe4d2'/%3E%3Crect x='25' y='55' width='70' height='30' rx='6' fill='%23a5401f'/%3E%3Ccircle cx='45' cy='92' r='14' fill='%23333333'/%3E%3Ccircle cx='105' cy='95' r='11' fill='%23333333'/%3E%3Crect x='95' y='48' width='30' height='22' rx='4' fill='%23a5401f'/%3E%3C/svg%3E$p$
     ]::text[],
     $n$Trinciatura eseguita su due passate, filare esterno piu fitto.$n$);

  -- --------------------------------------------------------
  -- 8. Integrazioni tariffarie (pending / rejected / accepted)
  --    b8: importo già incluso nei totali della prenotazione
  -- --------------------------------------------------------
  insert into surcharge_requests
    (id, booking_id, amount, reason, photo_paths, status, created_at)
  values
    ('f0000000-0000-4000-8000-000000000001'::uuid,
     'c0000000-0000-4000-8000-000000000004'::uuid, 45,
     $n$Accesso ostruito da rami e varco più stretto del dichiarato: necessario mezzo più piccolo.$n$,
     array[$p$data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='120'%3E%3Crect width='160' height='120' fill='%237a6a4f'/%3E%3Cg stroke='%233f5230' stroke-width='5'%3E%3Cpath d='M20 20v80M60 10v90M100 25v75M140 15v85'/%3E%3C/g%3E%3C/svg%3E$p$]::text[],
     'pending', now() - interval '2 hours'),

    ('f0000000-0000-4000-8000-000000000002'::uuid,
     'c0000000-0000-4000-8000-000000000006'::uuid, 30,
     $n$Tempo di lavoro superiore al preventivato per roccia affiorante.$n$,
     '{}'::text[],
     'rejected', now() - interval '21 days 2 hours'),

    ('f0000000-0000-4000-8000-000000000003'::uuid,
     'c0000000-0000-4000-8000-000000000008'::uuid, 60,
     $n$Superficie reale superiore di 0,18 ha e seconda passata sul filare esterno.$n$,
     '{}'::text[],
     'accepted', now() - interval '29 days 3 hours');

  -- --------------------------------------------------------
  -- 9. Fatture delle prenotazioni completate
  --    (il numero lo assegna il trigger invoices_number)
  -- --------------------------------------------------------
  insert into invoices_mock
    (booking_id, number, issued_by, issued_to, net_amount, platform_fee, issued_at)
  select b.id, '0', b.operator_id, b.client_id,
         round(b.total - b.operator_fee, 2),
         round(b.operator_fee + b.client_fee, 2),
         v.issued_at
    from (values
      ('c0000000-0000-4000-8000-000000000001'::uuid, now() - interval '11 days 2 hours'),
      ('c0000000-0000-4000-8000-000000000006'::uuid, now() - interval '21 days 1 hour'),
      ('c0000000-0000-4000-8000-000000000008'::uuid, now() - interval '29 days 1 hour')
    ) as v(id, issued_at)
    join bookings b on b.id = v.id
   order by v.issued_at;   -- numerazione crescente con la data di emissione
end $seed$;

-- ============================================================
-- Controlli (devono tornare tutti coerenti)
-- ============================================================

-- 1. Perimetro dei dati demo
select p.full_name,
       p.company_name,
       p.role,
       (select count(*) from parcels x where x.owner_id = p.id)               as particelle,
       (select count(*) from quotes x where x.requester_id = p.id)            as preventivi,
       (select count(*) from bookings x where x.client_id = p.id)             as richieste,
       (select count(*) from bookings x where x.operator_id = p.id)            as interventi,
       (select count(*) from machines x where x.operator_id = p.id)            as mezzi
  from profiles p
 where p.email like '%@solco.test'
 order by p.role, p.full_name;

-- 2. Prenotazioni: stato, incassi e attori
select b.id,
       b.status,
       b.payment,
       s.name                                   as servizio,
       p.name                                   as particella,
       c.company_name                           as committente,
       o.company_name                           as operatore,
       b.total                                  as importo,
       round(b.total + b.client_fee, 2)         as da_bloccare,
       b.window_start,
       b.window_end
  from bookings b
  join services s  on s.id = b.service_id
  join parcels p   on p.id = b.parcel_id
  join profiles c  on c.id = b.client_id
  left join profiles o on o.id = b.operator_id
 where b.id = any(array[
   'c0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002',
   'c0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000004',
   'c0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000006',
   'c0000000-0000-4000-8000-000000000007', 'c0000000-0000-4000-8000-000000000008',
   'c0000000-0000-4000-8000-000000000009'
 ]::uuid[])
 order by b.created_at desc;

-- 3. Delta prenotazione vs preventivo: atteso 0 su tutte, 60 su b8
--    (integrazione accettata di 60 € già inclusa nei totali)
select b.id,
       b.total                                                      as importo_prenotazione,
       q.total                                                      as importo_preventivo,
       round(b.total - q.total, 2)                                  as delta
  from bookings b
  join quotes q on q.id = b.quote_id
 where b.id = any(array[
   'c0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002',
   'c0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000004',
   'c0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000006',
   'c0000000-0000-4000-8000-000000000007', 'c0000000-0000-4000-8000-000000000008',
   'c0000000-0000-4000-8000-000000000009'
 ]::uuid[])
 order by delta desc;

-- 4. Fatture emesse
select i.number,
       i.issued_at,
       ib.company_name             as emessa_da,
       it.company_name             as intestata_a,
       round(i.net_amount, 2)      as netto_operatore,
       round(i.platform_fee, 2)    as commissioni_solco
  from invoices_mock i
  join profiles ib on ib.id = i.issued_by
  join profiles it on it.id = i.issued_to
 where i.booking_id = any(array[
   'c0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002',
   'c0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000004',
   'c0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000006',
   'c0000000-0000-4000-8000-000000000007', 'c0000000-0000-4000-8000-000000000008',
   'c0000000-0000-4000-8000-000000000009'
 ]::uuid[])
 order by i.issued_at desc;

-- 5. Ogni prenotazione completata deve avere prova e fattura
select b.id,
       b.status,
       exists (select 1 from work_proofs w     where w.booking_id = b.id) as prova,
       exists (select 1 from invoices_mock i   where i.booking_id = b.id) as fattura,
       exists (select 1 from booking_events e  where e.booking_id = b.id) as eventi
  from bookings b
 where b.id = any(array[
   'c0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002',
   'c0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000004',
   'c0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000006',
   'c0000000-0000-4000-8000-000000000007', 'c0000000-0000-4000-8000-000000000008',
   'c0000000-0000-4000-8000-000000000009'
 ]::uuid[])
 order by b.created_at desc;