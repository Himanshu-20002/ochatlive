import { io, type Socket } from 'socket.io-client'

import { API_BASE_URL, getStoredAuthToken, type OChatWallet } from './auth-client'

export type ChatMessageKind = 'TEXT' | 'IMAGE' | 'GIFT' | 'CALL' | 'SYSTEM'

export type ChatPeer = {
  id: string
  numericId: number
  name: string
  avatarUrl: string | null
  subscriptionTier: string
  isVerified: boolean
  online: boolean
  zone: string
}

export type ChatConversation = {
  id: string
  isOfficial: boolean
  category: 'OFFICIAL' | 'GENERAL' | 'FRIEND' | 'MATCH'
  peer: ChatPeer
  lastMessageText: string
  lastMessageKind: ChatMessageKind
  lastMessageAt: string
  unreadCount: number
}

export type ChatMessage = {
  id: string
  conversationId: string
  senderId: string | null
  kind: ChatMessageKind
  text: string | null
  mediaUrl: string | null
  giftName: string | null
  giftEmoji: string | null
  giftCoins: number | null
  callDuration: number | null
  readByIds: string[]
  createdAt: string
}

export type ChatSearchUser = {
  id: string
  numericId: number
  name: string
  avatarUrl: string | null
  subscriptionTier: string
  zone: string
  age: number | null
  gender: string
  online: boolean
}

export type LiveActiveUser = {
  id: string
  name: string
  avatar: string
}

export type LivePresenceSnapshot = {
  activeNowCount: number
  activeUsers: LiveActiveUser[]
  rooms: Record<string, { liveCount: number; avatars: string[] }>
}

export type ChatStory = {
  id: string
  userId: string
  userName: string
  userAvatar: string
  mediaUrl: string
  caption: string | null
  viewedByMe: boolean
  online: boolean
  createdAt: string
  expiresAt: string
}

export const CHAT_GIFT_CATALOG = [
  { id: 'rose', name: 'Velvet Rose', emoji: '🌹', coins: 10 },
  { id: 'heart', name: 'Sparkle Heart', emoji: '💖', coins: 25 },
  { id: 'coffee', name: 'Midnight Coffee', emoji: '☕', coins: 35 },
  { id: 'crown', name: 'Royal Crown', emoji: '👑', coins: 100 },
  { id: 'ring', name: 'Diamond Ring', emoji: '💍', coins: 250 },
  { id: 'castle', name: 'Love Castle', emoji: '🏰', coins: 500 },
] as const

function authHeaders(json = false): HeadersInit {
  const token = getStoredAuthToken()
  return {
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

let dmSocket: Socket | null = null

export function getDmSocket(): Socket | null {
  if (typeof window === 'undefined') return null
  const token = getStoredAuthToken()
  if (!token) return null

  if (!dmSocket) {
    dmSocket = io(`${API_BASE_URL}/dm`, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
    })
  } else if (!dmSocket.connected) {
    dmSocket.auth = { token }
    dmSocket.connect()
  }

  return dmSocket
}

export function disconnectDmSocket() {
  if (dmSocket) {
    dmSocket.disconnect()
    dmSocket = null
  }
}

export async function fetchLivePresence(): Promise<LivePresenceSnapshot> {
  const res = await fetch(`${API_BASE_URL}/api/v1/rooms/live`, { headers: authHeaders() })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    return { activeNowCount: 1, activeUsers: [], rooms: {} }
  }
  return {
    activeNowCount: Number(data.activeNowCount ?? 0),
    activeUsers: (data.activeUsers ?? []) as LiveActiveUser[],
    rooms: (data.rooms ?? {}) as Record<string, { liveCount: number; avatars: string[] }>,
  }
}

export type ChatInboxPage = {
  conversations: ChatConversation[]
  totalUnread: number
  stories: ChatStory[]
  nextCursor: string | null
}

