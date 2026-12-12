-- ============================================================
-- 002 · RLS e Storage — Solco MVP
-- ============================================================

-- ---------------- HELPER ----------------
create or replace function auth_role() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from profiles where id = auth.uid()), false)
$$;

-- ---------------- ABILITA RLS ----------------
alter table profiles             enable row level security;
alter table app_settings         enable row level security;
alter table services             enable row level security;
alter table pricing_coefficients enable row level security;
alter table machines             enable row level security;
alter table parcels              enable row level security;
alter table quotes               enable row level security;
alter table bookings             enable row level security;
alter table booking_events       enable row level security;
alter table work_proofs          enable row level security;
alter table surcharge_requests   enable row level security;
alter table invoices_mock        enable row level security;

-- ---------------- PROFILES ----------------
create policy "profilo: leggi il tuo o admin"
  on profiles for select using (id = auth.uid() or is_admin());

create policy "profilo: controparte di una prenotazione"
  on profiles for select using (
    exists (select 1 from bookings b
            where (b.client_id = auth.uid() and b.operator_id = profiles.id)
               or (b.operator_id = auth.uid() and b.client_id = profiles.id))
  );

create policy "profilo: aggiorna il tuo"
  on profiles for update using (id = auth.uid()) with check (id = auth.uid());

revoke update on profiles from authenticated;
grant update (full_name, company_name, vat_number, phone, base_location, service_radius_km)
  on profiles to authenticated;

-- ---------------- CATALOGHI ----------------
create policy "services: read"  on services for select to authenticated using (true);
create policy "services: admin" on services for all using (is_admin()) with check (is_admin());

create policy "coeff: read"  on pricing_coefficients for select to authenticated using (true);
create policy "coeff: admin" on pricing_coefficients for all using (is_admin()) with check (is_admin());

create policy "settings: admin" on app_settings for all using (is_admin()) with check (is_admin());
-- i parametri servono anche al preventivatore: la RPC è security definer,
-- ma il simulatore admin legge la tabella e passa dalla policy admin.

-- ---------------- MACCHINE ----------------
create policy "machines: owner"  on machines for all
  using (operator_id = auth.uid() or is_admin())
  with check (operator_id = auth.uid() or is_admin());

-- ---------------- PARTICELLE ----------------
create policy "parcels: owner" on parcels for all
  using (owner_id = auth.uid() or is_admin())
  with check (owner_id = auth.uid());

create policy "parcels: operatori su prenotazioni"
  on parcels for select using (
    auth_role() = 'contoterzista' and exists (
      select 1 from bookings b
      where b.parcel_id = parcels.id
        and (b.operator_id = auth.uid() or (b.operator_id is null and b.status = 'open'))
    )
  );

-- ---------------- QUOTES ----------------
create policy "quotes: requester" on quotes for select
  using (requester_id = auth.uid() or is_admin());

-- ---------------- BOOKINGS ----------------
create policy "bookings: client"   on bookings for select using (client_id = auth.uid());
create policy "bookings: operator" on bookings for select using (
  auth_role() = 'contoterzista'
  and (operator_id = auth.uid() or (operator_id is null and status = 'open'))
);
create policy "bookings: admin"    on bookings for all using (is_admin()) with check (is_admin());

-- ---------------- EVENTI / PROOF / SURCHARGE / INVOICES ----------------
create policy "events: partecipanti" on booking_events for select using (
  is_admin() or exists (select 1 from bookings b where b.id = booking_id
                        and (b.client_id = auth.uid() or b.operator_id = auth.uid()))
);

create policy "proofs: partecipanti" on work_proofs for select using (
  is_admin() or exists (select 1 from bookings b where b.id = booking_id
                        and (b.client_id = auth.uid() or b.operator_id = auth.uid()))
);
create policy "proofs: operatore scrive" on work_proofs for insert with check (
  exists (select 1 from bookings b where b.id = booking_id and b.operator_id = auth.uid())
);

create policy "surcharge: partecipanti" on surcharge_requests for select using (
  is_admin() or exists (select 1 from bookings b where b.id = booking_id
                        and (b.client_id = auth.uid() or b.operator_id = auth.uid()))
);
create policy "surcharge: operatore crea" on surcharge_requests for insert with check (
  exists (select 1 from bookings b where b.id = booking_id
          and b.operator_id = auth.uid() and b.status = 'assigned')
);
create policy "surcharge: committente decide" on surcharge_requests for update using (
  exists (select 1 from bookings b where b.id = booking_id and b.client_id = auth.uid())
) with check (status in ('accepted','rejected'));

create policy "invoices: partecipanti" on invoices_mock for select using (
  is_admin() or issued_by = auth.uid() or issued_to = auth.uid()
);

-- ---------------- STORAGE ----------------
insert into storage.buckets (id, name, public)
values ('parcel-photos', 'parcel-photos', false),
       ('work-photos',   'work-photos',   false)
on conflict do nothing;

-- Convenzione path: <user_id>/<p|b>/<parcel_o_booking_id>/<file>
create policy "storage: upload proprio folder"
  on storage.objects for insert to authenticated
  with check (bucket_id in ('parcel-photos','work-photos')
              and (storage.foldername(name))[1] = auth.uid()::text);

create policy "storage: leggi proprio folder o admin"
  on storage.objects for select to authenticated
  using (bucket_id in ('parcel-photos','work-photos')
         and ((storage.foldername(name))[1] = auth.uid()::text or is_admin()));