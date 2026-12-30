import type { BookingFull } from './types'
import { dateIt, eur, ha, rangeIt } from './format'

export function contractHtml(booking: BookingFull) {
  const client = booking.client
  const operator = booking.operator
  const parcel = booking.parcel
  const rows = [
    ['Committente', `${client?.companyName ?? client?.fullName ?? ''} · ${client?.vatNumber ? `P.IVA ${client.vatNumber}` : client?.email ?? ''}`],
    ['Contoterzista', operator ? `${operator.companyName ?? operator.fullName} · ${operator.vatNumber ? `P.IVA ${operator.vatNumber}` : operator.phone ?? ''}` : 'Da assegnare'],
    ['Oggetto', `${booking.service?.name ?? 'Servizio'} su ${parcel?.name ?? 'particella'} (${parcel?.comune ?? ''}, ${parcel?.provincia ?? ''})`],
    ['Superficie', parcel ? ha(parcel.areaHa) : '—'],
    ['Finestra di lavoro', rangeIt(booking.windowStart, booking.windowEnd)],
    ['Corrispettivo', `${eur(booking.total)} oltre eventuali integrazioni documentate e accettate`],
    ['Garanzia', 'L’importo resta bloccato e viene rilasciato al contoterzista solo dopo approvazione del committente o decisione dell’assistenza.'],
    ['Difformità', 'Condizioni del campo diverse da quelle dichiarate: integrazione documentata con foto; senza accordo il contoterzista può recedere con riconoscimento della trasferta.'],
    ['Posizione', 'La posizione esatta è comunicata al contoterzista solo al momento dell’accettazione.'],
    ['Privacy', 'Foto, note vocali e coordinate sono trattate come prova del lavoro secondo l’informativa privacy.']
  ]
  return `<!doctype html><html lang="it"><head><meta charset="utf-8" />
<title>Contratto d'intervento ${booking.id.slice(0, 8)}</title>
<style>
  body{font-family:Georgia,serif;color:#1b1c19;margin:40px;line-height:1.5}
  h1{font-size:22px;margin:0 0 4px} h2{font-size:14px;margin:24px 0 6px;text-transform:uppercase;letter-spacing:.06em;color:#424840}
  table{width:100%;border-collapse:collapse;font-size:13px} td{padding:8px 10px;border-bottom:1px solid #c2c8bd;vertical-align:top}
  td:first-child{width:34%;font-weight:bold} .muted{color:#424840;font-size:11px}
  .sign{margin-top:40px;display:flex;gap:40px} .sign div{flex:1;border-top:1px solid #1b1c19;padding-top:6px;font-size:12px}
</style></head><body>
<h1>Contratto d’opera per intervento agromeccanico</h1>
<p class="muted">Documento generato da Solco il ${dateIt(new Date().toISOString())} · codice intervento ${booking.id.slice(0, 8)} · bozza da far validare da un legale</p>
<h2>Parti e oggetto</h2>
<table><tbody>${rows
    .slice(0, 6)
    .map(([label, value]) => `<tr><td>${label}</td><td>${value}</td></tr>`)
    .join('')}</tbody></table>
<h2>Condizioni</h2>
<table><tbody>${rows
    .slice(6)
    .map(([label, value]) => `<tr><td>${label}</td><td>${value}</td></tr>`)
    .join('')}</tbody></table>
<div class="sign"><div>Firma del committente</div><div>Firma del contoterzista</div></div>
<p class="muted">Ai sensi degli artt. 2222 e seguenti c.c. Il contoterzista opera con mezzi, organizzazione e personale propri.</p>
</body></html>`
}

export function printContract(booking: BookingFull) {
  const html = contractHtml(booking)
  const win = window.open('', '_blank', 'width=900,height=700')
  if (!win) {
    const blob = new Blob([html], { type: 'text/html' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `contratto-${booking.id.slice(0, 8)}.html`
    anchor.click()
    URL.revokeObjectURL(url)
    return
  }
  win.document.write(html)
  win.document.close()
  win.focus()
  win.print()
}