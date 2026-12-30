import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode
} from 'react'
import { Icon, type IconName } from './Icon'
import type { BookingStatus } from '../lib/types'
import { humanizeDb } from '../lib/errors'

export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(' ')
}

/* ---------------------------------- Button --------------------------------- */

type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'cream' | 'outline' | 'ghost' | 'danger' | 'success'
type ButtonSize = 'sm' | 'md' | 'lg'

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-container shadow-soft',
  secondary: 'bg-secondary text-on-secondary hover:bg-secondary/90 shadow-soft',
  soft: 'bg-surface-variant text-primary hover:bg-surface-high',
  cream: 'bg-on-brand text-brand hover:brightness-95 shadow-soft',
  outline: 'border border-hairline-strong bg-surface-lowest text-ink hover:border-primary/35 hover:bg-surface-low',
  ghost: 'text-primary hover:bg-surface-low',
  danger: 'bg-error text-white hover:bg-[#9d1515]',
  success: 'bg-success text-white hover:bg-[#245632]'
}

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] px-3.5 py-2 text-[13px] gap-1.5',
  md: 'min-h-[44px] px-5 py-2.5 text-sm gap-2',
  lg: 'min-h-[48px] px-6 py-3.5 text-[15px] gap-2'
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: IconName
  iconRight?: IconName
  block?: boolean
  loading?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  block,
  loading,
  className,
  children,
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center rounded-full font-body font-semibold transition-colors duration-state disabled:cursor-not-allowed disabled:opacity-45',
        buttonVariants[variant],
        buttonSizes[size],
        block && 'w-full',
        className
      )}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? (
        <Icon name="loader" size={size === 'sm' ? 15 : 18} className="animate-spin" />
      ) : (
        icon && <Icon name={icon} size={size === 'sm' ? 15 : 18} />
      )}
      {children}
      {iconRight && !loading && <Icon name={iconRight} size={size === 'sm' ? 15 : 18} />}
    </button>
  )
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName
  label: string
  variant?: 'ghost' | 'soft' | 'outline' | 'primary' | 'danger'
  size?: 'sm' | 'md'
}

export function IconButton({ icon, label, variant = 'soft', size = 'md', className, ...rest }: IconButtonProps) {
  const variants = {
    ghost: 'text-ink hover:bg-surface-low',
    soft: 'bg-surface-low text-primary hover:bg-surface-high',
    outline: 'border border-hairline-strong bg-surface-lowest text-ink hover:border-primary/35 hover:bg-surface-low',
    primary: 'bg-primary text-on-primary hover:bg-primary-container',
    danger: 'bg-error-container text-error hover:bg-[#ffc9c2]'
  }
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full transition-colors duration-state',
        size === 'sm' ? 'h-9 w-9' : 'h-11 w-11',
        variants[variant],
        className
      )}
      {...rest}
    >
      <Icon name={icon} size={size === 'sm' ? 16 : 18} />
    </button>
  )
}

/* ---------------------------------- Card ----------------------------------- */

export function Card({
  children,
  className,
  as: Tag = 'div',
  ...rest
}: {
  children: ReactNode
  className?: string
  as?: 'div' | 'article' | 'section' | 'li'
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={cn('surface-card', className)} {...rest}>
      {children}
    </Tag>
  )
}

/* --------------------------------- Badges ---------------------------------- */

const statusLabels: Record<BookingStatus, string> = {
  draft: 'In attesa di pagamento',
  open: 'Cerchiamo un operatore',
  assigned: 'Operatore assegnato',
  in_progress: 'Lavoro in corso',
  completed: 'Completato',
  disputed: 'In verifica',
  cancelled: 'Annullato'
}

const statusClasses: Record<BookingStatus, string> = {
  draft: 'bg-[#6E736B] text-white',
  open: 'bg-warning text-white',
  assigned: 'bg-[#1D4ED8] text-white',
  in_progress: 'bg-[#A8471F] text-white',
  completed: 'bg-success text-white',
  disputed: 'bg-error text-white',
  cancelled: 'bg-inverse-surface text-inverse-ink'
}

export function StatusPill({ status, className }: { status: BookingStatus; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none',
        statusClasses[status],
        className
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      {statusLabels[status]}
    </span>
  )
}

export function statusLabel(status: BookingStatus) {
  return statusLabels[status]
}

type Tone = 'neutral' | 'primary' | 'secondary' | 'success' | 'warning' | 'error' | 'info'

