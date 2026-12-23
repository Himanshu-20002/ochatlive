'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  Bell,
  CircleDollarSign,
  Crown,
  Loader2,
  Pin,
  Sparkles,
  X,
  Zap,
} from 'lucide-react'
import { type FormEvent, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { PRESET_AVATARS } from '@/Data/onboarding-data'
import {
  type LiveSuperChat,
  sendSuperChat,
  type SuperChatDuration,
  type SuperChatEffect,
} from '@/lib/home-client'
import { cn } from '@/lib/utils'
import { useDashboardSession } from '../dashboard-session-provider'

const RING_RADIUS = 21
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

const DURATION_OPTIONS: {
  seconds: SuperChatDuration
  label: string
  coins: number
  xp: number
  tag?: string
}[] = [
  { seconds: 30, label: '30s Pin', coins: 20, xp: 15 },
  { seconds: 60, label: '60s Pin', coins: 35, xp: 30, tag: '2× TIME' },
]

const EFFECT_OPTIONS: {
  id: SuperChatEffect
  emoji: string
  label: string
  from: string
  to: string
  activeClass: string
  glowClass: string
}[] = [
  {
    id: 'fire',
    emoji: '🔥',
    label: 'Fire',
    from: '#F97316',
    to: '#EF4444',
    activeClass: 'border-orange-400 bg-orange-50/90 text-orange-900 shadow-[0_4px_14px_rgba(249,115,22,0.22)]',
    glowClass: 'shadow-[0_0_12px_rgba(249,115,22,0.55)]',
  },
  {
    id: 'love',
    emoji: '💖',
    label: 'Love',
    from: '#EC4899',
    to: '#F43F5E',
    activeClass: 'border-rose-400 bg-rose-50/90 text-rose-900 shadow-[0_4px_14px_rgba(244,63,94,0.22)]',
    glowClass: 'shadow-[0_0_12px_rgba(244,63,94,0.55)]',
  },
  {
    id: 'royal',
    emoji: '👑',
    label: 'Royal',
    from: '#F59E0B',
    to: '#9333EA',
    activeClass: 'border-amber-400 bg-amber-50/90 text-amber-950 shadow-[0_4px_14px_rgba(245,158,11,0.24)]',
    glowClass: 'shadow-[0_0_12px_rgba(245,158,11,0.55)]',
  },
  {
    id: 'spark',
    emoji: '⚡',
    label: 'Electric',
    from: '#06B6D4',
    to: '#8B5CF6',
    activeClass: 'border-cyan-400 bg-cyan-50/90 text-cyan-950 shadow-[0_4px_14px_rgba(6,182,212,0.22)]',
    glowClass: 'shadow-[0_0_12px_rgba(6,182,212,0.55)]',
  },
]

const QUICK_SUPERCHAT_PROMPTS = [
  '🔥 Join me in Game Party!',
  '🎵 Check out my Profile Song',
  '👋 Looking for new friends!',
] as const

type HomeSuperChatDockProps = {
  superChats: LiveSuperChat[]
  costCoins?: number
  xpReward?: number
  onSuperChatTrigger?: (item: LiveSuperChat) => void
  onSuperChatSent?: (item: LiveSuperChat) => void
}

export function HomeSuperChatDock({
  superChats,
  costCoins = 20,
  xpReward = 15,
  onSuperChatTrigger,
  onSuperChatSent,
}: HomeSuperChatDockProps) {
  const { livePresence, wallet, syncRewards } = useDashboardSession()
  const activeCount = Math.max(1, livePresence.activeNowCount)

  const [nowMs, setNowMs] = useState(() => Date.now())
  const [isComposerOpen, setIsComposerOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [message, setMessage] = useState('')
  const [selectedDuration, setSelectedDuration] = useState<SuperChatDuration>(30)
  const [selectedEffect, setSelectedEffect] = useState<SuperChatEffect>('fire')
  const [sending, setSending] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)

  const activeTier =
    DURATION_OPTIONS.find((d) => d.seconds === selectedDuration) ?? DURATION_OPTIONS[0]
  const activeCost = selectedDuration === 30 ? costCoins : activeTier.coins
  const activeXp = selectedDuration === 30 ? xpReward : activeTier.xp

  useEffect(() => {
    setMounted(true)
  }, [])

  // 1-second tick for active countdown rings
  useEffect(() => {
    if (superChats.length === 0) return
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [superChats.length])

  useEffect(() => {
    if (!isComposerOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [isComposerOpen])

  const livePins = superChats
    .map((item) => {
      const remaining = Math.max(0, Math.ceil((new Date(item.expiresAt).getTime() - nowMs) / 1000))
      return { item, remaining }
    })
    .filter((entry) => entry.remaining > 0)
    .slice(0, 4)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = message.trim()
    if (trimmed.length < 2 || sending) return
    setSending(true)
    setErrorText(null)
    try {
      const res = await sendSuperChat(trimmed, {
        durationSeconds: selectedDuration,
        effect: selectedEffect,
      })
      syncRewards({ wallet: res.wallet, xp: res.xp, level: res.level })
      setMessage('')
      setIsComposerOpen(false)
      onSuperChatSent?.(res.superChat)
      onSuperChatTrigger?.(res.superChat)
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not send Super Chat')
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <div className="pointer-events-none relative z-30 flex flex-col gap-3">
        {/* Row 1: Cleanly aligned real active count pill + notification bell */}
        <div className="flex items-center justify-between gap-3">
          <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/40 bg-white/25 px-3 py-1.5 shadow-xs backdrop-blur-md">
            <span
              aria-hidden="true"
              className="inline-block size-2 animate-pulse rounded-full bg-emerald-400 ring-2 ring-emerald-400/35"
            />
            <span className="text-xs font-semibold tracking-tight text-ink tabular-nums">
              {activeCount.toLocaleString()} active now
            </span>
          </div>

          <button
            type="button"
            aria-label="Notifications"
            className="pointer-events-auto relative grid size-10 shrink-0 place-items-center rounded-full bg-surface/90 text-rose-500 shadow-card backdrop-blur-md transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Bell className="size-4.5 fill-rose-500/90" aria-hidden="true" />
            <span
              aria-hidden="true"
              className="absolute top-2 right-2 size-2 rounded-full bg-amber-400 ring-2 ring-surface"
            />
          </button>
        </div>

        {/* Row 2: Real 30s Pinned Super Chats Dock + Gamified Animated Super Chat CTA at the end */}
        <div
          role="group"
          aria-label="30-second pinned Super Chats"
          className="pointer-events-auto inline-flex w-fit max-w-full items-center gap-2 overflow-x-auto rounded-full border border-white/45 bg-white/25 px-2.5 py-1.5 shadow-card backdrop-blur-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {livePins.map(({ item, remaining }) => {
            const progress = Math.max(0, Math.min(1, remaining / item.durationSeconds))
            const dashOffset = RING_CIRCUMFERENCE * (1 - progress)
            const effectMeta =
              EFFECT_OPTIONS.find((e) => e.id === item.effect) ?? EFFECT_OPTIONS[0]
            const gradId = `sc-grad-${item.id}`

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSuperChatTrigger?.(item)}
                aria-label={`Super Chat from ${item.name}, ${remaining} seconds left`}
                className="animate-super-chat-pop relative grid size-12 shrink-0 place-items-center rounded-full transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <svg
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 size-full -rotate-90"
                >
                  <circle
                    cx="24"
                    cy="24"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="rgb(255 255 255 / 0.35)"
                    strokeWidth="2.5"
                  />
                  <circle
                    cx="24"
                    cy="24"
                    r={RING_RADIUS}
                    fill="none"
                    stroke={`url(#${gradId})`}
                    strokeWidth="2.75"
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={dashOffset}
                    className="transition-[stroke-dashoffset] duration-700 ease-linear"
                  />
                  <defs>
                    <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor={effectMeta.from} />
                      <stop offset="100%" stopColor={effectMeta.to} />
                    </linearGradient>
                  </defs>
                </svg>

                <span
                  className={cn(
                    'relative size-9 overflow-hidden rounded-full ring-2 ring-surface',
                    effectMeta.glowClass,
                  )}
                >
                  <img
                    src={item.avatar || PRESET_AVATARS[0].src}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                        e.currentTarget.src = PRESET_AVATARS[0].src
                      }
                    }}
                    className="h-full w-full object-cover"
                  />
                </span>

                {/* Animated Pin Effect Badge */}
                <motion.span
                  aria-hidden="true"
                  animate={{ scale: [1, 1.24, 1], rotate: [0, -8, 8, 0] }}
                  transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute -top-0.5 -right-0.5 text-[11px] leading-none drop-shadow-xs"
                >
                  {effectMeta.emoji}
                </motion.span>

                <span className="absolute -bottom-1 rounded-full bg-ink px-1.5 py-0.2 text-[9px] font-bold text-surface shadow-xs tabular-nums">
                  {remaining}s
                </span>
              </button>
            )
          })}

          {/* Animated Gamified Super Chat CTA Circle at the end of the Pinned Dock */}
          <button
            type="button"
            onClick={() => {
              setErrorText(null)
              setIsComposerOpen(true)
            }}
            aria-label="Pin a Super Chat"
            className="group relative flex shrink-0 items-center gap-2 pr-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span className="relative grid size-12 place-items-center rounded-full">
              {/* Animated glowing aura ring */}
              <span
                aria-hidden="true"
                className="absolute inset-0 animate-[spin_5s_linear_infinite] rounded-full bg-[conic-gradient(from_0deg,#fbbf24,#f43f5e,#a855f7,#fbbf24)] p-[2.5px]"
              >
                <span className="block size-full rounded-full bg-white/90" />
              </span>

              {/* Inner gamified lightning badge */}
              <motion.span
                animate={{ scale: [1, 1.07, 1] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                className="relative z-10 grid size-9.5 place-items-center rounded-full bg-linear-to-br from-amber-400 via-rose-500 to-purple-600 text-white shadow-md transition-transform group-active:scale-90"
              >
                <Zap className="size-4.5 fill-amber-200 text-white drop-shadow-xs" aria-hidden="true" />
              </motion.span>

              <span className="absolute -bottom-1 z-20 rounded-full bg-linear-to-r from-amber-400 to-rose-500 px-1.5 py-0.2 text-[8.5px] font-black tracking-wide text-white uppercase shadow-xs">
                PIN
              </span>
            </span>

            {livePins.length === 0 && (
              <span className="pr-1.5 text-left">
                <span className="block text-[11px] leading-tight font-extrabold text-ink">Super Chat</span>
                <span className="block text-[9.5px] leading-tight font-semibold text-plum-text">
                  Pin for 30s · +{xpReward} XP
                </span>
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Gamified Super Chat Benefits & Composer Bottom-Up Drawer */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {isComposerOpen && (
              <motion.div
                key="superchat-backdrop"
                role="dialog"
                aria-modal="true"
                aria-label="Pin a Super Chat"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 z-[90] flex items-end justify-center bg-ink/50 backdrop-blur-xs"
                onClick={() => setIsComposerOpen(false)}
              >
                <motion.div
                  key="superchat-sheet"
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={{ type: 'spring', damping: 30, stiffness: 340 }}
                  onClick={(e) => e.stopPropagation()}
                  className="flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border-t border-x border-line bg-surface shadow-lavender"
                >
                  <div className="flex justify-center pt-2.5 pb-1">
                    <span aria-hidden="true" className="h-1.5 w-11 rounded-full bg-line" />
                  </div>

                  <div className="shrink-0 px-4 pt-1 pb-3 sm:px-5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-9 place-items-center rounded-full bg-linear-to-br from-amber-400 via-rose-500 to-purple-600 text-white shadow-sm">
                          <Zap className="size-4.5 fill-amber-100" aria-hidden="true" />
                        </span>
                        <div>
                          <h2 className="font-serif text-lg font-semibold leading-tight text-ink">
                            Pin a Super Chat
                          </h2>
                          <p className="text-[11px] text-ink-soft">
                            Stand out at the top of Home for every active user
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsComposerOpen(false)}
                        aria-label="Close Super Chat sheet"
                        className="grid size-8 place-items-center rounded-full border border-line text-ink-soft hover:bg-canvas hover:text-ink"
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                  </div>

                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(env(safe-area-inset-bottom),1.5rem)] sm:px-5">
                    {/* Selectable Pin Duration (30s vs 60s) */}
                    <div>
                      <p className="mb-1.5 text-[11px] font-extrabold tracking-wide text-ink-soft uppercase">
                        1. Choose Pin Duration
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {DURATION_OPTIONS.map((opt) => {
                          const isSelected = selectedDuration === opt.seconds
                          const displayCoins = opt.seconds === 30 ? costCoins : opt.coins
                          const displayXp = opt.seconds === 30 ? xpReward : opt.xp
                          return (
                            <button
                              key={opt.seconds}
                              type="button"
                              onClick={() => setSelectedDuration(opt.seconds)}
                              className={cn(
                                'relative flex flex-col items-start rounded-[16px] border p-3 text-left transition-all active:scale-[0.98]',
                                isSelected
                                  ? 'border-rose-400 bg-gradient-to-br from-amber-50/90 via-rose-50/80 to-purple-50/90 shadow-sm ring-1 ring-rose-300/60'
                                  : 'border-line bg-canvas/70 hover:border-lavender/50',
                              )}
                            >
                              {opt.tag && (
                                <span className="absolute -top-2 right-2.5 rounded-full bg-gradient-to-r from-amber-400 to-rose-500 px-2 py-0.5 text-[8.5px] font-black tracking-wide text-white uppercase shadow-xs">
                                  {opt.tag}
                                </span>
                              )}
                              <div className="flex items-center gap-1.5">
                                <Pin
                                  className={cn(
                                    'size-3.5',
                                    isSelected ? 'text-rose-500' : 'text-ink-soft',
                                  )}
                                  aria-hidden="true"
                                />
                                <span className="text-xs font-extrabold text-ink">{opt.label}</span>
                              </div>
                              <div className="mt-1 flex items-center gap-2 text-[10.5px] font-bold">
                                <span className="text-amber-700">{displayCoins} Coins</span>
                                <span className="text-plum-text">· +{displayXp} XP</span>
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {/* Selectable Pin Animation Effect */}
                    <div className="mt-3">
                      <p className="mb-1.5 text-[11px] font-extrabold tracking-wide text-ink-soft uppercase">
                        2. Choose Pin Animation
                      </p>
                      <div className="grid grid-cols-4 gap-2">
                        {EFFECT_OPTIONS.map((effect) => {
                          const isSelected = selectedEffect === effect.id
                          return (
                            <button
                              key={effect.id}
                              type="button"
                              onClick={() => setSelectedEffect(effect.id)}
                              className={cn(
                                'flex flex-col items-center justify-center gap-1 rounded-[16px] border py-2.5 text-center transition-all active:scale-95',
                                isSelected
                                  ? effect.activeClass
                                  : 'border-line bg-canvas/70 text-ink-soft hover:border-lavender/50',
                              )}
                            >
                              <motion.span
                                animate={isSelected ? { scale: [1, 1.25, 1] } : undefined}
                                transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
                                className="text-lg leading-none"
                              >
                                {effect.emoji}
                              </motion.span>
                              <span className="text-[10.5px] font-extrabold">{effect.label}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {errorText && (
                      <p
                        role="alert"
                        className="mt-3 rounded-[14px] bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
                      >
                        {errorText}
                      </p>
                    )}

                    {/* Quick Prompts */}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {QUICK_SUPERCHAT_PROMPTS.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => setMessage(prompt)}
                          className="rounded-full border border-line bg-canvas px-2.5 py-1 text-[10.5px] font-bold text-plum-text transition-colors hover:border-lavender/50"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>

                    <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-3">
                      <label className="flex flex-col gap-1 text-xs font-bold text-ink">
                        <div className="flex items-center justify-between">
                          <span>Your Pinned Message</span>
                          <span className="text-[10px] font-semibold text-ink-soft tabular-nums">
                            {message.length}/80
                          </span>
                        </div>
                        <input
                          type="text"
                          required
                          minLength={2}
                          maxLength={80}
                          value={message}
                          onChange={(e) => setMessage(e.target.value)}
                          placeholder="Say something exciting to everyone..."
                          className="rounded-[16px] border border-line bg-canvas px-3.5 py-2.5 text-xs font-medium text-ink placeholder:text-ink-soft focus:border-lavender focus:outline-none"
                        />
                      </label>

                      <div className="flex items-center justify-between rounded-[14px] bg-cream/70 px-3 py-2 text-[11px] font-bold text-amber-900">
                        <span className="inline-flex items-center gap-1.5">
                          <CircleDollarSign className="size-4 text-amber-600" aria-hidden="true" />
                          Your Balance: {wallet?.purchasedGoldCoins ?? 0} Coins
                        </span>
                        <span className="font-black text-rose-600">
                          {selectedDuration}s · {activeCost} 🪙
                        </span>
                      </div>

                      <button
                        type="submit"
                        disabled={sending || message.trim().length < 2}
                        className="relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-linear-to-r from-amber-500 via-rose-500 to-fuchsia-600 py-3.5 text-xs font-extrabold text-white shadow-[0_10px_24px_rgba(244,63,94,0.38)] transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-85"
                      >
                        {/* Lightweight GPU left-to-right light sweep shimmer */}
                        <motion.span
                          aria-hidden="true"
                          initial={{ x: '-140%' }}
                          animate={{ x: '260%' }}
                          transition={{
                            duration: 2.2,
                            repeat: Infinity,
                            repeatDelay: 1.5,
                            ease: 'easeInOut',
                          }}
                          className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -skew-x-20 bg-gradient-to-r from-transparent via-white/40 to-transparent will-change-transform"
                        />
                        <span className="relative z-10 inline-flex items-center gap-2">
                          {sending ? (
                            <>
                              <Loader2 className="size-4 animate-spin" />
                              Pinning Super Chat...
                            </>
                          ) : (
                            <>
                              <Zap className="size-4 fill-amber-200" />
                              Pin {selectedDuration}s Super Chat · {activeCost} Coins (+{activeXp} XP)
                            </>
                          )}
                        </span>
                      </button>
                    </form>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  )
}
