# Simulatore multi-utente

Job manuale che agisce **come i cinque account demo** (`@solco.test`): entra con la password, chiama le stesse RPC dell'app e passa da RLS, trigger e regole di business reali. Serve a tenere la piattaforma viva con situazioni credibili (richieste, accettazioni, lavori, integrazioni, contestazioni) senza inventare un seed statico.

Non usa la service-role key: ogni azione è fatta da un utente vero, quindi ogni run è anche un test di integrazione del progetto.

## Prerequisiti

1. Migrazioni `001` → `007` eseguite (la `007` aggiunge `simulated` e le funzioni di pulizia).
2. `seed_demo_users.sql` eseguito (i 5 account devono esistere).
3. `.env` con `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (le stesse del frontend).

## Comandi

```bash
# mostra il piano, non scrive nulla
npm run simulate -- --dry-run

# run completo con scenari riproducibili
npm run simulate -- --seed=42

# solo due scenari, con tetto di 20 azioni
npm run simulate -- --seed=42 --scenarios=happy,cluster --actions=20

# prova della pulizia: cancella anche ciò che è appena stato creato
npm run simulate -- --scenarios=draft --cleanup-days=0

# solo pulizia dei simulati più vecchi di 7 giorni
npm run simulate -- --cleanup-only
```

## Scenari

| Nome | Cosa succede |
|---|---|
| `happy` | particella → preventivo Trinciatura → prenotazione → pagamento → accept → avvio → fine → approvazione con rilascio |
| `surcharge` | Potatura: integrazione 45 € richiesta in campo (blocca l'avvio), accettata dal committente, totale e commissioni aggiornati |
| `cluster` | due richieste Trinciatura a Terlizzi nella stessa finestra, a ~1,2 km, entrambe aperte |
| `dispute` | Raccolta olive completata, contestazione del committente, risoluzione admin |
| `cancel` | Aratura pagata e annullata prima dell'avvio, con rimborso |
| `draft` | bozza non pagata che resta nel flusso del committente |
| `admin_assign` | richiesta aperta assegnata a mano dall'admin all'operatore 2 |

Default: tutti e sette, tetto 60 azioni.

## Sicurezza e limiti

- Scrive **solo** su particelle, preventivi e prenotazioni con `simulated = true`, create da questi account demo.
- La migrazione `007` limita marcatura e pulizia: `simulation_mark` solo per proprietario/partecipante, `simulation_cleanup` solo per l'admin.
- La pulizia cancella in ordine prenotazioni (figli in cascata: eventi, prove, integrazioni, fatture), poi preventivi non più usati, poi particelle non più usate.
- `--actions` è un tetto rigido: raggiunto il limite il run si ferma e riporta quante azioni ha eseguito.
- `--seed` rende riproducibili scelte e geometrie; le date restano relative a oggi.
- Nessuna email o notifica viene inviata (non esistono nel MVP).

## Cosa non copre

- azioni che il prodotto non ha ancora (uscita compensata, SDI reale, escrow con PSP): i dati creati sono realistici **dentro il MVP**, non fiscalmente validi;
- utenti non demo: il simulatore non tocca account reali;
- esecuzione pianificata: per ora è manuale. Lo stesso script si può agganciare a un cron (GitHub Actions) mettendo URL, anon key e password demo nei secret.