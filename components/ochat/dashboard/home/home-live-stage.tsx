'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Heart, Pin, Send, Sparkles } from 'lucide-react'
import Image from 'next/image'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'

import { risingHearts } from '@/Data/home-dummy-data'
import { PRESET_AVATARS } from '@/Data/onboarding-data'
import {
  fetchHomeStage,
  getGlobalChatSocket,
  type LiveGlobalChatMessage,
  type LiveSuperChat,
  type StageUser,
} from '@/lib/home-client'
import { cn } from '@/lib/utils'
import { useUserProfileSheet } from '../user-profile-sheet'
import { HomeSuperChatDock } from './home-super-chat-dock'

const FLOAT_LANES = [
  { left: '8%', size: 'size-10', duration: '9.5s', delay: '0s' },
  { left: '24%', size: 'size-13', duration: '11s', delay: '-3.2s' },
  { left: '42%', size: 'size-11', duration: '10.2s', delay: '-6.5s' },
  { left: '61%', size: 'size-14', duration: '12s', delay: '-1.8s' },
  { left: '78%', size: 'size-10', duration: '9.8s', delay: '-4.9s' },
  { left: '16%', size: 'size-9', duration: '10.8s', delay: '-7.4s' },
  { left: '52%', size: 'size-12', duration: '11.5s', delay: '-8.9s' },
  { left: '86%', size: 'size-11', duration: '10.4s', delay: '-2.7s' },
  { left: '34%', size: 'size-10', duration: '11.2s', delay: '-5.5s' },
] as const

const MAX_VISIBLE_MESSAGES = 20

