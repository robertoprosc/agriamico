# Solco · Come provare le novità (fase di test)

Data: 30 dicembre 2026 · **Nessun pagamento reale**: gli incassi dei lavori diretti li segna l’operatore, il pagamento Solco resta simulato.

Prima di provare con Supabase: esegui `supabase/migrations/013_operator_tools_field_log.sql` nel SQL Editor (dopo la 012). In modalità demo non serve niente.

---

## 1. Gestionale del contoterzista (`operatore1@test.it`)

| Prova | Dove | Cosa deve succedere |
|---|---|---|
| Agenda unica | Barra in basso → **Agenda** | Vedi insieme i cantieri Solco (bordo verde, «Solco») e i lavori presi a voce, raggruppati per giorno |
| Nuovo lavoro | **Nuovo lavoro** | Scegli o crei il cliente, tocchi il lavoro e «Domani/Sabato», metti il prezzo. Bastano chi, cosa, quando |
| Proposta su WhatsApp | Dopo il salvataggio → **Manda su WhatsApp** | Si apre WhatsApp con il messaggio pronto e il link `/p/…` |
| Conferma del cliente | Apri il link (anche da un altro telefono, solo con Supabase) | Il cliente vede lavoro, giorno e prezzo; tocca **Confermo** senza account. L’operatore riceve la notifica |
| Altro giorno | Sul link → **Mi serve un altro giorno** | In agenda compare «Chiede un altro giorno» con la nota del cliente |
| Fatto → incassato | **Segna fatto**, poi tab **Da incassare** → **Incassato** | Il lavoro passa nei totali; **Ricorda** apre WhatsApp con un sollecito gentile |
| Clienti | Tab **Clienti** | Per ognuno: numero lavori, fatturato, quanto deve ancora |
| Incassi | Barra → **Incassi** | Nuovo riquadro «Lavori presi da te»: fatturato, gasolio, quanto resta |
| WhatsApp al committente | Un cantiere Solco → **WhatsApp** | Messaggio pronto per organizzare l’arrivo |

> In demo il link della proposta funziona solo nello stesso browser (i dati stanno sul dispositivo).

## 2. Per l’agricoltore (`committente1@test.it`)

| Prova | Dove | Cosa deve succedere |
|---|---|---|
| Tre tocchi | Home → **Cosa ti serve?** → campo → **Prima possibile** | Arrivi al preventivo con servizio e date già scelti |
| A voce | Home → **Dillo a voce** (Chrome/Android) | Di’ «devo trinciare l’uliveto la settimana prossima»: sceglie servizio, campo e periodo |
| Calendario dei campi | Home → **Il calendario dei tuoi campi** | Lavori tipici del periodo per ogni campo; «Già fatto / non serve» li toglie per quest’anno |
| Avvisi meteo | Home, in alto | Compaiono solo se c’è gelata, pioggia forte o vento: altrimenti niente |
| Campo dal catasto | Terreni → nuovo → **Tocca sul catasto** | Avvicinati, tocca il campo: foglio, particella e comune si compilano; trascina gli angoli bianchi sul confine |
| Storico del campo | Apri un terreno esistente, in fondo | Interventi e trattamenti del campo con la spesa dell’anno |
| Quaderno di campagna | Barra → **Quaderno** | I trattamenti fatti con Solco compaiono «da completare»; aggiungi prodotto e dose; **Stampa** |

## 3. Limiti noti della fase di test

- **Catasto**: il servizio pubblico dà il *riquadro* della particella, non il confine esatto: va rifinito trascinando gli angoli sulle linee nere. Comuni riconosciuti per nome: area Bari–BAT (gli altri compilano foglio e particella, il comune lo scrivi tu).
- **WhatsApp**: si apre il messaggio già scritto, l’invio lo fai tu. Gli avvisi automatici richiedono l’API WhatsApp Business (a pagamento): non in questa fase.
- **Voce**: dipende dal browser; su iPhone funziona con Safari recente, su alcuni browser il pulsante non compare.
- **Quaderno**: è un aiuto alla compilazione, non sostituisce il registro ufficiale: va verificato con il tecnico o il CAA.
- **Calendario colturale**: indicazioni generali per la Puglia, non prescrizioni.

## 4. Test automatici

Con `npm run build && npm run preview` attivo (su Windows imposta `CHROME_PATH`):

```bash
npm run smoke            # tutti i flussi esistenti
npm run check:offline    # cantiere senza rete
npm run check:delega     # delega familiare
npm run check:funzioni   # tutto quello descritto qui sopra, catasto reale compreso
```
