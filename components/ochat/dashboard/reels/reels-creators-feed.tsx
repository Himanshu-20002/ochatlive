'use client'

import { Award, ChevronLeft, Store, ThumbsUp, Trophy } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'

import { creatorLiveCards, type CreatorFeedTab } from '@/Data/reels-dummy-data'
import { cn } from '@/lib/utils'

const feedTabs: { id: CreatorFeedTab; label: string }[] = [
  { id: 'events', label: 'Events' },
  { id: 'missions', label: 'Missions' },
  { id: 'featured', label: 'Featured' },
  { id: 'following', label: 'Following' },
]

type ReelsCreatorsFeedProps = {
  onBackToReels: () => void
}

export function ReelsCreatorsFeed({ onBackToReels }: ReelsCreatorsFeedProps) {
  const [activeTab, setActiveTab] = useState<CreatorFeedTab>('featured')

  const featuredPair = creatorLiveCards.filter((c) => c.section === 'featured')
  const newCards = creatorLiveCards.filter((c) => c.section === 'new')
  const trendingCards = creatorLiveCards.filter((c) => c.section === 'trending')

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-surface text-ink [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {/* Top bar: Back to Reels + Brand icon + Shop/Leaderboard */}
      <div className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur-md">
        <div className="flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-2">
          <button
            type="button"
            onClick={onBackToReels}
            className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1.5 text-xs font-bold text-ink transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            Reels
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Gift store"
              className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-canvas hover:text-ink"
            >
              <Store className="size-4.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Creator leaderboard"
              className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-canvas hover:text-ink"
            >
              <Trophy className="size-4.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Category tabs: Events, Missions, Featured, Following */}
        <nav aria-label="Creator feed tabs" className="grid grid-cols-4 px-2">
          {feedTabs.map((tab) => {
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'relative py-2.5 text-xs font-bold transition-colors',
                  isActive ? 'text-plum-text' : 'text-ink-soft hover:text-ink',
                )}
              >
                {tab.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-plum-text"
                  />
                )}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Edge-to-edge Featured 2-Creator Split Hero */}
      <div className="grid grid-cols-2 gap-[2px] bg-line">
        {featuredPair.map((creator) => (
          <Link
            key={creator.id}
            href="/dashboard/rooms"
            className="group relative aspect-[4/4.6] overflow-hidden bg-night-room"
          >
            <Image
              src={creator.thumbnail}
              alt={creator.creatorName}
              fill
              sizes="50vw"
              className="object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-linear-to-t from-night-deep/80 via-transparent to-night-deep/20"
            />
            <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-night-deep/65 px-2 py-0.5 text-[10px] font-bold text-surface backdrop-blur-sm">
              <ThumbsUp className="size-2.5 fill-surface" aria-hidden="true" />
              {creator.viewers}
            </span>
            <p className="absolute right-2.5 bottom-2 left-2.5 truncate text-xs font-bold text-surface drop-shadow-xs">
              {creator.handle}
            </p>
          </Link>
        ))}
      </div>

      {/* New to OchatLive 2-column grid */}
      <section aria-labelledby="new-creators-heading" className="px-3.5 pt-4">
        <h2 id="new-creators-heading" className="text-sm font-extrabold tracking-tight text-ink">
          New to OchatLive
        </h2>

        <ul className="mt-2.5 grid grid-cols-2 gap-3">
          {newCards.map((creator) => (
            <li key={creator.id}>
              <Link href="/dashboard/rooms" className="group flex flex-col gap-1.5">
                <div className="relative aspect-[4/3.4] overflow-hidden rounded-xl bg-night-room shadow-xs">
                  <Image
                    src={creator.thumbnail}
                    alt={creator.title}
                    fill
                    sizes="50vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-linear-to-t from-night-deep/75 via-transparent to-transparent"
                  />
                  <span className="absolute top-2 left-2 rounded-md bg-rose-500 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-surface uppercase">
                    LIVE
                  </span>
                  <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-night-deep/65 px-1.5 py-0.5 text-[9px] font-bold text-surface backdrop-blur-sm">
                    <ThumbsUp className="size-2.5 fill-surface" aria-hidden="true" />
                    {creator.viewers}
                  </span>
                  <p className="absolute right-2 bottom-1.5 left-2 truncate text-xs font-bold text-surface drop-shadow-xs">
                    {creator.title}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 px-0.5">
                  <span className="relative size-6 shrink-0 overflow-hidden rounded-full ring-1 ring-line">
                    <Image src={creator.avatar} alt="" fill sizes="24px" className="object-cover" />
                  </span>
                  <Award className="size-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                  <span className="truncate text-[11px] font-semibold text-ink">{creator.handle}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Trending Now 2-column grid */}
      <section aria-labelledby="trending-creators-heading" className="px-3.5 pt-5 pb-6">
        <h2 id="trending-creators-heading" className="text-sm font-extrabold tracking-tight text-ink">
          Trending Now
        </h2>

        <ul className="mt-2.5 grid grid-cols-2 gap-3">
          {trendingCards.map((creator) => (
            <li key={creator.id}>
              <Link href="/dashboard/rooms" className="group flex flex-col gap-1.5">
                <div className="relative aspect-[4/3.4] overflow-hidden rounded-xl bg-night-room shadow-xs">
                  <Image
                    src={creator.thumbnail}
                    alt={creator.title}
                    fill
                    sizes="50vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-linear-to-t from-night-deep/75 via-transparent to-transparent"
                  />
                  <span className="absolute top-2 left-2 rounded-md bg-rose-500 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-surface uppercase">
                    LIVE
                  </span>
                  <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-night-deep/65 px-1.5 py-0.5 text-[9px] font-bold text-surface backdrop-blur-sm">
                    <ThumbsUp className="size-2.5 fill-surface" aria-hidden="true" />
                    {creator.viewers}
                  </span>
                  <p className="absolute right-2 bottom-1.5 left-2 truncate text-xs font-bold text-surface drop-shadow-xs">
                    {creator.title}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 px-0.5">
                  <span className="relative size-6 shrink-0 overflow-hidden rounded-full ring-1 ring-line">
                    <Image src={creator.avatar} alt="" fill sizes="24px" className="object-cover" />
                  </span>
                  <Award className="size-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                  <span className="truncate text-[11px] font-semibold text-ink">{creator.handle}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
