import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { backend } from '../lib/backend'
import { Badge, Card, PageHeader, Skeleton } from '../components/ui'
import { Icon } from '../components/Icon'

export default function CountryPage() {
  const operators = useQuery({
    queryKey: ['public-operators'],
    queryFn: () => backend.publicOperators()
  })
  // Prima i verificati, poi chi ha chiuso più lavori.
  const list = [...(operators.data ?? [])].sort(
    (a, b) => Number(b.verified) - Number(a.verified) || b.jobsDone - a.jobsDone
  )
  const verifiedCount = list.filter((operator) => operator.verified).length

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-8">
      <PageHeader
        eyebrow="Rete di Solco"
        title="Chi lavora con Solco"
        subtitle={
          operators.data
            ? `${list.length} ${list.length === 1 ? 'operatore' : 'operatori'} in rete, ${verifiedCount} con documenti verificati. Interventi chiusi e valutazioni dei clienti: nessun indirizzo, solo reputazione.`
            : 'Interventi chiusi e valutazioni dei clienti: nessun indirizzo, solo reputazione.'
        }
        actions={
          <Link to="/login" className="link-quiet text-[13px]">
            Accedi
          </Link>
        }
      />

      {operators.isLoading && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {operators.isError && (
          <Card className="p-4 text-[12px] text-muted sm:col-span-2">
            Elenco non disponibile in questo momento: riprova tra poco.
          </Card>
        )}
        {operators.data && list.length === 0 && (
          <Card className="p-4 text-[12px] text-muted sm:col-span-2">Nessun operatore ancora in rete.</Card>
        )}
        {list.map((operator) => (
          <Card key={operator.name} className="flex flex-col gap-2 p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[14px] font-bold text-ink">{operator.name}</p>
              {operator.verified ? (
                <Badge tone="success" icon="shield">
                  Verificato
                </Badge>
              ) : (
                <Badge tone="neutral">Documenti in verifica</Badge>
              )}
            </div>
            <p className="text-[12px] text-muted">
              {operator.jobsDone === 0
                ? 'Nuovo in rete'
                : `${operator.jobsDone} ${operator.jobsDone === 1 ? 'intervento concluso' : 'interventi conclusi'}`}
              {operator.rating != null
                ? ` · ★ ${operator.rating.toFixed(1).replace('.', ',')} (${operator.reviews} ${operator.reviews === 1 ? 'recensione' : 'recensioni'})`
                : ''}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {operator.services.map((service) => (
                <span key={service} className="rounded-full bg-surface-variant px-2.5 py-1 text-[10px] font-semibold text-primary">
                  {service}
                </span>
              ))}
            </div>
          </Card>
        ))}
      </div>

      <p className="flex items-center gap-2 text-[11px] text-muted">
        <Icon name="shield" size={14} />
        Per privacy non pubblichiamo indirizzi né coordinate: la posizione esatta si condivide solo dentro un lavoro
        accettato.
      </p>
    </div>
  )
}