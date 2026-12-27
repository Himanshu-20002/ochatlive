import { API_BASE_URL, getStoredAuthToken, type OfficialTier } from './auth-client'

export type MomentVisibility = 'PUBLIC' | 'FOLLOWERS'
export type FeedTab = 'for_you' | 'following'
export type MomentMediaKind = 'IMAGE' | 'VIDEO'
export type MomentReportReason =
  | 'Spam'
  | 'Harassment'
  | 'Inappropriate content'
  | 'Misleading content'
  | 'Other'

export const MOMENT_MEDIA_LIMITS = {
  maxImagesPerMoment: 10,
  maxVideosPerMoment: 1,
  maxTotalMediaPerMoment: 11,
  maxImageBytes: 5 * 1024 * 1024,
  maxVideoBytes: 20 * 1024 * 1024,
  maxVideoDurationSec: 60,
  maxCaptionLen: 500,
  maxLocationLen: 60,
  maxHashtags: 10,
  maxMentions: 10,
} as const

export type ApiMomentAuthor = {
  id: string
  numericId: number
  name: string
  avatarUrl: string | null
  officialTier: OfficialTier
  isVerified?: boolean
}

export type ApiMomentMedia = {
  mediaId?: string | null
  kind: MomentMediaKind
  url: string
  thumbnailUrl?: string | null
  publicId?: string | null
  width?: number | null
  height?: number | null
  durationSec?: number | null
  position: number
}

export type MomentOrientation = 'AUTO' | 'VERTICAL' | 'SQUARE' | 'HORIZONTAL'

export type ApiMoment = {
  id: string
  authorId: string
  author: ApiMomentAuthor
  caption: string | null
  media: ApiMomentMedia[]
  hashtags: string[]
  mentionedUserIds: string[]
  location: string | null
  visibility: MomentVisibility
  mediaOrientation?: MomentOrientation
  likesCount: number
  commentsCount: number
  sharesCount: number
  isLiked: boolean
  createdAt: string
  updatedAt: string
}

export type ApiMomentComment = {
  id: string
  momentId: string
  authorId: string
  parentCommentId: string | null
  replyToUserId: string | null
  text: string
  likesCount: number
  repliesCount: number
  isLiked: boolean
  createdAt: string
  updatedAt: string
  author: ApiMomentAuthor
}

export type UploadedMomentMedia = {
  mediaId: string
  kind: MomentMediaKind
  url: string
  thumbnailUrl: string | null
  mimeType: string
  sizeBytes: number
  width: number
  height: number
  durationSec: number | null
  position: number
}

export class MomentsApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'MomentsApiError'
    this.status = status
  }
}

