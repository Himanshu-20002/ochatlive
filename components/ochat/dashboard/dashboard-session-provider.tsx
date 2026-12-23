'use client'

import { useRouter } from 'next/navigation'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react'

import {
  clearStoredAuthToken,
  fetchCurrentUser,
  getCachedSession,
  getStoredAuthToken,
  saveProfileToVault,
  setCachedSession,
  updateUserProfile,
  type OChatProfileMusic,
  type OChatUserPhoto,
  type OChatUserProfile,
  type OChatWallet,
} from '@/lib/auth-client'
import {
  disconnectDmSocket,
  fetchConversations,
  fetchLivePresence,
  getDmSocket,
  type LivePresenceSnapshot,
} from '@/lib/chat-client'

const EMPTY_LIVE_PRESENCE: LivePresenceSnapshot = {
  activeNowCount: 1,
  activeUsers: [],
  rooms: {},
}

type DashboardSessionContextValue = {
  user: OChatUserProfile | null
  wallet: OChatWallet | null
  isGuest: boolean
  isLoading: boolean
  unreadChatCount: number
  livePresence: LivePresenceSnapshot
  setUnreadChatCount: (count: number) => void
  updateWallet: (wallet: OChatWallet) => void
  syncRewards: (payload: { wallet: OChatWallet; xp: number; level: number }) => void
  refreshSession: () => Promise<void>
  saveProfile: (payload: {
    name?: string
    bio?: string
    avatarUrl?: string
    zone?: string
    interests?: string[]
  }) => Promise<void>
  updatePhotos: (photos: OChatUserPhoto[]) => void
  updateProfileMusic: (music: OChatProfileMusic | null) => void
  updateFollowingCount: (followingCount: number) => void
  updateSubscriptionTier: (tier: string, wallet: OChatWallet) => void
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
  const [unreadChatCount, setUnreadChatCount] = useState(0)
  const [livePresence, setLivePresence] = useState<LivePresenceSnapshot>(EMPTY_LIVE_PRESENCE)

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

  // Sync live unread chat count & maintain DM Socket.IO presence while in dashboard
  useEffect(() => {
    if (!user) return
    let active = true
    fetchConversations()
      .then((res) => {
        if (active) setUnreadChatCount(res.totalUnread)
      })
      .catch(() => {})

    fetchLivePresence()
      .then((snap) => {
        if (active) setLivePresence(snap)
      })
      .catch(() => {})

    const socket = getDmSocket()
    const onNewMessage = (payload: { message?: { senderId?: string | null } }) => {
      if (payload?.message?.senderId && payload.message.senderId !== user.id) {
        setUnreadChatCount((prev) => prev + 1)
      }
    }
    const onPresenceSummary = (snap: LivePresenceSnapshot) => {
      if (active && snap) setLivePresence(snap)
    }
    const onProfileStats = (payload: { followersCount?: number; visitorsCount?: number }) => {
      if (!active || !payload) return
      setUser((prev) => {
        if (!prev) return prev
        const nextUser = {
          ...prev,
          ...(typeof payload.followersCount === 'number'
            ? { followersCount: payload.followersCount }
            : {}),
          ...(typeof payload.visitorsCount === 'number'
            ? { visitorsCount: payload.visitorsCount }
            : {}),
        }
        setCachedSession({ user: nextUser, wallet })
        return nextUser
      })
    }
    socket?.on('dm:new_message', onNewMessage)
    socket?.on('presence:summary', onPresenceSummary)
    socket?.on('profile:stats', onProfileStats)

    return () => {
      active = false
      socket?.off('dm:new_message', onNewMessage)
      socket?.off('presence:summary', onPresenceSummary)
      socket?.off('profile:stats', onProfileStats)
    }
  }, [user?.id])

  const saveProfile = useCallback(
    async (payload: {
      name?: string
      bio?: string
      avatarUrl?: string
      zone?: string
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

  const updateWallet = useCallback(
    (nextWallet: OChatWallet) => {
      setWallet(nextWallet)
      if (user) {
        setCachedSession({ user, wallet: nextWallet })
      }
    },
    [user],
  )

  const syncRewards = useCallback(
    ({ wallet: nextWallet, xp, level }: { wallet: OChatWallet; xp: number; level: number }) => {
      setWallet(nextWallet)
      setUser((prev) => {
        if (!prev) return prev
        const nextUser = { ...prev, xp, level }
        setCachedSession({ user: nextUser, wallet: nextWallet })
        return nextUser
      })
    },
    [],
  )

  const updateFollowingCount = useCallback(
    (followingCount: number) => {
      setUser((prev) => {
        if (!prev) return prev
        const nextUser = { ...prev, followingCount }
        setCachedSession({ user: nextUser, wallet })
        return nextUser
      })
    },
    [wallet],
  )

  const updateSubscriptionTier = useCallback((subscriptionTier: string, nextWallet: OChatWallet) => {
    setWallet(nextWallet)
    setUser((prev) => {
      if (!prev) return prev
      const nextUser = { ...prev, subscriptionTier }
      setCachedSession({ user: nextUser, wallet: nextWallet })
      return nextUser
    })
  }, [])

  const logout = useCallback(() => {
    const token = getStoredAuthToken()
    if (user && token) {
      saveProfileToVault(user, token)
    }
    disconnectDmSocket()
    clearStoredAuthToken()
    setUser(null)
    setWallet(null)
    router.replace('/signup')
  }, [router, user])

  if (!user) {
    return (
      <div className="flex min-h-dvh flex-1 flex-col items-center justify-center gap-2 bg-canvas px-6 text-center">
        <span className="size-6 animate-spin rounded-full border-2 border-lavender border-t-transparent" />
        <p className="text-xs font-semibold text-ink-soft">
          {isLoading ? 'Verifying your OchatLive session...' : 'Redirecting to sign in...'}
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
        unreadChatCount,
        livePresence,
        setUnreadChatCount,
        updateWallet,
        syncRewards,
        refreshSession,
        saveProfile,
        updatePhotos,
        updateProfileMusic,
        updateFollowingCount,
        updateSubscriptionTier,
        logout,
      }}
    >
      {children}
    </DashboardSessionContext.Provider>
  )
}