export function HomeLiveStage() {
  const { openUserProfile } = useUserProfileSheet()
  const [stageUsers, setStageUsers] = useState<StageUser[]>([])
  const [activeSuperChats, setActiveSuperChats] = useState<LiveSuperChat[]>([])
  const [superChatCost, setSuperChatCost] = useState(20)
  const [superChatXp, setSuperChatXp] = useState(15)
  const [pinnedSuperChat, setPinnedSuperChat] = useState<LiveSuperChat | null>(null)
  const [messages, setMessages] = useState<LiveGlobalChatMessage[]>([])
  const [chatInput, setChatInput] = useState('')
  const [isTabHidden, setIsTabHidden] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const handleSuperChatTrigger = useCallback(
    (item: LiveSuperChat) => {
      setPinnedSuperChat(item)
      if (item.userId) {
        openUserProfile(item.userId, { name: item.name, avatarUrl: item.avatar })
      }
    },
    [openUserProfile],
  )

  const handleSuperChatAdded = useCallback((item: LiveSuperChat) => {
    setActiveSuperChats((prev) => [item, ...prev.filter((p) => p.id !== item.id)].slice(0, 6))
  }, [])

  // Pause floating GPU animations when tab is hidden to save battery & CPU
  useEffect(() => {
    const onVisibility = () => setIsTabHidden(document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  useEffect(() => {
    let active = true
    fetchHomeStage()
      .then((res) => {
        if (!active) return
        setStageUsers(res.stageUsers.slice(0, 10))
        setActiveSuperChats(res.superChats)
        setSuperChatCost(res.superChatCostCoins)
        setSuperChatXp(res.superChatXpReward)
        if (res.superChats[0]) {
          setPinnedSuperChat(res.superChats[0])
        }
      })
      .catch(() => {})

    // Reuse singleton /global-chat socket (no reconnect churn on tab navigation)
    const socket = getGlobalChatSocket()
    const onPinned = (pin: LiveSuperChat) => {
      if (!active || !pin?.id) return
      setActiveSuperChats((prev) => [pin, ...prev.filter((p) => p.id !== pin.id)].slice(0, 6))
      setPinnedSuperChat(pin)
    }

    const onHistory = (history: LiveGlobalChatMessage[]) => {
      if (!active || !Array.isArray(history)) return
      setMessages(history.slice(-MAX_VISIBLE_MESSAGES))
    }

    const onGlobalMessage = (msg: LiveGlobalChatMessage) => {
      if (!active || !msg?.text) return
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev
        return [...prev.slice(-(MAX_VISIBLE_MESSAGES - 1)), msg]
      })
    }

    socket?.on('superchat:pinned', onPinned)
    socket?.on('chat:history', onHistory)
    socket?.on('chat:message', onGlobalMessage)

    return () => {
      active = false
      socket?.off('superchat:pinned', onPinned)
      socket?.off('chat:history', onHistory)
      socket?.off('chat:message', onGlobalMessage)
    }
  }, [])

  const handleSendMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = chatInput.trim().slice(0, 120)
    if (!trimmed) return

    const socket = getGlobalChatSocket()
    if (socket?.connected) {
      socket.emit('chat:send', { text: trimmed })
      setChatInput('')
    }
  }

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length])

  useEffect(() => {
    if (!pinnedSuperChat) return
    const remainingMs = new Date(pinnedSuperChat.expiresAt).getTime() - Date.now()
    if (remainingMs <= 0) {
      setPinnedSuperChat(null)
      return
    }
    const timeout = window.setTimeout(() => {
      setPinnedSuperChat(null)
    }, remainingMs)
    return () => window.clearTimeout(timeout)
  }, [pinnedSuperChat])

  return (
    <section aria-label="Live activity stage" className="bg-home-stage relative overflow-hidden px-4 pt-4 pb-28">
      {/* Spacious atmospheric depth background */}
      <Image
        src="/images/live-stage-bg.svg"
        alt=""
        fill
        priority
        aria-hidden="true"
        className="pointer-events-none object-cover object-center"
      />

      {/* Full-stage rising REAL registered users & hearts (above chat msgs, below typing bar & dock) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 bottom-24 z-20 overflow-hidden [mask-image:linear-gradient(to_bottom,black_0%,black_78%,transparent_100%)]">
        {stageUsers.map((stageUser, idx) => {
          const lane = FLOAT_LANES[idx % FLOAT_LANES.length]
          return (
            <button
              key={stageUser.id}
              type="button"
              onClick={() =>
                openUserProfile(stageUser.id, {
                  name: stageUser.name,
                  avatarUrl: stageUser.avatarUrl,
                  zone: stageUser.zone,
                })
              }
              aria-label={`View ${stageUser.name}'s profile`}
              style={
                {
                  left: lane.left,
                  bottom: '0px',
                  '--float-duration': lane.duration,
                  '--float-delay': lane.delay,
                  animationPlayState: isTabHidden ? 'paused' : 'running',
                } as CSSProperties
              }
              className="animate-float-up pointer-events-auto absolute flex cursor-pointer flex-col items-center will-change-transform transition-transform hover:scale-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span
                className={cn(
                  'overflow-hidden rounded-full bg-surface p-0.5 shadow-card ring-2 ring-white/80',
                  lane.size,
                )}
              >
                <img
                  src={stageUser.avatarUrl || PRESET_AVATARS[0].src}
                  alt={stageUser.name}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                      e.currentTarget.src = PRESET_AVATARS[0].src
                    }
                  }}
                  className="h-full w-full rounded-full object-cover"
                />
              </span>
            </button>
          )
        })}

        {risingHearts.map((heart) => (
          <Heart
            key={heart.id}
            style={
              {
                right: heart.right,
                bottom: heart.bottom,
                '--heart-duration': heart.duration,
                '--heart-delay': heart.delay,
              } as CSSProperties
            }
            className={cn('animate-heart-rise absolute fill-rose-500/85 text-rose-500/85 drop-shadow-sm', heart.size)}
          />
        ))}
      </div>

      {/* Aligned 2-row header + 30s real Pinned Super Chats + Gamified Super Chat CTA */}
      <HomeSuperChatDock
        superChats={activeSuperChats}
        costCoins={superChatCost}
        xpReward={superChatXp}
        onSuperChatTrigger={handleSuperChatTrigger}
        onSuperChatSent={handleSuperChatAdded}
      />

      {/* Edgeless Infinity Global Chat Stream (messages z-10 below floating users; typing bar z-30 above floating users) */}
      <div className="pointer-events-none relative mt-4 flex min-h-52 flex-col items-start justify-end">
        <div
          aria-label="Live global chat"
          className="flex w-[74%] max-w-[276px] flex-col gap-2"
        >
          {/* Infinity top-fade stream (z-10 so floating user avatars pass cleanly above it) */}
          <div className="pointer-events-auto relative z-10 flex max-h-40 flex-col gap-1.5 overflow-y-auto pt-6 pb-0.5 [mask-image:linear-gradient(to_bottom,transparent_0%,black_30%,black_100%)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {messages.length === 0 ? (
              <motion.p
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-[11px] font-medium text-ink/75 backdrop-blur-md"
              >
                <Sparkles className="size-3 text-rose-500" aria-hidden="true" />
                Say hi to everyone live...
              </motion.p>
            ) : (
              <AnimatePresence initial={false}>
                {messages.map((msg) => {
                  const superStyle = msg.isSuperChat
                    ? msg.effect === 'love'
                      ? { emoji: '💖', bg: 'bg-gradient-to-r from-rose-500/42 via-pink-400/32 to-white/28 ring-1 ring-rose-300/60' }
                      : msg.effect === 'royal'
                        ? { emoji: '👑', bg: 'bg-gradient-to-r from-amber-400/48 via-purple-500/32 to-white/28 ring-1 ring-amber-300/60' }
                        : msg.effect === 'spark'
                          ? { emoji: '⚡', bg: 'bg-gradient-to-r from-cyan-400/42 via-violet-500/32 to-white/28 ring-1 ring-cyan-300/60' }
                          : { emoji: '🔥', bg: 'bg-gradient-to-r from-orange-500/42 via-amber-400/32 to-white/28 ring-1 ring-amber-300/60' }
                    : null

                  return (
                    <motion.button
                      key={msg.id}
                      type="button"
                      layout="position"
                      initial={{ opacity: 0, x: -32, scale: 0.96 }}
                      animate={{ opacity: 1, x: 0, scale: 1 }}
                      exit={{ opacity: 0, x: -16 }}
                      transition={{
                        type: 'spring',
                        stiffness: 360,
                        damping: 28,
                        mass: 0.72,
                      }}
                      onClick={() =>
                        openUserProfile(msg.userId, {
                          name: msg.author,
                          avatarUrl: msg.avatar,
                          zone: msg.zone,
                        })
                      }
                      className={cn(
                        'will-change-transform flex w-fit max-w-full cursor-pointer items-start gap-2 rounded-[18px] px-2.5 py-1.5 text-left text-xs leading-snug backdrop-blur-md transition-colors active:scale-[0.98]',
                        superStyle ? superStyle.bg : 'bg-white/24 hover:bg-white/36',
                      )}
                    >
                      <span className="mt-0.5 size-5 shrink-0 overflow-hidden rounded-full ring-1 ring-white/75">
                        <img
                          src={msg.avatar || PRESET_AVATARS[0].src}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                              e.currentTarget.src = PRESET_AVATARS[0].src
                            }
                          }}
                          className="size-full object-cover"
                        />
                      </span>
                      <p className="min-w-0 break-words text-[11.5px] leading-snug text-ink">
                        {superStyle && (
                          <span className="mr-1 inline-block" aria-hidden="true">
                            {superStyle.emoji}
                          </span>
                        )}
                        <span className="font-bold text-ink">{msg.author}</span>{' '}
                        <span className="text-ink/85">{msg.text}</span>
                      </p>
                    </motion.button>
                  )
                })}
              </AnimatePresence>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Floating 4s Pinned Super Chat Highlight (slides in smoothly from left with chosen effect) */}
          <AnimatePresence>
            {pinnedSuperChat && (() => {
              const effectStyle =
                pinnedSuperChat.effect === 'love'
                  ? { emoji: '💖', bg: 'from-rose-500/45 via-pink-400/35 to-white/30' }
                  : pinnedSuperChat.effect === 'royal'
                    ? { emoji: '👑', bg: 'from-amber-400/50 via-purple-500/35 to-white/30' }
                    : pinnedSuperChat.effect === 'spark'
                      ? { emoji: '⚡', bg: 'from-cyan-400/45 via-violet-500/35 to-white/30' }
                      : { emoji: '🔥', bg: 'from-orange-500/45 via-amber-400/35 to-white/30' }

              return (
                <motion.button
                  key={pinnedSuperChat.id}
                  type="button"
                  role="status"
                  aria-live="polite"
                  initial={{ opacity: 0, x: -36, scale: 0.95 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: -24, scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  onClick={() =>
                    pinnedSuperChat.userId &&
                    openUserProfile(pinnedSuperChat.userId, {
                      name: pinnedSuperChat.name,
                      avatarUrl: pinnedSuperChat.avatar,
                    })
                  }
                  className={cn(
                    'pointer-events-auto relative z-30 flex w-fit max-w-full cursor-pointer items-center gap-2 rounded-[18px] bg-gradient-to-r px-3 py-1.5 text-left backdrop-blur-xl transition active:scale-[0.98]',
                    effectStyle.bg,
                  )}
                >
                  <span className="size-5 shrink-0 overflow-hidden rounded-full ring-1.5 ring-white/80">
                    <img
                      src={pinnedSuperChat.avatar || PRESET_AVATARS[0].src}
                      alt={pinnedSuperChat.name}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                          e.currentTarget.src = PRESET_AVATARS[0].src
                        }
                      }}
                      className="size-full object-cover"
                    />
                  </span>
                  <p className="min-w-0 text-[11px] leading-snug text-ink">
                    <span className="mr-1 inline-block" aria-hidden="true">
                      {effectStyle.emoji}
                    </span>
                    <Pin className="mr-1 inline-block size-2.5 text-rose-600" aria-hidden="true" />
                    <span className="font-bold">{pinnedSuperChat.name}</span>{' '}
                    <span className="text-ink/90">{pinnedSuperChat.message}</span>
                  </p>
                </motion.button>
              )
            })()}
          </AnimatePresence>

          {/* Sleek Borderless Floating Pill Input (z-30 above floating users) */}
          <form
            onSubmit={handleSendMessage}
            className="pointer-events-auto relative z-30 flex items-center gap-1.5 rounded-full bg-white/28 py-1 pr-1.5 pl-3.5 backdrop-blur-xl transition-colors focus-within:bg-white/42"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(event) => setChatInput(event.target.value)}
              maxLength={120}
              placeholder="Say something..."
              aria-label="Send a global chat message"
              className="min-w-0 flex-1 bg-transparent text-xs font-medium text-ink placeholder:text-ink/55 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!chatInput.trim()}
              aria-label="Send message"
              className="grid size-7 shrink-0 place-items-center rounded-full bg-gradient-to-tr from-rose-500 to-violet-500 text-white shadow-xs transition-all hover:brightness-110 active:scale-90 disabled:bg-none disabled:bg-white/25 disabled:text-ink/40 disabled:shadow-none"
            >
              <Send className="size-3.5" aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </section>
  )
}
