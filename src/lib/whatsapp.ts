/**
 * Messaggi WhatsApp «click to chat»: si apre WhatsApp con il testo già scritto,
 * l'utente preme Invia. Nessuna API a pagamento in fase di test.
 */
export function normalizeItalianPhone(phone: string | null | undefined): string | null {
  if (!phone) return null
  let digits = phone.replace(/[^\d+]/g, '')
  if (digits.startsWith('+')) digits = digits.slice(1)
  else if (digits.startsWith('00')) digits = digits.slice(2)
  else if (digits.length >= 9 && digits.length <= 10 && digits.startsWith('3')) digits = `39${digits}`
  return digits.length >= 10 ? digits : null
}

export function whatsappUrl(text: string, phone?: string | null) {
  const to = normalizeItalianPhone(phone)
  return `https://wa.me/${to ?? ''}?text=${encodeURIComponent(text)}`
}

export function openWhatsApp(text: string, phone?: string | null) {
  window.open(whatsappUrl(text, phone), '_blank', 'noopener')
}

export function appUrl(path: string) {
  return `${window.location.origin}${path}`
}
