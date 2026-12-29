'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { VerifiedTick } from '@/components/ochat/verified-tick'
import {
  Bell,
  Crown,
  Heart,
  Loader2,
  Phone,
  Plus,
  Search,
  UserPlus,
  X,
} from 'lucide-react'
import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { resolveAvatarUrl } from '@/lib/auth-client'
import {
  type ChatConversation,
  type ChatMessage,
  type ChatStory,
  fetchChatInbox,
  formatChatTimestamp,
  getDmSocket,
  markStoryViewed,
  startConversation,
  uploadChatStory,
} from '@/lib/chat-client'
import { cn } from '@/lib/utils'
import { ChatThreadDrawer } from './chat-thread-drawer'
import { useDashboardSession } from './dashboard-session-provider'
import { NewChatDrawer } from './new-chat-drawer'

type ChatFilter = 'all' | 'unread' | 'friends' | 'matches'

const CHAT_INBOX_STORAGE_KEY = 'ochat_chat_inbox_cache_v1'

type ChatInboxCache = {
  userId?: string
  conversations: ChatConversation[]
  totalUnread: number
  stories: ChatStory[]
  nextCursor: string | null
}

let inboxCache: ChatInboxCache | null = null

function readInitialInboxCache(): ChatInboxCache | null {
  if (inboxCache) return inboxCache
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(CHAT_INBOX_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ChatInboxCache
    if (Array.isArray(parsed?.conversations)) {
      inboxCache = parsed
      return parsed
    }
  } catch {
    // Ignore storage errors
  }
  return null
}

