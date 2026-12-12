-- ============================================================
-- 004 · Seed catalogo, coefficienti e parametri
-- I valori sono PLACEHOLDER: calibrarli con 5–10 contoterzisti
-- reali prima di aprire a utenti veri.
-- ============================================================

insert into app_settings (key, value) values
  ('fee_client_pct', 3), ('fee_operator_pct', 10),
  ('transfer_eur_per_km', 1.2), ('transfer_free_km', 5),
  ('quote_validity_days', 7);

insert into services (code, name, category, base_rate_ha, min_charge) values
  ('DRONE_TRATT',  'Trattamento con drone',             'trattamenti', 115,  80),
  ('TRINCIATURA',  'Trinciatura infestanti/sarmenti',   'trinciatura', 145, 120),
  ('POTA_MECC',    'Potatura meccanica',                'potatura',    220, 200),
  ('RACCOLTA_OLI', 'Raccolta olive con scuotitore',     'raccolta',    380, 300),
  ('ARATURA',      'Aratura / fresatura',               'lavorazione', 150, 140);

insert into pricing_coefficients (factor, value, k) values
  ('slope','pianeggiante',1.00), ('slope','lieve',1.05), ('slope','media',1.15), ('slope','forte',1.25),
  ('stone','assente',1.00), ('stone','moderata',1.10), ('stone','alta',1.25),
  ('crop','olivo_tradizionale',1.10), ('crop','olivo_intensivo',1.00),
  ('crop','vite_tendone',1.15), ('crop','vite_spalliera',1.00),
  ('crop','seminativo',0.90), ('crop','altro',1.00),
  ('gate','ok',1.00), ('gate','stretto',1.10);