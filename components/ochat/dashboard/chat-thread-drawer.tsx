'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { VerifiedTick } from '@/components/ochat/verified-tick'
import {
  ArrowLeft,
  Check,
  CheckCheck,
  CircleDollarSign,
  Crown,
  Gift,
  ImagePlus,
  Loader2,
  Phone,
  Send,
  Sparkles,
  X,
} from 'lucide-react'
import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { resolveAvatarUrl } from '@/lib/auth-client'
import {
  CHAT_GIFT_CATALOG,
  type ChatConversation,
  type ChatMessage,
  fetchMessages,
  getDmSocket,
  markConversationRead,
  sendChatMessage,
  uploadChatImage,
} from '@/lib/chat-client'
import { cn } from '@/lib/utils'
import { extractSharedMomentId, SharedMomentChatCard } from './moments/shared-moment-chat-card'
import { useDashboardSession } from './dashboard-session-provider'
import { useUserProfileSheet } from './user-profile-sheet'

const ICEBREAKER_CHIPS = ['👋 Hey!', '🎮 Up for a game?', '🎵 Love your vibe'] as const

function formatDateDivider(iso: string): string {
  const d = new Date(iso)
  const now = new Date()
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()

  if (sameDay(d, now)) return 'Today'
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (sameDay(d, yesterday)) return 'Yesterday'
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

type ChatThreadDrawerProps = {
  conversation: ChatConversation | null
  initialDraft?: string
  onClose: () => void
  onConversationUpdated: (conversationId: string, preview: string, kind: ChatMessage['kind'], createdAt: string) => void
}

export function ChatThreadDrawer({
  conversation,
  initialDraft,
  onClose,
  onConversationUpdated,
}: ChatThreadDrawerProps) {
  const { user, wallet, updateWallet } = useDashboardSession()
  const { openUserProfile } = useUserProfileSheet()
  const [mounted, setMounted] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [isGiftOpen, setIsGiftOpen] = useState(false)
  const [peerTyping, setPeerTyping] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)

  const listEndRef = useRef<HTMLDivElement | null>(null)
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const typingTimerRef = useRef<number | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (conversation && initialDraft) {
      setDraft(initialDraft)
    }
  }, [conversation?.id, initialDraft])

  useEffect(() => {
    if (!conversation) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [conversation])

  // Load messages for selected conversation
  useEffect(() => {
    if (!conversation) {
      setMessages([])
      setPeerTyping(false)
      setIsGiftOpen(false)
      setErrorText(null)
      return
    }

    let cancelled = false
    setLoading(true)
    setErrorText(null)
    fetchMessages(conversation.id)
      .then((list) => {
        if (!cancelled) setMessages(list)
      })
      .catch((err) => {
        if (!cancelled) setErrorText(err instanceof Error ? err.message : 'Could not load messages')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [conversation?.id])

  // Real-time Socket.IO events for active thread
  useEffect(() => {
    if (!conversation || !user) return
    const socket = getDmSocket()
    if (!socket) return

    const onNewMessage = (payload: { conversationId: string; message: ChatMessage }) => {
      if (payload.conversationId !== conversation.id) return
      setMessages((prev) => {
        if (prev.some((m) => m.id === payload.message.id)) return prev
        return [...prev, payload.message]
      })
      if (payload.message.senderId && payload.message.senderId !== user.id) {
        setPeerTyping(false)
        void markConversationRead(conversation.id)
      }
    }

    const onTyping = (payload: { conversationId: string; userId: string }) => {
      if (payload.conversationId === conversation.id && payload.userId !== user.id) {
        setPeerTyping(true)
      }
    }

    const onStopTyping = (payload: { conversationId: string; userId: string }) => {
      if (payload.conversationId === conversation.id && payload.userId !== user.id) {
        setPeerTyping(false)
      }
    }

    const onRead = (payload: { conversationId: string; readerId: string }) => {
      if (payload.conversationId !== conversation.id) return
      setMessages((prev) =>
        prev.map((m) =>
          m.readByIds.includes(payload.readerId)
            ? m
            : { ...m, readByIds: [...m.readByIds, payload.readerId] },
        ),
      )
    }

    socket.on('dm:new_message', onNewMessage)
    socket.on('dm:typing', onTyping)
    socket.on('dm:stop_typing', onStopTyping)
    socket.on('dm:read', onRead)

    return () => {
      socket.off('dm:new_message', onNewMessage)
      socket.off('dm:typing', onTyping)
      socket.off('dm:stop_typing', onStopTyping)
      socket.off('dm:read', onRead)
    }
  }, [conversation?.id, user?.id])

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, peerTyping])

  const emitTyping = () => {
    if (!conversation || conversation.isOfficial) return
    const socket = getDmSocket()
    if (!socket) return
    socket.emit('dm:typing', {
      conversationId: conversation.id,
      targetUserId: conversation.peer.id,
    })
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current)
    typingTimerRef.current = window.setTimeout(() => {
      socket.emit('dm:stop_typing', {
        conversationId: conversation.id,
        targetUserId: conversation.peer.id,
      })
    }, 1800)
  }

  const sendTextValue = async (rawText: string) => {
    if (!conversation || !rawText.trim() || sending) return
    const text = rawText.trim()
    setDraft('')
    setSending(true)
    setErrorText(null)
    try {
      const res = await sendChatMessage(conversation.id, { kind: 'TEXT', text })
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]))
      onConversationUpdated(conversation.id, text, 'TEXT', res.message.createdAt)
    } catch (err) {
      setDraft(text)
      setErrorText(err instanceof Error ? err.message : 'Could not send message')
    } finally {
      setSending(false)
    }
  }

  const handleSendText = async (e: FormEvent) => {
    e.preventDefault()
    await sendTextValue(draft)
  }

  const handleImagePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !conversation) return

    setUploadingPhoto(true)
    setErrorText(null)
    try {
      const mediaUrl = await uploadChatImage(file)
      const res = await sendChatMessage(conversation.id, { kind: 'IMAGE', mediaUrl, text: '📷 Photo' })
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]))
      onConversationUpdated(conversation.id, '📷 Sent a photo', 'IMAGE', res.message.createdAt)
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not send photo')
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleSendGift = async (gift: (typeof CHAT_GIFT_CATALOG)[number]) => {
    if (!conversation || sending) return
    setSending(true)
    setErrorText(null)
    try {
      const res = await sendChatMessage(conversation.id, {
        kind: 'GIFT',
        giftName: gift.name,
        giftEmoji: gift.emoji,
        giftCoins: gift.coins,
      })
      if (res.wallet) updateWallet(res.wallet)
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]))
      onConversationUpdated(conversation.id, `Sent a gift ${gift.emoji} ${gift.name}`, 'GIFT', res.message.createdAt)
      setIsGiftOpen(false)
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not send gift')
    } finally {
      setSending(false)
    }
  }

  const handleVoiceCallLog = async () => {
    if (!conversation || conversation.isOfficial || sending) return
    setSending(true)
    setErrorText(null)
    try {
      const res = await sendChatMessage(conversation.id, {
        kind: 'CALL',
        callDuration: 0,
        text: 'Voice call invite sent',
      })
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]))
      onConversationUpdated(conversation.id, 'Voice call invite sent', 'CALL', res.message.createdAt)
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not start voice call')
    } finally {
      setSending(false)
    }
  }

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {conversation && (
        <motion.div
          key="chat-thread-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Chat with ${conversation.peer.name}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[95] flex justify-center bg-[#f4ecf9]"
        >
          {/* Full-Bleed Edgeless Infinity Container (100% edge-to-edge on mobile/tablet, centered on desktop) */}
          <motion.div
            key="chat-thread-surface"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 360 }}
            className="relative flex h-dvh w-full flex-col overflow-hidden bg-[radial-gradient(ellipse_90%_42%_at_50%_0%,rgba(138,139,196,0.22),transparent_70%),radial-gradient(ellipse_75%_40%_at_90%_95%,rgba(226,184,213,0.34),transparent_68%),linear-gradient(180deg,#f6effb_0%,#fcfaff_48%,#f3ebf9_100%)] md:max-w-md md:shadow-2xl"
          >
            <input
              ref={imageInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={handleImagePick}
              className="hidden"
            />

            {/* Floating Frosted Velvet-Glass Header */}
            <header className="absolute inset-x-0 top-0 z-20 flex items-center gap-2.5 bg-[#2b1748]/85 px-3.5 pt-[max(env(safe-area-inset-top),0.85rem)] pb-3 text-white shadow-[0_10px_30px_-14px_rgba(43,23,72,0.55)] backdrop-blur-xl">
              <button
                type="button"
                onClick={onClose}
                aria-label="Back to chats"
                className="grid size-9 shrink-0 place-items-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/20 active:scale-95"
              >
                <ArrowLeft className="size-4.5" />
              </button>

              <button
                type="button"
                disabled={conversation.isOfficial}
                onClick={() => {
                  if (!conversation.isOfficial) {
                    openUserProfile(conversation.peer.id, {
                      name: conversation.peer.name,
                      avatarUrl: resolveAvatarUrl(conversation.peer.avatarUrl) ?? undefined,
                      zone: conversation.peer.zone,
                    })
                  }
                }}
                className={cn(
                  'flex min-w-0 flex-1 items-center gap-2.5 text-left',
                  !conversation.isOfficial && 'cursor-pointer transition-opacity hover:opacity-90',
                )}
              >
                <div className="relative size-10 shrink-0">
                  <img
                    src={resolveAvatarUrl(conversation.peer.avatarUrl) || PRESET_AVATARS[0].src}
                    alt={conversation.peer.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                        e.currentTarget.src = PRESET_AVATARS[0].src
                      }
                    }}
                    className="size-10 rounded-full object-cover ring-2 ring-white/30"
                  />
                  {conversation.peer.online && (
                    <span className="absolute right-0 bottom-0 size-2.5 rounded-full bg-emerald-400 ring-2 ring-[#2b1748]" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h2 className="truncate text-[14px] font-extrabold tracking-tight">{conversation.peer.name}</h2>
                    {conversation.peer.isVerified && <VerifiedTick className="size-4" />}
                    {!conversation.isOfficial &&
                      conversation.peer.subscriptionTier &&
                      conversation.peer.subscriptionTier !== 'FREE' && (
                        <Crown className="size-3.5 shrink-0 fill-amber-300 text-amber-300" aria-label="VIP" />
                      )}
                  </div>
                  <p className="truncate text-[11px] text-purple-100/80">
                    {peerTyping
                      ? 'typing...'
                      : conversation.isOfficial
                        ? 'Official OchatLive Announcements'
                        : conversation.peer.online
                          ? `Online · ${conversation.peer.zone}`
                          : conversation.peer.zone}
                  </p>
                </div>
              </button>

              {!conversation.isOfficial && (
                <button
                  type="button"
                  onClick={handleVoiceCallLog}
                  aria-label="Start voice call"
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/20 active:scale-95"
                >
                  <Phone className="size-4" />
                </button>
              )}
            </header>

            {/* Infinity Scrollable Message Canvas (glides under floating header & composer) */}
            <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pt-[calc(max(env(safe-area-inset-top),0.85rem)+4.5rem)] pb-28 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {errorText && (
                <p
                  role="alert"
                  className="mb-3 rounded-[16px] bg-rose-50 px-3.5 py-2 text-center text-xs font-semibold text-rose-700 shadow-xs"
                >
                  {errorText}
                </p>
              )}

              {loading ? (
                <div className="flex h-full items-center justify-center">
                  <Loader2 className="size-6 animate-spin text-lavender" />
                </div>
              ) : messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                  <span className="relative mb-3 size-16 overflow-hidden rounded-full ring-4 ring-white shadow-md">
                    <img
                      src={resolveAvatarUrl(conversation.peer.avatarUrl) || PRESET_AVATARS[0].src}
                      alt={conversation.peer.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </span>
                  <p className="font-serif text-xl font-semibold text-ink">{conversation.peer.name}</p>
                  <p className="mt-0.5 text-xs font-medium text-ink-soft">
                    {conversation.peer.zone || 'Love Zone'} · Start the conversation
                  </p>
                </div>
              ) : (
                <div className="flex flex-col">
                  {messages.map((msg, idx) => {
                    const prevMsg = idx > 0 ? messages[idx - 1] : null
                    const dateLabel = formatDateDivider(msg.createdAt)
                    const prevDateLabel = prevMsg ? formatDateDivider(prevMsg.createdAt) : null
                    const showDateDivider = dateLabel !== prevDateLabel

                    const isMine = msg.senderId === user?.id
                    const isGroupedWithPrev =
                      !showDateDivider &&
                      prevMsg &&
                      prevMsg.senderId === msg.senderId &&
                      prevMsg.kind === msg.kind &&
                      msg.kind === 'TEXT'

                    const isReadByPeer =
                      isMine && conversation.peer.id && msg.readByIds.includes(conversation.peer.id)
                    const timeStr = new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: 'numeric',
                      minute: '2-digit',
                    })

                    return (
                      <div key={msg.id} className={cn(isGroupedWithPrev ? 'mt-1' : 'mt-3')}>
                        {showDateDivider && (
                          <div className="my-3 flex justify-center">
                            <span className="rounded-full bg-white/75 px-3 py-0.5 text-[10px] font-bold text-ink-soft shadow-xs backdrop-blur-xs">
                              {dateLabel}
                            </span>
                          </div>
                        )}

                        {msg.kind === 'CALL' ? (
                          <div className="my-1 flex justify-center">
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-lavender/20 bg-white/80 px-3 py-1 text-[11px] font-semibold text-ink-soft shadow-xs backdrop-blur-xs">
                              <Phone className="size-3 text-lavender" aria-hidden="true" />
                              {msg.text || 'Voice call'} · {timeStr}
                            </span>
                          </div>
                        ) : msg.kind === 'GIFT' ? (
                          <div className={cn('flex', isMine ? 'justify-end' : 'justify-start')}>
                            <div className="max-w-[78%] rounded-[20px] border border-amber-300/70 bg-linear-to-br from-amber-50 via-cream to-blush/45 px-4 py-3 text-center shadow-sm">
                              <span className="block text-3xl">{msg.giftEmoji || '🎁'}</span>
                              <p className="mt-1 text-xs font-extrabold text-ink">
                                {isMine ? 'You sent' : `${conversation.peer.name} sent`} {msg.giftName || 'a Gift'}
                              </p>
                              <p className="mt-0.5 text-[10px] font-bold text-amber-700">
                                {msg.giftCoins ?? 10} Gold Coins · {timeStr}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <div className={cn('flex', isMine ? 'justify-end' : 'justify-start')}>
                            <div
                              className={cn(
                                'max-w-[80%] px-3.5 py-2 shadow-[0_2px_10px_-4px_rgba(43,23,72,0.18)]',
                                isMine
                                  ? 'rounded-[20px] rounded-br-[6px] bg-linear-to-br from-[#6d459e] via-[#7c4fb2] to-[#9b5ec4] text-white'
                                  : 'rounded-[20px] rounded-bl-[6px] border border-white/80 bg-white/92 text-ink backdrop-blur-xs',
                              )}
                            >
                              {msg.kind === 'IMAGE' && msg.mediaUrl && (
                                <img
                                  src={msg.mediaUrl}
                                  alt="Shared photo"
                                  className="mb-1.5 max-h-60 w-full rounded-[14px] object-cover"
                                />
                              )}
                              {msg.text && msg.kind !== 'IMAGE' && (() => {
                                const sharedMomentId = extractSharedMomentId(msg.text)
                                return sharedMomentId ? (
                                  <SharedMomentChatCard momentId={sharedMomentId} isMine={isMine} />
                                ) : (
                                  <p className="text-[13.5px] leading-snug whitespace-pre-wrap break-words">
                                    {msg.text}
                                  </p>
                                )
                              })()}
                              <div
                                className={cn(
                                  'mt-1 flex items-center justify-end gap-1 text-[9.5px] tabular-nums',
                                  isMine ? 'text-purple-100/80' : 'text-ink-soft',
                                )}
                              >
                                <span>{timeStr}</span>
                                {isMine &&
                                  (isReadByPeer ? (
                                    <CheckCheck className="size-3 text-emerald-300" aria-label="Read" />
                                  ) : (
                                    <Check className="size-3 opacity-80" aria-label="Sent" />
                                  ))}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}

                  {/* Animated Typing Indicator Bubble */}
                  {peerTyping && (
                    <div className="mt-3 flex justify-start">
                      <div className="inline-flex items-center gap-1 rounded-[20px] rounded-bl-[6px] border border-white/80 bg-white/90 px-3.5 py-2.5 shadow-xs">
                        {[0, 1, 2].map((dot) => (
                          <span
                            key={dot}
                            style={{ animationDelay: `${dot * 160}ms` }}
                            className="size-1.5 animate-bounce rounded-full bg-lavender"
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  <div ref={listEndRef} />
                </div>
              )}
            </div>

            {/* Floating Bottom Area: Icebreakers + Gift Tray + Glass Pill Composer */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col bg-linear-to-t from-[#f3ebf9] via-[#f3ebf9]/92 to-transparent px-3 pt-5 pb-[max(env(safe-area-inset-bottom),0.85rem)]">
              {/* Quick Icebreakers for new/short threads */}
              {!conversation.isOfficial && !loading && messages.length <= 2 && !isGiftOpen && (
                <div className="pointer-events-auto mb-2 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {ICEBREAKER_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      disabled={sending}
                      onClick={() => sendTextValue(chip)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-lavender/25 bg-white/85 px-3 py-1 text-[11px] font-bold text-plum-text shadow-xs backdrop-blur-md transition-transform hover:bg-white active:scale-95"
                    >
                      <Sparkles className="size-3 text-lavender" aria-hidden="true" />
                      {chip}
                    </button>
                  ))}
                </div>
              )}

              {/* Floating Gift Tray */}
              <AnimatePresence>
                {isGiftOpen && !conversation.isOfficial && (
                  <motion.div
                    initial={{ opacity: 0, y: 16, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 12, scale: 0.96 }}
                    transition={{ type: 'spring', damping: 28, stiffness: 360 }}
                    className="pointer-events-auto mb-2.5 rounded-[22px] border border-lavender/25 bg-white/95 p-3 shadow-xl backdrop-blur-xl"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-ink">
                        <Gift className="size-3.5 text-rose-500" />
                        Send a Gift
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-cream px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800">
                          <CircleDollarSign className="size-3 text-amber-600" />
                          {wallet?.purchasedGoldCoins ?? 0} Coins
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsGiftOpen(false)}
                          aria-label="Close gift tray"
                          className="text-ink-soft hover:text-ink"
                        >
                          <X className="size-4" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {CHAT_GIFT_CATALOG.map((gift) => (
                        <button
                          key={gift.id}
                          type="button"
                          disabled={sending}
                          onClick={() => handleSendGift(gift)}
                          className="flex flex-col items-center gap-0.5 rounded-[16px] border border-line bg-canvas px-2 py-2 text-center transition-all hover:border-lavender/50 active:scale-95 disabled:opacity-50"
                        >
                          <span className="text-2xl">{gift.emoji}</span>
                          <span className="truncate text-[10px] font-bold text-ink">{gift.name}</span>
                          <span className="text-[9.5px] font-extrabold text-amber-700">{gift.coins} coins</span>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Floating Glass Pill Composer */}
              {conversation.isOfficial ? (
                <div className="pointer-events-auto rounded-full border border-lavender/20 bg-white/80 px-4 py-2.5 text-center text-xs font-semibold text-ink-soft shadow-xs backdrop-blur-md">
                  Official OchatLive Team announcements · Replies disabled
                </div>
              ) : (
                <form
                  onSubmit={handleSendText}
                  className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-lavender/25 bg-white/90 p-1.5 shadow-[0_12px_32px_-12px_rgba(74,38,113,0.32)] backdrop-blur-xl"
                >
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => imageInputRef.current?.click()}
                    aria-label="Send photo"
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-canvas text-plum-text transition-colors hover:bg-lavender-light/30 active:scale-95 disabled:opacity-50"
                  >
                    {uploadingPhoto ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <ImagePlus className="size-4.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsGiftOpen((prev) => !prev)}
                    aria-label="Send gift"
                    className={cn(
                      'grid size-9 shrink-0 place-items-center rounded-full transition-colors active:scale-95',
                      isGiftOpen
                        ? 'bg-rose-500 text-white'
                        : 'bg-rose-50 text-rose-500 hover:bg-rose-100',
                    )}
                  >
                    <Gift className="size-4.5" />
                  </button>

                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value)
                      emitTyping()
                    }}
                    placeholder="Message..."
                    className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-[13px] font-medium text-ink placeholder:text-ink-soft focus:outline-none"
                  />

                  <button
                    type="submit"
                    disabled={!draft.trim() || sending}
                    aria-label="Send message"
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-linear-to-br from-[#6d459e] to-[#c94a8b] text-white shadow-sm transition-transform active:scale-90 disabled:opacity-40"
                  >
                    {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  </button>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