export function DashboardChat() {
  const { user, setUnreadChatCount } = useDashboardSession()

  const initialCache = useMemo(() => {
    const c = readInitialInboxCache()
    if (!c) return null
    if (user?.id && c.userId && c.userId !== user.id) return null
    return c
  }, [user?.id])

  const [filter, setFilter] = useState<ChatFilter>('all')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [conversations, setConversations] = useState<ChatConversation[]>(
    () => initialCache?.conversations ?? [],
  )
  const [totalUnread, setTotalUnread] = useState(() => initialCache?.totalUnread ?? 0)
  const [nextCursor, setNextCursor] = useState<string | null>(() => initialCache?.nextCursor ?? null)
  const [loading, setLoading] = useState(() => !initialCache)
  const [loadingMore, setLoadingMore] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)

  const [stories, setStories] = useState<ChatStory[]>(() => initialCache?.stories ?? [])
  const [uploadingStory, setUploadingStory] = useState(false)
  const [activeStory, setActiveStory] = useState<ChatStory | null>(null)

  const [isNewChatOpen, setIsNewChatOpen] = useState(false)
  const [activeConversation, setActiveConversation] = useState<ChatConversation | null>(null)
  const [initialDraft, setInitialDraft] = useState<string>('')
  const [typingConvIds, setTypingConvIds] = useState<Record<string, boolean>>({})
  const [mounted, setMounted] = useState(false)

  const storyInputRef = useRef<HTMLInputElement | null>(null)
  const inboxAbortRef = useRef<AbortController | null>(null)
  const userIdRef = useRef<string | undefined>(user?.id)
  userIdRef.current = user?.id

  useEffect(() => {
    setMounted(true)
  }, [])

  const loadInbox = useCallback(async (cursor?: string | null) => {
    const isLoadMore = Boolean(cursor)
    if (!isLoadMore) {
      inboxAbortRef.current?.abort()
    }
    const controller = new AbortController()
    if (!isLoadMore) {
      inboxAbortRef.current = controller
    } else {
      setLoadingMore(true)
    }

    try {
      const page = await fetchChatInbox({
        limit: 25,
        cursor,
        signal: controller.signal,
        timeoutMs: 10_000,
      })

      if (controller.signal.aborted) return

      setConversations((prev) => {
        const nextConvs = isLoadMore
          ? [...prev, ...page.conversations.filter((n) => !prev.some((p) => p.id === n.id))]
          : page.conversations
        const nextUnread = isLoadMore
          ? nextConvs.reduce((sum, c) => sum + c.unreadCount, 0)
          : page.totalUnread

        setTotalUnread(nextUnread)
        setNextCursor(page.nextCursor)
        if (!isLoadMore) {
          setStories(page.stories)
        }

        const snapshot: ChatInboxCache = {
          userId: userIdRef.current,
          conversations: nextConvs,
          totalUnread: nextUnread,
          stories: isLoadMore ? stories : page.stories,
          nextCursor: page.nextCursor,
        }
        inboxCache = snapshot
        try {
          window.sessionStorage.setItem(CHAT_INBOX_STORAGE_KEY, JSON.stringify(snapshot))
        } catch {
          // Ignore storage quota errors
        }
        return nextConvs
      })
      setErrorText(null)
    } catch (err) {
      if (controller.signal.aborted && !(err instanceof Error && err.message === 'Request timed out')) {
        return
      }
      setErrorText(err instanceof Error ? err.message : 'Could not load chats')
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false)
        setLoadingMore(false)
      }
    }
  }, [])

  useEffect(() => {
    setUnreadChatCount(totalUnread)
  }, [totalUnread, setUnreadChatCount])

  useEffect(() => {
    void loadInbox()
    return () => {
      inboxAbortRef.current?.abort()
    }
  }, [loadInbox])

  // Real-time Socket.IO updates for inbox list, online presence & typing preview
  useEffect(() => {
    if (!user) return
    const socket = getDmSocket()
    if (!socket) return

    const onPresence = (payload: { userId: string; online: boolean }) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.peer.id === payload.userId ? { ...c, peer: { ...c.peer, online: payload.online } } : c,
        ),
      )
      setStories((prev) =>
        prev.map((s) => (s.userId === payload.userId ? { ...s, online: payload.online } : s)),
      )
    }

    const onNewMessage = (payload: {
      conversationId: string
      message: ChatMessage
      lastMessageText: string
      lastMessageKind: ChatMessage['kind']
      lastMessageAt: string
    }) => {
      const isFromOther = Boolean(payload.message.senderId && payload.message.senderId !== user.id)
      const isViewingThis = activeConversation?.id === payload.conversationId

      setConversations((prev) => {
        const exists = prev.some((c) => c.id === payload.conversationId)
        if (!exists) {
          void loadInbox()
          return prev
        }
        const updated = prev.map((c) => {
          if (c.id !== payload.conversationId) return c
          return {
            ...c,
            lastMessageText: payload.lastMessageText,
            lastMessageKind: payload.lastMessageKind,
            lastMessageAt: payload.lastMessageAt,
            unreadCount: isFromOther && !isViewingThis ? c.unreadCount + 1 : c.unreadCount,
          }
        })
        return updated.sort(
          (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
        )
      })

      if (isFromOther && !isViewingThis) {
        setTotalUnread((prev) => prev + 1)
      }
    }

    const onTyping = (payload: { conversationId: string; userId: string }) => {
      if (payload.userId !== user.id) {
        setTypingConvIds((prev) => ({ ...prev, [payload.conversationId]: true }))
      }
    }

    const onStopTyping = (payload: { conversationId: string; userId: string }) => {
      if (payload.userId !== user.id) {
        setTypingConvIds((prev) => ({ ...prev, [payload.conversationId]: false }))
      }
    }

    socket.on('presence:update', onPresence)
    socket.on('dm:new_message', onNewMessage)
    socket.on('dm:typing', onTyping)
    socket.on('dm:stop_typing', onStopTyping)

    return () => {
      socket.off('presence:update', onPresence)
      socket.off('dm:new_message', onNewMessage)
      socket.off('dm:typing', onTyping)
      socket.off('dm:stop_typing', onStopTyping)
    }
  }, [user?.id, activeConversation?.id, loadInbox])

  const handleOpenConversation = (conv: ChatConversation) => {
    setActiveConversation(conv)
    if (conv.unreadCount > 0) {
      setConversations((prev) => prev.map((c) => (c.id === conv.id ? { ...c, unreadCount: 0 } : c)))
      setTotalUnread((prev) => Math.max(0, prev - conv.unreadCount))
    }
  }

  const handleStoryFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setUploadingStory(true)
    setErrorText(null)
    try {
      const created = await uploadChatStory(file)
      setStories((prev) => [created, ...prev.filter((s) => s.userId !== created.userId)])
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not publish story')
    } finally {
      setUploadingStory(false)
    }
  }

  const handleOpenStory = (story: ChatStory) => {
    setActiveStory(story)
    if (!story.viewedByMe) {
      setStories((prev) => prev.map((s) => (s.id === story.id ? { ...s, viewedByMe: true } : s)))
      void markStoryViewed(story.id)
    }
  }

  const handleReplyFromStory = async (story: ChatStory) => {
    if (!user || story.userId === user.id) return
    setActiveStory(null)
    try {
      const conv = await startConversation(story.userId)
      handleOpenConversation(conv)
    } catch {
      // Ignore if unable to open
    }
  }

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return conversations.filter((item) => {
      if (filter === 'unread' && item.unreadCount <= 0) return false
      if (filter === 'friends' && item.category !== 'FRIEND') return false
      if (filter === 'matches' && item.category !== 'MATCH') return false
      if (q) {
        const hay = `${item.peer.name} ${item.peer.numericId} ${item.lastMessageText}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [conversations, filter, searchQuery])

  const myStory = useMemo(() => stories.find((s) => s.userId === user?.id) ?? null, [stories, user?.id])
  const otherStories = useMemo(() => stories.filter((s) => s.userId !== user?.id), [stories, user?.id])

  // Also show active peers from conversations in the horizontal strip if few stories exist
  const stripPeers = useMemo(() => {
    const storyUserIds = new Set(stories.map((s) => s.userId))
    return conversations
      .filter((c) => !c.isOfficial && !storyUserIds.has(c.peer.id))
      .slice(0, 8)
  }, [conversations, stories])

  // Support deep-linking directly into a conversation (e.g. from User Profile Sheet "Message")
  const openedFromQueryRef = useRef(false)
  useEffect(() => {
    if (openedFromQueryRef.current || conversations.length === 0 || typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const openId = params.get('open')
    const prefill = params.get('prefill')
    if (!openId) return
    const match = conversations.find((c) => c.id === openId)
    if (match) {
      openedFromQueryRef.current = true
      if (prefill?.trim()) {
        setInitialDraft(prefill.trim().slice(0, 500))
      }
      handleOpenConversation(match)
      window.history.replaceState({}, '', '/dashboard/chat')
    }
  }, [conversations, handleOpenConversation])

  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-[#f5effb]">
      <input
        ref={storyInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        onChange={handleStoryFileChange}
        className="hidden"
      />

      {/* Velvet Purple Gradient Header + Filter Pills + Stories Strip */}
      <section className="relative overflow-hidden bg-linear-to-b from-[#2b1748] via-[#4a2671] to-[#7c56a4] pb-6 text-white">
        {/* Soft ambient radial glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-12 size-48 rounded-full bg-fuchsia-400/20 blur-3xl"
        />

        {/* Top Bar: OchatLive Logo + Action Icons */}
        <div className="relative z-10 flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),0.9rem)]">
          <div className="flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-full bg-linear-to-br from-rose-400 via-pink-500 to-purple-500 shadow-sm">
              <Heart className="size-3.5 fill-white text-white" aria-hidden="true" />
            </span>
            <span className="text-base font-extrabold tracking-tight text-white">OchatLive</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => !prev)
                if (searchOpen) setSearchQuery('')
              }}
              aria-label="Search chats"
              className={cn(
                'grid size-9 place-items-center rounded-full transition-colors',
                searchOpen ? 'bg-white/25 text-white' : 'text-white/90 hover:bg-white/12',
              )}
            >
              <Search className="size-4.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsNewChatOpen(true)}
              aria-label="Start new chat"
              className="grid size-9 place-items-center rounded-full text-white/90 transition-colors hover:bg-white/12"
            >
              <UserPlus className="size-4.5" />
            </button>
            <button
              type="button"
              onClick={() => setFilter((prev) => (prev === 'unread' ? 'all' : 'unread'))}
              aria-label="Unread notifications"
              className="relative grid size-9 place-items-center rounded-full text-white/90 transition-colors hover:bg-white/12"
            >
              <Bell className="size-4.5" />
              {totalUnread > 0 && (
                <span className="absolute top-2 right-2 size-2 rounded-full bg-rose-500 ring-2 ring-[#3c1e5c]" />
              )}
            </button>
          </div>
        </div>

        {/* Title */}
        <div className="relative z-10 px-4 pt-2.5">
          <h1 className="text-2xl font-extrabold tracking-tight text-white">Chats</h1>
        </div>

        {/* Collapsible Search Input */}
        <AnimatePresence>
          {searchOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="relative z-10 overflow-hidden px-4 pt-2.5"
            >
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-purple-200" />
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search people or messages..."
                  className="w-full rounded-full border border-white/20 bg-white/14 py-2 pr-4 pl-9 text-xs font-medium text-white placeholder:text-purple-100/70 backdrop-blur-md focus:border-white/45 focus:outline-none"
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Filter Pill Tabs */}
        <div className="relative z-10 mt-3.5 flex items-center gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'unread', label: 'Unread', badge: totalUnread },
              { id: 'friends', label: 'Friends' },
              { id: 'matches', label: 'Matches ❤️' },
            ] as const
          ).map((tab) => {
            const selected = filter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all active:scale-95',
                  selected
                    ? 'bg-linear-to-r from-[#ede4ff] to-[#f8dfff] text-[#3a1f5c] shadow-sm'
                    : 'bg-white/15 text-white/90 backdrop-blur-xs hover:bg-white/22',
                )}
              >
                <span>{tab.label}</span>
                {'badge' in tab && tab.badge > 0 && (
                  <span className="grid min-w-4.5 place-items-center rounded-full bg-rose-500 px-1.5 py-0.2 text-[10px] font-extrabold text-white tabular-nums">
                    {tab.badge}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Horizontal Stories & Active Online Strip */}
        <div className="relative z-10 mt-4 flex items-start gap-3.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {/* My Story Tile */}
          <div className="flex shrink-0 flex-col items-center gap-1.5">
            <div className="relative">
              <button
                type="button"
                disabled={uploadingStory}
                onClick={() => (myStory ? handleOpenStory(myStory) : storyInputRef.current?.click())}
                className={cn(
                  'relative flex size-14 aspect-square shrink-0 items-center justify-center overflow-hidden rounded-full p-[2.5px] transition-transform active:scale-95',
                  myStory
                    ? 'bg-linear-to-tr from-rose-400 via-fuchsia-400 to-amber-300'
                    : 'bg-white/40',
                )}
              >
                <span className="block size-full overflow-hidden rounded-full bg-[#3a1f5c]">
                  <img
                    src={resolveAvatarUrl(user?.avatarUrl) || PRESET_AVATARS[0].src}
                    alt="My Story"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                        e.currentTarget.src = PRESET_AVATARS[0].src
                      }
                    }}
                    className="block h-full w-full object-cover object-center"
                  />
                </span>
              </button>
              <button
                type="button"
                disabled={uploadingStory}
                onClick={() => storyInputRef.current?.click()}
                aria-label="Add to My Story"
                className="absolute -right-0.5 -bottom-0.5 grid size-5.5 place-items-center rounded-full bg-lavender text-white ring-2 ring-[#5c3688] transition-transform hover:scale-105"
              >
                {uploadingStory ? <Loader2 className="size-3 animate-spin" /> : <Plus className="size-3.5 stroke-[3]" />}
              </button>
            </div>
            <span className="max-w-14 truncate text-[11px] font-semibold text-white/95">My Story</span>
          </div>

          {/* Active Stories */}
          {otherStories.map((story) => (
            <button
              key={story.id}
              type="button"
              onClick={() => handleOpenStory(story)}
              className="flex shrink-0 flex-col items-center gap-1.5 transition-transform active:scale-95"
            >
              <div className="relative">
                <span
                  className={cn(
                    'flex size-14 aspect-square shrink-0 items-center justify-center overflow-hidden rounded-full p-[2.5px]',
                    story.viewedByMe
                      ? 'bg-white/35'
                      : 'bg-linear-to-tr from-rose-400 via-fuchsia-400 to-amber-300',
                  )}
                >
                  <span className="block size-full overflow-hidden rounded-full bg-[#3a1f5c] ring-2 ring-[#5c3688]">
                    <img
                      src={resolveAvatarUrl(story.userAvatar) || PRESET_AVATARS[0].src}
                      alt={story.userName}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                          e.currentTarget.src = PRESET_AVATARS[0].src
                        }
                      }}
                      className="block h-full w-full object-cover object-center"
                    />
                  </span>
                </span>
                {story.online && (
                  <span className="absolute right-0 bottom-0 size-3.5 rounded-full bg-emerald-400 ring-2 ring-[#5c3688]" />
                )}
              </div>
              <span className="max-w-14 truncate text-[11px] font-semibold text-white/95">
                {story.userName.split(' ')[0]}
              </span>
            </button>
          ))}

          {/* Active Conversation Peers (who haven't posted a story yet) */}
          {stripPeers.map((conv) => (
            <button
              key={`strip-${conv.id}`}
              type="button"
              onClick={() => handleOpenConversation(conv)}
              className="flex shrink-0 flex-col items-center gap-1.5 transition-transform active:scale-95"
            >
              <div className="relative">
                <span className="flex size-14 aspect-square shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/30 p-[2.5px]">
                  <span className="block size-full overflow-hidden rounded-full bg-[#3a1f5c] ring-2 ring-[#5c3688]">
                    <img
                      src={resolveAvatarUrl(conv.peer.avatarUrl) || PRESET_AVATARS[0].src}
                      alt={conv.peer.name}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                          e.currentTarget.src = PRESET_AVATARS[0].src
                        }
                      }}
                      className="block h-full w-full object-cover object-center"
                    />
                  </span>
                </span>
                {conv.peer.online && (
                  <span className="absolute right-0 bottom-0 size-3.5 rounded-full bg-emerald-400 ring-2 ring-[#5c3688]" />
                )}
              </div>
              <span className="max-w-14 truncate text-[11px] font-semibold text-white/95">
                {conv.peer.name.split(' ')[0]}
              </span>
            </button>
          ))}
        </div>

        {/* Soft bottom fade into canvas */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-linear-to-b from-transparent to-[#f5effb]"
        />
      </section>

      {/* Conversation Cards List */}
      <section aria-label="Conversations" className="relative z-10 -mt-1 flex-1 px-3.5 pb-6">
        {errorText && (
          <div
            role="alert"
            className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700"
          >
            <span>{errorText}</span>
            <button
              type="button"
              onClick={() => {
                setLoading(true)
                void loadInbox()
              }}
              className="shrink-0 rounded-full bg-rose-600 px-3 py-1 text-[11px] font-bold text-white"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex flex-col gap-2.5 pt-2">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="flex h-[74px] animate-pulse items-center gap-3 rounded-[22px] bg-surface/80 px-3.5 shadow-xs"
              >
                <div className="size-12 rounded-full bg-line" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-28 rounded-full bg-line" />
                  <div className="h-3 w-44 rounded-full bg-line/70" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredConversations.length === 0 ? (
          <div className="mt-4 flex flex-col items-center rounded-[24px] border border-line bg-surface px-6 py-10 text-center shadow-xs">
            <span className="grid size-13 place-items-center rounded-full bg-lavender/15 text-lavender">
              <UserPlus className="size-6" />
            </span>
            <p className="mt-3 font-serif text-lg font-semibold text-ink">
              {filter === 'all' ? 'Start your first chat' : `No ${filter} conversations yet`}
            </p>
            <p className="mt-1 max-w-xs text-xs text-ink-soft">
              Find OchatLive members by name or ID and say hi!
            </p>
            <button
              type="button"
              onClick={() => setIsNewChatOpen(true)}
              className="bg-brand-primary mt-4 inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold text-white shadow-card transition-transform active:scale-95"
            >
              <UserPlus className="size-3.5" />
              Find People to Chat
            </button>
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5 [contain:layout_style]">
            {filteredConversations.map((conv) => {
              const isTyping = Boolean(typingConvIds[conv.id])
              const isVip =
                !conv.isOfficial &&
                conv.peer.subscriptionTier &&
                conv.peer.subscriptionTier !== 'FREE'

              return (
                <li key={conv.id}>
                  <button
                    type="button"
                    onClick={() => handleOpenConversation(conv)}
                    className="flex w-full items-center gap-3 rounded-[22px] bg-surface px-3.5 py-3 text-left shadow-[0_6px_22px_-12px_rgba(74,38,113,0.22)] transition-transform hover:bg-white active:scale-[0.99]"
                  >
                    {/* Avatar + Online / Official Dot */}
                    <div className="relative size-12 shrink-0">
                      {conv.isOfficial ? (
                        <span className="grid size-12 place-items-center rounded-full bg-linear-to-br from-[#522882] via-[#7c3fa8] to-[#c94a8b] shadow-xs">
                          <Heart className="size-6 fill-amber-200/90 text-pink-200" aria-hidden="true" />
                        </span>
                      ) : (
                        <img
                          src={resolveAvatarUrl(conv.peer.avatarUrl) || PRESET_AVATARS[0].src}
                          alt={conv.peer.name}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                              e.currentTarget.src = PRESET_AVATARS[0].src
                            }
                          }}
                          className="size-12 rounded-full object-cover"
                        />
                      )}

                      {conv.isOfficial ? (
                        <span className="absolute -top-0.5 -right-0.5 size-3 rounded-full bg-rose-500 ring-2 ring-surface" />
                      ) : (
                        conv.peer.online && (
                          <span className="absolute right-0 bottom-0 size-3.5 rounded-full bg-emerald-400 ring-2 ring-surface" />
                        )
                      )}
                    </div>

                    {/* Name + Preview */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[14px] font-extrabold text-ink">
                          {conv.peer.name}
                        </span>
                        {isVip && (
                          <Crown className="size-3.5 shrink-0 fill-amber-400 text-amber-500" aria-label="VIP" />
                        )}
                        {conv.peer.isVerified && <VerifiedTick className="size-4" />}
                      </div>

                      <p
                        className={cn(
                          'mt-0.5 flex items-center gap-1 truncate text-xs',
                          isTyping
                            ? 'font-bold text-lavender'
                            : conv.unreadCount > 0
                              ? 'font-semibold text-ink'
                              : 'font-medium text-ink-soft',
                        )}
                      >
                        {isTyping ? (
                          'typing...'
                        ) : conv.lastMessageKind === 'CALL' ? (
                          <>
                            <Phone className="size-3 shrink-0 text-lavender" aria-hidden="true" />
                            <span className="truncate">{conv.lastMessageText}</span>
                          </>
                        ) : (
                          <span className="truncate">{conv.lastMessageText || 'Say hi!'}</span>
                        )}
                      </p>
                    </div>

                    {/* Right: Timestamp + Pink Unread Count */}
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className="text-[11px] font-medium text-ink-soft tabular-nums">
                        {formatChatTimestamp(conv.lastMessageAt)}
                      </span>
                      {conv.unreadCount > 0 ? (
                        <span className="grid min-w-5 place-items-center rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] leading-none font-extrabold text-white tabular-nums">
                          {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                        </span>
                      ) : (
                        <span className="h-4" aria-hidden="true" />
                      )}
                    </div>
                  </button>
                </li>
              )
            })}

            {nextCursor && (
              <li className="pt-1 text-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void loadInbox(nextCursor)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-bold text-ink shadow-xs transition-colors hover:bg-surface-soft disabled:opacity-60"
                >
                  {loadingMore && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                  <span>{loadingMore ? 'Loading...' : 'Load older chats'}</span>
                </button>
              </li>
            )}
          </ul>
        )}
      </section>

      {/* New Chat User Search Drawer */}
      <NewChatDrawer
        isOpen={isNewChatOpen}
        onClose={() => setIsNewChatOpen(false)}
        onConversationReady={(conv) => {
          setConversations((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)])
          handleOpenConversation(conv)
        }}
      />

      {/* Fullscreen 1-on-1 Chat Thread Drawer */}
      <ChatThreadDrawer
        conversation={activeConversation}
        initialDraft={initialDraft}
        onClose={() => {
          setActiveConversation(null)
          setInitialDraft('')
        }}
        onConversationUpdated={(conversationId, preview, kind, createdAt) => {
          setConversations((prev) =>
            prev
              .map((c) =>
                c.id === conversationId
                  ? { ...c, lastMessageText: preview, lastMessageKind: kind, lastMessageAt: createdAt }
                  : c,
              )
              .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()),
          )
        }}
      />

      {/* Fullscreen Story Viewer */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {activeStory && (
              <motion.div
                key="story-viewer"
                role="dialog"
                aria-modal="true"
                aria-label={`${activeStory.userName}'s story`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[98] flex flex-col items-center justify-center bg-night-deep/95 p-4 backdrop-blur-sm"
                onClick={() => setActiveStory(null)}
              >
                <div
                  className="relative flex w-full max-w-md flex-col gap-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between text-white">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={activeStory.userAvatar}
                        alt={activeStory.userName}
                        referrerPolicy="no-referrer"
                        className="size-9 rounded-full object-cover ring-2 ring-white/40"
                      />
                      <div>
                        <p className="text-xs font-extrabold">{activeStory.userName}</p>
                        <p className="text-[10px] text-white/75">{formatChatTimestamp(activeStory.createdAt)}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveStory(null)}
                      aria-label="Close story"
                      className="grid size-8 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"
                    >
                      <X className="size-4" />
                    </button>
                  </div>

                  <div className="relative aspect-[9/14] w-full overflow-hidden rounded-3xl bg-black/50 shadow-2xl">
                    <img
                      src={resolveAvatarUrl(activeStory.mediaUrl) || activeStory.mediaUrl}
                      alt={`${activeStory.userName}'s story`}
                      className="h-full w-full object-cover"
                    />
                    {activeStory.caption && (
                      <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 via-black/40 to-transparent p-4 text-center text-xs font-semibold text-white">
                        {activeStory.caption}
                      </div>
                    )}
                  </div>

                  {activeStory.userId !== user?.id && (
                    <button
                      type="button"
                      onClick={() => handleReplyFromStory(activeStory)}
                      className="bg-brand-primary w-full rounded-full py-2.5 text-xs font-bold text-white shadow-card"
                    >
                      Reply to {activeStory.userName.split(' ')[0]}
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  )
}
