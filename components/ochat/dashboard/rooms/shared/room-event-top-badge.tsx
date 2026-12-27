'use client'

import { motion } from 'framer-motion'
import { CalendarClock, Sparkles } from 'lucide-react'

import { formatEventBadgeIst } from '@/lib/date-time'
import type { NextRoomEventSummary, RoomEventSummary } from '@/lib/rooms-client'
import { cn } from '@/lib/utils'

export function RoomEventTopBadge({
  event,
  onClick,
  className,
}: {
  event: Pick<NextRoomEventSummary | RoomEventSummary, 'title' | 'startsAt' | 'status'>
  onClick?: () => void
  className?: string
}) {
  const isLive = event.status === 'LIVE'
  const timeLabel = formatEventBadgeIst(event.startsAt)

  const content = (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={cn(
        'relative inline-flex max-w-full items-center gap-1.5 overflow-hidden rounded-full border px-2.5 py-1 text-[10px] font-extrabold shadow-xs backdrop-blur-md',
        isLive
          ? 'border-emerald-300/60 bg-emerald-500/25 text-emerald-100'
          : 'border-amber-300/50 bg-[#1e1036]/80 text-amber-200',
        className,
      )}
    >
      <motion.span
        aria-hidden="true"
        animate={{ x: ['-120%', '220%'] }}
        transition={{ repeat: Infinity, duration: 2.8, ease: 'easeInOut', repeatDelay: 1.5 }}
        className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent"
      />
      {isLive ? (
        <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-emerald-300" />
      ) : (
        <Sparkles className="size-3 shrink-0 animate-pulse text-amber-300" aria-hidden="true" />
      )}
      <span className="truncate">
        {isLive ? 'LIVE EVENT: ' : 'Event: '}
        {event.title}
      </span>
      <span className="inline-flex shrink-0 items-center gap-0.5 text-[9px] opacity-85">
        <CalendarClock className="size-2.5" aria-hidden="true" />
        {timeLabel}
      </span>
    </motion.div>
  )

  if (!onClick) return content

  return (
    <button
      type="button"
      onClick={onClick}
      className="max-w-full text-left transition active:scale-95"
    >
      {content}
    </button>
  )
}
