'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  CheckCheck,
  CircleDollarSign,
  Crown,
  Gift,
  ImagePlus,
  Loader2,
  Phone,
  Send,
  X,
} from 'lucide-react'
import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { PRESET_AVATARS } from '@/Data/onboarding-data'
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
import { useDashboardSession } from './dashboard-session-provider'

type ChatThreadDrawerProps = {
  conversation: ChatConversation | null
  onClose: () => void
  onConversationUpdated: (conversationId: string, preview: string, kind: ChatMessage['kind'], createdAt: string) => void
}

export function ChatThreadDrawer({
  conversation,
  onClose,
  onConversationUpdated,
}: ChatThreadDrawerProps) {
  const { user, wallet, updateWallet } = useDashboardSession()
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

  // Auto-scroll to bottom on new messages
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

  const handleSendText = async (e: FormEvent) => {
    e.preventDefault()
    if (!conversation || !draft.trim() || sending) return

    const text = draft.trim()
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
          key="chat-thread-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Chat with ${conversation.peer.name}`}
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 32, stiffness: 360 }}
          className="fixed inset-0 z-[95] mx-auto flex w-full max-w-md flex-col bg-canvas shadow-2xl"
        >
          <input
            ref={imageInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            onChange={handleImagePick}
            className="hidden"
          />

          {/* Velvet Purple Chat Header */}
          <header className="flex shrink-0 items-center gap-2.5 bg-linear-to-r from-[#2e1a4a] via-[#4a286e] to-[#653c8e] px-3 pt-[max(env(safe-area-inset-top),0.85rem)] pb-3 text-white shadow-md">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to chats"
              className="grid size-9 shrink-0 place-items-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/20"
            >
              <ArrowLeft className="size-4.5" />
            </button>

            <div className="relative size-10 shrink-0">
              <img
                src={conversation.peer.avatarUrl || PRESET_AVATARS[0].src}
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
                <span className="absolute right-0 bottom-0 size-2.5 rounded-full bg-emerald-400 ring-2 ring-[#3c215c]" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h2 className="truncate text-sm font-extrabold">{conversation.peer.name}</h2>
                {conversation.peer.isVerified && (
                  <BadgeCheck className="size-4 shrink-0 text-lavender-light" aria-label="Verified" />
                )}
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
                    ? 'Official OChat Announcements'
                    : conversation.peer.online
                      ? `Online · ${conversation.peer.zone}`
                      : conversation.peer.zone}
              </p>
            </div>

            {!conversation.isOfficial && (
              <button
                type="button"
                onClick={handleVoiceCallLog}
                aria-label="Start voice call"
                className="grid size-9 shrink-0 place-items-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/20"
              >
                <Phone className="size-4" />
              </button>
            )}
          </header>

          {errorText && (
            <div className="shrink-0 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700">{errorText}</div>
          )}

          {/* Messages Stream */}
          <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-4">
            {loading ? (
              <div className="flex h-full items-center justify-center">
                <Loader2 className="size-6 animate-spin text-lavender" />
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-ink-soft">
                <p className="font-serif text-lg font-semibold text-ink">Say hi to {conversation.peer.name}!</p>
                <p className="mt-1 text-xs">Send a message, photo, or gift to break the ice.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {messages.map((msg) => {
                  const isMine = msg.senderId === user?.id
                  const isReadByPeer =
                    isMine && conversation.peer.id && msg.readByIds.includes(conversation.peer.id)
                  const timeStr = new Date(msg.createdAt).toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit',
                  })

                  if (msg.kind === 'CALL') {
                    return (
                      <div key={msg.id} className="my-1 flex justify-center">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-semibold text-ink-soft shadow-xs">
                          <Phone className="size-3 text-lavender" aria-hidden="true" />
                          {msg.text || 'Voice call'} · {timeStr}
                        </span>
                      </div>
                    )
                  }

                  if (msg.kind === 'GIFT') {
                    return (
                      <div key={msg.id} className={cn('flex', isMine ? 'justify-end' : 'justify-start')}>
                        <div className="max-w-[78%] rounded-2xl border border-amber-300/70 bg-linear-to-br from-amber-50 via-cream to-blush/40 px-4 py-3 text-center shadow-xs">
                          <span className="block text-3xl">{msg.giftEmoji || '🎁'}</span>
                          <p className="mt-1 text-xs font-extrabold text-ink">
                            {isMine ? 'You sent' : `${conversation.peer.name} sent`} {msg.giftName || 'a Gift'}
                          </p>
                          <p className="mt-0.5 text-[10px] font-bold text-amber-700">
                            {msg.giftCoins ?? 10} Gold Coins · {timeStr}
                          </p>
                        </div>
                      </div>
                    )
                  }

                  return (
                    <div key={msg.id} className={cn('flex', isMine ? 'justify-end' : 'justify-start')}>
                      <div
                        className={cn(
                          'max-w-[80%] rounded-2xl px-3.5 py-2 shadow-xs',
                          isMine
                            ? 'rounded-br-md bg-linear-to-br from-[#6d4b96] to-[#8a65b8] text-white'
                            : 'rounded-bl-md border border-line bg-surface text-ink',
                        )}
                      >
                        {msg.kind === 'IMAGE' && msg.mediaUrl && (
                          <img
                            src={msg.mediaUrl}
                            alt="Shared photo"
                            className="mb-1.5 max-h-56 w-full rounded-xl object-cover"
                          />
                        )}
                        {msg.text && msg.kind !== 'IMAGE' && (
                          <p className="text-[13px] leading-relaxed whitespace-pre-wrap break-words">{msg.text}</p>
                        )}
                        <div
                          className={cn(
                            'mt-1 flex items-center justify-end gap-1 text-[9.5px]',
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
                  )
                })}

                {peerTyping && (
                  <div className="flex justify-start">
                    <div className="rounded-2xl rounded-bl-md border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-lavender shadow-xs">
                      typing...
                    </div>
                  </div>
                )}

                <div ref={listEndRef} />
              </div>
            )}
          </div>

          {/* Gift Tray */}
          <AnimatePresence>
            {isGiftOpen && !conversation.isOfficial && (
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 16 }}
                className="shrink-0 border-t border-line bg-surface px-3.5 py-3 shadow-lg"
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
                      className="flex flex-col items-center gap-0.5 rounded-2xl border border-line bg-canvas px-2 py-2 text-center transition-all hover:border-lavender/50 active:scale-95 disabled:opacity-50"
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

          {/* Composer Bar */}
          {conversation.isOfficial ? (
            <div className="shrink-0 border-t border-line bg-surface px-4 py-3 pb-[max(env(safe-area-inset-bottom),0.9rem)] text-center text-xs font-medium text-ink-soft">
              Official OChat Team announcements · Replies disabled
            </div>
          ) : (
            <form
              onSubmit={handleSendText}
              className="flex shrink-0 items-center gap-2 border-t border-line bg-surface px-3 py-2.5 pb-[max(env(safe-area-inset-bottom),0.75rem)]"
            >
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => imageInputRef.current?.click()}
                aria-label="Send photo"
                className="grid size-9 shrink-0 place-items-center rounded-full bg-canvas text-plum-text transition-colors hover:bg-lavender-light/30 disabled:opacity-50"
              >
                {uploadingPhoto ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4.5" />}
              </button>

              <button
                type="button"
                onClick={() => setIsGiftOpen((prev) => !prev)}
                aria-label="Send gift"
                className={cn(
                  'grid size-9 shrink-0 place-items-center rounded-full transition-colors',
                  isGiftOpen
                    ? 'bg-rose-500 text-white'
                    : 'bg-canvas text-rose-500 hover:bg-rose-50',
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
                placeholder="Type a message..."
                className="min-w-0 flex-1 rounded-full border border-line bg-canvas px-4 py-2 text-xs font-medium text-ink placeholder:text-ink-soft focus:border-lavender focus:outline-none"
              />

              <button
                type="submit"
                disabled={!draft.trim() || sending}
                aria-label="Send message"
                className="bg-brand-primary grid size-9 shrink-0 place-items-center rounded-full text-white shadow-xs transition-transform active:scale-90 disabled:opacity-45"
              >
                {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              </button>
            </form>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
