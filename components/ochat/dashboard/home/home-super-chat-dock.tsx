'use client'

import { Bell } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Avatar } from '@/components/ochat/avatar'
import { superChats, type SuperChatItem } from '@/Data/home-dummy-data'
import { useDashboardSession } from '../dashboard-session-provider'

type PinnedSlot = {
  item: SuperChatItem
  remaining: number
}

const RING_RADIUS = 21
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

type HomeSuperChatDockProps = {
  onSuperChatTrigger?: (item: SuperChatItem) => void
}

export function HomeSuperChatDock({ onSuperChatTrigger }: HomeSuperChatDockProps) {
  const { livePresence } = useDashboardSession()
  const activeCount = Math.max(1, livePresence.activeNowCount)
  const [slots, setSlots] = useState<PinnedSlot[]>(() =>
    superChats.slice(0, 3).map((item) => ({
      item,
      remaining: item.initialRemaining,
    })),
  )
  const [nextIndex, setNextIndex] = useState(3)
  const seenIdsRef = useRef<string[]>(superChats.slice(0, 3).map((item) => item.id))
  const hasTriggeredInitialRef = useRef(false)

  useEffect(() => {
    if (!hasTriggeredInitialRef.current && slots[0]) {
      hasTriggeredInitialRef.current = true
      onSuperChatTrigger?.(slots[0].item)
    }
  }, [onSuperChatTrigger, slots])

  useEffect(() => {
    const newSlot = slots.find((slot) => !seenIdsRef.current.includes(slot.item.id))
    if (newSlot) {
      seenIdsRef.current = slots.map((slot) => slot.item.id)
      onSuperChatTrigger?.(newSlot.item)
    }
  }, [onSuperChatTrigger, slots])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSlots((prevSlots) => {
        let indexCursor = nextIndex
        let rotated = false

        const updated = prevSlots.map((slot) => {
          if (slot.remaining > 1) {
            return { ...slot, remaining: slot.remaining - 1 }
          }
          const nextItem = superChats[indexCursor % superChats.length]
          indexCursor += 1
          rotated = true
          return {
            item: nextItem,
            remaining: nextItem.durationSeconds,
          }
        })

        if (rotated) {
          setNextIndex(indexCursor)
        }
        return updated
      })
    }, 1000)

    return () => window.clearInterval(timer)
  }, [nextIndex])

  return (
    <div className="relative z-20 flex flex-col gap-3">
      {/* Row 1: Cleanly aligned status pill + notification bell */}
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/40 bg-white/25 px-3 py-1.5 shadow-xs backdrop-blur-md">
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
          className="relative grid size-10 shrink-0 place-items-center rounded-full bg-surface/90 text-rose-500 shadow-card backdrop-blur-md transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Bell className="size-4.5 fill-rose-500/90" aria-hidden="true" />
          <span
            aria-hidden="true"
            className="absolute top-2 right-2 size-2 rounded-full bg-amber-400 ring-2 ring-surface"
          />
        </button>
      </div>

      {/* Row 2: 30s Pinned Super Chats Dock */}
      <div
        role="group"
        aria-label="30-second pinned Super Chats"
        className="inline-flex w-fit items-center gap-2.5 rounded-full border border-white/45 bg-white/25 px-2.5 py-1.5 shadow-card backdrop-blur-xl"
      >
        <div className="flex items-center gap-2">
          {slots.map(({ item, remaining }) => {
            const progress = Math.max(0, Math.min(1, remaining / item.durationSeconds))
            const dashOffset = RING_CIRCUMFERENCE * (1 - progress)

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSuperChatTrigger?.(item)}
                aria-label={`Super Chat from ${item.name}, ${remaining} seconds left`}
                className="animate-super-chat-pop relative grid size-12 place-items-center rounded-full transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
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
                    stroke="url(#superChatGradient)"
                    strokeWidth="2.75"
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={dashOffset}
                    className="transition-[stroke-dashoffset] duration-700 ease-linear"
                  />
                  <defs>
                    <linearGradient id="superChatGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#F59E0B" />
                      <stop offset="100%" stopColor="#F43F5E" />
                    </linearGradient>
                  </defs>
                </svg>

                <Avatar
                  initial={item.initial}
                  tone={item.tone}
                  size="md"
                  className="size-9 text-sm ring-2 ring-surface"
                />

                <span className="absolute -bottom-1 rounded-full bg-ink px-1.5 py-0.2 text-[9px] font-bold text-surface shadow-xs">
                  {remaining}s
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
