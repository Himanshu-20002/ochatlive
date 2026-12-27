import { API_BASE_URL, getStoredAuthToken, type OfficialTier } from './auth-client'

export type NotificationKind =
  | 'MOMENT_LIKE'
  | 'MOMENT_COMMENT'
  | 'MOMENT_REPLY'
  | 'MOMENT_SHARE'
  | 'MOMENT_MENTION'
  | 'ROOM_EVENT'

export type SerializedNotification = {
  id: string
  kind: NotificationKind
  actor: {
    id: string
    numericId: number
    name: string
    avatarUrl: string | null
    officialTier: OfficialTier | string
  }
  momentId: string | null
  commentId: string | null
  parentCommentId: string | null
  roomCode?: string | null
  roomEventId?: string | null
  preview: string | null
  thumbnailUrl: string | null
  targetUrl: string | null
  isRead: boolean
  createdAt: string
}

export type NotificationsListResponse = {
  notifications: SerializedNotification[]
  unreadCount: number
  isApproximate?: boolean
  nextCursor: string | null
}

function authHeaders(json = false): HeadersInit {
  const token = getStoredAuthToken()
  return {
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

async function parseJson<T>(res: Response, fallback: string): Promise<T> {
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const msg =
      (data && typeof data === 'object' && ('error' in data || 'message' in data)
        ? String((data as { error?: string; message?: string }).error ?? (data as { message?: string }).message)
        : null) || fallback
    throw new Error(msg)
  }
  return data as T
}

export async function fetchNotifications(params?: {
  limit?: number
  cursor?: string | null
  unreadOnly?: boolean
  signal?: AbortSignal
}): Promise<NotificationsListResponse> {
  const url = new URL(
    `${API_BASE_URL}/api/v1/notifications`,
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000',
  )
  if (params?.limit) url.searchParams.set('limit', String(params.limit))
  if (params?.cursor) url.searchParams.set('cursor', params.cursor)
  if (params?.unreadOnly) url.searchParams.set('unreadOnly', 'true')

  const res = await fetch(url.toString(), {
    headers: authHeaders(),
    signal: params?.signal,
  })
  return parseJson(res, 'Could not load notifications.')
}

export async function fetchUnreadNotificationCount(options?: {
  signal?: AbortSignal
}): Promise<{ unreadCount: number; isApproximate?: boolean }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/notifications/unread-count`, {
    headers: authHeaders(),
    signal: options?.signal,
  })
  return parseJson(res, 'Could not load unread count.')
}

export async function markNotificationRead(
  notificationId: string,
): Promise<{ updated: boolean; unreadCount: number }> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/notifications/${encodeURIComponent(notificationId)}/read`,
    {
      method: 'PATCH',
      headers: authHeaders(),
    },
  )
  return parseJson(res, 'Could not mark notification as read.')
}

export async function markNotificationsReadBatch(
  notificationIds: string[],
): Promise<{ updatedCount: number; unreadCount: number }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/notifications/read`, {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({ notificationIds }),
  })
  return parseJson(res, 'Could not mark notifications as read.')
}

export async function markAllNotificationsRead(
  before?: string,
): Promise<{ updatedCount: number; unreadCount: number; cutoff: string }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/notifications/read-all`, {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(before ? { before } : {}),
  })
  return parseJson(res, 'Could not mark all notifications as read.')
}
