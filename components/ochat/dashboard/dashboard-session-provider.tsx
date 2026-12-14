'use client'

import { useRouter } from 'next/navigation'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react'

import {
  clearStoredAuthToken,
  fetchCurrentUser,
  getCachedSession,
  getStoredAuthToken,
  setCachedSession,
  updateUserProfile,
  type OChatProfileMusic,
  type OChatUserPhoto,
  type OChatUserProfile,
  type OChatWallet,
} from '@/lib/auth-client'

type DashboardSessionContextValue = {
  user: OChatUserProfile | null
  wallet: OChatWallet | null
  isGuest: boolean
  isLoading: boolean
  refreshSession: () => Promise<void>
  saveProfile: (payload: {
    name?: string
    bio?: string
    gender?: 'BOY' | 'GIRL' | 'OTHER'
    avatarUrl?: string
    interests?: string[]
  }) => Promise<void>
  updatePhotos: (photos: OChatUserPhoto[]) => void
  updateProfileMusic: (music: OChatProfileMusic | null) => void
  logout: () => void
}

const DashboardSessionContext = createContext<DashboardSessionContextValue | null>(null)

export function useDashboardSession() {
  const ctx = useContext(DashboardSessionContext)
  if (!ctx) throw new Error('useDashboardSession must be used inside DashboardSessionProvider')
  return ctx
}

export function DashboardSessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [user, setUser] = useState<OChatUserProfile | null>(null)
  const [wallet, setWallet] = useState<OChatWallet | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const refreshSession = useCallback(async () => {
    const token = getStoredAuthToken()
    if (!token) {
      clearStoredAuthToken()
      setUser(null)
      setWallet(null)
      setIsLoading(false)
      router.replace('/signup')
      return
    }

    const cached = getCachedSession()
    if (cached?.user?.isAdultVerified) {
      setUser(cached.user)
      setWallet(cached.wallet)
    }

    try {
      const live = await fetchCurrentUser()
      if (live?.user && live.user.isAdultVerified) {
        setUser(live.user)
        setWallet(live.wallet)
      } else if (!getStoredAuthToken()) {
        setUser(null)
        setWallet(null)
        router.replace('/signup')
      } else if (live?.user && !live.user.isAdultVerified) {
        setUser(null)
        setWallet(null)
        router.replace('/signup')
      }
    } finally {
      setIsLoading(false)
    }
  }, [router])

  useEffect(() => {
    void refreshSession()
  }, [refreshSession])

  const saveProfile = useCallback(
    async (payload: {
      name?: string
      bio?: string
      gender?: 'BOY' | 'GIRL' | 'OTHER'
      avatarUrl?: string
      interests?: string[]
    }) => {
      const updated = await updateUserProfile(payload)
      setUser(updated.user)
      setWallet(updated.wallet)
    },
    [],
  )

  const updatePhotos = useCallback(
    (photos: OChatUserPhoto[]) => {
      setUser((prev) => {
        if (!prev) return prev
        const nextUser = { ...prev, photos }
        setCachedSession({ user: nextUser, wallet })
        return nextUser
      })
    },
    [wallet],
  )

  const updateProfileMusic = useCallback(
    (profileMusic: OChatProfileMusic | null) => {
      setUser((prev) => {
        if (!prev) return prev
        const nextUser = { ...prev, profileMusic }
        setCachedSession({ user: nextUser, wallet })
        return nextUser
      })
    },
    [wallet],
  )

  const logout = useCallback(() => {
    clearStoredAuthToken()
    setUser(null)
    setWallet(null)
    router.replace('/')
  }, [router])

  if (!user) {
    return (
      <div className="flex min-h-dvh flex-1 flex-col items-center justify-center gap-2 bg-canvas px-6 text-center">
        <span className="size-6 animate-spin rounded-full border-2 border-lavender border-t-transparent" />
        <p className="text-xs font-semibold text-ink-soft">
          {isLoading ? 'Verifying your OChat session...' : 'Redirecting to sign in...'}
        </p>
      </div>
    )
  }

  return (
    <DashboardSessionContext.Provider
      value={{
        user,
        wallet,
        isGuest: false,
        isLoading,
        refreshSession,
        saveProfile,
        updatePhotos,
        updateProfileMusic,
        logout,
      }}
    >
      {children}
    </DashboardSessionContext.Provider>
  )
}
