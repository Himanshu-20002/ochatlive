import { API_BASE_URL, getStoredAuthToken } from './auth-client'

export type RoomEventSummary = {
  id: string
  title: string
  subtitle: string
  tag: string
  timeLabel: string
}

export type RoomHostSummary = {
  id: string
  numericId: number
  name: string
  avatarUrl: string
  officialTier: 'NONE' | 'INTERNAL' | 'EXTERNAL'
  level: number
}

export type RoomProfileDetail = {
  id: string
  roomCode: string
  title: string
  type: 'OFFICIAL' | 'GAME_PARTY' | 'BLIND_DATE' | 'CUSTOM'
  isOfficial: boolean
  avatarUrl: string
  coverUrl: string
  announcement: string
  tags: string[]
  country: string
  language: string
  level: number
  xp: number
  nextLevelXp: number
  followersCount: number
  liveCount: number
  badges: string[]
  theme: string
  maxSeats: number
  isLive: boolean
  createdAt: string
  updatedAt: string
  host: RoomHostSummary | null
  isFollowed: boolean
  canEdit: boolean
  canEditDp: boolean
  events: RoomEventSummary[]
}

export type RoomFollowerItem = {
  id: string
  numericId: number
  name: string
  avatarUrl: string | null
  level: number
  officialTier: 'NONE' | 'INTERNAL' | 'EXTERNAL'
  followedAt: string
}

export type RoomFollowersPage = {
  followers: RoomFollowerItem[]
  followersCount: number
  nextCursor: string | null
}

export type UpdateRoomProfilePayload = {
  title?: string
  announcement?: string
  tags?: string[]
  country?: string
  language?: string
  avatarUrl?: string
  coverUrl?: string
  theme?: string
}

// Lightweight client-side cache (30s TTL) to avoid redundant fetches on rapid opens
const ROOM_CACHE_TTL_MS = 30_000
const roomProfileCache = new Map<string, { data: RoomProfileDetail; fetchedAt: number }>()

function buildHeaders(includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {}
  const token = getStoredAuthToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (includeJson) headers['Content-Type'] = 'application/json'
  return headers
}

export function getCachedRoomProfile(roomCode: string): RoomProfileDetail | null {
  const cached = roomProfileCache.get(roomCode)
  return cached?.data ?? null
}

export function isRoomCacheFresh(roomCode: string): boolean {
  const cached = roomProfileCache.get(roomCode)
  return Boolean(cached && Date.now() - cached.fetchedAt < ROOM_CACHE_TTL_MS)
}

export function patchCachedRoomProfile(roomCode: string, partial: Partial<RoomProfileDetail>) {
  const cached = roomProfileCache.get(roomCode)
  if (!cached) return
  roomProfileCache.set(roomCode, {
    data: { ...cached.data, ...partial },
    fetchedAt: cached.fetchedAt,
  })
}

export async function fetchRoomProfile(
  roomCode: string,
  options?: { force?: boolean },
): Promise<RoomProfileDetail> {
  if (!options?.force && isRoomCacheFresh(roomCode)) {
    const cached = roomProfileCache.get(roomCode)
    if (cached) return cached.data
  }

  const res = await fetch(`${API_BASE_URL}/api/v1/rooms/${encodeURIComponent(roomCode)}`, {
    method: 'GET',
    headers: buildHeaders(false),
    cache: 'no-store',
  })

  if (!res.ok) {
    throw new Error(`Failed to load room profile (${res.status})`)
  }

  const data = (await res.json()) as { room: RoomProfileDetail }
  roomProfileCache.set(roomCode, { data: data.room, fetchedAt: Date.now() })
  return data.room
}

export async function fetchRoomFollowers(
  roomCode: string,
  params?: { limit?: number; cursor?: string | null },
): Promise<RoomFollowersPage> {
  const query = new URLSearchParams()
  query.set('limit', String(params?.limit ?? 20))
  if (params?.cursor) query.set('cursor', params.cursor)

  const res = await fetch(
    `${API_BASE_URL}/api/v1/rooms/${encodeURIComponent(roomCode)}/followers?${query.toString()}`,
    {
      method: 'GET',
      headers: buildHeaders(false),
      cache: 'no-store',
    },
  )

  if (!res.ok) {
    throw new Error(`Failed to load room followers (${res.status})`)
  }

  return (await res.json()) as RoomFollowersPage
}

export async function followRoom(
  roomCode: string,
): Promise<{ isFollowed: boolean; followersCount: number }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/rooms/${encodeURIComponent(roomCode)}/follow`, {
    method: 'POST',
    headers: buildHeaders(false),
  })

  if (!res.ok) {
    throw new Error(`Failed to follow room (${res.status})`)
  }

  const data = (await res.json()) as { isFollowed: boolean; followersCount: number }
  patchCachedRoomProfile(roomCode, {
    isFollowed: data.isFollowed,
    followersCount: data.followersCount,
  })
  return data
}

export async function unfollowRoom(
  roomCode: string,
): Promise<{ isFollowed: boolean; followersCount: number }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/rooms/${encodeURIComponent(roomCode)}/follow`, {
    method: 'DELETE',
    headers: buildHeaders(false),
  })

  if (!res.ok) {
    throw new Error(`Failed to unfollow room (${res.status})`)
  }

  const data = (await res.json()) as { isFollowed: boolean; followersCount: number }
  patchCachedRoomProfile(roomCode, {
    isFollowed: data.isFollowed,
    followersCount: data.followersCount,
  })
  return data
}

export async function updateRoomProfile(
  roomCode: string,
  payload: UpdateRoomProfilePayload,
): Promise<RoomProfileDetail> {
  const res = await fetch(`${API_BASE_URL}/api/v1/rooms/${encodeURIComponent(roomCode)}`, {
    method: 'PATCH',
    headers: buildHeaders(true),
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as { error?: string } | null
    throw new Error(errBody?.error || `Failed to update room (${res.status})`)
  }

  const data = (await res.json()) as { room: RoomProfileDetail }
  roomProfileCache.set(roomCode, { data: data.room, fetchedAt: Date.now() })
  return data.room
}

export async function uploadRoomDp(roomCode: string, file: File): Promise<RoomProfileDetail> {
  const formData = new FormData()
  formData.append('file', file)

  const res = await fetch(`${API_BASE_URL}/api/v1/rooms/${encodeURIComponent(roomCode)}/dp`, {
    method: 'POST',
    headers: buildHeaders(false),
    body: formData,
  })

  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as { error?: string } | null
    throw new Error(errBody?.error || `Failed to upload room DP (${res.status})`)
  }

  const data = (await res.json()) as { room: RoomProfileDetail }
  roomProfileCache.set(roomCode, { data: data.room, fetchedAt: Date.now() })
  return data.room
}

export async function clearRoomChat(
  roomCode: string,
): Promise<{ cleared: boolean; roomCode: string; clearedBy: string }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/rooms/${encodeURIComponent(roomCode)}/chat/clear`, {
    method: 'POST',
    headers: buildHeaders(false),
  })

  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as { error?: string } | null
    throw new Error(errBody?.error || `Failed to clear chat (${res.status})`)
  }

  return (await res.json()) as { cleared: boolean; roomCode: string; clearedBy: string }
}