export async function fetchChatInbox(params?: {
  limit?: number
  cursor?: string | null
  signal?: AbortSignal
  timeoutMs?: number
}): Promise<ChatInboxPage> {
  const url = new URL(`${API_BASE_URL}/api/v1/chat/inbox`)
  if (params?.limit) url.searchParams.set('limit', String(params.limit))
  if (params?.cursor) url.searchParams.set('cursor', params.cursor)

  const controller = new AbortController()
  const timeoutMs = params?.timeoutMs ?? 10_000
  const timer = window.setTimeout(() => controller.abort(new Error('Request timed out')), timeoutMs)
  const onExternalAbort = () => controller.abort(params?.signal?.reason)
  params?.signal?.addEventListener('abort', onExternalAbort, { once: true })

  try {
    const res = await fetch(url.toString(), {
      headers: authHeaders(),
      signal: controller.signal,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.message ?? data.error ?? 'Could not load chats')
    return {
      conversations: (data.conversations ?? []) as ChatConversation[],
      totalUnread: Number(data.totalUnread ?? 0),
      stories: (data.stories ?? []) as ChatStory[],
      nextCursor: typeof data.nextCursor === 'string' ? data.nextCursor : null,
    }
  } finally {
    window.clearTimeout(timer)
    params?.signal?.removeEventListener('abort', onExternalAbort)
  }
}

export async function fetchConversations(params?: {
  filter?: 'all' | 'unread' | 'friends' | 'matches'
  q?: string
  signal?: AbortSignal
}): Promise<{ conversations: ChatConversation[]; totalUnread: number }> {
  const url = new URL(`${API_BASE_URL}/api/v1/chat/conversations`)
  if (params?.filter) url.searchParams.set('filter', params.filter)
  if (params?.q?.trim()) url.searchParams.set('q', params.q.trim())

  const res = await fetch(url.toString(), { headers: authHeaders(), signal: params?.signal })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message ?? data.error ?? 'Could not load chats')
  return {
    conversations: (data.conversations ?? []) as ChatConversation[],
    totalUnread: Number(data.totalUnread ?? 0),
  }
}

export async function searchChatUsers(query: string): Promise<ChatSearchUser[]> {
  const url = new URL(`${API_BASE_URL}/api/v1/chat/users/search`)
  if (query.trim()) url.searchParams.set('q', query.trim())

  const res = await fetch(url.toString(), { headers: authHeaders() })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message ?? data.error ?? 'Could not search users')
  return (data.users ?? []) as ChatSearchUser[]
}

export async function startConversation(targetUserId: string): Promise<ChatConversation> {
  const res = await fetch(`${API_BASE_URL}/api/v1/chat/conversations`, {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({ targetUserId }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message ?? data.error ?? 'Could not start conversation')
  return data.conversation as ChatConversation
}

export async function fetchMessages(conversationId: string): Promise<ChatMessage[]> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/chat/conversations/${encodeURIComponent(conversationId)}/messages`,
    { headers: authHeaders() },
  )
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message ?? data.error ?? 'Could not load messages')
  return (data.messages ?? []) as ChatMessage[]
}

export async function sendChatMessage(
  conversationId: string,
  payload: {
    kind?: 'TEXT' | 'IMAGE' | 'GIFT' | 'CALL'
    text?: string
    mediaUrl?: string
    giftName?: string
    giftEmoji?: string
    giftCoins?: number
    callDuration?: number
  },
): Promise<{ message: ChatMessage; wallet: OChatWallet | null }> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/chat/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify(payload),
    },
  )
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message ?? data.error ?? 'Could not send message')
  return {
    message: data.message as ChatMessage,
    wallet: (data.wallet ?? null) as OChatWallet | null,
  }
}

export async function markConversationRead(conversationId: string): Promise<void> {
  await fetch(
    `${API_BASE_URL}/api/v1/chat/conversations/${encodeURIComponent(conversationId)}/read`,
    {
      method: 'POST',
      headers: authHeaders(),
    },
  ).catch(() => {})
}

export async function uploadChatImage(file: File): Promise<string> {
  const formData = new FormData()
  formData.append('file', file)
  const res = await fetch(`${API_BASE_URL}/api/v1/chat/upload`, {
    method: 'POST',
    headers: authHeaders(),
    body: formData,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message ?? data.error ?? 'Could not upload image')
  return String(data.mediaUrl)
}

export async function fetchChatStories(signal?: AbortSignal): Promise<ChatStory[]> {
  const res = await fetch(`${API_BASE_URL}/api/v1/chat/stories`, { headers: authHeaders(), signal })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message ?? data.error ?? 'Could not load stories')
  return (data.stories ?? []) as ChatStory[]
}

export async function uploadChatStory(file: File, caption?: string): Promise<ChatStory> {
  const formData = new FormData()
  formData.append('file', file)
  if (caption?.trim()) formData.append('caption', caption.trim())

  const res = await fetch(`${API_BASE_URL}/api/v1/chat/stories`, {
    method: 'POST',
    headers: authHeaders(),
    body: formData,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message ?? data.error ?? 'Could not publish story')
  return data.story as ChatStory
}

export async function markStoryViewed(storyId: string): Promise<void> {
  await fetch(`${API_BASE_URL}/api/v1/chat/stories/${encodeURIComponent(storyId)}/view`, {
    method: 'POST',
    headers: authHeaders(),
  }).catch(() => {})
}

export function formatChatTimestamp(iso: string): string {
  const date = new Date(iso)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMin = Math.floor(diffMs / 60000)

  if (diffMin < 1) return 'Just now'
  if (diffMin < 60) return `${diffMin} min ago`

  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  if (isSameDay) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  }

  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate()
  if (isYesterday) return 'Yesterday'

  return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
}
