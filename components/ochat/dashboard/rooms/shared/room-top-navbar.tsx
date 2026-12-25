'use client'

import { Crown, Plus, Power, Share, Users } from 'lucide-react'
import { type CSSProperties, memo } from 'react'

import { VerifiedTick } from '@/components/ochat/verified-tick'
import { cn } from '@/lib/utils'

type RoomTopNavbarProps = {
  title: string
  roomId: string
  avatarUrl: string
  liveCount: number
  isOfficial?: boolean
  isFollowed: boolean | null
  onProfileClick?: () => void
  onToggleFollow: () => void
  onShare: () => void
  onLeave: () => void
  className?: string
  style?: CSSProperties
}

export const RoomTopNavbar = memo(function RoomTopNavbar({
  title,
  roomId,
  avatarUrl,
  liveCount,
  isOfficial = false,
  isFollowed,
  onProfileClick,
  onToggleFollow,
  onShare,
  onLeave,
  className,
  style,
}: RoomTopNavbarProps) {
  const showFollowButton = isFollowed === false

  return (
    <header
      style={style}
      className={cn(
        'relative z-20 flex items-center justify-between gap-2 px-3 pt-[max(env(safe-area-inset-top),0.75rem)] pb-2',
        className,
      )}
    >
      {/* Left: Room identity pill with DP, name, ID + live count, and Follow button (shown only after confirmed unfollowed) */}
      <div
        className={cn(
          'flex min-w-0 items-center gap-2 rounded-full border border-white/15 bg-black/25 py-1 pl-1 backdrop-blur-md transition-[padding]',
          showFollowButton ? 'pr-1.5' : 'pr-3.5',
        )}
      >
        <button
          type="button"
          onClick={onProfileClick}
          aria-label={`Open ${title} room profile`}
          className="flex min-w-0 items-center gap-2 rounded-full text-left transition-opacity hover:opacity-90 active:scale-[0.98]"
        >
          <div className="relative size-9 shrink-0 overflow-hidden rounded-full border border-white/25 bg-white/10 shadow-sm">
            <img
              src={avatarUrl}
              alt={title}
              className="size-full object-cover"
            />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1">
              {isOfficial && (
                <Crown
                  className="size-3.5 shrink-0 fill-amber-300 text-amber-300 drop-shadow-xs"
                  aria-hidden="true"
                />
              )}
              <h1 className="truncate text-[13px] leading-tight font-bold tracking-tight text-surface drop-shadow-xs">
                {title}
              </h1>
              {isOfficial && <VerifiedTick className="size-3.5 shrink-0 drop-shadow-xs" label="Official" />}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[10px] leading-none font-semibold text-surface/75">
              <span className="truncate tabular-nums">ID:{roomId}</span>
              <span className="inline-flex shrink-0 items-center gap-0.5 text-surface/85 tabular-nums">
                <Users className="size-3 text-amber-300" aria-hidden="true" />
                {liveCount}
              </span>
            </div>
          </div>
        </button>

        {showFollowButton && (
          <button
            type="button"
            onClick={onToggleFollow}
            aria-label="Follow room"
            className="grid size-8 shrink-0 place-items-center rounded-full border border-white/25 bg-white/15 text-surface transition-all hover:bg-white/25 active:scale-90"
          >
            <Plus className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Right: Share & Quit Room (Power) buttons */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onShare}
          aria-label="Share room"
          className="grid size-8.5 place-items-center rounded-full border border-white/15 bg-black/25 text-surface backdrop-blur-md transition-transform hover:bg-white/15 active:scale-95"
        >
          <Share className="size-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onLeave}
          aria-label="Leave room"
          className="grid size-8.5 place-items-center rounded-full border border-rose-300/25 bg-rose-500/25 text-rose-100 backdrop-blur-md transition-transform hover:bg-rose-500/35 active:scale-95"
        >
          <Power className="size-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  )
})
