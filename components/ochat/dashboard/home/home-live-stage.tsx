'use client'

import { ChevronDown, ChevronUp, Heart, Pin, Send, Sparkles } from 'lucide-react'
import Image from 'next/image'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'

import { Avatar } from '@/components/ochat/avatar'
import { globalChatSnippets, risingHearts, type GlobalChatSnippet } from '@/Data/home-dummy-data'
import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { fetchHomeStage, getGlobalChatSocket, type LiveSuperChat, type StageUser } from '@/lib/home-client'
import { cn } from '@/lib/utils'
import { useDashboardSession } from '../dashboard-session-provider'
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

export function HomeLiveStage() {
  const { user } = useDashboardSession()
  const [isChatCollapsed, setIsChatCollapsed] = useState(false)
  const [stageUsers, setStageUsers] = useState<StageUser[]>([])
  const [activeSuperChats, setActiveSuperChats] = useState<LiveSuperChat[]>([])
  const [superChatCost, setSuperChatCost] = useState(20)
  const [superChatXp, setSuperChatXp] = useState(15)
  const [pinnedSuperChat, setPinnedSuperChat] = useState<LiveSuperChat | null>(null)
  const [messages, setMessages] = useState<GlobalChatSnippet[]>(globalChatSnippets)
  const [chatInput, setChatInput] = useState('')
  const [isTabHidden, setIsTabHidden] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const handleSuperChatTrigger = useCallback((item: LiveSuperChat) => {
    setPinnedSuperChat(item)
  }, [])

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

    const socket = getGlobalChatSocket()
    const onSuperChatPinned = (pin: LiveSuperChat) => {
      if (!active || !pin?.id) return
      setActiveSuperChats((prev) => [pin, ...prev.filter((p) => p.id !== pin.id)].slice(0, 6))
      setPinnedSuperChat(pin)
    }
    const onGlobalMessage = (msg: { id: string; author: string; text: string }) => {
      if (!active || !msg?.text) return
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev
        return [
          ...prev.slice(-29),
          {
            id: msg.id,
            location: 'OCHAT',
            distance: 'LIVE',
            author: msg.author,
            initial: msg.author.charAt(0).toUpperCase() || 'O',
            tone: 'plum',
            text: msg.text,
          },
        ]
      })
    }

    socket?.on('superchat:pinned', onSuperChatPinned)
    socket?.on('chat:message', onGlobalMessage)

    return () => {
      active = false
      socket?.off('superchat:pinned', onSuperChatPinned)
      socket?.off('chat:message', onGlobalMessage)
    }
  }, [])

  const handleSendMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = chatInput.trim()
    if (!trimmed) return

    const displayName = user?.name ?? 'You'
    const socket = getGlobalChatSocket()
    if (socket?.connected) {
      socket.emit('chat:send', { author: displayName, text: trimmed })
    } else {
      setMessages((prev) => [
        ...prev.slice(-29),
        {
          id: `user-${Date.now()}`,
          location: user?.zone || 'OCHAT',
          distance: 'LIVE',
          author: displayName,
          initial: displayName.charAt(0).toUpperCase() || 'O',
          tone: 'plum',
          text: trimmed,
        },
      ])
    }
    setChatInput('')
  }

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length])

  useEffect(() => {
    if (!pinnedSuperChat) return
    const timeout = window.setTimeout(() => {
      setPinnedSuperChat(null)
    }, 4000)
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

      {/* Full-stage rising REAL registered users & hearts (zero dummy letters) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 bottom-24 overflow-hidden [mask-image:linear-gradient(to_bottom,black_0%,black_78%,transparent_100%)]"
      >
        {stageUsers.map((stageUser, idx) => {
          const lane = FLOAT_LANES[idx % FLOAT_LANES.length]
          return (
            <div
              key={stageUser.id}
              style={
                {
                  left: lane.left,
                  bottom: '0px',
                  '--float-duration': lane.duration,
                  '--float-delay': lane.delay,
                  animationPlayState: isTabHidden ? 'paused' : 'running',
                } as CSSProperties
              }
              className="animate-float-up absolute flex flex-col items-center will-change-transform"
            >
              <span
                className={cn(
                  'overflow-hidden rounded-full bg-surface p-0.5 shadow-card ring-2 ring-white/80',
                  lane.size,
                )}
              >
                <img
                  src={stageUser.avatarUrl || PRESET_AVATARS[0].src}
                  alt=""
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
            </div>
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

      {/* Stage spacer with Global chat card anchored on the left side */}
      <div className="relative z-20 mt-4 flex min-h-48 items-end justify-start">
        <div
          aria-label="Global chat"
          className="flex w-[64%] max-w-[248px] flex-col rounded-none border border-white/35 bg-white/18 shadow-[0_4px_14px_rgba(53,43,66,0.08)] backdrop-blur-xl transition-all duration-300"
        >
          <button
            type="button"
            onClick={() => setIsChatCollapsed((prev) => !prev)}
            aria-expanded={!isChatCollapsed}
            className={cn(
              'flex w-full items-center justify-between bg-white/30 px-3 py-2 text-left backdrop-blur-md transition-colors hover:bg-white/40 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring',
              !isChatCollapsed && 'border-b border-white/25',
            )}
          >
            <span className="flex items-center gap-2 text-xs font-bold tracking-tight text-ink">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
              Global chat.
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-ink/75">
              {isChatCollapsed ? (
                <>
                  Expand
                  <ChevronUp className="size-3.5" aria-hidden="true" />
                </>
              ) : (
                <>
                  Collapse
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                </>
              )}
            </span>
          </button>

          {!isChatCollapsed && (
            <div className="flex h-44 flex-col">
              {pinnedSuperChat && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex shrink-0 flex-col gap-1 border-b border-white/40 bg-linear-to-r from-amber-400/35 via-rose-400/25 to-white/25 px-3 py-2 backdrop-blur-md"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[9px] font-extrabold tracking-wider text-ink uppercase">
                      <Pin className="size-2.5 text-rose-600" aria-hidden="true" />
                      Super Chat
                    </span>
                    <Sparkles className="size-3 text-amber-600" aria-hidden="true" />
                  </div>
                  <div className="flex items-start gap-1.5 text-[11px] leading-snug">
                    <span className="mt-0.5 size-4 shrink-0 overflow-hidden rounded-full ring-1 ring-amber-400">
                      <img
                        src={pinnedSuperChat.avatar || PRESET_AVATARS[0].src}
                        alt={pinnedSuperChat.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                            e.currentTarget.src = PRESET_AVATARS[0].src
                          }
                        }}
                        className="h-full w-full object-cover"
                      />
                    </span>
                    <p className="min-w-0 flex-1 text-ink">
                      <span className="font-bold">{pinnedSuperChat.name}</span>{' '}
                      <span className="text-ink/85">{pinnedSuperChat.message}</span>
                    </p>
                  </div>
                </div>
              )}

              <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {messages.map((item) => (
                  <li key={item.id} className="flex items-start gap-2 text-[11px] leading-snug">
                    <Avatar
                      initial={item.initial}
                      tone={item.tone}
                      size="sm"
                      className="mt-0.5 size-4 text-[8px] ring-1 ring-white/50"
                    />
                    <p className="min-w-0 flex-1 text-ink">
                      <span className="font-bold">{item.author}</span>{' '}
                      <span className="text-ink/80">{item.text}</span>
                    </p>
                  </li>
                ))}
                <div ref={messagesEndRef} aria-hidden="true" />
              </ul>

              <form
                onSubmit={handleSendMessage}
                className="flex shrink-0 items-center gap-1.5 border-t border-white/25 bg-white/20 px-2.5 py-1.5 backdrop-blur-md"
              >
                <label htmlFor="global-chat-input" className="sr-only">
                  Send a message to Global chat
                </label>
                <input
                  id="global-chat-input"
                  type="text"
                  value={chatInput}
                  onChange={(event) => setChatInput(event.target.value)}
                  placeholder="Say something..."
                  className="min-w-0 flex-1 bg-transparent text-[11px] text-ink outline-none placeholder:text-ink/55"
                />
                <button
                  type="submit"
                  aria-label="Send global chat message"
                  disabled={!chatInput.trim()}
                  className="grid size-6 shrink-0 place-items-center bg-plum text-surface transition-opacity disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Send className="size-3" aria-hidden="true" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
