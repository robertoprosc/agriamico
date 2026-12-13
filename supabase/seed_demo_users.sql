-- ============================================================
-- Solco · account demo su Supabase
--
-- Cosa fa: crea (o ripara) 5 utenti con password nota e il
-- relativo profilo (ruolo, azienda, base operativa).
--
-- Password per tutti: solco2026
--
-- Perché il login rispondeva 500:
--   GoTrue legge i token di conferma/recupero come stringhe non
--   nullabili. Se auth.users.confirmation_token, recovery_token,
--   email_change, email_change_token_new restano NULL, il POST
--   /auth/v1/token?grant_type=password finisce in
--   500 unexpected_failure ("Database error finding user").
--   Qui quei campi vengono scritti a '' e la password è
--   ricalcolata con crypt(), quindi il file ripara anche gli
--   utenti già creati dalla versione precedente del seed.
--
-- Prerequisiti:
--   1. migrazioni 001 → 005 già eseguite
--   2. eseguire questo file nel SQL Editor di Supabase
--
-- Il file è idempotente: se l'email esiste già aggiorna la riga
-- di auth.users (password + token), l'identità e il profilo;
-- altrimenti la crea. Non tocca dati di altri utenti.
-- ============================================================

do $body$
declare
  v_instance  constant uuid := '00000000-0000-0000-0000-000000000000';
  v_password  constant text := 'solco2026';

  v_users constant jsonb := $json$[
    {"id":"11111111-1111-4111-8111-111111111111","email":"committente1@solco.test","name":"Marco Leone","company":"Tenuta Leone","role":"committente","phone":"+39 333 118 4420","lat":null,"lng":null,"radius":30},
    {"id":"22222222-2222-4222-8222-222222222222","email":"committente2@solco.test","name":"Anna De Nicolò","company":"Masseria De Nicolò","role":"committente","phone":"+39 340 552 1187","lat":null,"lng":null,"radius":30},
    {"id":"33333333-3333-4333-8333-333333333333","email":"operatore1@solco.test","name":"Giuseppe Rizzi","company":"Agromec Bitonto Srl","role":"contoterzista","phone":"+39 335 771 9024","lat":41.1085,"lng":16.6906,"radius":35},
    {"id":"44444444-4444-4444-8444-444444444444","email":"operatore2@solco.test","name":"Teresa Lorusso","company":"Terlizzi Servizi Agricoli","role":"contoterzista","phone":"+39 328 404 3311","lat":41.1300,"lng":16.5450,"radius":30},
    {"id":"55555555-5555-4555-8555-555555555555","email":"admin@solco.test","name":"Admin Solco","company":"Solco","role":"admin","phone":null,"lat":null,"lng":null,"radius":30}
  ]$json$::jsonb;

  v_u               jsonb;
  v_id              uuid;
  v_exists          boolean;
  v_confirm_col     text;
  v_token_cols      text;   -- "confirmation_token, recovery_token, …" (prefisso con virgola)
  v_token_vals      text;   -- "'', '', …"                               (prefisso con virgola)
  v_token_set       text;   -- "confirmation_token = '', …"            (prefisso con virgola)
  v_ident_kind      text;
  v_has_provider_id boolean;
