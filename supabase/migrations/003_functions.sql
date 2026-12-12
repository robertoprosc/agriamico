-- ============================================================
-- 003 · Logica di business — Solco MVP
-- Tutta la logica sensibile sta in funzioni security definer.
-- ============================================================

-- ---------------- 6.1 Preventivatore parametrico ----------------
create or replace function calc_quote(p_parcel uuid, p_service uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_parcel   parcels;
  v_service  services;
  v_k_slope  numeric; v_k_stone numeric; v_k_crop numeric; v_k_gate numeric;
  v_subtotal numeric; v_dist_km numeric; v_transfer numeric;
  v_total numeric; v_cfee numeric; v_ofee numeric;
  v_free_km numeric; v_eur_km numeric; v_pc_c numeric; v_pc_o numeric; v_valid int;
  v_breakdown jsonb; v_quote_id uuid;
begin
  select * into v_parcel from parcels where id = p_parcel and owner_id = auth.uid();
  if not found then raise exception 'Particella non trovata o non tua'; end if;

  select * into v_service from services where id = p_service and active;
  if not found then raise exception 'Servizio non disponibile'; end if;

  select coalesce(k,1) into v_k_slope from pricing_coefficients
    where factor='slope' and value = v_parcel.slope::text;
  select coalesce(k,1) into v_k_stone from pricing_coefficients
    where factor='stone' and value = v_parcel.stoniness::text;
  select coalesce(k,1) into v_k_crop  from pricing_coefficients
    where factor='crop'  and value = v_parcel.crop::text;
  select coalesce(k,1) into v_k_gate  from pricing_coefficients
    where factor='gate'  and value = case when v_parcel.gate_width_m is not null
                                          and v_parcel.gate_width_m < 2.6 then 'stretto' else 'ok' end;

  v_k_slope := coalesce(v_k_slope,1); v_k_stone := coalesce(v_k_stone,1);
  v_k_crop  := coalesce(v_k_crop,1);  v_k_gate  := coalesce(v_k_gate,1);

  select value into v_free_km from app_settings where key='transfer_free_km';
  select value into v_eur_km  from app_settings where key='transfer_eur_per_km';
  select value into v_pc_c    from app_settings where key='fee_client_pct';
  select value into v_pc_o    from app_settings where key='fee_operator_pct';
  select value into v_valid   from app_settings where key='quote_validity_days';

  -- distanza dal deposito più vicino di un contoterzista
  select min(st_distance(p.base_location, st_centroid(v_parcel.geom::geometry)::geography)) / 1000
    into v_dist_km
  from profiles p
  where p.role = 'contoterzista' and p.base_location is not null;

  v_dist_km  := coalesce(v_dist_km, 0);
  v_transfer := greatest(0, v_dist_km - coalesce(v_free_km,5)) * coalesce(v_eur_km,1.2);

  v_subtotal := v_service.base_rate_ha * v_parcel.area_ha
                * v_k_slope * v_k_stone * v_k_crop * v_k_gate;
  v_total := round(greatest(v_subtotal + v_transfer, v_service.min_charge), 2);
  v_cfee  := round(v_total * coalesce(v_pc_c,3)  / 100, 2);
  v_ofee  := round(v_total * coalesce(v_pc_o,10) / 100, 2);

  v_breakdown := jsonb_build_object(
    'base_rate_ha', v_service.base_rate_ha, 'area_ha', v_parcel.area_ha,
    'k_slope', v_k_slope, 'k_stone', v_k_stone, 'k_crop', v_k_crop, 'k_gate', v_k_gate,
    'subtotal', round(v_subtotal,2), 'distance_km', round(v_dist_km,1),
    'transfer_cost', round(v_transfer,2), 'min_charge', v_service.min_charge
  );

  insert into quotes (requester_id, parcel_id, service_id, area_ha, breakdown,
                      total, client_fee, operator_fee, valid_until)
  values (auth.uid(), p_parcel, p_service, v_parcel.area_ha, v_breakdown,
          v_total, v_cfee, v_ofee, now() + make_interval(days => coalesce(v_valid,7)))
  returning id into v_quote_id;

  return jsonb_build_object('quote_id', v_quote_id, 'total', v_total,
                            'client_fee', v_cfee, 'client_pays', v_total + v_cfee,
                            'operator_net', v_total - v_ofee, 'breakdown', v_breakdown);
end $$;

grant execute on function calc_quote(uuid, uuid) to authenticated;

-- ---------------- 6.2 Creazione prenotazione ----------------
create or replace function create_booking(p_quote uuid, p_start date, p_end date)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_q quotes; v_id uuid;
begin
  select * into v_q from quotes where id = p_quote and requester_id = auth.uid();
  if not found then raise exception 'Preventivo non trovato'; end if;
  if v_q.valid_until < now() then raise exception 'Preventivo scaduto'; end if;
  if p_end < p_start then raise exception 'Finestra non valida'; end if;
  if p_start < current_date then raise exception 'La finestra non può iniziare nel passato'; end if;

  insert into bookings (quote_id, parcel_id, service_id, client_id, window_start, window_end,
                        total, client_fee, operator_fee)
  values (v_q.id, v_q.parcel_id, v_q.service_id, auth.uid(), p_start, p_end,
          v_q.total, v_q.client_fee, v_q.operator_fee)
  returning id into v_id;

  insert into booking_events (booking_id, actor_id, type, payload)
  values (v_id, auth.uid(), 'created',
          jsonb_build_object('window_start', p_start, 'window_end', p_end));
  return v_id;
end $$;

grant execute on function create_booking(uuid, date, date) to authenticated;

-- ---------------- 6.3 Macchina a stati ----------------
create or replace function booking_action(p_booking uuid, p_action text, p_payload jsonb default '{}')
returns booking_status
language plpgsql security definer set search_path = public as $$
declare
  b bookings; v_role user_role := auth_role();
  v_new booking_status; v_num text;
begin
  select * into b from bookings where id = p_booking for update;
  if not found then raise exception 'Prenotazione inesistente'; end if;

  case p_action
    -- COMMITTENTE: paga (SIMULATO) -> escrow
    when 'pay' then
      if b.client_id <> auth.uid() or b.status <> 'draft' then raise exception 'Azione non consentita'; end if;
      update bookings set status='open', payment='escrow_held' where id=b.id;
      v_new := 'open';

    -- COMMITTENTE/ADMIN: annulla (prima dell'avvio)
    when 'cancel' then
      if not (b.client_id = auth.uid() or v_role = 'admin') or b.status not in ('draft','open','assigned')
        then raise exception 'Azione non consentita'; end if;
      update bookings set status='cancelled',
             payment = case when b.payment='escrow_held' then 'refunded' else b.payment end
       where id=b.id;
      v_new := 'cancelled';

    -- CONTOTERZISTA: accetta
    when 'accept' then
      if v_role <> 'contoterzista' or b.status <> 'open' or b.operator_id is not null
        then raise exception 'Azione non consentita'; end if;
      update bookings set status='assigned', operator_id=auth.uid() where id=b.id;
      v_new := 'assigned';

    -- ADMIN: assegna manualmente (p_payload: {"operator_id": "..."})
    when 'assign' then
      if v_role <> 'admin' or b.status <> 'open' then raise exception 'Azione non consentita'; end if;
      update bookings set status='assigned', operator_id=(p_payload->>'operator_id')::uuid where id=b.id;
      v_new := 'assigned';

    -- CONTOTERZISTA: avvia
    when 'start' then
      if b.operator_id <> auth.uid() or b.status <> 'assigned' then raise exception 'Azione non consentita'; end if;
      if exists (select 1 from surcharge_requests where booking_id=b.id and status='pending')
        then raise exception 'Integrazione tariffaria in attesa di risposta'; end if;
      update bookings set status='in_progress' where id=b.id;
      insert into work_proofs (booking_id, started_at) values (b.id, now());
      v_new := 'in_progress';

    -- CONTOTERZISTA: completa (p_payload: {"area_done_ha": 1.8, "notes": "..."})
    when 'complete' then
      if b.operator_id <> auth.uid() or b.status <> 'in_progress' then raise exception 'Azione non consentita'; end if;
      update work_proofs
         set ended_at = now(),
             area_done_ha = coalesce((p_payload->>'area_done_ha')::numeric, area_done_ha),
             notes = p_payload->>'notes'
       where booking_id = b.id;
      update bookings set status='completed' where id=b.id;
      v_num := to_char(now(),'YYYY') || '-' || lpad((select count(*)+1 from invoices_mock)::text, 5, '0');
      insert into invoices_mock (booking_id, number, issued_by, issued_to, net_amount, platform_fee)
      values (b.id, v_num, b.operator_id, b.client_id, b.total - b.operator_fee, b.operator_fee + b.client_fee);
      v_new := 'completed';

    -- COMMITTENTE: contesta
    when 'dispute' then
      if b.client_id <> auth.uid() or b.status not in ('in_progress','completed')
        then raise exception 'Azione non consentita'; end if;
      update bookings set status='disputed' where id=b.id;
      v_new := 'disputed';

    -- ADMIN: risolve disputa (p_payload: {"outcome": "completed"|"cancelled"})
    when 'resolve' then
      if v_role <> 'admin' or b.status <> 'disputed' then raise exception 'Azione non consentita'; end if;
      v_new := (p_payload->>'outcome')::booking_status;
      if v_new not in ('completed','cancelled') then raise exception 'Esito non valido'; end if;
      update bookings set status = v_new,
             payment = case when v_new='cancelled' then 'refunded' else 'released' end,
             approved_at = case when v_new='completed' then now() else approved_at end
       where id=b.id;

    else raise exception 'Azione sconosciuta: %', p_action;
  end case;

  update bookings set updated_at = now() where id = b.id;
  insert into booking_events (booking_id, actor_id, type, payload)
  values (b.id, auth.uid(), p_action, p_payload);
  return v_new;
end $$;

grant execute on function booking_action(uuid, text, jsonb) to authenticated;