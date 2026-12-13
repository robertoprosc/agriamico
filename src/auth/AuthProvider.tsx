import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { backend, isDemo } from '../lib/backend'
import { supabase } from '../lib/supabase'
import type { Profile, Role } from '../lib/types'

interface AuthCtx {
  profile: Profile | null
  loading: boolean
  isDemo: boolean
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
  resetPassword: (email: string) => Promise<string | null>
  refresh: () => Promise<void>
}

const Ctx = createContext<AuthCtx>({
  profile: null,
  loading: true,
  isDemo,
  signIn: async () => null,
  signOut: async () => undefined,
  resetPassword: async () => 'Non disponibile.',
  refresh: async () => undefined
})

export const useAuth = () => useContext(Ctx)

export function homeForRole(role: Role) {
  if (role === 'contoterzista') return '/o'
  if (role === 'admin') return '/a'
  return '/c'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const queryClient = useQueryClient()

  const refresh = useCallback(async () => {
    const next = await backend.auth.getProfile()
    setProfile(next)
  }, [])

  useEffect(() => {
    let alive = true
    backend.auth
      .getProfile()
      .then((next) => {
        if (alive) setProfile(next)
      })
      .catch(() => {
        if (alive) setProfile(null)
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { error } = await backend.auth.signIn(email, password)
      if (error) return error
      queryClient.clear()
      const next = await backend.auth.getProfile()
      setProfile(next)
      return next ? null : 'Profilo non configurato: contatta l’amministratore.'
    },
    [queryClient]
  )

  const signOut = useCallback(async () => {
    await backend.auth.signOut()
    queryClient.clear()
    setProfile(null)
  }, [queryClient])

  const resetPassword = useCallback(async (email: string) => {
    if (isDemo) return `Nella demo la password è ${'demo1234'}: non serve reimpostarla.`
    if (!supabase) return 'Supabase non configurato.'
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`
    })
    return error ? error.message : null
  }, [])

  const value = useMemo(
    () => ({ profile, loading, isDemo, signIn, signOut, resetPassword, refresh }),
    [profile, loading, signIn, signOut, resetPassword, refresh]
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}