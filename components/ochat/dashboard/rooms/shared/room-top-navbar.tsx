'use client'

import { Crown, Lock, MoreVertical, Palette, Plus, Power, Share, Trash2, Unlock, Users } from 'lucide-react'
import { type CSSProperties, memo, useEffect, useRef, useState } from 'react'

import { VerifiedTick } from '@/components/ochat/verified-tick'
import { cn } from '@/lib/utils'

type RoomTopNavbarProps = {
  title: string
  roomId: string
  avatarUrl: string
  liveCount: number
  isOfficial?: boolean
  canManageRoom?: boolean
  showHostSeatToggle?: boolean
  hostSeatsUnlocked?: boolean
  allSeatsLocked?: boolean
  onToggleLockAllSeats?: () => void
  isFollowed: boolean | null
  onProfileClick?: () => void
  onToggleFollow: () => void
  onChangeTheme?: () => void
  onClearChat?: () => void
  onToggleHostSeats?: () => void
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
  canManageRoom = false,
  showHostSeatToggle = false,
  hostSeatsUnlocked = false,
  allSeatsLocked = false,
  onToggleLockAllSeats,
  isFollowed,
  onProfileClick,
  onToggleFollow,
  onChangeTheme,
  onClearChat,
  onToggleHostSeats,
  onShare,
  onLeave,
  className,
  style,
}: RoomTopNavbarProps) {
  const showFollowButton = isFollowed === false
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const handlePointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpen])

  return (
    <header
      style={style}
      className={cn(
        'relative z-40 flex items-center justify-between gap-2 px-3 pt-[max(env(safe-area-inset-top),0.75rem)] pb-2',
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
              src={avatarUrl || '/images/ochat-logo.png'}
              alt={title}
              onError={(e) => {
                if (e.currentTarget.src !== window.location.origin + '/images/ochat-logo.png') {
                  e.currentTarget.src = '/images/ochat-logo.png'
                }
              }}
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

      {/* Right: Share, Official Menu (3-dots), & Quit Room (Power) buttons */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onShare}
          aria-label="Share room"
          className="grid size-8.5 place-items-center rounded-full border border-white/15 bg-black/25 text-surface backdrop-blur-md transition-transform hover:bg-white/15 active:scale-95"
        >
          <Share className="size-4" aria-hidden="true" />
        </button>

        {canManageRoom && (
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Room admin options"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className={cn(
                'grid size-8.5 place-items-center rounded-full border text-surface backdrop-blur-md transition-transform active:scale-95',
                menuOpen
                  ? 'border-amber-300/50 bg-white/20'
                  : 'border-white/15 bg-black/25 hover:bg-white/15',
              )}
            >
              <MoreVertical className="size-4" aria-hidden="true" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Room admin menu"
                className="absolute right-0 z-50 mt-2 w-44 overflow-hidden rounded-2xl border border-white/15 bg-[#1b142d]/95 p-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.55)] backdrop-blur-xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    onChangeTheme?.()
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-white transition-colors hover:bg-white/10 active:bg-white/15"
                >
                  <Palette className="size-3.5 text-amber-300" aria-hidden="true" />
                  <span>Change Theme</span>
                </button>
                {showHostSeatToggle && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false)
                      onToggleHostSeats?.()
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-emerald-200 transition-colors hover:bg-emerald-500/15 active:bg-emerald-500/25"
                  >
                    {hostSeatsUnlocked ? (
                      <Lock className="size-3.5 text-amber-300" aria-hidden="true" />
                    ) : (
                      <Unlock className="size-3.5 text-emerald-300" aria-hidden="true" />
                    )}
                    <span>{hostSeatsUnlocked ? 'Lock Host Seat' : 'Unlock Host Seat'}</span>
                  </button>
                )}
                {onToggleLockAllSeats && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false)
                      onToggleLockAllSeats()
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-amber-200 transition-colors hover:bg-amber-500/15 active:bg-amber-500/25"
                  >
                    {allSeatsLocked ? (
                      <Unlock className="size-3.5 text-emerald-300" aria-hidden="true" />
                    ) : (
                      <Lock className="size-3.5 text-amber-300" aria-hidden="true" />
                    )}
                    <span>{allSeatsLocked ? 'Unlock All Seats' : 'Lock All Seats'}</span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    onClearChat?.()
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-rose-200 transition-colors hover:bg-rose-500/15 active:bg-rose-500/25"
                >
                  <Trash2 className="size-3.5 text-rose-300" aria-hidden="true" />
                  <span>Clear Chat</span>
                </button>
              </div>
            )}
          </div>
        )}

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
