import { API_BASE_URL, getStoredAuthToken, type OChatProfileMusic } from './auth-client'

export type PublicUserProfileCard = {
  id: string
  numericId: number
  name: string
  avatarUrl: string
  age: number | null
  gender: 'BOY' | 'GIRL' | 'OTHER'
  bio: string | null
  zone: string
  interests: string[]
  level: number
  isHost: boolean
  subscriptionTier: string
  followersCount: number
  followingCount: number
  visitorsCount?: number
  photosCount: number
  photos: { id: string; url: string; likesCount: number }[]
  profileMusic: OChatProfileMusic | null
  online: boolean
  isSelf: boolean
  isFollowing: boolean
  followsMe: boolean
}

export type FollowToggleResponse = {
  isFollowing: boolean
  followsMe: boolean
  followersCount: number
  myFollowingCount: number
}

const CARD_CACHE_TTL_MS = 30_000
const cardCache = new Map<string, { expiresAt: number; data: PublicUserProfileCard }>()
const inflightCardFetches = new Map<string, Promise<PublicUserProfileCard>>()

export function getCachedUserProfileCard(userId: string): PublicUserProfileCard | null {
  const entry = cardCache.get(userId)
  if (!entry) return null
  if (entry.expiresAt <= Date.now()) {
    cardCache.delete(userId)
    return null
  }
  return entry.data
}

export function invalidateUserProfileCard(userId: string) {
  cardCache.delete(userId)
}

export async function fetchUserProfileCard(
  userId: string,
  options?: { force?: boolean },
): Promise<PublicUserProfileCard> {
  if (!options?.force) {
    const cached = getCachedUserProfileCard(userId)
    if (cached) return cached
  }

  const inflight = inflightCardFetches.get(userId)
  if (inflight) return inflight

  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to view profiles')

  const promise = (async () => {
    const res = await fetch(`${API_BASE_URL}/api/v1/users/${encodeURIComponent(userId)}/card`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.profile) {
      throw new Error(data.error ?? 'Could not load profile')
    }
    const profile = data.profile as PublicUserProfileCard
    cardCache.set(userId, { expiresAt: Date.now() + CARD_CACHE_TTL_MS, data: profile })
    return profile
  })().finally(() => {
    inflightCardFetches.delete(userId)
  })

  inflightCardFetches.set(userId, promise)
  return promise
}

export async function followUser(userId: string): Promise<FollowToggleResponse> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to follow users')

  const res = await fetch(`${API_BASE_URL}/api/v1/users/${encodeURIComponent(userId)}/follow`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? 'Could not follow user')
  }

  const cached = getCachedUserProfileCard(userId)
  if (cached) {
    cardCache.set(userId, {
      expiresAt: Date.now() + CARD_CACHE_TTL_MS,
      data: {
        ...cached,
        isFollowing: true,
        followsMe: Boolean(data.followsMe),
        followersCount: data.followersCount,
      },
    })
  }

  return data as FollowToggleResponse
}

export async function unfollowUser(userId: string): Promise<FollowToggleResponse> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to unfollow users')

  const res = await fetch(`${API_BASE_URL}/api/v1/users/${encodeURIComponent(userId)}/follow`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? 'Could not unfollow user')
  }

  const cached = getCachedUserProfileCard(userId)
  if (cached) {
    cardCache.set(userId, {
      expiresAt: Date.now() + CARD_CACHE_TTL_MS,
      data: {
        ...cached,
        isFollowing: false,
        followsMe: Boolean(data.followsMe),
        followersCount: data.followersCount,
      },
    })
  }

  return data as FollowToggleResponse
}
