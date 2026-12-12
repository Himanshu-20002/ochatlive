'use client'

import { useRouter } from 'next/navigation'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react'

import {
  clearStoredAuthToken,
  fetchCurrentUser,
  getCachedSession,
  getStoredAuthToken,
  updateUserProfile,
  type OChatUserProfile,
  type OChatWallet,
} from '@/lib/auth-client'

type DashboardSessionContextValue = {
  user: OChatUserProfile | null
  wallet: OChatWallet | null
  isGuest: boolean
  isLoading: boolean
  refreshSession: () => Promise<void>
  saveProfile: (payload: { name?: string; bio?: string; gender?: 'BOY' | 'GIRL' | 'OTHER' }) => Promise<void>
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
  const [user, setUser] = useState<OChatUserProfile | null>(() => getCachedSession()?.user ?? null)
  const [wallet, setWallet] = useState<OChatWallet | null>(() => getCachedSession()?.wallet ?? null)
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getStoredAuthToken()))

  const refreshSession = useCallback(async () => {
    const token = getStoredAuthToken()
    if (!token) {
      setUser(null)
      setWallet(null)
      setIsLoading(false)
      return
    }
    try {
      const live = await fetchCurrentUser()
      if (live) {
        setUser(live.user)
        setWallet(live.wallet)
      } else {
        setUser(null)
        setWallet(null)
      }
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void refreshSession()
  }, [refreshSession])

  const saveProfile = useCallback(
    async (payload: { name?: string; bio?: string; gender?: 'BOY' | 'GIRL' | 'OTHER' }) => {
      const updated = await updateUserProfile(payload)
      setUser(updated.user)
      setWallet(updated.wallet)
    },
    [],
  )

  const logout = useCallback(() => {
    clearStoredAuthToken()
    setUser(null)
    setWallet(null)
    router.push('/')
  }, [router])

  return (
    <DashboardSessionContext.Provider
      value={{
        user,
        wallet,
        isGuest: !user,
        isLoading,
        refreshSession,
        saveProfile,
        logout,
      }}
    >
      {children}
    </DashboardSessionContext.Provider>
  )
}
