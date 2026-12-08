'use client'

import { Gift } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'
import { SearchPill } from '../shared/search-pill'
import { HeartBurstButton } from './heart-burst-button'

type HomeSearchBarProps = {
  searchQuery: string
  onSearchChange: (value: string) => void
  onHeartComboChange?: (combo: number) => void
}

export function HomeSearchBar({ searchQuery, onSearchChange, onHeartComboChange }: HomeSearchBarProps) {
  const sentinelRef = useRef<HTMLDivElement>(null)
  const [isPinned, setIsPinned] = useState(false)

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsPinned(!entry.isIntersecting)
      },
      { threshold: 0 },
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      <div ref={sentinelRef} aria-hidden="true" className="pointer-events-none -mt-[108px] h-px w-full" />
      <div
        className={cn(
          'sticky top-0 z-30 px-4 transition-all duration-300 ease-out',
          isPinned
            ? 'border-b border-line/80 bg-canvas/90 pt-[max(env(safe-area-inset-top),0.625rem)] pb-2.5 shadow-card backdrop-blur-xl'
            : 'bg-transparent pt-1 pb-2.5',
        )}
      >
        <SearchPill
          id="home-search"
          label="Search people, rooms and games"
          placeholder="Search people, rooms & games..."
          value={searchQuery}
          onChange={onSearchChange}
          rightSlot={
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                aria-label="Send a gift"
                className="btn-gem-gift group relative grid size-10 place-items-center overflow-hidden rounded-[14px] text-surface transition-all duration-150 hover:scale-105 hover:-rotate-3 active:translate-y-0.5 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1 left-1.5 h-1.5 w-3 -rotate-12 rounded-full bg-white/55 blur-[0.5px]"
                />
                <Gift className="relative z-10 size-4.5 stroke-[2.4] drop-shadow-xs transition-transform duration-150 group-hover:scale-110" aria-hidden="true" />
              </button>
              <HeartBurstButton onComboChange={onHeartComboChange} />
            </div>
          }
        />
      </div>
    </>
  )
}