function authHeaders(json = false): HeadersInit {
  const token = getStoredAuthToken()
  return {
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

async function parseJsonResponse<T>(res: Response, fallbackMessage: string): Promise<T> {
  if (!API_BASE_URL && res.status === 404) {
    throw new MomentsApiError(
      'Backend API URL is not configured (set NEXT_PUBLIC_API_URL in Vercel and redeploy).',
      404,
    )
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const msg =
      (data && typeof data === 'object' && ('error' in data || 'message' in data)
        ? String((data as { error?: string; message?: string }).error ?? (data as { message?: string }).message)
        : null) || fallbackMessage
    throw new MomentsApiError(msg, res.status)
  }
  return data as T
}

export function resolveApiMediaUrl(rawUrl?: string | null): string {
  if (!rawUrl) return ''
  if (/^https?:\/\//i.test(rawUrl) || rawUrl.startsWith('blob:') || rawUrl.startsWith('data:')) {
    return rawUrl
  }
  if (rawUrl.startsWith('/api/')) {
    return `${API_BASE_URL}${rawUrl}`
  }
  return rawUrl
}

const MOMENT_MEDIA_PATH_RE = /\/api\/v1\/moments\/media\/([a-f\d]{24})(?:\/thumbnail)?(?:\?.*)?$/i

export function extractMomentMediaId(rawUrl?: string | null): string | null {
  if (!rawUrl) return null
  const match = rawUrl.match(MOMENT_MEDIA_PATH_RE)
  return match ? match[1] : null
}

// Short-lived (5m) media-scoped access token cache + 16ms micro-batching (max 30 per request)
const mediaTokenCache = new Map<string, { token: string; expiresAtMs: number }>()
const inflightTokenRequests = new Map<string, Promise<string | null>>()
const pendingBatchResolvers = new Map<string, Array<(token: string | null) => void>>()
let batchTimer: number | null = null

export function clearMomentMediaTokenCache() {
  mediaTokenCache.clear()
  inflightTokenRequests.clear()
  if (batchTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(batchTimer)
    batchTimer = null
  }
  for (const resolvers of pendingBatchResolvers.values()) {
    for (const resolve of resolvers) resolve(null)
  }
  pendingBatchResolvers.clear()
}

async function flushMediaTokenBatch() {
  batchTimer = null
  const allIds = Array.from(pendingBatchResolvers.keys())
  if (allIds.length === 0) return

  // Process in chunks of 30 (backend max)
  for (let i = 0; i < allIds.length; i += 30) {
    const chunk = allIds.slice(i, i + 30)
    const resolverMap = new Map<string, Array<(token: string | null) => void>>()
    for (const id of chunk) {
      const list = pendingBatchResolvers.get(id) ?? []
      resolverMap.set(id, list)
      pendingBatchResolvers.delete(id)
    }

    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/moments/media/access-tokens`, {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ mediaIds: chunk }),
      })
      if (!res.ok) {
        for (const list of resolverMap.values()) {
          for (const resolve of list) resolve(null)
        }
        continue
      }
      const data = (await res.json()) as { tokens?: Record<string, string>; expiresAt?: string }
      const expiresAtMs = data.expiresAt ? new Date(data.expiresAt).getTime() : Date.now() + 4 * 60_000

      for (const id of chunk) {
        const token = data.tokens?.[id] ?? null
        if (token) {
          mediaTokenCache.set(id, { token, expiresAtMs })
        }
        for (const resolve of resolverMap.get(id) ?? []) {
          resolve(token)
        }
      }
    } catch {
      for (const list of resolverMap.values()) {
        for (const resolve of list) resolve(null)
      }
    } finally {
      for (const id of chunk) {
        inflightTokenRequests.delete(id)
      }
    }
  }
}

export async function getMomentMediaAccessToken(
  mediaId: string,
  forceRefresh = false,
): Promise<string | null> {
  const authToken = getStoredAuthToken()
  if (!authToken) return null

  const now = Date.now()
  if (!forceRefresh) {
    const cached = mediaTokenCache.get(mediaId)
    if (cached && cached.expiresAtMs - now > 30_000) {
      return cached.token
    }
  } else {
    mediaTokenCache.delete(mediaId)
  }

  const existingInflight = inflightTokenRequests.get(mediaId)
  if (existingInflight && !forceRefresh) return existingInflight

  const promise = new Promise<string | null>((resolve) => {
    const list = pendingBatchResolvers.get(mediaId) ?? []
    list.push(resolve)
    pendingBatchResolvers.set(mediaId, list)

    if (batchTimer === null && typeof window !== 'undefined') {
      batchTimer = window.setTimeout(() => {
        void flushMediaTokenBatch()
      }, 16)
    } else if (typeof window === 'undefined') {
      void flushMediaTokenBatch()
    }
  })

  inflightTokenRequests.set(mediaId, promise)
  return promise
}

export async function prewarmMomentMediaTokens(mediaIds: string[]): Promise<void> {
  const authToken = getStoredAuthToken()
  if (!authToken || mediaIds.length === 0) return
  const now = Date.now()
  const missing = Array.from(new Set(mediaIds)).filter((id) => {
    if (!id) return false
    const cached = mediaTokenCache.get(id)
    return !cached || cached.expiresAtMs - now <= 30_000
  })
  if (missing.length === 0) return
  await Promise.all(missing.map((id) => getMomentMediaAccessToken(id)))
}

export async function resolveAuthorizedMediaUrl(
  rawUrl?: string | null,
  forceRefresh = false,
): Promise<string> {
  const base = resolveApiMediaUrl(rawUrl)
  if (!base) return ''
  const mediaId = extractMomentMediaId(base)
  if (!mediaId) return base

  const token = await getMomentMediaAccessToken(mediaId, forceRefresh)
  if (!token) return base

  const sep = base.includes('?') ? '&' : '?'
  return `${base}${sep}mt=${encodeURIComponent(token)}`
}

export async function fetchMomentsFeed(params?: {
  tab?: FeedTab
  cursor?: string | null
  limit?: number
  signal?: AbortSignal
}): Promise<{ moments: ApiMoment[]; nextCursor: string | null }> {
  const url = new URL(`${API_BASE_URL}/api/v1/moments/feed`, typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000')
  if (params?.tab) url.searchParams.set('tab', params.tab)
  if (params?.cursor) url.searchParams.set('cursor', params.cursor)
  if (params?.limit) url.searchParams.set('limit', String(params.limit))

  const res = await fetch(url.toString(), {
    headers: authHeaders(),
    signal: params?.signal,
  })
  return parseJsonResponse(res, 'Could not load Moments feed.')
}

export async function fetchUserMoments(
  userId: string,
  params?: { cursor?: string | null; limit?: number; signal?: AbortSignal },
): Promise<{ moments: ApiMoment[]; nextCursor: string | null }> {
  const url = new URL(
    `${API_BASE_URL}/api/v1/moments/user/${encodeURIComponent(userId)}`,
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000',
  )
  if (params?.cursor) url.searchParams.set('cursor', params.cursor)
  if (params?.limit) url.searchParams.set('limit', String(params.limit))

  const res = await fetch(url.toString(), {
    headers: authHeaders(),
    signal: params?.signal,
  })
  return parseJsonResponse(res, 'Could not load user Moments.')
}

export async function fetchMomentById(
  momentId: string,
  options?: { signal?: AbortSignal },
): Promise<ApiMoment> {
  const res = await fetch(`${API_BASE_URL}/api/v1/moments/${encodeURIComponent(momentId)}`, {
    headers: authHeaders(),
    signal: options?.signal,
  })
  const data = await parseJsonResponse<{ moment: ApiMoment }>(res, 'Moment not found.')
  return data.moment
}

export function uploadMomentMedia(
  files: File[],
  options?: { onProgress?: (percent: number) => void; signal?: AbortSignal },
): Promise<UploadedMomentMedia[]> {
  return new Promise((resolve, reject) => {
    const token = getStoredAuthToken()
    if (!token) {
      reject(new MomentsApiError('Please sign in to upload media.', 401))
      return
    }

    const formData = new FormData()
    for (const file of files) {
      formData.append('files', file)
    }

    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${API_BASE_URL}/api/v1/moments/media`)
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)

    const onAbort = () => xhr.abort()
    options?.signal?.addEventListener('abort', onAbort, { once: true })

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && options?.onProgress) {
        options.onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)))
      }
    }

    xhr.onload = () => {
      options?.signal?.removeEventListener('abort', onAbort)
      let data: { media?: UploadedMomentMedia[]; error?: string } = {}
      try {
        data = JSON.parse(xhr.responseText || '{}')
      } catch {
        data = {}
      }
      if (xhr.status >= 200 && xhr.status < 300 && Array.isArray(data.media)) {
        options?.onProgress?.(100)
        resolve(data.media)
      } else {
        reject(new MomentsApiError(data.error || 'Media upload failed.', xhr.status || 400))
      }
    }

    xhr.onerror = () => {
      options?.signal?.removeEventListener('abort', onAbort)
      reject(new MomentsApiError('Network error while uploading media.', 0))
    }

    xhr.onabort = () => {
      options?.signal?.removeEventListener('abort', onAbort)
      reject(new MomentsApiError('Upload cancelled.', 0))
    }

    xhr.send(formData)
  })
}

