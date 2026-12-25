'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { EVENT_POPUPS, type EventPopupItem } from '@/Data/event-popups'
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

export function EventPopupQueue() {
  const router = useRouter()
  const { user, isGuest } = useDashboardSession()
  const [mounted, setMounted] = useState(false)
  const [queue, setQueue] = useState<EventPopupItem[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)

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

  const handleCta = useCallback(() => {
    if (!activePopup) return
    const targetHref = activePopup.ctaHref
    dismissCurrent()
    if (targetHref) {
      router.push(targetHref)
    }
  }, [activePopup, dismissCurrent, router])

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
            {activePopup.layout === 'poster' ? (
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
