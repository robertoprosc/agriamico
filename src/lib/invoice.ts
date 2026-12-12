import type { BookingFull, Invoice, Profile } from './types'
import { dateIt, eur, ha } from './format'

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function invoiceHtml(params: {
  invoice: Invoice
  booking: BookingFull | null
  issuer: Profile | null
  recipient: Profile | null
}) {
  const { invoice, booking, issuer, recipient } = params
  const rows = [
    ['Importo servizio', eur(invoice.netAmount)],
    ['Commissione piattaforma', eur(invoice.platformFee)],
    ['Totale documento', eur(invoice.netAmount + invoice.platformFee)]
  ]
  return `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><title>Fattura ${escapeHtml(invoice.number)}</title>
<style>
  @page { margin: 18mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Overpass', Arial, sans-serif; color: #1B1C19; margin: 0; font-size: 12px; }
  .head { display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2px solid #163816; padding-bottom:14px; }
  .brand { display:flex; align-items:center; gap:10px; font-size:22px; font-weight:700; color:#163816; }
  .logo { width:34px;height:34px;border-radius:50%;background:#163816;color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px; }
  h1 { font-size:24px; margin:24px 0 4px; }
  .muted { color:#73796F; }
  .grid { display:grid; grid-template-columns:1fr 1fr; gap:18px; margin:22px 0; }
  .box { border:1px solid #C2C8BD; border-radius:10px; padding:12px; }
  .box h2 { font-size:10px; text-transform:uppercase; letter-spacing:.12em; color:#73796F; margin:0 0 6px; }
  table { width:100%; border-collapse:collapse; margin-top:8px; }
  th, td { text-align:left; padding:8px 6px; border-bottom:1px solid #E3E3DE; }
  th { font-size:10px; text-transform:uppercase; color:#73796F; }
  td.num, th.num { text-align:right; font-variant-numeric: tabular-nums; }
  .total { display:flex; justify-content:space-between; align-items:baseline; margin-top:18px; padding-top:12px; border-top:2px solid #163816; font-size:16px; font-weight:700; }
  .note { margin-top:26px; font-size:10px; line-height:1.6; color:#73796F; border-top:1px dashed #C2C8BD; padding-top:10px; }
  .badge { display:inline-block; background:#FFF7E6; color:#7A4A0B; border:1px solid #F3D9A4; border-radius:999px; padding:3px 9px; font-size:9px; font-weight:700; text-transform:uppercase; letter-spacing:.08em; }
</style></head>
<body>
  <div class="head">
    <div>
      <div class="brand"><span class="logo">S</span> Solco</div>
      <div class="muted" style="margin-top:4px">Servizi agromeccanici · Puglia</div>
    </div>
    <div style="text-align:right">
      <div class="badge">Documento dimostrativo · non valido ai fini fiscali</div>
      <h1>Fattura ${escapeHtml(invoice.number)}</h1>
      <div class="muted">Emessa il ${escapeHtml(dateIt(invoice.issuedAt))}</div>
    </div>
  </div>

  <div class="grid">
    <div class="box">
      <h2>Prestatore d’opera</h2>
      <strong>${escapeHtml(issuer?.companyName ?? 'Contoterzista')}</strong><br>
      ${escapeHtml(issuer?.fullName ?? '')}<br>
      ${issuer?.vatNumber ? `P.IVA ${escapeHtml(issuer.vatNumber)}<br>` : ''}
      ${issuer?.phone ? `${escapeHtml(issuer.phone)}<br>` : ''}
      ${issuer?.email ? escapeHtml(issuer.email) : ''}
    </div>
    <div class="box">
      <h2>Committente</h2>
      <strong>${escapeHtml(recipient?.companyName ?? recipient?.fullName ?? 'Committente')}</strong><br>
      ${escapeHtml(recipient?.fullName ?? '')}<br>
      ${recipient?.vatNumber ? `P.IVA ${escapeHtml(recipient.vatNumber)}<br>` : ''}
      ${recipient?.email ? escapeHtml(recipient.email) : ''}
    </div>
  </div>

  <div class="box">
    <h2>Riferimento intervento</h2>
    ${escapeHtml(booking?.service?.name ?? 'Servizio agromeccanico')} · ${escapeHtml(booking?.parcel?.name ?? '')}<br>
    <span class="muted">${escapeHtml(booking?.parcel?.comune ?? '')} · ${booking?.parcel?.areaHa ? ha(booking.parcel.areaHa) : ''} · finestra ${escapeHtml(booking?.windowStart ?? '')} → ${escapeHtml(booking?.windowEnd ?? '')}</span>
  </div>

  <table>
    <thead><tr><th>Descrizione</th><th class="num">Importo</th></tr></thead>
    <tbody>
      ${rows
        .map(
          ([label, value]) =>
            `<tr><td>${escapeHtml(label)}</td><td class="num">${escapeHtml(value)}</td></tr>`
        )
        .join('')}
    </tbody>
  </table>

  <div class="total"><span>Totale documento</span><span>${eur(invoice.netAmount + invoice.platformFee)}</span></div>

  <div class="note">
    Documento generato da Solco MVP a scopo dimostrativo. Non sostituisce una fattura elettronica SDI e non ha validità
    fiscale. In fase 2 la fatturazione sarà trasmessa tramite provider accreditato (Fatture in Cloud / Aruba) con
    conservazione a norma.
  </div>
</body></html>`
}

export function printInvoice(params: Parameters<typeof invoiceHtml>[0]) {
  const html = invoiceHtml(params)
  const win = window.open('', '_blank', 'width=900,height=700')
  if (!win) {
    const blob = new Blob([html], { type: 'text/html' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `fattura-${params.invoice.number}.html`
    a.click()
    URL.revokeObjectURL(url)
    return
  }
  win.document.write(html)
  win.document.close()
  win.focus()
  setTimeout(() => win.print(), 350)
}