begin
  -- Il nome della colonna di conferma cambia tra versioni di GoTrue:
  -- 'email_confirmed_at' (moderne) oppure 'confirmed_at' (vecchie).
  select case when exists (
    select 1 from information_schema.columns
     where table_schema = 'auth' and table_name = 'users'
       and column_name = 'email_confirmed_at'
  ) then 'email_confirmed_at' else 'confirmed_at' end
  into v_confirm_col;

  -- Colonne dei token: cambiano per versione, quindi si leggono
  -- dallo schema invece di darle per scontate.
  select
    coalesce(array_to_string(array_agg(quote_ident(column_name) order by column_name), ', '), ''),
    coalesce(array_to_string(array_agg(quote_literal('') order by column_name), ', '), ''),
    coalesce(array_to_string(array_agg(format('%I = %L', column_name, '') order by column_name), ', '), '')
  into v_token_cols, v_token_vals, v_token_set
  from information_schema.columns
  where table_schema = 'auth' and table_name = 'users'
    and column_name in ('confirmation_token', 'recovery_token', 'email_change',
                        'email_change_token_new', 'email_change_token_current',
                        'phone_change', 'phone_change_token');

  v_token_cols := case when v_token_cols = '' then '' else ', ' || v_token_cols end;
  v_token_vals := case when v_token_vals = '' then '' else ', ' || v_token_vals end;
  v_token_set  := case when v_token_set  = '' then '' else ', ' || v_token_set end;

  -- auth.identities manca nelle installazioni molto vecchie.
  if to_regclass('auth.identities') is null then
    v_ident_kind := null;
  else
    select data_type into v_ident_kind
      from information_schema.columns
     where table_schema = 'auth' and table_name = 'identities'
       and column_name = 'id';
  end if;

  select exists (
    select 1 from information_schema.columns
     where table_schema = 'auth' and table_name = 'identities'
       and column_name = 'provider_id'
  ) into v_has_provider_id;

  for v_u in select * from jsonb_array_elements(v_users) loop
    if exists (select 1 from auth.users where email = v_u ->> 'email') then
      select id into v_id from auth.users where email = v_u ->> 'email';
      v_exists := true;
    else
      v_id := (v_u ->> 'id')::uuid;
      v_exists := false;
    end if;

    if v_exists then
      -- Riparazione: password nuova con crypt(), utente confermato,
      -- token a '' (la causa del 500 sul login), metadati allineati.
      execute format(
        'update auth.users set '
        'encrypted_password = crypt(%L, gen_salt(''bf'')), '
        '%I = now(), '
        'aud = ''authenticated'', role = ''authenticated'', '
        'raw_app_meta_data = %L::jsonb, raw_user_meta_data = %L::jsonb, '
        'updated_at = now()%s where id = %L',
        v_password, v_confirm_col,
        '{"provider":"email","providers":["email"]}',
        jsonb_build_object('full_name', v_u ->> 'name', 'company_name', v_u ->> 'company')::text,
        v_token_set, v_id
      );
    else
      execute format(
        'insert into auth.users '
        '(instance_id, id, aud, role, email, encrypted_password, %I, '
        'raw_app_meta_data, raw_user_meta_data, created_at, updated_at%s) '
        'values (%L, %L, ''authenticated'', ''authenticated'', %L, crypt(%L, gen_salt(''bf'')), now(), '
        '%L::jsonb, %L::jsonb, now(), now()%s)',
        v_confirm_col, v_token_cols,
        v_instance, v_id, v_u ->> 'email', v_password,
        '{"provider":"email","providers":["email"]}',
        jsonb_build_object('full_name', v_u ->> 'name', 'company_name', v_u ->> 'company')::text,
        v_token_vals
      );
    end if;

    -- Identità email: senza questa riga il login password risponde
    -- "Invalid login credentials" anche se l'utente esiste.
    if v_ident_kind is not null then
      if v_has_provider_id then
        execute format(
          'insert into auth.identities '
          '(id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at) '
          'values (%L, %L, %L::jsonb, ''email'', %L, now(), now(), now()) '
          'on conflict do nothing',
          gen_random_uuid(), v_id,
          jsonb_build_object('sub', v_id::text, 'email', v_u ->> 'email')::text,
          v_id::text
        );
      else
        execute format(
          'insert into auth.identities '
          '(id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at) '
          'values (%L, %L, %L::jsonb, ''email'', now(), now(), now()) '
          'on conflict do nothing',
          v_id::text, v_id,
          jsonb_build_object('sub', v_id::text, 'email', v_u ->> 'email')::text
        );
      end if;
    end if;

    -- Profilo applicativo: ruolo, azienda, base operativa.
    insert into profiles
      (id, role, full_name, company_name, email, phone, base_lat, base_lng, service_radius_km)
    values
      (v_id,
       coalesce((v_u ->> 'role')::user_role, 'committente'),
       v_u ->> 'name',
       v_u ->> 'company',
       v_u ->> 'email',
       v_u ->> 'phone',
       (v_u ->> 'lat')::numeric,
       (v_u ->> 'lng')::numeric,
       coalesce((v_u ->> 'radius')::int, 30))
    on conflict (id) do update set
      role              = excluded.role,
      full_name         = excluded.full_name,
      company_name      = excluded.company_name,
      email             = excluded.email,
      phone             = excluded.phone,
      base_lat          = excluded.base_lat,
      base_lng          = excluded.base_lng,
      service_radius_km = excluded.service_radius_km;
  end loop;
end $body$;

-- Riepilogo: un utente con 0 identità email non può fare login.
select p.email,
       p.role,
       p.company_name as azienda,
       case when p.base_lat is not null
            then round(p.base_lat, 4) || ', ' || round(p.base_lng, 4)
            else '—' end as base,
       (select count(*)
          from auth.identities i
         where i.user_id = p.id
           and i.provider = 'email') as identita_email
  from profiles p
 where p.email like '%@solco.test'
 order by p.role, p.email;