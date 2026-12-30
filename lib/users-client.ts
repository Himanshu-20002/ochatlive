import {
  API_BASE_URL,
  getStoredAuthToken,
  type OChatProfileMusic,
  type OChatWallet,
  type OfficialTier,
} from './auth-client'

export type ConnectionKind = 'LOVER' | 'FRIEND' | 'BRO' | 'SIS' | 'BRO_SIS'

export type SocialPersonSummary = {
  id: string
  name: string
  avatarUrl: string
  zone: string
}

export type UserConnectionItem = {
  id: string
  kind: ConnectionKind
  sender: SocialPersonSummary
  receiver: SocialPersonSummary
  peer: SocialPersonSummary
  createdAt: string
}

export type PendingConnectionRequest = {
  id: string
  kind: ConnectionKind
  sender: SocialPersonSummary
  receiver: SocialPersonSummary
  createdAt: string
}

export type ReceivedGiftItem = {
  id: string
  giftName: string
  giftEmoji: string
  coins: number
  source: string
  sender: SocialPersonSummary
  receiver: SocialPersonSummary
  createdAt: string
}

export type UserSocialShowcase = {
  connections: UserConnectionItem[]
  maxConnections: number
  pendingRequests: PendingConnectionRequest[]
  gifts: ReceivedGiftItem[]
  totalGiftsReceived: number
}

export const PROFILE_GIFT_CATALOG = [
  { id: 'rose', name: 'Rose', emoji: '🌹', coins: 10 },
  { id: 'heart', name: 'Love Heart', emoji: '💖', coins: 20 },
  { id: 'bouquet', name: 'Bouquet', emoji: '💐', coins: 50 },
  { id: 'crown', name: 'Royal Crown', emoji: '👑', coins: 100 },
  { id: 'ring', name: 'Diamond Ring', emoji: '💍', coins: 250 },
] as const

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
  officialTier?: OfficialTier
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

export async function fetchUserSocialShowcase(userId: string): Promise<UserSocialShowcase> {
  const token = getStoredAuthToken()
  if (!token) {
    return {
      connections: [],
      maxConnections: 4,
      pendingRequests: [],
      gifts: [],
      totalGiftsReceived: 0,
    }
  }

  const res = await fetch(`${API_BASE_URL}/api/v1/users/${encodeURIComponent(userId)}/social`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? 'Could not load connections & gifts')
  }
  return {
    connections: (data.connections ?? []) as UserConnectionItem[],
    maxConnections: Number(data.maxConnections ?? 4),
    pendingRequests: (data.pendingRequests ?? []) as PendingConnectionRequest[],
    gifts: (data.gifts ?? []) as ReceivedGiftItem[],
    totalGiftsReceived: Number(data.totalGiftsReceived ?? 0),
  }
}

export async function sendConnectionRequest(
  userId: string,
  kind: ConnectionKind,
): Promise<{ ok: boolean; requestId: string; kind: ConnectionKind }> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to send a connection request')

  const res = await fetch(
    `${API_BASE_URL}/api/v1/users/${encodeURIComponent(userId)}/connection-request`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ kind }),
    },
  )
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? 'Could not send connection request')
  }
  return data
}

export async function respondToConnectionRequest(
  connectionId: string,
  action: 'accept' | 'decline',
): Promise<{ ok: boolean; accepted: boolean }> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to respond')

  const res = await fetch(
    `${API_BASE_URL}/api/v1/connections/${encodeURIComponent(connectionId)}/respond`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action }),
    },
  )
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? 'Could not respond to connection request')
  }
  return data
}

