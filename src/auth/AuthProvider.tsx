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
import type { Profile, Role } from '../lib/types'

interface AuthCtx {
  profile: Profile | null
  loading: boolean
  isDemo: boolean
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
  refresh: () => Promise<void>
}

const Ctx = createContext<AuthCtx>({
  profile: null,
  loading: true,
  isDemo,
  signIn: async () => null,
  signOut: async () => undefined,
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

  const value = useMemo(
    () => ({ profile, loading, isDemo, signIn, signOut, refresh }),
    [profile, loading, signIn, signOut, refresh]
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}