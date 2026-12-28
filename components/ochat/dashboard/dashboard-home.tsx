'use client'

import { Plus } from 'lucide-react'
import { useState } from 'react'

import { cn } from '@/lib/utils'
import { HomeFooter } from './home/home-footer'
import { HomeHotGames } from './home/home-hot-games'
import { HomeLiveStage } from './home/home-live-stage'
import { HomeSearchBar } from './home/home-search-bar'
import { MomentsFeed } from './moments/moments-feed'
import { useMomentActions } from './moments/moments-provider'

export function DashboardHome() {
  const [searchQuery, setSearchQuery] = useState('')
  const [heartCombo, setHeartCombo] = useState(0)
  const { openCreateComposer } = useMomentActions()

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
        <MomentsFeed searchQuery={searchQuery} />
        <HomeFooter />
      </div>

      {/* Persistent Home-only Floating Create Post (+) Button */}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-30 mx-auto flex max-w-md justify-end pr-2 pl-4">
        <button
          type="button"
          onClick={openCreateComposer}
          aria-label="Create Post"
          className="group pointer-events-auto grid size-13 place-items-center rounded-full bg-[#c93054] text-white shadow-lavender transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Plus
            className="size-6 stroke-[2.5] transition-transform duration-200 group-hover:rotate-90"
            aria-hidden="true"
          />
        </button>
      </div>
    </div>
  )
}