const tones: Record<Tone, string> = {
  neutral: 'bg-surface-high text-muted',
  primary: 'bg-surface-variant text-primary',
  secondary: 'bg-secondary-container text-on-secondary-container',
  success: 'bg-success/15 text-success',
  warning: 'bg-warning/15 text-warning',
  error: 'bg-error-container text-on-error-container',
  info: 'bg-info/15 text-info'
}

export function Badge({
  children,
  tone = 'neutral',
  icon,
  className
}: {
  children: ReactNode
  tone?: Tone
  icon?: IconName
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none',
        tones[tone],
        className
      )}
    >
      {icon && <Icon name={icon} size={13} />}
      {children}
    </span>
  )
}

/* -------------------------------- Sections --------------------------------- */

export function Section({
  title,
  icon,
  action,
  children,
  className,
  description
}: {
  title: string
  icon?: IconName
  action?: ReactNode
  children: ReactNode
  className?: string
  description?: string
}) {
  return (
    <section className={cn('flex flex-col gap-3', className)}>
      <div className="flex items-end justify-between gap-3">
        <div className="flex items-center gap-2">
          {icon && (
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-variant text-primary">
              <Icon name={icon} size={15} />
            </span>
          )}
          <div>
            <h2 className="font-body text-[15px] font-bold text-ink">{title}</h2>
            {description && <p className="text-[12px] text-muted">{description}</p>}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  back
}: {
  eyebrow?: string
  title: string
  subtitle?: string
  actions?: ReactNode
  back?: ReactNode
}) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-col gap-1.5">
        {back}
        {eyebrow && <span className="eyebrow text-secondary">{eyebrow}</span>}
        <h1 className="font-display text-[28px] font-semibold leading-[1.1] tracking-[-0.4px] text-ink sm:text-[34px]">
          {title}
        </h1>
        {subtitle && <p className="max-w-2xl text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

/* --------------------------------- Inputs ---------------------------------- */

export function Field({
  label,
  hint,
  children,
  required,
  className
}: {
  label: string
  hint?: string
  children: ReactNode
  required?: boolean
  className?: string
}) {
  return (
    <label className={cn('flex flex-col gap-1.5', className)}>
      <span className="text-[12px] font-semibold text-ink">
        {label}
        {required && <span className="ml-1 text-secondary">*</span>}
      </span>
      {children}
      {hint && <span className="text-[11px] leading-snug text-muted">{hint}</span>}
    </label>
  )
}

export function ChoiceChips<T extends string>({
  value,
  options,
  onChange,
  columns
}: {
  value: T
  options: { value: T; label: string; hint?: string; icon?: IconName }[]
  onChange: (value: T) => void
  columns?: number
}) {
  return (
    <div
      className="grid gap-2"
      style={{ gridTemplateColumns: `repeat(${columns ?? options.length}, minmax(0, 1fr))` }}
      role="radiogroup"
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-sm border px-2 py-2 text-center transition-colors duration-state',
              active
                ? 'border-primary bg-primary text-on-primary'
                : 'border-hairline-strong bg-surface-lowest text-ink hover:border-primary/40 hover:bg-surface-low'
            )}
          >
            {option.icon && <Icon name={option.icon} size={16} className={active ? 'text-on-primary' : 'text-primary'} />}
            <span className="text-[12px] font-semibold leading-tight">{option.label}</span>
            {option.hint && (
              <span className={cn('text-[10px] leading-tight', active ? 'text-on-primary/70' : 'text-muted')}>
                {option.hint}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/* -------------------------------- Feedback --------------------------------- */

export function Spinner({ label = 'Caricamento' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted" role="status">
      <Icon name="loader" size={18} className="animate-spin text-primary" />
      {label}…
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-sm bg-surface-high', className)} />
}

export function EmptyState({
  icon,
  title,
  description,
  action
}: {
  icon: IconName
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-md border border-dashed border-hairline-strong bg-surface-low px-6 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-variant text-primary">
        <Icon name={icon} size={22} />
      </span>
      <div className="space-y-1">
        <h3 className="font-body text-[15px] font-bold text-ink">{title}</h3>
        <p className="mx-auto max-w-sm text-[13px] text-muted">{description}</p>
      </div>
      {action}
    </div>
  )
}

/* ---------------------------------- Modal ---------------------------------- */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md'
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg'
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  if (!open) return null
  const widths = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl' }
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-inverse-surface/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'animate-fade-up max-h-[92vh] w-full overflow-y-auto rounded-t-lg border border-hairline bg-surface-lowest shadow-lift scroll-thin sm:rounded-lg',
          widths[size]
        )}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-hairline bg-surface-lowest/95 px-5 py-4 backdrop-blur">
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">{title}</h2>
            {description && <p className="mt-0.5 text-[12px] text-muted">{description}</p>}
          </div>
          <IconButton icon="close" label="Chiudi" variant="ghost" size="sm" onClick={onClose} />
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && (
          <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-hairline bg-surface-lowest/95 px-5 py-3 backdrop-blur">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

/* ---------------------------------- Stats ---------------------------------- */

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'primary'
}: {
  label: string
  value: string
  hint?: string
  icon: IconName
  tone?: 'primary' | 'secondary' | 'success' | 'warning' | 'info'
}) {
  const bars = {
    primary: 'bg-primary',
    secondary: 'bg-secondary',
    success: 'bg-success',
    warning: 'bg-warning',
    info: 'bg-info'
  }
  const tints = {
    primary: 'bg-surface-variant text-primary',
    secondary: 'bg-secondary-container text-secondary',
    success: 'bg-success/15 text-success',
    warning: 'bg-warning/15 text-warning',
    info: 'bg-info/15 text-info'
  }
  return (
    <div className="relative overflow-hidden rounded-md border border-hairline bg-surface-lowest p-4 shadow-card">
      <span className={cn('absolute inset-x-0 top-0 h-1', bars[tone])} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
          <p className="mt-1.5 whitespace-nowrap font-display text-[clamp(18px,4.4vw,26px)] font-semibold leading-none text-ink tabular-nums">
            {value}
          </p>
          {hint && <p className="mt-1 text-[11px] text-muted">{hint}</p>}
        </div>
        <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', tints[tone])}>
          <Icon name={icon} size={17} />
        </span>
      </div>
    </div>
  )
}

export function Progress({ value, tone = 'primary' }: { value: number; tone?: 'primary' | 'success' | 'warning' | 'error' }) {
  const colors = { primary: 'bg-primary', success: 'bg-success', warning: 'bg-warning', error: 'bg-error' }
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-high">
      <div className={cn('h-full rounded-full transition-all', colors[tone])} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

/* ---------------------------------- Toast ---------------------------------- */

type ToastTone = 'success' | 'error' | 'info'
interface ToastItem {
  id: string
  message: string
  tone: ToastTone
}

const ToastContext = createContext<{
  toast: (message: string, tone?: ToastTone) => void
}>({ toast: () => undefined })

export function useToast() {
  return useContext(ToastContext)
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const toast = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`
    const text = tone === 'error' ? humanizeDb(message) : message
    setItems((prev) => [...prev.slice(-1), { id, message: text, tone }])
    // Gli errori restano più a lungo: chi è poco pratico deve fare in tempo a leggerli.
    window.setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id))
    }, tone === 'error' ? 6000 : 3500)
  }, [])

  const value = useMemo(() => ({ toast }), [toast])
  const icons: Record<ToastTone, IconName> = {
    success: 'check-circle',
    error: 'alert-circle',
    info: 'info'
  }
  const colors: Record<ToastTone, string> = {
    success: 'bg-success text-white',
    error: 'bg-error text-white',
    info: 'bg-inverse-surface text-inverse-ink'
  }

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[90] flex flex-col items-center gap-2 px-4 sm:bottom-6 sm:items-end">
        {items.map((item) => (
          <div
            key={item.id}
            role={item.tone === 'error' ? 'alert' : 'status'}
            className={cn(
              'animate-fade-up pointer-events-auto flex w-full max-w-sm items-start gap-2 rounded-md px-4 py-3 text-[13px] font-medium shadow-lift',
              colors[item.tone]
            )}
          >
            <Icon name={icons[item.tone]} size={17} className="mt-0.5 shrink-0" />
            <span className="leading-snug">{item.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

/* --------------------------------- Helpers --------------------------------- */

export function moneyRow(label: string, value: string, strong = false, tone?: 'success' | 'secondary') {
  return (
    <div className="flex items-baseline justify-between gap-3 text-[13px]">
      <span className={strong ? 'font-semibold text-ink' : 'text-muted'}>{label}</span>
      <span
        className={cn(
          'font-mono tabular-nums',
          strong ? 'text-[15px] font-semibold text-ink' : 'text-ink',
          tone === 'success' && 'text-success',
          tone === 'secondary' && 'text-secondary'
        )}
      >
        {value}
      </span>
    </div>
  )
}