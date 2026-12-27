'use client'

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import { resolveAvatarUrl } from '@/lib/auth-client'
import { getDmSocket } from '@/lib/chat-client'
import {
  type ApiMoment,
  blockUser as apiBlockUser,
  clearMomentMediaTokenCache,
  createMoment as apiCreateMoment,
  deleteMoment as apiDeleteMoment,
  type FeedTab,
  fetchMomentsFeed,
  hideMoment as apiHideMoment,
  likeMoment as apiLikeMoment,
  type MomentMediaKind,
  type MomentOrientation,
  type MomentReportReason,
  type MomentVisibility,
  prewarmMomentMediaTokens,
  reportMoment as apiReportMoment,
  shareMoment as apiShareMoment,
  unblockUser as apiUnblockUser,
  unhideMoment as apiUnhideMoment,
  unlikeMoment as apiUnlikeMoment,
  updateMoment as apiUpdateMoment,
} from '@/lib/moments-client'
import {
  fetchNotifications,
  fetchUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
  type SerializedNotification,
} from '@/lib/notifications-client'
import {
  type FeedRoomEventItem,
  fetchRoomEventsFeed,
  toggleRoomEventAttendance,
} from '@/lib/rooms-client'
import { useDashboardSession } from '../dashboard-session-provider'

export type MomentMediaItem = {
  mediaId?: string | null
  kind: MomentMediaKind
  url: string
  thumbnailUrl?: string | null
  width?: number | null
  height?: number | null
  durationSec?: number | null
  position?: number
}

export type MomentPost = {
  id: string
  authorId: string
  authorName: string
  authorUsername?: string
  authorNumericId?: number
  authorAvatar: string | null
  isVerified: boolean
  officialTier: 'NONE' | 'INTERNAL' | 'EXTERNAL'
  caption: string
  hashtags: string[]
  mentionedUserIds: string[]
  location?: string
  visibility: MomentVisibility
  mediaOrientation: MomentOrientation
  media: MomentMediaItem[]
  createdAt: string
  likesCount: number
  commentsCount: number
  sharesCount: number
  isLiked: boolean
}

export function mapApiMomentToPost(m: ApiMoment): MomentPost {
  return {
    id: m.id,
    authorId: m.authorId,
    authorName: m.author.name,
    authorNumericId: m.author.numericId,
    authorUsername: m.author.numericId ? `id_${m.author.numericId}` : undefined,
    authorAvatar: resolveAvatarUrl(m.author.avatarUrl),
    isVerified: Boolean(m.author.isVerified) || m.author.officialTier !== 'NONE',
    officialTier: m.author.officialTier,
    caption: m.caption ?? '',
    hashtags: m.hashtags ?? [],
    mentionedUserIds: m.mentionedUserIds ?? [],
    location: m.location ?? undefined,
    visibility: m.visibility,
    mediaOrientation: m.mediaOrientation ?? 'AUTO',
    media: (m.media ?? []).map((item) => ({
      mediaId: item.mediaId ?? null,
      kind: item.kind,
      url: item.url,
      thumbnailUrl: item.thumbnailUrl ?? null,
      width: item.width ?? null,
      height: item.height ?? null,
      durationSec: item.durationSec ?? null,
      position: item.position,
    })),
    createdAt: m.createdAt,
    likesCount: m.likesCount,
    commentsCount: m.commentsCount,
    sharesCount: m.sharesCount,
    isLiked: m.isLiked,
  }
}

export type PublishMomentInput = {
  caption: string
  hashtags: string[]
  mentionedUserIds?: string[]
  location?: string
  visibility: MomentVisibility
  mediaOrientation?: MomentOrientation
  mediaIds: string[]
}

export type UpdateMomentInput = {
  caption: string
  hashtags: string[]
  mentionedUserIds?: string[]
  location?: string
  visibility: MomentVisibility
  mediaOrientation?: MomentOrientation
  mediaIds?: string[]
}

