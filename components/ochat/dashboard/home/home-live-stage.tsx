'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Heart, Send, Sparkles } from 'lucide-react'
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
import { SuperChatDesignerFrame } from './super-chat-effects'

const FLOAT_LANES = [
  { left: '62%', size: 'size-11', duration: '9.5s', delay: '0s' },
  { left: '78%', size: 'size-13', duration: '11s', delay: '-3.2s' },
  { left: '48%', size: 'size-10', duration: '10.2s', delay: '-6.5s' },
  { left: '84%', size: 'size-12', duration: '12s', delay: '-1.8s' },
  { left: '70%', size: 'size-10', duration: '9.8s', delay: '-4.9s' },
  { left: '54%', size: 'size-9', duration: '10.8s', delay: '-7.4s' },
  { left: '66%', size: 'size-12', duration: '11.5s', delay: '-8.9s' },
  { left: '82%', size: 'size-11', duration: '10.4s', delay: '-2.7s' },
  { left: '58%', size: 'size-10', duration: '11.2s', delay: '-5.5s' },
] as const

type LiveHeartBurst = {
  id: string
  userId: string
  name: string
  avatar: string
  combo: number
  tier: 1 | 2 | 3 | 4
  count: number
  ts: number
}

const MAX_VISIBLE_MESSAGES = 20

export function HomeLiveStage() {
  const { openUserProfile } = useUserProfileSheet()
  const [stageUsers, setStageUsers] = useState<StageUser[]>([])
  const [activeSuperChats, setActiveSuperChats] = useState<LiveSuperChat[]>([])
  const [superChatCost, setSuperChatCost] = useState(20)
  const [superChatXp, setSuperChatXp] = useState(15)
  const [messages, setMessages] = useState<LiveGlobalChatMessage[]>([])
  const [chatInput, setChatInput] = useState('')
  const [isTabHidden, setIsTabHidden] = useState(false)
  const [liveHeartNotice, setLiveHeartNotice] = useState<LiveHeartBurst | null>(null)
  const chatScrollRef = useRef<HTMLDivElement>(null)
  const heartNoticeTimerRef = useRef<number | null>(null)

  const handleSuperChatTrigger = useCallback(
    (item: LiveSuperChat) => {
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
      })
      .catch(() => {})

    // Reuse singleton /global-chat socket (no reconnect churn on tab navigation)
    const socket = getGlobalChatSocket()
    const onPinned = (pin: LiveSuperChat) => {
      if (!active || !pin?.id) return
      setActiveSuperChats((prev) => [pin, ...prev.filter((p) => p.id !== pin.id)].slice(0, 6))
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

    const onHeartBurst = (burst: LiveHeartBurst) => {
      if (!active || !burst?.id) return
      if (typeof document !== 'undefined' && document.hidden) return

      setLiveHeartNotice(burst)
      if (heartNoticeTimerRef.current) window.clearTimeout(heartNoticeTimerRef.current)
      heartNoticeTimerRef.current = window.setTimeout(() => {
        setLiveHeartNotice(null)
      }, 2200)
    }

    socket?.on('superchat:pinned', onPinned)
    socket?.on('chat:history', onHistory)
    socket?.on('chat:message', onGlobalMessage)
    socket?.on('heart:burst', onHeartBurst)

    return () => {
      active = false
      socket?.off('superchat:pinned', onPinned)
      socket?.off('chat:history', onHistory)
      socket?.off('chat:message', onGlobalMessage)
      socket?.off('heart:burst', onHeartBurst)
      if (heartNoticeTimerRef.current) window.clearTimeout(heartNoticeTimerRef.current)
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
    const el = chatScrollRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [messages.length])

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
                  loading="eager"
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

      {/* Auto-fading live heart broadcast pill (positioned cleanly to the left of the notification bell) */}
      <AnimatePresence>
        {liveHeartNotice && (
          <motion.div
            key={liveHeartNotice.userId}
            initial={{ opacity: 0, y: -6, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.92 }}
            transition={{ duration: 0.18 }}
            aria-live="polite"
            className="pointer-events-none absolute top-3 right-14 z-30 inline-flex max-w-[56%] items-center gap-1.5 rounded-full border border-rose-300/50 bg-white/92 py-1 pr-2.5 pl-1 text-[11px] font-bold text-ink shadow-card ring-1 ring-rose-200/40 backdrop-blur-md"
          >
            <img
              src={liveHeartNotice.avatar || PRESET_AVATARS[0].src}
              alt=""
              className="size-5 shrink-0 rounded-full object-cover"
              referrerPolicy="no-referrer"
            />
            <span className="truncate">{liveHeartNotice.name}</span>
            <Heart className="size-3.5 shrink-0 fill-rose-500 text-rose-500" aria-hidden="true" />
            {liveHeartNotice.combo >= 2 && (
              <span className="shrink-0 text-[10px] font-black text-rose-600 tabular-nums">
                x{liveHeartNotice.combo}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>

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
          {/* Infinity top-fade stream (z-10, shrink-0 pills so messages never squish or clip) */}
          <div
            ref={chatScrollRef}
            className="pointer-events-auto relative z-10 flex max-h-48 flex-col gap-1.5 overflow-y-auto pt-8 pb-1 [mask-image:linear-gradient(to_bottom,transparent_0%,black_28%,black_100%)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {messages.length === 0 ? (
              <motion.p
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-[11px] font-medium text-ink/75 backdrop-blur-md"
              >
                <Sparkles className="size-3 text-rose-500" aria-hidden="true" />
                Say hi to everyone live...
              </motion.p>
            ) : (
              <AnimatePresence initial={false}>
                {messages.map((msg) => {
                  if (msg.isSuperChat) {
                    return (
                      <SuperChatDesignerFrame
                        key={msg.id}
                        author={msg.author}
                        avatar={msg.avatar}
                        text={msg.text}
                        effect={msg.effect}
                        onClick={() =>
                          openUserProfile(msg.userId, {
                            name: msg.author,
                            avatarUrl: msg.avatar,
                            zone: msg.zone,
                          })
                        }
                      />
                    )
                  }

                  return (
                    <motion.button
                      key={msg.id}
                      type="button"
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
                      className="will-change-transform relative flex w-fit max-w-full shrink-0 cursor-pointer items-center gap-2 overflow-hidden rounded-[18px] bg-white/26 px-3 py-2 text-left text-xs leading-snug backdrop-blur-md transition-colors hover:bg-white/38 active:scale-[0.98]"
                    >
                      <span className="relative z-10 size-5 shrink-0 overflow-hidden rounded-full ring-1 ring-white/75">
                        <img
                          src={msg.avatar || PRESET_AVATARS[0].src}
                          alt=""
                          loading="eager"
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
                      <p className="relative z-10 min-w-0 break-words text-[11.5px] leading-snug text-ink">
                        <span className="font-bold text-ink">{msg.author}</span>{' '}
                        <span className="text-ink/85">{msg.text}</span>
                      </p>
                    </motion.button>
                  )
                })}
              </AnimatePresence>
            )}
          </div>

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
