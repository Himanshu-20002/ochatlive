'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Loader2, Send, Sparkles, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { EVENT_POPUPS, type EventPopupItem } from '@/Data/event-popups'
import { startConversation } from '@/lib/chat-client'
import { useDashboardSession } from './dashboard-session-provider'

const SESSION_KEY_PREFIX = 'ochat_event_popup_session_'
const DAY_KEY_PREFIX = 'ochat_event_popup_day_'
const EVER_KEY_PREFIX = 'ochat_event_popup_ever_'

function getTodayKey(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function isWithinSchedule(item: EventPopupItem): boolean {
  if (!item.enabled) return false
  const now = Date.now()
  if (item.startsAt) {
    const start = Date.parse(item.startsAt)
    if (!Number.isNaN(start) && now < start) return false
  }
  if (item.endsAt) {
    const end = Date.parse(item.endsAt)
    if (!Number.isNaN(end) && now > end) return false
  }
  return true
}

function hasAlreadySeen(item: EventPopupItem, userKey: string): boolean {
  if (typeof window === 'undefined') return true
  if (item.frequency === 'every-visit') return false
  try {
    if (item.frequency === 'once-per-session') {
      return window.sessionStorage.getItem(`${SESSION_KEY_PREFIX}${userKey}_${item.id}`) === '1'
    }
    if (item.frequency === 'once-per-day') {
      return window.localStorage.getItem(`${DAY_KEY_PREFIX}${userKey}_${item.id}`) === getTodayKey()
    }
    return window.localStorage.getItem(`${EVER_KEY_PREFIX}${userKey}_${item.id}`) === '1'
  } catch {
    return false
  }
}

function markSeen(item: EventPopupItem, userKey: string) {
  if (typeof window === 'undefined') return
  if (item.frequency === 'every-visit') return
  try {
    if (item.frequency === 'once-per-session') {
      window.sessionStorage.setItem(`${SESSION_KEY_PREFIX}${userKey}_${item.id}`, '1')
    } else if (item.frequency === 'once-per-day') {
      window.localStorage.setItem(`${DAY_KEY_PREFIX}${userKey}_${item.id}`, getTodayKey())
    } else {
      window.localStorage.setItem(`${EVER_KEY_PREFIX}${userKey}_${item.id}`, '1')
    }
  } catch {
    // Ignore storage quota errors
  }
}

function computeCountdown(targetIso: string) {
  const targetMs = new Date(targetIso).getTime()
  const diff = Math.max(0, targetMs - Date.now())
  const totalSec = Math.floor(diff / 1000)
  const days = Math.floor(totalSec / 86400)
  const hours = Math.floor((totalSec % 86400) / 3600)
  const minutes = Math.floor((totalSec % 3600) / 60)
  const seconds = totalSec % 60
  return { diff, days, hours, minutes, seconds }
}

function LiveCountdown({
  targetAt,
  label,
  endedLabel,
}: {
  targetAt: string
  label?: string
  endedLabel?: string
}) {
  const [time, setTime] = useState(() => computeCountdown(targetAt))

  useEffect(() => {
    const update = () => setTime(computeCountdown(targetAt))
    update()

    let interval: number | null = null
    const start = () => {
      if (interval !== null) return
      interval = window.setInterval(update, 1000)
    }
    const stop = () => {
      if (interval === null) return
      window.clearInterval(interval)
      interval = null
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        update()
        start()
      } else {
        stop()
      }
    }

    if (document.visibilityState === 'visible') {
      start()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [targetAt])

  if (time.diff <= 0) {
    return (
      <div className="rounded-2xl border border-amber-300/45 bg-black/50 px-4 py-3 text-center backdrop-blur-md">
        <p className="text-sm font-extrabold text-amber-200">
          {endedLabel || '🎉 Happy New Year!'}
        </p>
      </div>
    )
  }

  const units = [
    { label: 'Days', value: String(time.days).padStart(2, '0') },
    { label: 'Hrs', value: String(time.hours).padStart(2, '0') },
    { label: 'Min', value: String(time.minutes).padStart(2, '0') },
    { label: 'Sec', value: String(time.seconds).padStart(2, '0') },
  ]

  return (
    <div aria-live="off" className="space-y-2">
      {label && (
        <p className="text-[10px] font-extrabold tracking-[0.18em] text-amber-200/90 uppercase">
          {label}
        </p>
      )}
      <div className="grid grid-cols-4 gap-2">
        {units.map((u) => (
          <div
            key={u.label}
            className="rounded-2xl border border-amber-300/35 bg-[#12081f]/75 px-2 py-2 text-center shadow-sm backdrop-blur-md"
          >
            <span className="block text-xl leading-none font-extrabold text-white tabular-nums">
              {u.value}
            </span>
            <span className="mt-1 block text-[9px] font-bold tracking-wider text-amber-200/80 uppercase">
              {u.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

const CELEBRATION_SPARKLES = [
  { id: 's1', top: '-8%', left: '8%', size: 12, color: 'text-amber-300', delay: '0s', duration: '2.6s' },
  { id: 's2', top: '6%', right: '-9%', size: 16, color: 'text-rose-300', delay: '0.4s', duration: '3.1s' },
  { id: 's3', top: '28%', left: '-10%', size: 10, color: 'text-pink-300', delay: '0.9s', duration: '2.8s' },
  { id: 's4', top: '52%', right: '-10%', size: 14, color: 'text-amber-200', delay: '1.2s', duration: '3.3s' },
  { id: 's5', bottom: '18%', left: '-9%', size: 14, color: 'text-amber-300', delay: '0.2s', duration: '2.9s' },
  { id: 's6', bottom: '-7%', left: '22%', size: 12, color: 'text-rose-300', delay: '1.5s', duration: '3.0s' },
  { id: 's7', bottom: '-8%', right: '18%', size: 16, color: 'text-amber-200', delay: '0.7s', duration: '2.7s' },
  { id: 's8', top: '-7%', right: '24%', size: 11, color: 'text-pink-200', delay: '1.1s', duration: '3.2s' },
] as const

export function EventPopupQueue() {
  const router = useRouter()
  const { user, isGuest } = useDashboardSession()
  const [mounted, setMounted] = useState(false)
  const [queue, setQueue] = useState<EventPopupItem[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [ctaPending, setCtaPending] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  // Build eligible event popup queue shortly after a logged-in user enters the dashboard
  useEffect(() => {
    if (!mounted || isGuest || !user?.id) return

    const eligible = EVENT_POPUPS.filter(
      (item) => isWithinSchedule(item) && !hasAlreadySeen(item, user.id),
    )
    if (eligible.length === 0) return

    const timer = window.setTimeout(() => {
      setQueue(eligible)
      setCurrentIndex(0)
    }, 550)

    return () => window.clearTimeout(timer)
  }, [mounted, isGuest, user?.id])

  const activePopup = queue[currentIndex] ?? null

  const dismissCurrent = useCallback(() => {
    if (!activePopup || !user?.id) return
    markSeen(activePopup, user.id)
    if (currentIndex + 1 < queue.length) {
      setCurrentIndex((prev) => prev + 1)
    } else {
      setQueue([])
      setCurrentIndex(0)
    }
  }, [activePopup, currentIndex, queue.length, user?.id])

  const handleCta = useCallback(async () => {
    if (!activePopup || ctaPending) return

    if (activePopup.ctaDmNumericId) {
      if (user?.numericId === activePopup.ctaDmNumericId) {
        dismissCurrent()
        router.push('/dashboard/chat')
        return
      }

      setCtaPending(true)
      const prefill = activePopup.ctaDmPrefill?.trim()
      try {
        const conv = await startConversation(String(activePopup.ctaDmNumericId))
        dismissCurrent()
        const params = new URLSearchParams({ open: conv.id })
        if (prefill) params.set('prefill', prefill)
        router.push(`/dashboard/chat?${params.toString()}`)
      } catch {
        dismissCurrent()
        router.push('/dashboard/chat')
      } finally {
        setCtaPending(false)
      }
      return
    }

    const targetHref = activePopup.ctaHref
    dismissCurrent()
    if (targetHref) {
      router.push(targetHref)
    }
  }, [activePopup, ctaPending, dismissCurrent, router, user?.numericId])

  // Escape key & body scroll lock while popup is visible
  useEffect(() => {
    if (!activePopup) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismissCurrent()
    }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [activePopup, dismissCurrent])

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {activePopup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activePopup.title}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
        >
          {/* Dimmed backdrop */}
          <motion.button
            type="button"
            aria-label="Close event announcement"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={dismissCurrent}
            className="absolute inset-0 bg-[#0b0714]/78 backdrop-blur-[4px]"
          />

          {/* Event Popup Card */}
          <motion.div
            key={activePopup.id}
            initial={{ opacity: 0, scale: 0.88, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 16 }}
            transition={{ type: 'spring', stiffness: 340, damping: 28 }}
            className="relative z-10 w-full max-w-[356px]"
          >
            {activePopup.layout === 'celebration' ? (
              <div className="relative">
                {/* Lightweight floating sparkle dots around the frame */}
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 motion-reduce:hidden">
                  {CELEBRATION_SPARKLES.map((sp) => (
                    <span
                      key={sp.id}
                      style={{
                        top: 'top' in sp ? sp.top : undefined,
                        bottom: 'bottom' in sp ? sp.bottom : undefined,
                        left: 'left' in sp ? sp.left : undefined,
                        right: 'right' in sp ? sp.right : undefined,
                        fontSize: sp.size,
                        animationDelay: sp.delay,
                        animationDuration: sp.duration,
                      }}
                      className={`animate-pulse absolute select-none leading-none drop-shadow-[0_0_8px_rgba(251,191,36,0.65)] ${sp.color}`}
                    >
                      ✦
                    </span>
                  ))}
                </div>

                {/* Uncropped artwork card */}
                <div className="relative overflow-hidden rounded-[26px] bg-[#140a1a] shadow-[0_24px_70px_rgba(244,63,94,0.3)] ring-1 ring-amber-300/50">
                  <img
                    src={activePopup.imageUrl}
                    alt={activePopup.title}
                    loading="eager"
                    decoding="sync"
                    className="block h-auto w-full select-none object-cover"
                    draggable={false}
                  />
                </div>

                {/* Crisp corner close ("cross") button kept clear of artwork text & crown */}
                <button
                  type="button"
                  onClick={dismissCurrent}
                  aria-label="Close birthday popup"
                  className="absolute -top-3 -right-3 z-20 grid size-9 place-items-center rounded-full border border-amber-300/80 bg-[#1a0d1f]/95 text-amber-200 shadow-[0_6px_18px_rgba(0,0,0,0.6)] backdrop-blur-md transition-transform hover:scale-110 hover:bg-rose-500 hover:text-white active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                >
                  <X className="size-4 stroke-[2.6]" aria-hidden="true" />
                </button>

                {/* Festive DM Wish CTA button below the artwork (no overlap on photo or text) */}
                {activePopup.ctaLabel && (
                  <button
                    type="button"
                    disabled={ctaPending}
                    onClick={() => void handleCta()}
                    className="relative z-10 mt-3.5 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-500 via-pink-500 to-amber-400 px-5 py-3 text-sm font-extrabold text-white shadow-[0_12px_30px_rgba(244,63,94,0.4)] transition hover:brightness-105 active:scale-[0.98] disabled:opacity-75"
                  >
                    {ctaPending ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="size-4" aria-hidden="true" />
                    )}
                    <span>{activePopup.ctaLabel}</span>
                  </button>
                )}
              </div>
            ) : activePopup.layout === 'poster' ? (
              <div className="relative overflow-hidden rounded-[26px] shadow-[0_24px_70px_rgba(0,0,0,0.65)] ring-1 ring-amber-300/35">
                <img
                  src={activePopup.imageUrl}
                  alt={activePopup.title}
                  className="block w-full select-none object-cover"
                  draggable={false}
                />

                {/* Real Interactive Top-Right Close ("Cut") Button */}
                <button
                  type="button"
                  onClick={dismissCurrent}
                  aria-label="Close popup"
                  className="absolute top-[4.6%] right-[5.2%] z-20 grid size-10 place-items-center rounded-full border-2 border-amber-300/90 bg-[#1a0d08]/90 text-amber-200 shadow-[0_4px_14px_rgba(0,0,0,0.55)] transition-transform hover:scale-105 hover:bg-[#2a150c] active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                >
                  <X className="size-5 stroke-[2.6]" aria-hidden="true" />
                </button>

                {/* Real Interactive CTA Button aligned over the poster CTA */}
                <button
                  type="button"
                  onClick={handleCta}
                  aria-label={activePopup.ctaLabel}
                  className="absolute right-[26%] bottom-[20%] left-[26%] z-20 h-[8.5%] cursor-pointer rounded-full bg-white/0 transition-all hover:bg-amber-200/12 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                />
              </div>
            ) : activePopup.layout === 'overlay-countdown' ? (
              <div className="relative overflow-hidden rounded-[26px] border border-amber-300/40 bg-[#160b24] text-white shadow-[0_24px_70px_rgba(0,0,0,0.7)]">
                <img
                  src={activePopup.imageUrl}
                  alt={activePopup.title}
                  className="block aspect-[3/4] w-full select-none object-cover"
                  draggable={false}
                />

                {/* Gradient scrim over lower portion so countdown & CTA pop cleanly */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0d0518] via-[#130824]/75 to-transparent"
                />

                {/* Close button */}
                <button
                  type="button"
                  onClick={dismissCurrent}
                  aria-label="Close popup"
                  className="absolute top-3.5 right-3.5 z-20 grid size-9 place-items-center rounded-full border border-amber-300/50 bg-black/55 text-amber-100 backdrop-blur-md transition-transform hover:scale-105 active:scale-90"
                >
                  <X className="size-4.5 stroke-[2.5]" aria-hidden="true" />
                </button>

                {/* Overlaid Title, Real-Time Countdown & CTA */}
                <div className="absolute inset-x-0 bottom-0 z-10 space-y-3 p-5 text-center">
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/15 px-3 py-0.5 text-[10px] font-extrabold tracking-wider text-amber-200 uppercase backdrop-blur-xs">
                    <Sparkles className="size-3" aria-hidden="true" />
                    New Year Event
                  </span>

                  <div>
                    <h2 className="font-serif text-2xl font-bold text-white drop-shadow-sm">
                      {activePopup.title}
                    </h2>
                    {activePopup.subtitle && (
                      <p className="mt-1 text-xs leading-relaxed text-white/80">
                        {activePopup.subtitle}
                      </p>
                    )}
                  </div>

                  {activePopup.countdownTargetAt && (
                    <LiveCountdown
                      targetAt={activePopup.countdownTargetAt}
                      label={activePopup.countdownLabel}
                      endedLabel={activePopup.countdownEndedLabel}
                    />
                  )}

                  <button
                    type="button"
                    onClick={handleCta}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-400 via-rose-500 to-purple-600 px-5 py-3 text-xs font-extrabold text-white shadow-lg transition-transform hover:brightness-105 active:scale-[0.97]"
                  >
                    <span>{activePopup.ctaLabel}</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="relative overflow-hidden rounded-[26px] border border-amber-200/40 bg-[#160b24] text-white shadow-[0_24px_70px_rgba(0,0,0,0.65)]">
                <button
                  type="button"
                  onClick={dismissCurrent}
                  aria-label="Close popup"
                  className="absolute top-3 right-3 z-20 grid size-9 place-items-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-md transition-transform hover:scale-105 active:scale-90"
                >
                  <X className="size-4.5 stroke-[2.5]" aria-hidden="true" />
                </button>

                <img
                  src={activePopup.imageUrl}
                  alt={activePopup.title}
                  className="block max-h-[300px] w-full object-cover"
                />

                <div className="p-5 text-center">
                  <h2 className="font-serif text-2xl font-bold text-amber-200">{activePopup.title}</h2>
                  {activePopup.subtitle && (
                    <p className="mt-1.5 text-xs leading-relaxed text-white/80">{activePopup.subtitle}</p>
                  )}
                  <button
                    type="button"
                    onClick={handleCta}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-500 via-red-500 to-amber-500 px-5 py-3 text-xs font-extrabold text-white shadow-lg transition-transform active:scale-[0.97]"
                  >
                    <span>{activePopup.ctaLabel}</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Queue counter pill when multiple upcoming events are active */}
            {queue.length > 1 && (
              <div className="mt-3 flex justify-center">
                <span className="rounded-full bg-black/55 px-3 py-1 text-[11px] font-bold text-white/85 backdrop-blur-md">
                  {currentIndex + 1} / {queue.length}
                </span>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
