import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { backend } from '../lib/backend'
import { dateTimeIt } from '../lib/format'
import { Button, Card, EmptyState, PageHeader, Skeleton } from '../components/ui'
import { Icon, type IconName } from '../components/Icon'

const ICONS: Record<string, IconName> = {
  accepted: 'check-circle',
  assigned: 'user',
  started: 'tractor',
  completed: 'check-circle',
  approved: 'shield',
  disputed: 'alert-triangle',
  resolved: 'scale',
  cancelled: 'close',
  surcharge: 'euro',
  surcharge_accepted: 'euro',
  surcharge_rejected: 'euro',
  invoice: 'file'
}

export default function NotificationsPage() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const list = useQuery({ queryKey: ['notifications'], queryFn: () => backend.notifications.list() })
  const unread = useQuery({ queryKey: ['notifications-unread'], queryFn: () => backend.notifications.unreadCount() })

  if (!profile) return null
  const base =
    profile.role === 'committente' ? '/c/bookings/' : profile.role === 'contoterzista' ? '/o/jobs/' : '/a/bookings/'

  const open = async (id: string, bookingId: string | null) => {
    await backend.notifications.markRead(id)
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications-unread'] })
    ])
    if (bookingId) navigate(`${base}${bookingId}`)
  }

  const markAll = async () => {
    await backend.notifications.markAllRead()
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications-unread'] })
    ])
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Attività"
        title="Notifiche"
        subtitle="Cosa è cambiato nei tuoi interventi. Si aggiornano da sole ogni mezzo minuto."
        actions={
          <Button
            variant="outline"
            size="sm"
            icon="check"
            disabled={!unread.data}
            onClick={() => void markAll()}
          >
            Segna tutte come lette
          </Button>
        }
      />

      {list.isLoading && (
        <div className="flex flex-col gap-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      )}

      {!list.isLoading && (list.data ?? []).length === 0 && (
        <EmptyState
          icon="bell"
          title="Nessuna notifica"
          description="Quando qualcuno accetta, completa o approva un lavoro, lo trovi qui."
        />
      )}

      <div className="flex flex-col gap-2">
        {(list.data ?? []).map((notification) => (
          <button
            key={notification.id}
            type="button"
            onClick={() => void open(notification.id, notification.bookingId)}
            className="surface-card flex items-start gap-3 p-3 text-left transition-colors hover:bg-surface-low sm:p-4"
          >
            <span
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                notification.readAt ? 'bg-surface-variant text-muted' : 'bg-primary text-on-primary'
              }`}
            >
              <Icon name={ICONS[notification.type] ?? 'bell'} size={17} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className={`text-[13px] font-bold ${notification.readAt ? 'text-muted' : 'text-ink'}`}>
                  {notification.title}
                </span>
                {!notification.readAt && <span className="h-1.5 w-1.5 rounded-full bg-secondary" aria-label="Non letta" />}
              </span>
              {notification.body && <span className="mt-0.5 block text-[12px] leading-relaxed text-muted">{notification.body}</span>}
              <span className="mt-1 block text-[10px] text-muted">{dateTimeIt(notification.createdAt)}</span>
            </span>
            <Icon name="chevron-right" size={16} className="mt-2 shrink-0 text-muted" />
          </button>
        ))}
      </div>
    </div>
  )
}