export async function removeConnection(connectionId: string): Promise<void> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to manage connections')

  const res = await fetch(`${API_BASE_URL}/api/v1/connections/${encodeURIComponent(connectionId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? 'Could not remove connection')
  }
}

export async function reorderConnections(order: string[]): Promise<void> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to reorder connections')

  const res = await fetch(`${API_BASE_URL}/api/v1/connections/reorder`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ order }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? 'Could not save connection order')
  }
}

export async function sendProfileGift(
  userId: string,
  giftId: string,
): Promise<{
  ok: boolean
  giftId: string
  giftName: string
  giftEmoji: string
  coins: number
  wallet: OChatWallet
}> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to send gifts')

  const res = await fetch(`${API_BASE_URL}/api/v1/users/${encodeURIComponent(userId)}/gift`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ giftId }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? 'Could not send gift')
  }
  return data
}

export type VipTierId = 'BASIC' | 'PREMIUM' | 'VIP_PRO'

export const VIP_PLAN_OPTIONS: {
  id: VipTierId
  name: string
  rank: number
  priceInr: number
  coinCost: number
  popular?: boolean
  perks: string[]
}[] = [
  {
    id: 'BASIC',
    name: 'Basic VIP',
    rank: 1,
    priceInr: 99,
    coinCost: 200,
    perks: ['Golden VIP badge on Profile & Chats', 'Highlighted presence in DMs'],
  },
  {
    id: 'PREMIUM',
    name: 'Premium VIP',
    rank: 2,
    priceInr: 299,
    coinCost: 500,
    popular: true,
    perks: ['All Basic VIP perks', '+25% Mission XP boost', 'Golden prestige aura on chats'],
  },
  {
    id: 'VIP_PRO',
    name: 'VIP Pro',
    rank: 3,
    priceInr: 499,
    coinCost: 1000,
    perks: ['All Premium VIP perks', 'Royal VIP Pro crown everywhere', 'Priority room spotlight'],
  },
]

export async function upgradeVipTier(
  tier: VipTierId,
): Promise<{ ok: boolean; subscriptionTier: VipTierId; wallet: OChatWallet }> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to upgrade to VIP')

  const res = await fetch(`${API_BASE_URL}/api/v1/economy/vip/upgrade`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ tier }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? 'Could not complete VIP upgrade')
  }
  return data as { ok: boolean; subscriptionTier: VipTierId; wallet: OChatWallet }
}

export type SocialUserItem = {
  id: string
  numericId: number
  name: string
  avatarUrl: string | null
  gender: string
  level: number
  officialTier: OfficialTier
  subscriptionTier: string
  bio: string | null
  online: boolean
  isSelf: boolean
  isFollowing: boolean
  followsYou: boolean
  visitedAt?: string
  visitCount?: number
}

export type SocialUserPage = {
  items: SocialUserItem[]
  nextCursor: string | null
}

async function fetchSocialList(
  path: string,
  opts?: { limit?: number; cursor?: string | null; q?: string; signal?: AbortSignal },
): Promise<SocialUserPage> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to view this list')

  const params = new URLSearchParams()
  if (opts?.limit) params.set('limit', String(opts.limit))
  if (opts?.cursor) params.set('cursor', opts.cursor)
  if (opts?.q) params.set('q', opts.q)
  const qs = params.toString()

  const res = await fetch(`${API_BASE_URL}${path}${qs ? `?${qs}` : ''}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: opts?.signal,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? 'Could not load users')
  }
  return {
    items: Array.isArray(data.items) ? (data.items as SocialUserItem[]) : [],
    nextCursor: typeof data.nextCursor === 'string' ? data.nextCursor : null,
  }
}

export function fetchUserFollowing(
  userId: string,
  opts?: { limit?: number; cursor?: string | null; signal?: AbortSignal },
): Promise<SocialUserPage> {
  return fetchSocialList(`/api/v1/users/${encodeURIComponent(userId)}/following`, opts)
}

export function fetchUserFollowers(
  userId: string,
  opts?: { limit?: number; cursor?: string | null; signal?: AbortSignal },
): Promise<SocialUserPage> {
  return fetchSocialList(`/api/v1/users/${encodeURIComponent(userId)}/followers`, opts)
}

export function fetchMyVisitors(opts?: {
  limit?: number
  cursor?: string | null
  signal?: AbortSignal
}): Promise<SocialUserPage> {
  return fetchSocialList('/api/v1/users/me/visitors', opts)
}

export function fetchDiscoverUsers(opts?: {
  limit?: number
  cursor?: string | null
  q?: string
  signal?: AbortSignal
}): Promise<SocialUserPage> {
  return fetchSocialList('/api/v1/users/discover', opts)
}

export type AdminOfficialUser = {
  id: string
  numericId: number
  name: string
  avatarUrl: string | null
  level: number
  officialTier: 'NONE' | 'INTERNAL' | 'EXTERNAL'
  purchasedGoldCoins: number
}

export async function fetchExternalOfficials(): Promise<AdminOfficialUser[]> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Unauthorized')
  const res = await fetch(`${API_BASE_URL}/api/v1/admin/officials`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? 'Could not load external officials')
  return Array.isArray(data.users) ? (data.users as AdminOfficialUser[]) : []
}

export async function lookupUserForOfficial(
  query: string,
  signal?: AbortSignal,
): Promise<AdminOfficialUser[]> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Unauthorized')
  const q = query.trim()
  if (!q) return []
  const res = await fetch(
    `${API_BASE_URL}/api/v1/admin/users/lookup?q=${encodeURIComponent(q)}`,
    { headers: { Authorization: `Bearer ${token}` }, signal },
  )
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? 'Could not search users')
  return Array.isArray(data.users) ? (data.users as AdminOfficialUser[]) : []
}

export async function promoteUserToExternalOfficial(userId: string): Promise<AdminOfficialUser> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Unauthorized')
  const res = await fetch(
    `${API_BASE_URL}/api/v1/admin/users/${encodeURIComponent(userId)}/promote-external`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    },
  )
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? 'Could not promote user')
  return data.user as AdminOfficialUser
}

export async function revokeExternalOfficial(userId: string): Promise<AdminOfficialUser> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Unauthorized')
  const res = await fetch(
    `${API_BASE_URL}/api/v1/admin/users/${encodeURIComponent(userId)}/revoke-external`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    },
  )
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? 'Could not remove official status')
  return data.user as AdminOfficialUser
}
