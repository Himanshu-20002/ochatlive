'use client'

import { useState } from 'react'

import { cn } from '@/lib/utils'
import { HomeFeed } from './home/home-feed'
import { HomeHotGames } from './home/home-hot-games'
import { HomeLiveStage } from './home/home-live-stage'
import { HomeSearchBar } from './home/home-search-bar'
import { HomeStories } from './home/home-stories'

export function DashboardHome() {
  const [searchQuery, setSearchQuery] = useState('')
  const [heartCombo, setHeartCombo] = useState(0)

  return (
    <div className="relative flex flex-1 flex-col bg-canvas">
      {/* Full-screen reactive heart-combo background aura (zero section cutoff) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10 overflow-hidden md:mx-auto md:max-w-md"
      >
        <div
          className={cn(
            'bg-stage-aura-warm absolute inset-0 transition-opacity ease-out',
            heartCombo === 0 ? 'duration-[2200ms]' : 'duration-300',
            heartCombo >= 4 ? 'opacity-80' : heartCombo >= 1 ? 'opacity-40' : 'opacity-0',
          )}
        />
        <div
          className={cn(
            'bg-stage-aura-fever absolute inset-0 transition-opacity ease-out',
            heartCombo === 0 ? 'duration-[2200ms]' : 'duration-300',
            heartCombo >= 15
              ? 'animate-stage-fever opacity-85'
              : heartCombo >= 9
                ? 'opacity-55'
                : 'opacity-0',
          )}
        />
      </div>

      <HomeLiveStage />
      <HomeSearchBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onHeartComboChange={setHeartCombo}
      />
      <div className="relative z-10 flex flex-col">
        <HomeHotGames />
        <HomeStories />
        <HomeFeed searchQuery={searchQuery} />
      </div>
    </div>
  )
}
