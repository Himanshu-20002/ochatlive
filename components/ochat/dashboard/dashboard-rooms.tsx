'use client'

import { useState } from 'react'

import { popularRooms, type RoomCategoryTab } from '@/Data/rooms-dummy-data'
import { RoomsHeader } from './rooms/rooms-header'
import { RoomsPopularList } from './rooms/rooms-popular-list'
import { RoomsSecurityBanner } from './rooms/rooms-security-banner'
import { HotGamesStrip } from './shared/hot-games-strip'
import { SearchPill } from './shared/search-pill'

export function DashboardRooms() {
  const [activeTab, setActiveTab] = useState<RoomCategoryTab>('room')
  const [activeFilter, setActiveFilter] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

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

      <section aria-labelledby="rooms-hot-games" className="relative z-10 pt-5">
        <HotGamesStrip headingId="rooms-hot-games" title="Hot games right now" />
      </section>

      <RoomsSecurityBanner />

      <RoomsPopularList
        rooms={filteredRooms}
        activeFilter={activeFilter}
        onFilterToggle={(filterId) => setActiveFilter((prev) => (prev === filterId ? null : filterId))}
      />
    </div>
  )
}
