'use client'

import { Clock } from 'lucide-react'
import { useEffect, useState } from 'react'

import { popularRooms, type RoomCategoryTab } from '@/Data/rooms-dummy-data'
import { getActiveRoomKicks } from '@/lib/room-kick-cooldown'
import { RoomsHeader } from './rooms/rooms-header'
import { RoomsPopularList } from './rooms/rooms-popular-list'
import { RoomsSecurityBanner } from './rooms/rooms-security-banner'
import { SearchPill } from './shared/search-pill'

export function DashboardRooms() {
  const [activeTab, setActiveTab] = useState<RoomCategoryTab>('room')
  const [activeFilter, setActiveFilter] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [kickedSecondsByRoom, setKickedSecondsByRoom] = useState<Record<string, number>>({})

  useEffect(() => {
    const syncKicks = () => {
      const active = getActiveRoomKicks()
      const now = Date.now()
      const next: Record<string, number> = {}
      for (const [code, entry] of Object.entries(active)) {
        const sec = Math.max(0, Math.ceil((entry.kickedUntil - now) / 1000))
        if (sec > 0) next[code] = sec
      }
      setKickedSecondsByRoom(next)
      return Object.keys(next).length > 0
    }

    if (!syncKicks()) return
    const timer = window.setInterval(() => {
      if (!syncKicks()) window.clearInterval(timer)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [])

  const activeKickEntries = Object.entries(kickedSecondsByRoom)

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const filteredRooms = popularRooms.filter((room) => {
    const matchesFilter = !activeFilter || room.experienceTag === activeFilter
    const matchesQuery =
      !normalizedQuery ||
      room.roomTitle.toLowerCase().includes(normalizedQuery) ||
      room.roomId.toLowerCase().includes(normalizedQuery) ||
      room.hostName.toLowerCase().includes(normalizedQuery) ||
      room.meta.toLowerCase().includes(normalizedQuery)
    return matchesFilter && matchesQuery
  })

  return (
    <div className="bg-rooms-stage relative flex flex-1 flex-col overflow-hidden pb-6">
      {/* Decorative soft white arc in the top-right corner */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -right-10 size-52 rounded-full bg-surface/90 blur-[1px]"
      />

      <RoomsHeader activeTab={activeTab} onTabChange={setActiveTab} />

      <div className="relative z-10 mt-3 px-4">
        <SearchPill
          id="rooms-search"
          label="Search people, live rooms, games"
          placeholder="Search people, live rooms, games..."
          value={searchQuery}
          onChange={setSearchQuery}
          className="bg-surface/80 backdrop-blur-md"
        />
      </div>

      {activeKickEntries.length > 0 && (
        <div className="relative z-10 mt-3 px-4">
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between gap-2 rounded-2xl border border-rose-300/40 bg-rose-950/80 px-3.5 py-2.5 text-xs text-rose-100 shadow-card"
          >
            <div className="flex min-w-0 items-center gap-2">
              <Clock className="size-4 shrink-0 text-amber-300" aria-hidden="true" />
              <span className="truncate font-bold">
                Removed from{' '}
                {popularRooms.find((r) => r.roomId === activeKickEntries[0][0])?.roomTitle ??
                  `Room ${activeKickEntries[0][0]}`}
              </span>
            </div>
            <span className="shrink-0 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-black text-amber-200 tabular-nums">
              {activeKickEntries[0][1]}s
            </span>
          </div>
        </div>
      )}

      <RoomsSecurityBanner />

      <RoomsPopularList
        rooms={filteredRooms}
        activeFilter={activeFilter}
        kickedSecondsByRoom={kickedSecondsByRoom}
        onFilterToggle={(filterId) => setActiveFilter((prev) => (prev === filterId ? null : filterId))}
      />
    </div>
  )
}
