-- ============================================================
-- 007 · Simulatore multi-utente: tag dei record e pulizia
--
--  - colonna `simulated` su particelle, preventivi e prenotazioni
--  - `simulation_mark()`: il partecipante marca come simulati la
--    propria particella, il preventivo e la prenotazione
--  - `simulation_cleanup(days)`: l'admin cancella i record
--    simulati più vecchi di N giorni (figli in cascata)
--
-- Le azioni del simulatore passano da RLS/RPC come un utente vero:
-- qui c'è solo ciò che quelle regole non permettono di fare a mano
-- (marcare un preventivo: la tabella non ha policy di update).
-- ============================================================

alter table parcels  add column if not exists simulated boolean not null default false;
alter table quotes   add column if not exists simulated boolean not null default false;
alter table bookings add column if not exists simulated boolean not null default false;

create index if not exists parcels_simulated_idx  on parcels  (created_at) where simulated;
create index if not exists quotes_simulated_idx   on quotes   (created_at) where simulated;
create index if not exists bookings_simulated_idx on bookings (created_at) where simulated;

-- ------------------------------------------------------------
-- Marca i tre oggetti di uno scenario simulato.
-- Ognuno passa solo se il chiamante ne è proprietario/partecipante.
-- ------------------------------------------------------------
create or replace function simulation_mark(
  p_quote   uuid default null,
  p_parcel  uuid default null,
  p_booking uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_parcel is not null then
    update parcels
       set simulated = true
     where id = p_parcel
       and (owner_id = auth.uid() or is_admin());
    if not found then
      raise exception 'Particella non marcabile da questo utente';
    end if;
  end if;

  if p_quote is not null then
    update quotes
       set simulated = true
     where id = p_quote
       and (requester_id = auth.uid() or is_admin());
    if not found then
      raise exception 'Preventivo non marcabile da questo utente';
    end if;
  end if;

  if p_booking is not null then
    update bookings
       set simulated = true
     where id = p_booking
       and (client_id = auth.uid() or operator_id = auth.uid() or is_admin());
    if not found then
      raise exception 'Prenotazione non marcabile da questo utente';
    end if;
  end if;
end $$;

grant execute on function simulation_mark(uuid, uuid, uuid) to authenticated;

-- ------------------------------------------------------------
-- Pulizia: solo admin, solo record simulati.
-- Un preventivo ancora usato da una prenotazione resta; una
-- particella ancora usata da un preventivo resta.
-- ------------------------------------------------------------
create or replace function simulation_cleanup(p_days int default 7)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cut timestamptz := now() - make_interval(days => greatest(coalesce(p_days, 7), 0));
  v_bookings int := 0;
  v_quotes   int := 0;
  v_parcels  int := 0;
begin
  if not is_admin() then
    raise exception 'Pulizia riservata all''amministratore';
  end if;

  delete from bookings
   where simulated
     and created_at < v_cut;
  get diagnostics v_bookings = row_count;

  delete from quotes
   where simulated
     and created_at < v_cut
     and not exists (select 1 from bookings b where b.quote_id = quotes.id);
  get diagnostics v_quotes = row_count;

  delete from parcels
   where simulated
     and created_at < v_cut
     and not exists (select 1 from quotes q where q.parcel_id = parcels.id);
  get diagnostics v_parcels = row_count;

  return jsonb_build_object(
    'cutoff',   v_cut,
    'bookings', v_bookings,
    'quotes',   v_quotes,
    'parcels',  v_parcels
  );
end $$;

grant execute on function simulation_cleanup(int) to authenticated;

notify pgrst, 'reload schema';