'use client'

import { Award, DoorOpen, Plus, Tv, User, type LucideIcon } from 'lucide-react'
import Link from 'next/link'

import { currentRoomUser, type RoomCategoryTab } from '@/Data/rooms-dummy-data'
import { resolveAvatarUrl } from '@/lib/auth-client'
import { cn } from '@/lib/utils'
import { useDashboardSession } from '../dashboard-session-provider'

const categoryTabs: { id: RoomCategoryTab; label: string; icon: LucideIcon }[] = [
  { id: 'room', label: 'Room', icon: DoorOpen },
  { id: 'live', label: 'Live', icon: Tv },
  { id: 'rank', label: 'Rank', icon: Award },
]

type RoomsHeaderProps = {
  activeTab: RoomCategoryTab
  onTabChange: (tab: RoomCategoryTab) => void
}

export function RoomsHeader({ activeTab, onTabChange }: RoomsHeaderProps) {
  const { user, isGuest } = useDashboardSession()
  const displayId = user ? String(user.numericId) : currentRoomUser.id
  const displayAvatar = isGuest ? currentRoomUser.avatar : resolveAvatarUrl(user?.avatarUrl)
  const displayLabel = user?.name ?? currentRoomUser.label

  return (
    <>
      {/* Top ID card + Create room (+) button */}
      <header className="relative z-10 flex items-center justify-between gap-3 px-4 pt-5">
        <Link
          href="/dashboard/profile"
          aria-label="Go to my profile"
          className="flex items-center gap-3 rounded-2xl border border-white/50 bg-white/45 py-2 pr-5 pl-2.5 shadow-card backdrop-blur-md transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-lavender/30 to-blush/40 ring-2 ring-surface">
            {displayAvatar ? (
              <img src={displayAvatar} alt={displayLabel} className="h-full w-full object-cover" />
            ) : (
              <User className="size-5 text-plum-text/80" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-ink">id: {displayId}</p>
            <p className="max-w-[140px] truncate text-xs text-ink/75">{displayLabel}</p>
          </div>
        </Link>

        <button
          type="button"
          aria-label="Create a new room"
          className="grid size-12 shrink-0 place-items-center rounded-full bg-ink text-surface shadow-card transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Plus className="size-6 stroke-[2.5]" aria-hidden="true" />
        </button>
      </header>

      {/* Category tabs: Room, Live, Rank */}
      <nav aria-label="Room categories" className="relative z-10 mt-4 flex items-center gap-5 px-5">
        {categoryTabs.map((tab) => {
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              aria-pressed={isActive}
              className={cn(
                'flex flex-col items-center gap-1 pb-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                isActive
                  ? 'border-b-2 border-ink text-ink'
                  : 'border-b-2 border-transparent text-ink/70 hover:text-ink',
              )}
            >
              <Icon className="size-5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </nav>
    </>
  )
}
