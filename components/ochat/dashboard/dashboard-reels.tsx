'use client'

import { VerifiedTick } from '@/components/ochat/verified-tick'
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Gift,
  Heart,
  MapPin,
  MessageCircle,
  Music2,
  Play,
  Share2,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useRef, useState, type TouchEvent } from 'react'

import { reelsData, type ReelItem } from '@/Data/reels-dummy-data'
import { cn } from '@/lib/utils'
import { ReelsCreatorsFeed } from './reels/reels-creators-feed'

type ReelFilter = 'all' | 'live-clips' | 'nearby'

const filterTabs: { id: ReelFilter; label: string }[] = [
  { id: 'all', label: 'For You' },
  { id: 'live-clips', label: 'Live Clips' },
  { id: 'nearby', label: 'Nearby' },
]

function formatCount(count: number) {
  if (count >= 1000) return `${(count / 1000).toFixed(1)}K`
  return String(count)
}

export function DashboardReels() {
  const [filter, setFilter] = useState<ReelFilter>('all')
  const [showCreatorsFeed, setShowCreatorsFeed] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [pausedIds, setPausedIds] = useState<string[]>([])
  const [likedIds, setLikedIds] = useState<string[]>([])
  const [followedHandles, setFollowedHandles] = useState<string[]>([])
  const [giftCounts, setGiftCounts] = useState<Record<string, number>>({})
  const [giftToast, setGiftToast] = useState<string | null>(null)
  const [burstReelId, setBurstReelId] = useState<string | null>(null)

  const lastTapRef = useRef<number>(0)
  const toastTimerRef = useRef<number | null>(null)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)

  const visibleReels: ReelItem[] =
    filter === 'all' ? reelsData : reelsData.filter((item) => item.category === filter)

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0]
    if (!touch) return
    touchStartRef.current = { x: touch.clientX, y: touch.clientY }
  }

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current
    const touch = event.changedTouches[0]
    touchStartRef.current = null
    if (!start || !touch) return

    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y

    // Horizontal swipe dominates vertical scroll
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      if (dx < 0 && !showCreatorsFeed) {
        setShowCreatorsFeed(true)
      } else if (dx > 0 && showCreatorsFeed) {
        setShowCreatorsFeed(false)
      }
    }
  }

  const toggleLike = (id: string) => {
    setLikedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  const toggleFollow = (handle: string) => {
    setFollowedHandles((prev) => (prev.includes(handle) ? prev.filter((item) => item !== handle) : [...prev, handle]))
  }

  const handleStageTap = (reel: ReelItem) => {
    const now = Date.now()
    if (now - lastTapRef.current < 280) {
      if (!likedIds.includes(reel.id)) {
        setLikedIds((prev) => [...prev, reel.id])
      }
      setBurstReelId(reel.id)
      window.setTimeout(() => setBurstReelId(null), 650)
    } else {
      setPausedIds((prev) => (prev.includes(reel.id) ? prev.filter((item) => item !== reel.id) : [...prev, reel.id]))
    }
    lastTapRef.current = now
  }

  const handleSendGift = (reel: ReelItem) => {
    setGiftCounts((prev) => ({ ...prev, [reel.id]: (prev[reel.id] ?? 0) + 1 }))
    setGiftToast(`🌹 Sent a Royal Rose to ${reel.creatorName}`)
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setGiftToast(null), 2200)
  }

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="fixed inset-x-0 top-0 bottom-[66px] z-30 flex flex-col overflow-hidden bg-night-deep text-surface md:mx-auto md:max-w-md"
    >
      {/* Top floating OchatLive Reels header */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 bg-linear-to-b from-night-deep/80 via-night-deep/35 to-transparent px-4 pt-[max(env(safe-area-inset-top),0.9rem)] pb-6">
        <div
          role="tablist"
          aria-label="Reels feed filter"
          className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-white/20 bg-night-deep/45 p-1 backdrop-blur-md"
        >
          {filterTabs.map((tab) => {
            const isActive = filter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setFilter(tab.id)}
                className={cn(
                  'rounded-full px-2.5 py-1 text-[11px] font-bold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface',
                  isActive ? 'bg-surface text-ink shadow-xs' : 'text-surface/80 hover:text-surface',
                )}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowCreatorsFeed(true)}
            aria-label="Swipe left for creators live feed"
            className="inline-flex items-center gap-0.5 rounded-full border border-white/20 bg-night-deep/45 px-2.5 py-1.5 text-[11px] font-bold text-surface backdrop-blur-md transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface"
          >
            Creators
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setIsMuted((prev) => !prev)}
            aria-label={isMuted ? 'Unmute reels' : 'Mute reels'}
            className="grid size-8 place-items-center rounded-full border border-white/20 bg-night-deep/45 text-surface backdrop-blur-md transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface"
          >
            {isMuted ? <VolumeX className="size-4" aria-hidden="true" /> : <Volume2 className="size-4" aria-hidden="true" />}
          </button>
        </div>
      </header>

      {/* Floating gift toast */}
      {giftToast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-combo-pop pointer-events-none absolute top-18 left-1/2 z-40 -translate-x-1/2 rounded-full border border-amber-200/60 bg-linear-to-r from-amber-500/90 via-rose-500/90 to-fuchsia-600/90 px-4 py-1.5 text-xs font-extrabold whitespace-nowrap text-surface shadow-card backdrop-blur-md"
        >
          {giftToast}
        </div>
      )}

      {/* Vertical full-screen snap-scrolling reels */}
      <div className="h-full w-full snap-y snap-mandatory overflow-y-scroll [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {visibleReels.map((reel, idx) => {
          const isPaused = pausedIds.includes(reel.id)
          const isLiked = likedIds.includes(reel.id)
          const isFollowed = followedHandles.includes(reel.handle)
          const likeTotal = reel.likes + (isLiked ? 1 : 0)
          const giftTotal = reel.gifts + (giftCounts[reel.id] ?? 0)

          return (
            <article
              key={reel.id}
              className="relative h-full w-full shrink-0 snap-start overflow-hidden bg-night-room"
            >
              {/* Full-bleed motion background (tap to pause/play, double-tap to like) */}
              <div
                onClick={() => handleStageTap(reel)}
                className="relative size-full cursor-pointer select-none"
              >
                <Image
                  src={reel.mediaImage}
                  alt={reel.caption}
                  fill
                  priority={idx === 0}
                  sizes="(max-width: 767px) 100vw, 448px"
                  className={cn(
                    'object-cover object-center transition-transform',
                    !isPaused && 'animate-reel-pan',
                  )}
                />

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-linear-to-t from-night-deep/95 via-night-deep/20 to-night-deep/30"
                />

                {isPaused && (
                  <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center bg-night-deep/25">
                    <span className="grid size-16 place-items-center rounded-full border border-white/30 bg-night-deep/60 text-surface backdrop-blur-md">
                      <Play className="ml-1 size-7 fill-surface" aria-hidden="true" />
                    </span>
                  </div>
                )}

                {burstReelId === reel.id && (
                  <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center">
                    <Heart
                      className="animate-super-chat-pop size-24 fill-rose-500 text-rose-400 drop-shadow-[0_0_24px_rgba(244,63,94,0.9)]"
                      aria-hidden="true"
                    />
                  </div>
                )}
              </div>

              {/* Right-side vertical interaction rail */}
              <div className="absolute right-3 bottom-6 z-20 flex flex-col items-center gap-4">
                {/* Like button */}
                <button
                  type="button"
                  onClick={() => toggleLike(reel.id)}
                  aria-pressed={isLiked}
                  aria-label="Like reel"
                  className="flex flex-col items-center gap-1 transition-transform active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface"
                >
                  <span className="grid size-11 place-items-center rounded-full border border-white/15 bg-night-deep/45 backdrop-blur-md">
                    <Heart
                      className={cn(
                        'size-5.5 transition-colors',
                        isLiked ? 'fill-rose-500 text-rose-500' : 'text-surface',
                      )}
                      aria-hidden="true"
                    />
                  </span>
                  <span className="text-[11px] font-bold drop-shadow-xs">{formatCount(likeTotal)}</span>
                </button>

                {/* Comment button */}
                <Link
                  href="/dashboard/chat"
                  aria-label="Comments"
                  className="flex flex-col items-center gap-1 transition-transform active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface"
                >
                  <span className="grid size-11 place-items-center rounded-full border border-white/15 bg-night-deep/45 backdrop-blur-md">
                    <MessageCircle className="size-5.5 text-surface" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-bold drop-shadow-xs">{formatCount(reel.comments)}</span>
                </Link>

                {/* OchatLive-unique Send Gift jewel button */}
                <button
                  type="button"
                  onClick={() => handleSendGift(reel)}
                  aria-label={`Send a gift to ${reel.creatorName}`}
                  className="flex flex-col items-center gap-1 transition-transform active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface"
                >
                  <span className="btn-gem-gift grid size-11 place-items-center rounded-[14px] text-surface">
                    <Gift className="size-5 stroke-[2.3]" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-bold text-amber-200 drop-shadow-xs">{formatCount(giftTotal)}</span>
                </button>

                {/* Share button */}
                <button
                  type="button"
                  aria-label="Share reel"
                  className="flex flex-col items-center gap-1 transition-transform active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface"
                >
                  <span className="grid size-11 place-items-center rounded-full border border-white/15 bg-night-deep/45 backdrop-blur-md">
                    <Share2 className="size-5 text-surface" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-bold drop-shadow-xs">{formatCount(reel.shares)}</span>
                </button>
              </div>

              {/* Bottom-left OchatLive creator info, live room CTA, caption & sound bar */}
              <div className="pointer-events-none absolute right-18 bottom-5 left-4 z-20 flex flex-col gap-2.5">
                <Link
                  href={reel.vibeActionHref}
                  className="pointer-events-auto inline-flex w-fit items-center gap-1.5 rounded-full border border-blush/50 bg-linear-to-r from-plum/80 via-rose-500/75 to-amber-500/75 px-3 py-1 text-[11px] font-extrabold text-surface shadow-card backdrop-blur-md transition-transform active:scale-95"
                >
                  <Sparkles className="size-3 text-amber-200" aria-hidden="true" />
                  <span>{reel.vibeActionLabel}</span>
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>

                <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                  <span className="relative block size-9 shrink-0 overflow-hidden rounded-full ring-2 ring-surface shadow-xs">
                    <Image src={reel.avatar} alt={reel.creatorName} fill sizes="36px" className="object-cover" />
                  </span>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-1">
                      <span className="text-sm font-extrabold tracking-tight text-surface drop-shadow-xs">
                        {reel.handle}
                      </span>
                      {reel.verified && <VerifiedTick className="size-4 drop-shadow-xs" />}
                    </div>
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-surface/80">
                      <MapPin className="size-2.5" aria-hidden="true" />
                      {reel.location}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFollow(reel.handle)}
                    aria-pressed={isFollowed}
                    className={cn(
                      'ml-0.5 inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-bold backdrop-blur-md transition-all active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface',
                      isFollowed
                        ? 'border-emerald-300/60 bg-emerald-500/25 text-emerald-100'
                        : 'border-white/70 bg-white/15 text-surface hover:bg-white/25',
                    )}
                  >
                    {isFollowed && <Check className="size-3 stroke-[3]" aria-hidden="true" />}
                    {isFollowed ? 'Following' : 'Follow'}
                  </button>
                </div>

                <p className="text-xs leading-relaxed text-surface/95 drop-shadow-xs">
                  {reel.caption}{' '}
                  <span className="font-semibold text-blush">{reel.hashtags.join(' ')}</span>
                </p>

                <div className="inline-flex w-fit max-w-full items-center gap-2 rounded-full border border-white/15 bg-night-deep/45 px-2.5 py-1 text-[11px] font-medium text-surface/90 backdrop-blur-md">
                  <Music2 className="size-3 shrink-0 animate-spin text-blush [animation-duration:6s]" aria-hidden="true" />
                  <span className="truncate">{reel.soundTitle}</span>
                </div>
              </div>
            </article>
          )
        })}
      </div>

      {/* Swipe-left multi-creator live feed drawer */}
      <div
        aria-hidden={!showCreatorsFeed}
        className={cn(
          'absolute inset-0 z-40 transition-transform duration-300 ease-out',
          showCreatorsFeed ? 'translate-x-0' : 'pointer-events-none translate-x-full',
        )}
      >
        <ReelsCreatorsFeed onBackToReels={() => setShowCreatorsFeed(false)} />
      </div>
    </div>
  )
}