export async function createMoment(input: {
  caption?: string
  mediaIds: string[]
  hashtags?: string[]
  mentionedUserIds?: string[]
  location?: string
  visibility: MomentVisibility
  mediaOrientation?: MomentOrientation
}): Promise<ApiMoment> {
  const res = await fetch(`${API_BASE_URL}/api/v1/moments`, {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(input),
  })
  const data = await parseJsonResponse<{ moment: ApiMoment }>(res, 'Could not publish Moment.')
  return data.moment
}

export async function updateMoment(
  momentId: string,
  input: {
    caption?: string | null
    mediaIds?: string[]
    media?: ApiMomentMedia[]
    hashtags?: string[]
    mentionedUserIds?: string[]
    location?: string | null
    visibility?: MomentVisibility
    mediaOrientation?: MomentOrientation
  },
): Promise<ApiMoment> {
  const res = await fetch(`${API_BASE_URL}/api/v1/moments/${encodeURIComponent(momentId)}`, {
    method: 'PATCH',
    headers: authHeaders(true),
    body: JSON.stringify(input),
  })
  const data = await parseJsonResponse<{ moment: ApiMoment }>(res, 'Could not update Moment.')
  return data.moment
}

export async function deleteMoment(momentId: string): Promise<{ deleted: boolean }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/moments/${encodeURIComponent(momentId)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  return parseJsonResponse(res, 'Could not delete Moment.')
}