type MomentsContextValue = {
  moments: MomentPost[]
  visibleMoments: MomentPost[]
  roomEvents: FeedRoomEventItem[]
  toggleFeedEventAttendance: (roomCode: string, eventId: string) => Promise<void>
  feedTab: FeedTab
  setFeedTab: (tab: FeedTab) => void
  feedLoading: boolean
  feedLoadingMore: boolean
  feedError: string | null
  feedHasMore: boolean
  refreshFeed: () => Promise<void>
  loadMoreFeed: () => Promise<void>
  upsertMoment: (post: MomentPost) => void
  updateMomentCounters: (
    momentId: string,
    patch: Partial<Pick<MomentPost, 'likesCount' | 'commentsCount' | 'sharesCount' | 'isLiked'>>,
  ) => void
  profileRefreshVersion: number
  toastMessage: string | null
  toastUndoAction: (() => void) | null
  // Sheet controllers
  isComposerOpen: boolean
  editingMoment: MomentPost | null
  commentsMomentId: string | null
  highlightCommentId: string | null
  shareMomentObj: MomentPost | null
  safetyMoment: MomentPost | null
  isNotificationsOpen: boolean
  openCreateComposer: () => void
  openEditComposer: (moment: MomentPost) => void
  closeComposer: () => void
  openComments: (momentId: string, highlightCommentId?: string | null) => void
  closeComments: () => void
  openShare: (moment: MomentPost) => void
  closeShare: () => void
  openSafety: (moment: MomentPost) => void
  closeSafety: () => void
  openNotifications: () => void
  closeNotifications: () => void
  // Mutations
  publishMoment: (input: PublishMomentInput) => Promise<MomentPost>
  updateMoment: (momentId: string, input: UpdateMomentInput) => Promise<MomentPost>
  deleteMoment: (momentId: string) => Promise<void>
  toggleLikeMoment: (momentId: string) => Promise<void>
  shareMomentViaDm: (momentId: string, recipientIds: string[]) => Promise<number>
  shareMomentCopyLink: (momentId: string) => Promise<string>
  hideMoment: (momentId: string) => Promise<void>
  blockUser: (userId: string, userName: string) => Promise<void>
  unblockUser: (userId: string) => Promise<void>
  reportMoment: (momentId: string, reason: MomentReportReason, details?: string) => Promise<void>
  showMomentToast: (message: string, undoAction?: (() => void) | null) => void
  // Notifications state
  notifications: SerializedNotification[]
  unreadCount: number
  notificationsLoading: boolean
  notificationsLoadingMore: boolean
  notificationsError: string | null
  notificationsHasMore: boolean
  notificationsUnreadOnly: boolean
  setNotificationsUnreadOnly: (unreadOnly: boolean) => void
  refreshNotifications: (unreadOnlyOverride?: boolean) => Promise<void>
  loadMoreNotifications: () => Promise<void>
  markOneNotificationRead: (notificationId: string) => Promise<void>
  markAllRead: () => Promise<void>
}

const MomentsContext = createContext<MomentsContextValue | null>(null)

export type MomentsActionsValue = {
  openCreateComposer: () => void
  openEditComposer: (moment: MomentPost) => void
  openComments: (momentId: string, highlightCommentId?: string | null) => void
  openShare: (moment: MomentPost) => void
  openSafety: (moment: MomentPost) => void
  openNotifications: () => void
  toggleLikeMoment: (momentId: string) => Promise<void>
}

const MomentsActionsContext = createContext<MomentsActionsValue | null>(null)

const MomentsNotificationBadgeContext = createContext<{
  unreadCount: number
  openNotifications: () => void
} | null>(null)

const MomentsToastContext = createContext<{
  toastMessage: string | null
  toastUndoAction: (() => void) | null
} | null>(null)

function dedupeMoments(list: MomentPost[]): MomentPost[] {
  const seen = new Set<string>()
  const out: MomentPost[] = []
  for (const m of list) {
    if (seen.has(m.id)) continue
    seen.add(m.id)
    out.push(m)
  }
  return out
}

