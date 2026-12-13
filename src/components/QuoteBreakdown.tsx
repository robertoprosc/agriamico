import { Icon } from './Icon'
import type { Quote, QuoteBreakdown as Breakdown } from '../lib/types'
import { eur, ha, km, pct } from '../lib/format'
import { moneyRow } from './ui'

export function QuoteBreakdown({
  breakdown,
  total,
  clientFee,
  operatorFee,
  open = false,
  title = 'Come abbiamo calcolato'
}: {
  breakdown: Breakdown
  total: number
  clientFee: number
  operatorFee: number
  open?: boolean
  title?: string
}) {
  const coefficient = breakdown.kSlope * breakdown.kStone * breakdown.kCrop * breakdown.kGate
  const base = breakdown.baseRateHa * breakdown.areaHa
  const coefficientDelta = breakdown.subtotal - base
  const feePct = total > 0 ? (clientFee / total) * 100 : 0

  return (
    <details open={open} className="group rounded-md border border-hairline bg-surface-lowest">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-[12px] font-semibold text-ink">
        <span className="flex items-center gap-2">
          <span className="font-mono text-[10px] text-muted">(tariffa × ha) × K + trasferta</span>
        </span>
        <span className="flex items-center gap-1.5 text-primary">
          {title}
          <Icon name="chevron-down" size={14} className="transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <div className="space-y-2 border-t border-outline-variant px-4 py-3">
        {moneyRow(`Base · ${eur(breakdown.baseRateHa)} × ${ha(breakdown.areaHa)}`, eur(base))}
        <div className="flex items-baseline justify-between gap-3 text-[13px]">
          <span className="text-muted">
            Coefficienti terreno <span className="font-mono text-[11px]">×{coefficient.toFixed(2)}</span>
          </span>
          <span className="font-mono text-ink tabular-nums">{eur(coefficientDelta)}</span>
        </div>
        <div className="flex items-baseline justify-between gap-3 text-[13px]">
          <span className="text-muted">
            Trasferta · {km(breakdown.distanceKm)} <span className="text-[11px]">(oltre i km inclusi)</span>
          </span>
          <span className="font-mono text-ink tabular-nums">{eur(breakdown.transferCost)}</span>
        </div>
        {breakdown.minCharge > breakdown.subtotal + breakdown.transferCost && (
          <div className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="text-muted">Adeguamento all’importo minimo</span>
            <span className="font-mono text-ink tabular-nums">{eur(breakdown.minCharge)}</span>
          </div>
        )}
        <div className="border-t border-dashed border-outline-variant pt-2">
          {moneyRow('Importo servizio', eur(total), true)}
          {moneyRow(`Commissione committente (${pct(feePct)})`, eur(clientFee))}
          {moneyRow('Totale da bloccare', eur(total + clientFee), true, 'secondary')}
          {moneyRow('Netto contoterzista', eur(total - operatorFee), false, 'success')}
        </div>
        <p className="pt-1 text-[11px] leading-relaxed text-muted">
          L’importo resta bloccato in garanzia e viene rilasciato solo a lavoro verificato. L’eventuale integrazione
          tariffaria va accettata dal committente prima del rilascio.
        </p>
      </div>
    </details>
  )
}

export function QuoteCompact({ quote }: { quote: Quote }) {
  return (
    <div className="flex items-center justify-between rounded-sm bg-surface-low px-3 py-2">
      <div>
        <p className="text-[11px] uppercase tracking-wide text-muted">Preventivo</p>
        <p className="font-mono text-sm font-semibold text-ink tabular-nums">{eur(quote.total)}</p>
      </div>
      <div className="text-right">
        <p className="text-[11px] uppercase tracking-wide text-muted">Da bloccare</p>
        <p className="font-mono text-sm font-semibold text-secondary tabular-nums">
          {eur(quote.total + quote.clientFee)}
        </p>
      </div>
    </div>
  )
}