export async function likeMoment(momentId: string): Promise<{ isLiked: boolean; likesCount: number }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/moments/${encodeURIComponent(momentId)}/like`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return parseJsonResponse(res, 'Could not like Moment.')
}

export async function unlikeMoment(momentId: string): Promise<{ isLiked: boolean; likesCount: number }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/moments/${encodeURIComponent(momentId)}/like`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  return parseJsonResponse(res, 'Could not unlike Moment.')
}

export async function fetchMomentComments(
  momentId: string,
  params?: { cursor?: string | null; limit?: number; signal?: AbortSignal },
): Promise<{ comments: ApiMomentComment[]; nextCursor: string | null }> {
  const url = new URL(
    `${API_BASE_URL}/api/v1/moments/${encodeURIComponent(momentId)}/comments`,
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000',
  )
  if (params?.cursor) url.searchParams.set('cursor', params.cursor)
  if (params?.limit) url.searchParams.set('limit', String(params.limit))

  const res = await fetch(url.toString(), {
    headers: authHeaders(),
    signal: params?.signal,
  })
  return parseJsonResponse(res, 'Could not load comments.')
}

export async function fetchCommentReplies(
  commentId: string,
  params?: { cursor?: string | null; limit?: number; signal?: AbortSignal },
): Promise<{ replies: ApiMomentComment[]; nextCursor: string | null }> {
  const url = new URL(
    `${API_BASE_URL}/api/v1/moments/comments/${encodeURIComponent(commentId)}/replies`,
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000',
  )
  if (params?.cursor) url.searchParams.set('cursor', params.cursor)
  if (params?.limit) url.searchParams.set('limit', String(params.limit))

  const res = await fetch(url.toString(), {
    headers: authHeaders(),
    signal: params?.signal,
  })
  return parseJsonResponse(res, 'Could not load replies.')
}

export async function createMomentComment(
  momentId: string,
  input: {
    text: string
    parentCommentId?: string
    replyToUserId?: string
    mentionedUserIds?: string[]
  },
): Promise<ApiMomentComment> {
  const res = await fetch(`${API_BASE_URL}/api/v1/moments/${encodeURIComponent(momentId)}/comments`, {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(input),
  })
  const data = await parseJsonResponse<{ comment: ApiMomentComment }>(res, 'Could not post comment.')
  return data.comment
}

