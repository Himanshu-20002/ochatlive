'use client'

import { Loader2, Search, Sparkles, UserCheck, UserPlus, Users, X } from 'lucide-react'
import { memo, useCallback, useEffect, useRef, useState } from 'react'

import { OfficialAvatarFrame } from '@/components/ochat/official-avatar-frame'
import { OfficialTag } from '@/components/ochat/official-tag'
import { VerifiedTick } from '@/components/ochat/verified-tick'
import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { resolveAvatarUrl } from '@/lib/auth-client'
import {
  fetchDiscoverUsers,
  fetchMyVisitors,
  fetchUserFollowers,
  fetchUserFollowing,
  followUser,
  unfollowUser,
  type SocialUserItem,
} from '@/lib/users-client'
import { cn } from '@/lib/utils'
import { useDashboardSession } from './dashboard-session-provider'
import { useUserProfileSheet } from './user-profile-sheet'

export type SocialConnectionsTab = 'following' | 'followers' | 'visitors' | 'discover'

type SocialConnectionsSheetProps = {
  open: boolean
  initialTab: SocialConnectionsTab
  userId: string
  onClose: () => void
  onVisitorsOpened?: () => void
}

type TabState = {
  items: SocialUserItem[]
  nextCursor: string | null
  loaded: boolean
  loading: boolean
  loadingMore: boolean
  error: string | null
}

const EMPTY_TAB: TabState = {
  items: [],
  nextCursor: null,
  loaded: false,
  loading: false,
  loadingMore: false,
  error: null,
}

const TABS: { id: SocialConnectionsTab; label: string }[] = [
  { id: 'following', label: 'Following' },
  { id: 'followers', label: 'Followers' },
  { id: 'visitors', label: 'Visitors' },
  { id: 'discover', label: 'Discover' },
]

function formatRelativeVisit(iso?: string): string {
  if (!iso) return ''
  const ms = Date.now() - Date.parse(iso)
  if (!Number.isFinite(ms) || ms < 60_000) return 'Just now'
  const mins = Math.floor(ms / 60_000)
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  return `${days}d ago`
}

