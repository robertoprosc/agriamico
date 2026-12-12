import { hasSupabase } from './supabase'
import { demoBackend } from './demoDb'
import { supabaseBackend } from './supabaseBackend'
import type { Backend } from './backendTypes'

export const backend: Backend = hasSupabase ? supabaseBackend : demoBackend
export const isDemo = backend.kind === 'demo'
export type { Backend }