export async function deleteMomentComment(
  commentId: string,
): Promise<{ deleted: boolean; deletedCount: number }> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/moments/comments/${encodeURIComponent(commentId)}`,
    {
      method: 'DELETE',
      headers: authHeaders(),
    },
  )
  return parseJsonResponse(res, 'Could not delete comment.')
}

export async function likeMomentComment(
  commentId: string,
): Promise<{ isLiked: boolean; likesCount: number }> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/moments/comments/${encodeURIComponent(commentId)}/like`,
    {
      method: 'POST',
      headers: authHeaders(),
    },
  )
  return parseJsonResponse(res, 'Could not like comment.')
}

export async function unlikeMomentComment(
  commentId: string,
): Promise<{ isLiked: boolean; likesCount: number }> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/moments/comments/${encodeURIComponent(commentId)}/like`,
    {
      method: 'DELETE',
      headers: authHeaders(),
    },
  )
  return parseJsonResponse(res, 'Could not unlike comment.')
}

export async function shareMoment(
  momentId: string,
  input: { channel: 'DM' | 'COPY_LINK'; recipientIds?: string[] },
): Promise<{
  shared: boolean
  channel: 'DM' | 'COPY_LINK'
  shareLink: string
  sharesCount: number
  recipientCount?: number
}> {
  const res = await fetch(`${API_BASE_URL}/api/v1/moments/${encodeURIComponent(momentId)}/share`, {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(input),
  })
  return parseJsonResponse(res, 'Could not share Moment.')
}

export async function reportMoment(
  momentId: string,
  input: { reason: MomentReportReason; details?: string },
): Promise<{ reported: boolean }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/moments/${encodeURIComponent(momentId)}/report`, {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(input),
  })
  return parseJsonResponse(res, 'Could not submit report.')
}

export async function hideMoment(momentId: string): Promise<{ hidden: boolean }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/moments/${encodeURIComponent(momentId)}/hide`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return parseJsonResponse(res, 'Could not hide Moment.')
}

export async function unhideMoment(momentId: string): Promise<{ hidden: boolean }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/moments/${encodeURIComponent(momentId)}/hide`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  return parseJsonResponse(res, 'Could not unhide Moment.')
}

export async function blockUser(userId: string): Promise<{ blocked: boolean }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/users/${encodeURIComponent(userId)}/block`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return parseJsonResponse(res, 'Could not block user.')
}

export async function unblockUser(userId: string): Promise<{ blocked: boolean }> {
  const res = await fetch(`${API_BASE_URL}/api/v1/users/${encodeURIComponent(userId)}/block`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  return parseJsonResponse(res, 'Could not unblock user.')
}

export type BlockedUserItem = {
  id: string
  numericId: number
  name: string
  avatarUrl: string | null
  officialTier: OfficialTier | string
  blockedAt: string
}

export async function fetchBlockedUsers(options?: {
  signal?: AbortSignal
}): Promise<BlockedUserItem[]> {
  const res = await fetch(`${API_BASE_URL}/api/v1/users/blocks`, {
    headers: authHeaders(),
    signal: options?.signal,
  })
  const data = await parseJsonResponse<{ blockedUsers: BlockedUserItem[] }>(
    res,
    'Could not load blocked users.',
  )
  return data.blockedUsers
}

export async function fetchMomentCommentTarget(
  momentId: string,
  commentId: string,
  options?: { signal?: AbortSignal },
): Promise<{ comment: ApiMomentComment; parentComment: ApiMomentComment | null }> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/moments/${encodeURIComponent(momentId)}/comments/${encodeURIComponent(commentId)}`,
    {
      headers: authHeaders(),
      signal: options?.signal,
    },
  )
  return parseJsonResponse(res, 'Comment not found.')
}
