import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const hasSupabase = Boolean(
  url && anonKey && (url.startsWith('https://') || url.startsWith('http://'))
)

export const supabase = hasSupabase
  ? createClient(url as string, anonKey as string, {
      auth: { persistSession: true, autoRefreshToken: true }
    })
  : null

export const mapTilesUrl =
  (import.meta.env.VITE_MAP_TILES_URL as string | undefined) ??
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'