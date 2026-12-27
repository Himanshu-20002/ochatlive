'use client'

import { motion } from 'framer-motion'
import { ArrowUpRight, Check, Coins, Users } from 'lucide-react'
import Link from 'next/link'
import { memo } from 'react'

import { VerifiedTick } from '@/components/ochat/verified-tick'
import { formatEventStartIst } from '@/lib/date-time'
import { type FeedRoomEventItem, resolveRoomEventImageUrl } from '@/lib/rooms-client'
import { cn } from '@/lib/utils'

export const RoomEventFeedCard = memo(function RoomEventFeedCard({
  event,
  onToggleAttend,
}: {
  event: FeedRoomEventItem
  onToggleAttend: (roomCode: string, eventId: string) => void
}) {
  const isLive = event.status === 'LIVE'
  const thumbUrl = resolveRoomEventImageUrl(event.imageUrl)

  return (
    <motion.article
      style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 132px' }}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="rounded-3xl border border-line bg-surface p-4 shadow-card"
    >
      <div className="flex items-stretch justify-between gap-3">
        {/* Left Column: Room Header, Event Title/Details, Minimal Actions */}
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5">
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <Link href={event.roomHref} className="flex min-w-0 items-center gap-2.5">
              <img
                src={event.roomAvatarUrl}
                alt={event.roomTitle}
                className="size-9.5 shrink-0 rounded-full border border-line object-cover"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="truncate text-sm font-bold text-ink">{event.roomTitle}</span>
                  {event.roomIsOfficial && <VerifiedTick className="size-3.5 shrink-0" />}
                </div>
                <p className="truncate text-[11px] text-ink-soft">
                  {formatEventStartIst(event.startsAt)} · {event.tag}
                </p>
              </div>
            </Link>

            {!thumbUrl && (
              <span
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold',
                  isLive
                    ? 'bg-rose-50 text-rose-600'
                    : 'bg-lavender-light/30 text-plum-text',
                )}
              >
                <span
                  className={cn(
                    'size-1.5 rounded-full',
                    isLive ? 'animate-pulse bg-rose-500' : 'bg-lavender',
                  )}
                />
                {isLive ? 'Live' : 'Upcoming'}
              </span>
            )}
          </div>

          {/* Body */}
          <div>
            <Link href={event.roomHref} className="block">
              <h3 className="line-clamp-1 text-sm font-bold text-ink hover:underline">
                {event.title}
              </h3>
            </Link>
            {event.subtitle && (
              <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-soft">
                {event.subtitle}
              </p>
            )}
          </div>

          {/* Bottom Minimal Row (consistently left-aligned with or without thumbnail) */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs font-semibold text-ink-soft">
            <button
              type="button"
              onClick={() => onToggleAttend(event.roomCode, event.id)}
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition active:scale-95',
                event.isAttending
                  ? 'bg-lavender-light/35 text-plum-text'
                  : 'bg-canvas text-ink-soft hover:text-ink',
              )}
            >
              {event.isAttending ? (
                <Check className="size-3 text-plum-text" aria-hidden="true" />
              ) : (
                <Users className="size-3" aria-hidden="true" />
              )}
              <span className="tabular-nums">{event.attendeesCount}</span>
              <span>{event.isAttending ? 'Going' : 'Join'}</span>
            </button>

            <Link
              href={event.roomHref}
              className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-lavender to-plum-text px-3 py-1 text-[11px] font-extrabold text-white shadow-xs transition hover:brightness-105 active:scale-95"
            >
              <span>Enter</span>
              <ArrowUpRight className="size-3" aria-hidden="true" />
            </Link>

            <span className="inline-flex items-center gap-1 px-1 text-[11px] tabular-nums">
              <Coins className="size-3.5 text-amber-500" aria-hidden="true" />
              {event.giftsCoinsTotal.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Right Column: Sleek Rounded Thumbnail with Floating Live/Upcoming Pill */}
        {thumbUrl && (
          <Link
            href={event.roomHref}
            className="relative h-25 w-32 shrink-0 self-center overflow-hidden rounded-2xl border border-line bg-canvas"
          >
            <img
              src={thumbUrl}
              alt={event.title}
              loading="lazy"
              className="h-full w-full object-cover"
            />
            <span
              className={cn(
                'absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-white/92 px-2 py-0.5 text-[10px] font-bold shadow-xs backdrop-blur-xs',
                isLive ? 'text-rose-600' : 'text-plum-text',
              )}
            >
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  isLive ? 'animate-pulse bg-rose-500' : 'bg-lavender',
                )}
              />
              {isLive ? 'Live' : 'Event'}
            </span>
          </Link>
        )}
      </div>
    </motion.article>
  )
})
