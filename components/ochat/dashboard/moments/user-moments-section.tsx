'use client'

import { ImageIcon, Loader2, Plus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { fetchUserMoments, prewarmMomentMediaTokens } from '@/lib/moments-client'
import { MomentCard } from './moment-card'
import { mapApiMomentToPost, type MomentPost, useMoments } from './moments-provider'

export function UserMomentsSection({
  userId,
  isOwnProfile,
  ownerName,
  reloadKey,
}: {
  userId: string
  isOwnProfile: boolean
  ownerName?: string
  reloadKey?: string | boolean | number
}) {
  const { visibleMoments, profileRefreshVersion, openCreateComposer } = useMoments()
  const [posts, setPosts] = useState<MomentPost[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)

  const loadInitial = useCallback(
    async (signal?: AbortSignal) => {
      if (!userId || userId === 'guest-user') {
        setPosts([])
        setNextCursor(null)
        setLoading(false)
        return
      }
      setLoading(true)
      setErrorText(null)
      try {
        const res = await fetchUserMoments(userId, { limit: 10, signal })
        const mapped = res.moments.map(mapApiMomentToPost)
        setPosts(mapped)
        setNextCursor(res.nextCursor)
        const ids = mapped.flatMap((m) => m.media.map((x) => x.mediaId).filter((id): id is string => Boolean(id)))
        void prewarmMomentMediaTokens(ids)
      } catch (err) {
        if (signal?.aborted) return
        setErrorText(err instanceof Error ? err.message : 'Could not load Moments.')
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [userId],
  )

  useEffect(() => {
    const controller = new AbortController()
    void loadInitial(controller.signal)
    return () => controller.abort()
  }, [loadInitial, profileRefreshVersion, reloadKey])

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return
    setLoadingMore(true)
    try {
      const res = await fetchUserMoments(userId, { cursor: nextCursor, limit: 10 })
      const mapped = res.moments.map(mapApiMomentToPost)
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id))
        return [...prev, ...mapped.filter((p) => !seen.has(p.id))]
      })
      setNextCursor(res.nextCursor)
    } finally {
      setLoadingMore(false)
    }
  }

  // Merge live counter/edit updates from global MomentsProvider state
  const liveById = useMemo(
    () => new Map(visibleMoments.map((m) => [m.id, m])),
    [visibleMoments],
  )
  const displayPosts = useMemo(
    () => posts.map((p) => liveById.get(p.id) ?? p),
    [posts, liveById],
  )

  return (
    <section
      aria-labelledby={
        isOwnProfile ? 'my-published-moments-heading' : 'public-published-moments-heading'
      }
      className="mx-3.5 mt-4 pb-4"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2
            id={isOwnProfile ? 'my-published-moments-heading' : 'public-published-moments-heading'}
            className="text-base font-extrabold tracking-tight text-ink"
          >
            {isOwnProfile ? 'My Posts' : 'Posts'}
          </h2>
          <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] font-bold text-ink-soft shadow-xs">
            {displayPosts.length} {displayPosts.length === 1 ? 'post' : 'posts'}
          </span>
        </div>

        {isOwnProfile && (
          <button
            type="button"
            onClick={openCreateComposer}
            className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-lavender to-plum-text px-3 py-1.5 text-xs font-extrabold text-white shadow-xs transition active:scale-95"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            New
          </button>
        )}
      </div>

      {loading && displayPosts.length === 0 ? (
        <div className="flex justify-center rounded-[22px] border border-line bg-surface p-8 shadow-card">
          <Loader2 className="size-5 animate-spin text-lavender" aria-hidden="true" />
        </div>
      ) : errorText && displayPosts.length === 0 ? (
        <div className="rounded-[22px] border border-line bg-surface p-6 text-center shadow-card">
          <p className="text-xs font-bold text-ink">{errorText}</p>
          <button
            type="button"
            onClick={() => void loadInitial()}
            className="mt-2 rounded-full bg-lavender px-3.5 py-1.5 text-xs font-bold text-white"
          >
            Retry
          </button>
        </div>
      ) : displayPosts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[22px] border border-line bg-surface px-6 py-8 text-center shadow-card">
          <div className="grid size-11 place-items-center rounded-full bg-lavender-light/25 text-plum-text">
            <ImageIcon className="size-5" aria-hidden="true" />
          </div>
          <p className="mt-2.5 text-sm font-extrabold text-ink">0 posts</p>
          {isOwnProfile ? (
            <>
              <p className="mt-1 text-xs text-ink-soft">
                Share a photo or video with the community.
              </p>
              <button
                type="button"
                onClick={openCreateComposer}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-lavender to-plum-text px-4 py-2 text-xs font-extrabold text-white shadow-xs transition active:scale-95"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Create Post
              </button>
            </>
          ) : (
            <p className="mt-1 text-xs text-ink-soft">
              {ownerName ? `${ownerName} hasn't posted yet.` : 'No posts yet.'}
            </p>
          )}
        </div>
      ) : (
        <>
          <ul className="flex flex-col gap-3.5">
            {displayPosts.map((moment) => (
              <li key={moment.id}>
                <MomentCard moment={moment} />
              </li>
            ))}
          </ul>

          {nextCursor && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadMore()}
                className="rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-bold text-plum-text shadow-xs"
              >
                {loadingMore ? 'Loading...' : 'Load more'}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
