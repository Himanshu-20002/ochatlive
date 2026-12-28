'use client'

import { CalendarClock, Check, Coins, Gift, Trash2, Users } from 'lucide-react'
import { memo } from 'react'

import { formatEventWindowIst } from '@/lib/date-time'
import { type RoomEventSummary, resolveRoomEventImageUrl } from '@/lib/rooms-client'
import { cn } from '@/lib/utils'

export const RoomEventCard = memo(function RoomEventCard({
  evt,
  canManage,
  onToggleAttend,
  onDelete,
}: {
  evt: RoomEventSummary
  canManage: boolean
  onToggleAttend: (eventId: string) => void
  onDelete: (eventId: string) => void
}) {
  return (
    <div className="rounded-2xl border border-white/12 bg-gradient-to-br from-violet-500/15 via-white/[0.04] to-transparent p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {evt.status === 'LIVE' ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/45 bg-emerald-500/20 px-2 py-0.5 text-[9px] font-black tracking-wider text-emerald-200 uppercase">
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-300" />
              LIVE NOW
            </span>
          ) : evt.status === 'UPCOMING' ? (
            <span className="rounded-full border border-fuchsia-300/35 bg-fuchsia-500/20 px-2 py-0.5 text-[9px] font-black tracking-wider text-fuchsia-200 uppercase">
              {evt.tag}
            </span>
          ) : (
            <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[9px] font-black tracking-wider text-surface/65 uppercase">
              ENDED
            </span>
          )}
          {evt.status === 'LIVE' && (
            <span className="rounded-full border border-fuchsia-300/30 bg-fuchsia-500/15 px-2 py-0.5 text-[9px] font-bold text-fuchsia-200 uppercase">
              {evt.tag}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-200">
            <CalendarClock className="size-3" aria-hidden="true" />
            {formatEventWindowIst(evt.startsAt, evt.endsAt)}
          </span>
          {canManage && (
            <button
              type="button"
              onClick={() => onDelete(evt.id)}
              aria-label={`Cancel ${evt.title}`}
              className="grid size-6 place-items-center rounded-full bg-white/10 text-rose-300 transition hover:bg-rose-500/25"
            >
              <Trash2 className="size-3" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-2 flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-black text-surface">{evt.title}</h3>
          {evt.subtitle && (
            <p className="mt-1 text-xs leading-relaxed text-surface/70">{evt.subtitle}</p>
          )}
        </div>
        {evt.imageUrl && (
          <img
            src={resolveRoomEventImageUrl(evt.imageUrl) || ''}
            alt={evt.title}
            loading="eager"
            decoding="async"
            className="size-13 shrink-0 rounded-xl border border-white/15 object-cover"
          />
        )}
      </div>

      {/* Event Attendance & Gifting Stats */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-2.5 py-1 text-[10px] font-bold text-surface/85 tabular-nums">
            <Users className="size-3 text-violet-300" aria-hidden="true" />
            {evt.attendeesCount.toLocaleString()} going
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-1 text-[10px] font-bold text-amber-200 tabular-nums">
            <Coins className="size-3 text-amber-300" aria-hidden="true" />
            {evt.giftsCoinsTotal.toLocaleString()} coins
            {evt.giftsCount > 0 && (
              <span className="inline-flex items-center gap-0.5 text-amber-100/80">
                · <Gift className="size-2.5" aria-hidden="true" />
                {evt.giftsCount}
              </span>
            )}
          </span>
        </div>

        {evt.status !== 'ENDED' && (
          <button
            type="button"
            onClick={() => onToggleAttend(evt.id)}
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold transition active:scale-95',
              evt.isAttending
                ? 'border border-emerald-300/50 bg-emerald-500/25 text-emerald-100'
                : 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-xs',
            )}
          >
            {evt.isAttending ? (
              <>
                <Check className="size-3" aria-hidden="true" />
                Going
              </>
            ) : (
              'Join Event'
            )}
          </button>
        )}
      </div>
    </div>
  )
})