export function MomentsProvider({ children }: { children: ReactNode }) {
  const { user } = useDashboardSession()

  const [moments, setMoments] = useState<MomentPost[]>([])
  const [roomEvents, setRoomEvents] = useState<FeedRoomEventItem[]>([])
  const [feedTab, setFeedTabState] = useState<FeedTab>('for_you')
  const [feedLoading, setFeedLoading] = useState(true)
  const [feedLoadingMore, setFeedLoadingMore] = useState(false)
  const [feedError, setFeedError] = useState<string | null>(null)
  const [feedNextCursor, setFeedNextCursor] = useState<string | null>(null)
  const [profileRefreshVersion, setProfileRefreshVersion] = useState(0)

  const [isComposerOpen, setIsComposerOpen] = useState(false)
  const [editingMoment, setEditingMoment] = useState<MomentPost | null>(null)
  const [commentsMomentId, setCommentsMomentId] = useState<string | null>(null)
  const [highlightCommentId, setHighlightCommentId] = useState<string | null>(null)
  const [shareMomentObj, setShareMomentObj] = useState<MomentPost | null>(null)
  const [safetyMoment, setSafetyMoment] = useState<MomentPost | null>(null)
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false)

  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [toastUndoAction, setToastUndoAction] = useState<(() => void) | null>(null)
  const toastTimerRef = useRef<number | null>(null)

  // Notifications state
  const [notifications, setNotifications] = useState<SerializedNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [notificationsLoading, setNotificationsLoading] = useState(false)
  const [notificationsLoadingMore, setNotificationsLoadingMore] = useState(false)
  const [notificationsError, setNotificationsError] = useState<string | null>(null)
  const [notificationsNextCursor, setNotificationsNextCursor] = useState<string | null>(null)
  const [notificationsUnreadOnly, setNotificationsUnreadOnlyState] = useState(false)

  const feedSeqRef = useRef(0)
  const feedAbortRef = useRef<AbortController | null>(null)
  const likeInflightRef = useRef<Set<string>>(new Set())
  const momentsRef = useRef<MomentPost[]>([])
  momentsRef.current = moments
  const feedNextCursorRef = useRef<string | null>(null)
  feedNextCursorRef.current = feedNextCursor
  const feedLoadingMoreRef = useRef(false)
  feedLoadingMoreRef.current = feedLoadingMore
  const feedLoadingRef = useRef(false)
  feedLoadingRef.current = feedLoading
  const isNotificationsOpenRef = useRef(false)
  isNotificationsOpenRef.current = isNotificationsOpen
  const unreadOnlyRef = useRef(false)
  unreadOnlyRef.current = notificationsUnreadOnly

  const showMomentToast = useCallback((message: string, undoAction?: (() => void) | null) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    setToastMessage(message)
    setToastUndoAction(() => undoAction ?? null)
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null)
      setToastUndoAction(null)
    }, undoAction ? 4200 : 2400)
  }, [])

  const feedTabRef = useRef<FeedTab>('for_you')
  feedTabRef.current = feedTab

  const refreshFeed = useCallback(async (tabOverride?: FeedTab) => {
    feedAbortRef.current?.abort()
    const controller = new AbortController()
    feedAbortRef.current = controller
    const seq = ++feedSeqRef.current
    const activeTab = tabOverride ?? feedTabRef.current

    setFeedLoading(true)
    setFeedError(null)
    try {
      const [res, eventsRes] = await Promise.all([
        fetchMomentsFeed({ tab: activeTab, limit: 15, signal: controller.signal }),
        fetchRoomEventsFeed({ tab: activeTab, limit: 10, signal: controller.signal }),
      ])
      if (seq !== feedSeqRef.current) return
      const mapped = dedupeMoments(res.moments.map(mapApiMomentToPost))
      setMoments(mapped)
      setRoomEvents(eventsRes)
      setFeedNextCursor(res.nextCursor)
      const ids = mapped.flatMap((m) => m.media.map((x) => x.mediaId).filter((id): id is string => Boolean(id)))
      void prewarmMomentMediaTokens(ids)
    } catch (err) {
      if (controller.signal.aborted || seq !== feedSeqRef.current) return
      setFeedError(err instanceof Error ? err.message : 'Could not load Feed.')
    } finally {
      if (seq === feedSeqRef.current) setFeedLoading(false)
    }
  }, [])

  const setFeedTab = useCallback(
    (tab: FeedTab) => {
      if (tab === feedTabRef.current) return
      setFeedTabState(tab)
      setMoments([])
      setFeedNextCursor(null)
      void refreshFeed(tab)
    },
    [refreshFeed],
  )

  const loadMoreFeed = useCallback(async () => {
    const cursor = feedNextCursorRef.current
    if (!cursor || feedLoadingMoreRef.current || feedLoadingRef.current) return
    const seq = feedSeqRef.current
    setFeedLoadingMore(true)
    try {
      const res = await fetchMomentsFeed({
        tab: feedTabRef.current,
        cursor,
        limit: 15,
      })
      if (seq !== feedSeqRef.current) return
      const mapped = res.moments.map(mapApiMomentToPost)
      setMoments((prev) => dedupeMoments([...prev, ...mapped]))
      setFeedNextCursor(res.nextCursor)
      const ids = mapped.flatMap((m) => m.media.map((x) => x.mediaId).filter((id): id is string => Boolean(id)))
      void prewarmMomentMediaTokens(ids)
    } catch (err) {
      showMomentToast(err instanceof Error ? err.message : 'Failed to load more Posts.')
    } finally {
      setFeedLoadingMore(false)
    }
  }, [showMomentToast])

  const refreshUnreadCount = useCallback(async () => {
    if (!user?.id) {
      setUnreadCount(0)
      return
    }
    try {
      const res = await fetchUnreadNotificationCount()
      setUnreadCount(res.unreadCount)
    } catch {
      // Keep current count on transient failure
    }
  }, [user?.id])

  const refreshNotifications = useCallback(
    async (unreadOnlyOverride?: boolean) => {
      if (!user?.id) {
        setNotifications([])
        setUnreadCount(0)
        return
      }
      const unreadOnly = unreadOnlyOverride ?? unreadOnlyRef.current
      setNotificationsLoading(true)
      setNotificationsError(null)
      try {
        const res = await fetchNotifications({ limit: 20, unreadOnly })
        setNotifications(res.notifications)
        setUnreadCount(res.unreadCount)
        setNotificationsNextCursor(res.nextCursor)
      } catch (err) {
        setNotificationsError(err instanceof Error ? err.message : 'Could not load notifications.')
      } finally {
        setNotificationsLoading(false)
      }
    },
    [user?.id],
  )

  const loadMoreNotifications = useCallback(async () => {
    if (!user?.id || !notificationsNextCursor || notificationsLoadingMore) return
    setNotificationsLoadingMore(true)
    try {
      const res = await fetchNotifications({
        limit: 20,
        cursor: notificationsNextCursor,
        unreadOnly: unreadOnlyRef.current,
      })
      setNotifications((prev) => {
        const seen = new Set(prev.map((n) => n.id))
        return [...prev, ...res.notifications.filter((n) => !seen.has(n.id))]
      })
      setUnreadCount(res.unreadCount)
      setNotificationsNextCursor(res.nextCursor)
    } catch {
      showMomentToast('Could not load more notifications.')
    } finally {
      setNotificationsLoadingMore(false)
    }
  }, [user?.id, notificationsNextCursor, notificationsLoadingMore, showMomentToast])

  const setNotificationsUnreadOnly = useCallback(
    (unreadOnly: boolean) => {
      setNotificationsUnreadOnlyState(unreadOnly)
      void refreshNotifications(unreadOnly)
    },
    [refreshNotifications],
  )

  // Clear user-specific state and reload on auth change
  useEffect(() => {
    clearMomentMediaTokenCache()
    setMoments([])
    setFeedNextCursor(null)
    setNotifications([])
    setNotificationsNextCursor(null)
    setUnreadCount(0)
    void refreshFeed()
    if (user?.id) {
      void refreshUnreadCount()
    }
  }, [user?.id, refreshFeed, refreshUnreadCount])

  // Real-time Socket.IO notification listeners on existing /dm namespace
  useEffect(() => {
    if (!user?.id) return
    const socket = getDmSocket()
    if (!socket) return

    const onNew = (payload: { notification?: SerializedNotification }) => {
      const incoming = payload?.notification
      if (!incoming) return
      setNotifications((prev) => {
        const exists = prev.some((n) => n.id === incoming.id)
        if (exists) return prev.map((n) => (n.id === incoming.id ? incoming : n))
        return [incoming, ...prev]
      })
    }

    const onUnreadCount = (payload: { unreadCount?: number }) => {
      if (typeof payload?.unreadCount === 'number') {
        setUnreadCount(payload.unreadCount)
      }
    }

    const onRead = (payload: {
      notificationIds?: string[]
      allReadBefore?: string
      unreadCount?: number
    }) => {
      if (typeof payload?.unreadCount === 'number') {
        setUnreadCount(payload.unreadCount)
      }
      if (payload?.allReadBefore) {
        const cutoffMs = new Date(payload.allReadBefore).getTime()
        setNotifications((prev) =>
          prev.map((n) =>
            new Date(n.createdAt).getTime() <= cutoffMs ? { ...n, isRead: true } : n,
          ),
        )
      } else if (Array.isArray(payload?.notificationIds) && payload.notificationIds.length > 0) {
        const idSet = new Set(payload.notificationIds)
        setNotifications((prev) =>
          prev.map((n) => (idSet.has(n.id) ? { ...n, isRead: true } : n)),
        )
      }
    }

    const onConnect = () => {
      void refreshUnreadCount()
      if (isNotificationsOpenRef.current) {
        void refreshNotifications()
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshUnreadCount()
        if (isNotificationsOpenRef.current) {
          void refreshNotifications()
        }
      }
    }

    socket.on('notification:new', onNew)
    socket.on('notification:unread_count', onUnreadCount)
    socket.on('notification:read', onRead)
    socket.on('connect', onConnect)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      socket.off('notification:new', onNew)
      socket.off('notification:unread_count', onUnreadCount)
      socket.off('notification:read', onRead)
      socket.off('connect', onConnect)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [user?.id, refreshUnreadCount, refreshNotifications])

  const upsertMoment = useCallback((post: MomentPost) => {
    setMoments((prev) => {
      const idx = prev.findIndex((m) => m.id === post.id)
      if (idx === -1) return [post, ...prev]
      const copy = [...prev]
      copy[idx] = post
      return copy
    })
  }, [])

  const updateMomentCounters = useCallback(
    (
      momentId: string,
      patch: Partial<Pick<MomentPost, 'likesCount' | 'commentsCount' | 'sharesCount' | 'isLiked'>>,
    ) => {
      setMoments((prev) => prev.map((m) => (m.id === momentId ? { ...m, ...patch } : m)))
    },
    [],
  )

  const openCreateComposer = useCallback(() => {
    setEditingMoment(null)
    setIsComposerOpen(true)
  }, [])

  const openEditComposer = useCallback((moment: MomentPost) => {
    setEditingMoment(moment)
    setIsComposerOpen(true)
  }, [])

  const closeComposer = useCallback(() => {
    setIsComposerOpen(false)
    setEditingMoment(null)
  }, [])

  const openComments = useCallback((momentId: string, targetCommentId?: string | null) => {
    setCommentsMomentId(momentId)
    setHighlightCommentId(targetCommentId ?? null)
  }, [])

  const closeComments = useCallback(() => {
    setCommentsMomentId(null)
    setHighlightCommentId(null)
  }, [])

  const openShare = useCallback((moment: MomentPost) => setShareMomentObj(moment), [])
  const closeShare = useCallback(() => setShareMomentObj(null), [])
  const openSafety = useCallback((moment: MomentPost) => setSafetyMoment(moment), [])
  const closeSafety = useCallback(() => setSafetyMoment(null), [])

  const openNotifications = useCallback(() => {
    setIsNotificationsOpen(true)
    void refreshNotifications()
  }, [refreshNotifications])

  const closeNotifications = useCallback(() => {
    setIsNotificationsOpen(false)
  }, [])

  const publishMoment = useCallback(async (input: PublishMomentInput): Promise<MomentPost> => {
    const created = await apiCreateMoment({
      caption: input.caption.trim() || undefined,
      mediaIds: input.mediaIds,
      hashtags: input.hashtags,
      mentionedUserIds: input.mentionedUserIds,
      location: input.location?.trim() || undefined,
      visibility: input.visibility,
      mediaOrientation: input.mediaOrientation ?? 'AUTO',
    })
    const post = mapApiMomentToPost(created)
    setMoments((prev) => dedupeMoments([post, ...prev]))
    setProfileRefreshVersion((v) => v + 1)
    return post
  }, [])

  const updateMoment = useCallback(
    async (momentId: string, input: UpdateMomentInput): Promise<MomentPost> => {
      const updated = await apiUpdateMoment(momentId, {
        caption: input.caption.trim() || null,
        hashtags: input.hashtags,
        mentionedUserIds: input.mentionedUserIds,
        location: input.location?.trim() || null,
        visibility: input.visibility,
        ...(input.mediaOrientation !== undefined ? { mediaOrientation: input.mediaOrientation } : {}),
        ...(input.mediaIds ? { mediaIds: input.mediaIds } : {}),
      })
      const post = mapApiMomentToPost(updated)
      setMoments((prev) => prev.map((m) => (m.id === momentId ? post : m)))
      setProfileRefreshVersion((v) => v + 1)
      return post
    },
    [],
  )

  const deleteMoment = useCallback(async (momentId: string) => {
    await apiDeleteMoment(momentId)
    setMoments((prev) => prev.filter((m) => m.id !== momentId))
    setProfileRefreshVersion((v) => v + 1)
    showMomentToast('Post deleted')
  }, [showMomentToast])

  const toggleLikeMoment = useCallback(
    async (momentId: string) => {
      if (likeInflightRef.current.has(momentId)) return
      const target = momentsRef.current.find((m) => m.id === momentId)
      if (!target) return

      likeInflightRef.current.add(momentId)
      const prevLiked = target.isLiked
      const prevCount = target.likesCount
      const nextLiked = !prevLiked

      setMoments((prev) =>
        prev.map((m) =>
          m.id === momentId
            ? { ...m, isLiked: nextLiked, likesCount: Math.max(0, prevCount + (nextLiked ? 1 : -1)) }
            : m,
        ),
      )

      try {
        const res = nextLiked ? await apiLikeMoment(momentId) : await apiUnlikeMoment(momentId)
        setMoments((prev) =>
          prev.map((m) =>
            m.id === momentId ? { ...m, isLiked: res.isLiked, likesCount: res.likesCount } : m,
          ),
        )
      } catch (err) {
        setMoments((prev) =>
          prev.map((m) =>
            m.id === momentId ? { ...m, isLiked: prevLiked, likesCount: prevCount } : m,
          ),
        )
        showMomentToast(err instanceof Error ? err.message : 'Could not update like.')
      } finally {
        likeInflightRef.current.delete(momentId)
      }
    },
    [showMomentToast],
  )

  const shareMomentViaDm = useCallback(async (momentId: string, recipientIds: string[]) => {
    const res = await apiShareMoment(momentId, { channel: 'DM', recipientIds })
    setMoments((prev) =>
      prev.map((m) => (m.id === momentId ? { ...m, sharesCount: res.sharesCount } : m)),
    )
    return res.sharesCount
  }, [])

  const shareMomentCopyLink = useCallback(async (momentId: string) => {
    const res = await apiShareMoment(momentId, { channel: 'COPY_LINK' })
    setMoments((prev) =>
      prev.map((m) => (m.id === momentId ? { ...m, sharesCount: res.sharesCount } : m)),
    )
    return res.shareLink
  }, [])

  const hideMoment = useCallback(
    async (momentId: string) => {
      await apiHideMoment(momentId)
      setMoments((prev) => prev.filter((m) => m.id !== momentId))
      showMomentToast('Post hidden', () => {
        void apiUnhideMoment(momentId).then(() => {
          void refreshFeed()
          showMomentToast('Post restored')
        })
      })
    },
    [refreshFeed, showMomentToast],
  )

  const blockUser = useCallback(
    async (userId: string, userName: string) => {
      await apiBlockUser(userId)
      setMoments((prev) => prev.filter((m) => m.authorId !== userId))
      setProfileRefreshVersion((v) => v + 1)
      void refreshUnreadCount()
      showMomentToast(`Blocked ${userName}`)
    },
    [refreshUnreadCount, showMomentToast],
  )

  const unblockUser = useCallback(
    async (userId: string) => {
      await apiUnblockUser(userId)
      void refreshFeed()
      void refreshUnreadCount()
      showMomentToast('User unblocked')
    },
    [refreshFeed, refreshUnreadCount, showMomentToast],
  )

  const reportMoment = useCallback(
    async (momentId: string, reason: MomentReportReason, details?: string) => {
      await apiReportMoment(momentId, { reason, details })
      showMomentToast('Report submitted. Thank you.')
    },
    [showMomentToast],
  )

  const markOneNotificationRead = useCallback(async (notificationId: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n)),
    )
    try {
      const res = await markNotificationRead(notificationId)
      setUnreadCount(res.unreadCount)
    } catch {
      // ignore
    }
  }, [])

  const markAllRead = useCallback(async () => {
    const cutoff = new Date().toISOString()
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
    setUnreadCount(0)
    try {
      const res = await markAllNotificationsRead(cutoff)
      setUnreadCount(res.unreadCount)
    } catch {
      void refreshUnreadCount()
    }
  }, [refreshUnreadCount])

  const eventAttendInflightRef = useRef<Set<string>>(new Set())
  const roomEventsRef = useRef<FeedRoomEventItem[]>([])
  roomEventsRef.current = roomEvents

  const toggleFeedEventAttendance = useCallback(
    async (roomCode: string, eventId: string) => {
      if (eventAttendInflightRef.current.has(eventId)) return
      const target = roomEventsRef.current.find((e) => e.id === eventId)
      if (!target) return

      eventAttendInflightRef.current.add(eventId)
      const prevAttending = target.isAttending
      const prevCount = target.attendeesCount
      const nextAttending = !prevAttending

      setRoomEvents((prev) =>
        prev.map((e) =>
          e.id === eventId
            ? {
                ...e,
                isAttending: nextAttending,
                attendeesCount: Math.max(0, prevCount + (nextAttending ? 1 : -1)),
              }
            : e,
        ),
      )

      try {
        const res = await toggleRoomEventAttendance(roomCode, eventId)
        setRoomEvents((prev) =>
          prev.map((e) =>
            e.id === eventId
              ? { ...e, isAttending: res.isAttending, attendeesCount: res.attendeesCount }
              : e,
          ),
        )
      } catch (err) {
        setRoomEvents((prev) =>
          prev.map((e) =>
            e.id === eventId
              ? { ...e, isAttending: prevAttending, attendeesCount: prevCount }
              : e,
          ),
        )
        showMomentToast(err instanceof Error ? err.message : 'Could not update attendance.')
      } finally {
        eventAttendInflightRef.current.delete(eventId)
      }
    },
    [showMomentToast],
  )

  const value = useMemo<MomentsContextValue>(
    () => ({
      moments,
      visibleMoments: moments,
      roomEvents,
      toggleFeedEventAttendance,
      feedTab,
      setFeedTab,
      feedLoading,
      feedLoadingMore,
      feedError,
      feedHasMore: Boolean(feedNextCursor),
      refreshFeed,
      loadMoreFeed,
      upsertMoment,
      updateMomentCounters,
      profileRefreshVersion,
      toastMessage,
      toastUndoAction,
      isComposerOpen,
      editingMoment,
      commentsMomentId,
      highlightCommentId,
      shareMomentObj,
      safetyMoment,
      isNotificationsOpen,
      openCreateComposer,
      openEditComposer,
      closeComposer,
      openComments,
      closeComments,
      openShare,
      closeShare,
      openSafety,
      closeSafety,
      openNotifications,
      closeNotifications,
      publishMoment,
      updateMoment,
      deleteMoment,
      toggleLikeMoment,
      shareMomentViaDm,
      shareMomentCopyLink,
      hideMoment,
      blockUser,
      unblockUser,
      reportMoment,
      showMomentToast,
      notifications,
      unreadCount,
      notificationsLoading,
      notificationsLoadingMore,
      notificationsError,
      notificationsHasMore: Boolean(notificationsNextCursor),
      notificationsUnreadOnly,
      setNotificationsUnreadOnly,
      refreshNotifications,
      loadMoreNotifications,
      markOneNotificationRead,
      markAllRead,
    }),
    [
      moments,
      roomEvents,
      toggleFeedEventAttendance,
      feedTab,
      setFeedTab,
      feedLoading,
      feedLoadingMore,
      feedError,
      feedNextCursor,
      refreshFeed,
      loadMoreFeed,
      upsertMoment,
      updateMomentCounters,
      profileRefreshVersion,
      toastMessage,
      toastUndoAction,
      isComposerOpen,
      editingMoment,
      commentsMomentId,
      highlightCommentId,
      shareMomentObj,
      safetyMoment,
      isNotificationsOpen,
      openCreateComposer,
      openEditComposer,
      closeComposer,
      openComments,
      closeComments,
      openShare,
      closeShare,
      openSafety,
      closeSafety,
      openNotifications,
      closeNotifications,
      publishMoment,
      updateMoment,
      deleteMoment,
      toggleLikeMoment,
      shareMomentViaDm,
      shareMomentCopyLink,
      hideMoment,
      blockUser,
      unblockUser,
      reportMoment,
      showMomentToast,
      notifications,
      unreadCount,
      notificationsLoading,
      notificationsLoadingMore,
      notificationsError,
      notificationsNextCursor,
      notificationsUnreadOnly,
      setNotificationsUnreadOnly,
      refreshNotifications,
      loadMoreNotifications,
      markOneNotificationRead,
      markAllRead,
    ],
  )

  const actionsValue = useMemo<MomentsActionsValue>(
    () => ({
      openCreateComposer,
      openEditComposer,
      openComments,
      openShare,
      openSafety,
      openNotifications,
      toggleLikeMoment,
    }),
    [
      openCreateComposer,
      openEditComposer,
      openComments,
      openShare,
      openSafety,
      openNotifications,
      toggleLikeMoment,
    ],
  )

  const badgeValue = useMemo(
    () => ({ unreadCount, openNotifications }),
    [unreadCount, openNotifications],
  )

  const toastValue = useMemo(
    () => ({ toastMessage, toastUndoAction }),
    [toastMessage, toastUndoAction],
  )

  return (
    <MomentsContext.Provider value={value}>
      <MomentsActionsContext.Provider value={actionsValue}>
        <MomentsNotificationBadgeContext.Provider value={badgeValue}>
          <MomentsToastContext.Provider value={toastValue}>{children}</MomentsToastContext.Provider>
        </MomentsNotificationBadgeContext.Provider>
      </MomentsActionsContext.Provider>
    </MomentsContext.Provider>
  )
}

export function useMoments() {
  const ctx = useContext(MomentsContext)
  if (!ctx) {
    throw new Error('useMoments must be used within MomentsProvider')
  }
  return ctx
}

export function useMomentActions() {
  const ctx = useContext(MomentsActionsContext)
  if (!ctx) {
    throw new Error('useMomentActions must be used within MomentsProvider')
  }
  return ctx
}

export function useMomentNotificationBadge() {
  const ctx = useContext(MomentsNotificationBadgeContext)
  if (!ctx) {
    throw new Error('useMomentNotificationBadge must be used within MomentsProvider')
  }
  return ctx
}

export function useMomentToast() {
  const ctx = useContext(MomentsToastContext)
  if (!ctx) {
    throw new Error('useMomentToast must be used within MomentsProvider')
  }
  return ctx
}
