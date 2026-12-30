import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { backend } from '../lib/backend'
import { fileToDataUrl } from '../lib/photos'
import { Icon } from './Icon'
import { IconButton, Spinner, useToast } from './ui'

export function PhotoThumb({
  path,
  alt = 'Foto',
  className = 'h-16 w-20',
  onRemove
}: {
  path: string
  alt?: string
  className?: string
  onRemove?: () => void
}) {
  const { data: url, isLoading } = useQuery({
    queryKey: ['photo', path],
    queryFn: () => backend.photos.sign(path),
    staleTime: 30 * 60 * 1000
  })
  return (
    <div className={`group relative shrink-0 overflow-hidden rounded-sm bg-surface-high ${className}`}>
      {isLoading ? (
        <div className="flex h-full w-full items-center justify-center">
          <Icon name="loader" size={16} className="animate-spin text-muted" />
        </div>
      ) : url ? (
        <img src={url} alt={alt} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-muted">
          <Icon name="image" size={18} />
        </div>
      )}
      {onRemove && (
        <button
          type="button"
          aria-label="Rimuovi foto"
          onClick={onRemove}
          className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-inverse-surface/80 text-inverse-ink transition-opacity focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
        >
          <Icon name="close" size={13} />
        </button>
      )}
    </div>
  )
}

export function PhotoInput({
  paths,
  onChange,
  folder,
  label = 'Aggiungi foto',
  max = 3,
  allowOffline = false
}: {
  paths: string[]
  onChange: (paths: string[]) => void
  folder: string
  label?: string
  max?: number
  /** Senza rete salva la foto sul telefono: verrà caricata alla sincronizzazione. */
  allowOffline?: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const { toast } = useToast()

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return
    setBusy(true)
    try {
      const uploaded: string[] = []
      const offline = allowOffline && typeof navigator !== 'undefined' && !navigator.onLine
      for (const file of Array.from(files).slice(0, max - paths.length)) {
        uploaded.push(offline ? await fileToDataUrl(file) : await backend.photos.upload(file, folder))
      }
      onChange([...paths, ...uploaded])
      if (offline) toast('Senza rete: foto salvata sul telefono, verrà caricata al ritorno del segnale.', 'info')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Caricamento foto non riuscito.', 'error')
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {paths.map((path) => (
          <PhotoThumb
            key={path}
            path={path}
            onRemove={() => onChange(paths.filter((p) => p !== path))}
          />
        ))}
        {paths.length < max && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="flex h-16 w-20 flex-col items-center justify-center gap-1 rounded-sm border border-dashed border-hairline-strong bg-surface-low text-muted transition-colors hover:border-primary hover:text-primary disabled:opacity-50"
          >
            {busy ? <Icon name="loader" size={18} className="animate-spin" /> : <Icon name="camera" size={18} />}
            <span className="text-[10px] font-semibold">{busy ? 'Carico…' : label}</span>
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple={max - paths.length > 1}
        className="hidden"
        onChange={(e) => void handleFiles(e.target.files)}
      />
      <p className="text-[11px] text-muted">
        Foto geolocalizzabile dal telefono, compressa prima dell’invio. {paths.length}/{max} allegate.
      </p>
    </div>
  )
}

export function PhotoStrip({ paths, empty = 'Nessuna foto allegata' }: { paths: string[]; empty?: string }) {
  if (!paths.length) {
    return (
      <div className="flex items-center gap-2 rounded-sm border border-dashed border-hairline-strong bg-surface-low px-3 py-2 text-[12px] text-muted">
        <Icon name="image" size={15} />
        {empty}
      </div>
    )
  }
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 scroll-thin">
      {paths.map((path) => (
        <PhotoThumb key={path} path={path} className="h-20 w-28" />
      ))}
    </div>
  )
}