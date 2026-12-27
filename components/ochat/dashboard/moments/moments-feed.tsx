'use client'

import { Loader2, RefreshCw, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { cn } from '@/lib/utils'
import { MomentCard } from './moment-card'
import { useMoments } from './moments-provider'
import { RoomEventFeedCard } from './room-event-feed-card'

type MomentsFeedProps = {
  searchQuery?: string
}

export function MomentsFeed({ searchQuery = '' }: MomentsFeedProps) {
  const {
    visibleMoments,
    roomEvents,
    toggleFeedEventAttendance,
    feedTab,
    setFeedTab,
    feedLoading,
    feedLoadingMore,
    feedError,
    feedHasMore,
    refreshFeed,
    loadMoreFeed,
  } = useMoments()

  const [localSearchOpen, setLocalSearchOpen] = useState(false)
  const [localQuery, setLocalQuery] = useState('')
  const [debouncedLocalQuery, setDebouncedLocalQuery] = useState('')
  const sentinelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const trimmed = localQuery.trim()
    if (!trimmed) {
      setDebouncedLocalQuery('')
      return
    }
    const timer = window.setTimeout(() => setDebouncedLocalQuery(trimmed), 120)
    return () => window.clearTimeout(timer)
  }, [localQuery])

  const combinedQuery = (debouncedLocalQuery || searchQuery).trim().toLowerCase()

  const filteredMoments = useMemo(() => {
    if (!combinedQuery) return visibleMoments
    return visibleMoments.filter(
      (m) =>
        m.authorName.toLowerCase().includes(combinedQuery) ||
        (m.authorUsername?.toLowerCase().includes(combinedQuery) ?? false) ||
        m.caption.toLowerCase().includes(combinedQuery) ||
        m.hashtags.some((h) => h.toLowerCase().includes(combinedQuery)) ||
        (m.location?.toLowerCase().includes(combinedQuery) ?? false),
    )
  }, [visibleMoments, combinedQuery])

  const filteredEvents = useMemo(() => {
    if (!combinedQuery) return roomEvents
    return roomEvents.filter(
      (e) =>
        e.title.toLowerCase().includes(combinedQuery) ||
        e.subtitle.toLowerCase().includes(combinedQuery) ||
        e.roomTitle.toLowerCase().includes(combinedQuery) ||
        e.tag.toLowerCase().includes(combinedQuery),
    )
  }, [roomEvents, combinedQuery])

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || !feedHasMore || feedLoading || feedLoadingMore || combinedQuery) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || feedLoadingMore || feedLoading) return
        void loadMoreFeed()
      },
      { rootMargin: '200px' },
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [feedHasMore, feedLoading, feedLoadingMore, loadMoreFeed, combinedQuery])

  return (
    <section aria-labelledby="home-feed-heading" className="px-4 pt-6 pb-4">
      {/* Feed Header — Title, Refresh, Filter */}
      <div className="flex items-center justify-between gap-2">
        <h2 id="home-feed-heading" className="text-xl font-bold tracking-tight text-ink">
          Feed
        </h2>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void refreshFeed()}
            disabled={feedLoading}
            aria-label="Refresh feed"
            className="grid size-8.5 place-items-center rounded-full border border-line bg-surface text-ink-soft shadow-xs transition hover:text-ink disabled:opacity-50"
          >
            <RefreshCw className={`size-4 ${feedLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setLocalSearchOpen((prev) => !prev)}
            aria-label="Filter loaded posts"
            aria-expanded={localSearchOpen}
            className="grid size-8.5 place-items-center rounded-full border border-line bg-surface text-ink-soft shadow-xs transition hover:text-ink"
          >
            <Search className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* For You / Following Tabs */}
      <div
        role="tablist"
        aria-label="Feed filter"
        className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface p-1 shadow-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={feedTab === 'for_you'}
          onClick={() => setFeedTab('for_you')}
          className={cn(
            'rounded-full px-4 py-1.5 text-xs font-extrabold transition',
            feedTab === 'for_you'
              ? 'bg-gradient-to-r from-lavender to-plum-text text-white shadow-xs'
              : 'text-ink-soft hover:text-ink',
          )}
        >
          For You
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={feedTab === 'following'}
          onClick={() => setFeedTab('following')}
          className={cn(
            'rounded-full px-4 py-1.5 text-xs font-extrabold transition',
            feedTab === 'following'
              ? 'bg-gradient-to-r from-lavender to-plum-text text-white shadow-xs'
              : 'text-ink-soft hover:text-ink',
          )}
        >
          Following
        </button>
      </div>

      {/* Inline Filter UI (explicitly scoped to loaded feed items) */}
      {localSearchOpen && (
        <div className="mt-3 flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-2 shadow-card">
          <Search className="size-3.5 shrink-0 text-ink-soft" aria-hidden="true" />
          <input
            type="text"
            value={localQuery}
            onChange={(e) => setLocalQuery(e.target.value)}
            placeholder="Filter loaded Posts by caption, #tag, author..."
            className="min-w-0 flex-1 bg-transparent text-xs text-ink outline-none placeholder:text-ink-soft"
          />
          {localQuery && (
            <button
              type="button"
              onClick={() => setLocalQuery('')}
              aria-label="Clear filter"
              className="text-ink-soft hover:text-ink"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Initial Loading Skeleton */}
      {feedLoading && visibleMoments.length === 0 && filteredEvents.length === 0 ? (
        <div className="mt-4 flex flex-col gap-4" aria-label="Loading Feed">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="animate-pulse rounded-3xl border border-line bg-surface p-4 shadow-card"
            >
              <div className="flex items-center gap-2.5">
                <div className="size-10 rounded-full bg-lavender-light/30" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-32 rounded-full bg-lavender-light/30" />
                  <div className="h-2.5 w-20 rounded-full bg-lavender-light/20" />
                </div>
              </div>
              <div className="mt-3 aspect-[4/5] max-h-[300px] w-full rounded-2xl bg-lavender-light/20" />
            </div>
          ))}
        </div>
      ) : feedError && visibleMoments.length === 0 && filteredEvents.length === 0 ? (
        <div className="mt-4 rounded-3xl border border-line bg-surface p-6 text-center shadow-card">
          <p className="text-sm font-bold text-ink">Could not load Feed</p>
          <p className="mt-1 text-xs text-ink-soft">{feedError}</p>
          <button
            type="button"
            onClick={() => void refreshFeed()}
            className="mt-4 rounded-full bg-lavender px-4 py-2 text-xs font-extrabold text-white shadow-xs"
          >
            Try again
          </button>
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-4">
          {filteredEvents.map((evt) => (
            <li key={`evt-${evt.id}`}>
              <RoomEventFeedCard
                event={evt}
                onToggleAttend={(roomCode, eventId) =>
                  void toggleFeedEventAttendance(roomCode, eventId)
                }
              />
            </li>
          ))}

          {filteredMoments.length === 0 && filteredEvents.length === 0 ? (
            <li className="rounded-3xl border border-line bg-surface p-6 text-center shadow-card">
              <p className="text-sm font-bold text-ink">
                {feedTab === 'following' && !combinedQuery
                  ? 'No Posts from people you follow yet'
                  : 'No Posts found'}
              </p>
              <p className="mt-1 text-xs text-ink-soft">
                {combinedQuery
                  ? `No loaded posts match "${localQuery || searchQuery}".`
                  : feedTab === 'following'
                    ? 'Follow people in For You or Rooms to see their Posts here.'
                    : 'Be the first to share a Post with the community!'}
              </p>
            </li>
          ) : (
            filteredMoments.map((moment) => (
              <li key={moment.id}>
                <MomentCard moment={moment} />
              </li>
            ))
          )}
        </ul>
      )}

      {/* Infinite Scroll Sentinel / Loading / End-of-Feed */}
      {filteredMoments.length > 0 && !combinedQuery && (
        <div ref={sentinelRef} className="mt-5 flex justify-center py-2">
          {feedLoadingMore ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink-soft shadow-xs">
              <Loader2 className="size-3.5 animate-spin text-lavender" aria-hidden="true" />
              Loading more Posts...
            </span>
          ) : feedHasMore ? (
            <button
              type="button"
              onClick={() => void loadMoreFeed()}
              className="rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-bold text-plum-text shadow-xs transition hover:bg-lavender-light/20"
            >
              Load more
            </button>
          ) : (
            <p className="text-[11px] font-semibold text-ink-soft">
              You&apos;re all caught up · {filteredMoments.length}{' '}
              {filteredMoments.length === 1 ? 'Post' : 'Posts'}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
