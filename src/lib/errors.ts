/** Traduce gli errori tecnici (database/rete/auth) in frasi comprensibili. */
export function humanizeDb(message: string): string {
  const text = message ?? ''
  const rules: [RegExp, string][] = [
    [/failed to fetch|networkerror|load failed/i, 'Connessione assente o instabile: riprova tra poco.'],
    [/invalid login credentials/i, 'Email o password non corrette.'],
    [/email not confirmed/i, 'Conferma prima l’indirizzo email.'],
    [/permission denied|row-level security|policy/i, 'Non hai i permessi per questa azione.'],
    [/duplicate key/i, 'Esiste già un elemento uguale: controlla i dati inseriti.'],
    [/violates foreign key/i, 'Collegamento mancante: ricarica la pagina e riprova.'],
    [/value too long/i, 'Testo troppo lungo: accorcia e riprova.'],
    [/invalid input syntax for type uuid/i, 'Collegamento non valido: ricarica e riprova.'],
    [/could not serialize|deadlock/i, 'Qualcuno ha modificato gli stessi dati: riprova.'],
    [/rate limit/i, 'Troppe richieste in poco tempo: attendi un minuto.'],
    [/jwt expired/i, 'Sessione scaduta: accedi di nuovo.']
  ]
  for (const [pattern, friendly] of rules) {
    if (pattern.test(text)) return friendly
  }
  return text
}