export function SocialConnectionsSheet({
  open,
  initialTab,
  userId,
  onClose,
  onVisitorsOpened,
}: SocialConnectionsSheetProps) {
  const { updateFollowingCount } = useDashboardSession()
  const { openUserProfile } = useUserProfileSheet()

  const [activeTab, setActiveTab] = useState<SocialConnectionsTab>(initialTab)
  const [searchInput, setSearchInput] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [pendingFollowIds, setPendingFollowIds] = useState<Set<string>>(() => new Set())
  const [actionError, setActionError] = useState<string | null>(null)
  const [tabsState, setTabsState] = useState<Record<SocialConnectionsTab, TabState>>({
    following: { ...EMPTY_TAB },
    followers: { ...EMPTY_TAB },
    visitors: { ...EMPTY_TAB },
    discover: { ...EMPTY_TAB },
  })

  const abortRef = useRef<AbortController | null>(null)
  const loadedTabsRef = useRef<Set<SocialConnectionsTab>>(new Set())
  const onVisitorsOpenedRef = useRef(onVisitorsOpened)
  onVisitorsOpenedRef.current = onVisitorsOpened

  useEffect(() => {
    if (!open) return
    setActiveTab(initialTab)
    setActionError(null)
  }, [open, initialTab])

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort()
      loadedTabsRef.current.clear()
      setSearchInput('')
      setDebouncedQuery('')
      setTabsState({
        following: { ...EMPTY_TAB },
        followers: { ...EMPTY_TAB },
        visitors: { ...EMPTY_TAB },
        discover: { ...EMPTY_TAB },
      })
    }
  }, [open])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim())
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const loadTab = useCallback(
    async (tab: SocialConnectionsTab, opts?: { cursor?: string | null; query?: string }) => {
      const cursor = opts?.cursor ?? null
      const query = opts?.query ?? ''
      const isLoadMore = Boolean(cursor)

      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setTabsState((prev) => ({
        ...prev,
        [tab]: {
          ...prev[tab],
          loading: !isLoadMore,
          loadingMore: isLoadMore,
          error: null,
        },
      }))

      try {
        let page
        if (tab === 'following') {
          page = await fetchUserFollowing(userId, { limit: 20, cursor, signal: controller.signal })
        } else if (tab === 'followers') {
          page = await fetchUserFollowers(userId, { limit: 20, cursor, signal: controller.signal })
        } else if (tab === 'visitors') {
          page = await fetchMyVisitors({ limit: 20, cursor, signal: controller.signal })
          if (!cursor) onVisitorsOpenedRef.current?.()
        } else {
          page = await fetchDiscoverUsers({
            limit: 20,
            cursor,
            q: query || undefined,
            signal: controller.signal,
          })
        }

        if (controller.signal.aborted) return

        setTabsState((prev) => ({
          ...prev,
          [tab]: {
            items: isLoadMore ? [...prev[tab].items, ...page.items] : page.items,
            nextCursor: page.nextCursor,
            loaded: true,
            loading: false,
            loadingMore: false,
            error: null,
          },
        }))
      } catch (err) {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return
        }
        loadedTabsRef.current.delete(tab)
        setTabsState((prev) => ({
          ...prev,
          [tab]: {
            ...prev[tab],
            loading: false,
            loadingMore: false,
            error: err instanceof Error ? err.message : 'Failed to load list',
          },
        }))
      }
    },
    [userId],
  )

  useEffect(() => {
    if (!open || activeTab === 'discover') return
    if (loadedTabsRef.current.has(activeTab)) return
    loadedTabsRef.current.add(activeTab)
    void loadTab(activeTab)
  }, [open, activeTab, loadTab])

  useEffect(() => {
    if (!open || activeTab !== 'discover') return
    void loadTab('discover', { query: debouncedQuery })
  }, [open, activeTab, debouncedQuery, loadTab])

  const updateFollowStateAcrossTabs = useCallback((targetId: string, nextFollowing: boolean) => {
    setTabsState((prev) => {
      const patchItems = (items: SocialUserItem[]) =>
        items.map((item) => (item.id === targetId ? { ...item, isFollowing: nextFollowing } : item))

      return {
        following: { ...prev.following, items: patchItems(prev.following.items) },
        followers: { ...prev.followers, items: patchItems(prev.followers.items) },
        visitors: { ...prev.visitors, items: patchItems(prev.visitors.items) },
        discover: { ...prev.discover, items: patchItems(prev.discover.items) },
      }
    })
  }, [])

  const handleToggleFollow = useCallback(
    async (item: SocialUserItem) => {
      if (item.isSelf) return

      const prevFollowing = item.isFollowing
      const nextFollowing = !prevFollowing

      setActionError(null)
      setPendingFollowIds((prev) => {
        if (prev.has(item.id)) return prev
        const next = new Set(prev)
        next.add(item.id)
        return next
      })
      updateFollowStateAcrossTabs(item.id, nextFollowing)

      try {
        const res = nextFollowing ? await followUser(item.id) : await unfollowUser(item.id)
        updateFollowStateAcrossTabs(item.id, res.isFollowing)
        if (activeTab !== 'following') {
          loadedTabsRef.current.delete('following')
        }
        if (typeof res.myFollowingCount === 'number') {
          updateFollowingCount(res.myFollowingCount)
        }
      } catch (err) {
        updateFollowStateAcrossTabs(item.id, prevFollowing)
        setActionError(err instanceof Error ? err.message : 'Could not update follow status')
      } finally {
        setPendingFollowIds((prev) => {
          const next = new Set(prev)
          next.delete(item.id)
          return next
        })
      }
    },
    [activeTab, updateFollowStateAcrossTabs, updateFollowingCount],
  )

  const handleSelectUser = useCallback(
    (item: SocialUserItem, avatar: string) => {
      onClose()
      openUserProfile(item.id, {
        name: item.name,
        avatarUrl: avatar,
      })
    },
    [onClose, openUserProfile],
  )

  if (!open) return null

  const currentTabState = tabsState[activeTab]

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Connections and discovery"
      className="fixed inset-0 z-[75] flex items-end justify-center bg-black/50 backdrop-blur-[2px] md:mx-auto md:max-w-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[84dvh] w-full flex-col rounded-t-[28px] border-t border-line bg-surface shadow-2xl"
      >
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-ink/15" aria-hidden="true" />

        {/* Header */}
        <div className="flex items-center justify-between px-4 pt-3 pb-2">
          <div className="flex items-center gap-2">
            <Users className="size-4.5 text-primary" aria-hidden="true" />
            <h2 className="text-base font-extrabold text-ink">People &amp; Connections</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close connections"
            className="grid size-8 place-items-center rounded-full bg-surface-soft text-ink-soft transition-colors hover:text-ink"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {/* Tabs */}
        <div className="mx-4 grid grid-cols-4 gap-1 rounded-2xl bg-surface-soft p-1">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'rounded-xl py-1.5 text-xs font-bold transition-all',
                  isActive
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-soft hover:text-ink',
                )}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        {/* Search bar on Discover */}
        {activeTab === 'discover' && (
          <div className="px-4 pt-2.5">
            <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface-soft px-3 py-2">
              <Search className="size-4 shrink-0 text-ink-soft" aria-hidden="true" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by name or Ochat ID..."
                className="w-full bg-transparent text-xs font-medium text-ink outline-none placeholder:text-ink-soft/70"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Clear search"
                  className="text-ink-soft hover:text-ink"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}

        {actionError && (
          <p className="mx-4 mt-2 rounded-xl bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-600">
            {actionError}
          </p>
        )}

        {/* List Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 pb-[max(env(safe-area-inset-bottom),1rem)]">
          {currentTabState.loading ? (
            <ul className="space-y-2.5" aria-busy="true" aria-label={`Loading ${activeTab}`}>
              {[0, 1, 2, 3].map((idx) => (
                <li
                  key={idx}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-line/70 bg-surface-soft/50 px-3.5 py-3"
                >
                  <div className="flex flex-1 items-center gap-3">
                    <div className="size-11 shrink-0 animate-pulse rounded-full bg-ink/10" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 w-28 animate-pulse rounded-full bg-ink/10" />
                      <div className="h-2.5 w-40 animate-pulse rounded-full bg-ink/10" />
                    </div>
                  </div>
                  <div className="h-7 w-20 shrink-0 animate-pulse rounded-full bg-ink/10" />
                </li>
              ))}
            </ul>
          ) : currentTabState.error ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-12 text-center">
              <p className="text-xs font-semibold text-rose-600">{currentTabState.error}</p>
              <button
                type="button"
                onClick={() =>
                  void loadTab(activeTab, activeTab === 'discover' ? { query: debouncedQuery } : undefined)
                }
                className="rounded-full bg-primary px-4 py-1.5 text-xs font-bold text-white"
              >
                Retry
              </button>
            </div>
          ) : currentTabState.items.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-12 text-center">
              <Sparkles className="size-7 text-primary/60" aria-hidden="true" />
              <p className="text-sm font-bold text-ink">
                {activeTab === 'following' && 'Not following anyone yet'}
                {activeTab === 'followers' && 'No followers yet'}
                {activeTab === 'visitors' && 'No recent profile visitors'}
                {activeTab === 'discover' &&
                  (debouncedQuery ? 'No matching users found' : 'No new suggestions right now')}
              </p>
              <p className="max-w-[260px] text-xs text-ink-soft">
                {activeTab === 'following' && 'Discover active people on OchatLive and follow them to stay connected.'}
                {activeTab === 'followers' && 'Join rooms and share Moments to grow your followers.'}
                {activeTab === 'visitors' && 'When someone views your profile card, they will appear here.'}
                {activeTab === 'discover' && 'Try searching another name or Ochat ID.'}
              </p>
              {activeTab === 'following' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('discover')}
                  className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-bold text-white shadow-sm transition-transform active:scale-95"
                >
                  <UserPlus className="size-3.5" aria-hidden="true" />
                  Find People to Follow
                </button>
              )}
            </div>
          ) : (
            <ul className="space-y-2 [contain:layout_style]">
              {currentTabState.items.map((item) => (
                <SocialUserRow
                  key={item.id}
                  item={item}
                  activeTab={activeTab}
                  isPending={pendingFollowIds.has(item.id)}
                  onSelect={handleSelectUser}
                  onToggleFollow={handleToggleFollow}
                />
              ))}

              {currentTabState.nextCursor && (
                <li className="pt-2 text-center">
                  <button
                    type="button"
                    disabled={currentTabState.loadingMore}
                    onClick={() =>
                      void loadTab(activeTab, {
                        cursor: currentTabState.nextCursor,
                        query: activeTab === 'discover' ? debouncedQuery : undefined,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-soft px-4 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-surface disabled:opacity-60"
                  >
                    {currentTabState.loadingMore && (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    )}
                    <span>{currentTabState.loadingMore ? 'Loading...' : 'Load more'}</span>
                  </button>
                </li>
              )}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

type SocialUserRowProps = {
  item: SocialUserItem
  activeTab: SocialConnectionsTab
  isPending: boolean
  onSelect: (item: SocialUserItem, avatar: string) => void
  onToggleFollow: (item: SocialUserItem) => void
}

const SocialUserRow = memo(function SocialUserRow({
  item,
  activeTab,
  isPending,
  onSelect,
  onToggleFollow,
}: SocialUserRowProps) {
  const avatar = resolveAvatarUrl(item.avatarUrl) || PRESET_AVATARS[0].src

  return (
    <li className="flex items-center justify-between gap-2.5 rounded-2xl border border-line/80 bg-surface-soft/45 px-3.5 py-3 shadow-xs transition-colors hover:bg-surface-soft/85">
      <button
        type="button"
        onClick={() => onSelect(item, avatar)}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <div className="relative size-11 shrink-0">
          <OfficialAvatarFrame
            tier={item.officialTier}
            className="size-11"
            frameClassName="h-[138%] w-[138%]"
          >
            <img
              src={avatar}
              alt={item.name}
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={(e) => {
                if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                  e.currentTarget.src = PRESET_AVATARS[0].src
                }
              }}
              className="size-11 rounded-full border border-line/60 object-cover"
            />
          </OfficialAvatarFrame>
          {item.online && (
            <span
              aria-label="Online"
              className="absolute right-0 bottom-0 z-20 size-3 rounded-full border-2 border-surface bg-emerald-500 shadow-xs"
            />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="truncate text-sm font-extrabold text-ink">{item.name}</span>
            {item.officialTier !== 'NONE' && (
              <>
                <VerifiedTick className="size-3.5 shrink-0" />
                <OfficialTag tier={item.officialTier} />
              </>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-soft">
            <span className="rounded-md bg-surface px-1.5 py-0.5 text-[10px] font-bold text-ink-soft ring-1 ring-line/70">
              Lv.{item.level}
            </span>
            <span>ID {item.numericId}</span>
            {item.followsYou && activeTab !== 'followers' && (
              <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                {item.isFollowing ? 'Mutual' : 'Follows you'}
              </span>
            )}
            {activeTab === 'visitors' && item.visitedAt && (
              <span className="text-[10px] font-semibold text-ink-soft/80">
                • {formatRelativeVisit(item.visitedAt)}
              </span>
            )}
          </div>
          {item.bio?.trim() && activeTab !== 'visitors' && (
            <p className="mt-0.5 truncate text-[11px] text-ink-soft/80">{item.bio.trim()}</p>
          )}
        </div>
      </button>

      {!item.isSelf && (
        <button
          type="button"
          disabled={isPending}
          onClick={() => void onToggleFollow(item)}
          className={cn(
            'inline-flex shrink-0 items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-all active:scale-95 disabled:opacity-60',
            item.isFollowing
              ? 'border border-line bg-surface text-ink-soft hover:text-ink'
              : 'bg-gradient-to-r from-rose-500 via-fuchsia-500 to-violet-600 text-white shadow-[0_4px_12px_rgba(217,70,239,0.28)] hover:brightness-105',
          )}
        >
          {isPending ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : item.isFollowing ? (
            <>
              <UserCheck className="size-3.5" aria-hidden="true" />
              <span>Following</span>
            </>
          ) : (
            <>
              <UserPlus className="size-3.5" aria-hidden="true" />
              <span>Follow</span>
            </>
          )}
        </button>
      )}
    </li>
  )
})
