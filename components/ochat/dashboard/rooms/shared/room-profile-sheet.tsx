'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  Award,
  CalendarClock,
  Camera,
  Check,
  Copy,
  Crown,
  Globe2,
  ImageIcon,
  Languages,
  Loader2,
  Megaphone,
  MoreVertical,
  Pencil,
  Plus,
  Radio,
  Share,
  ShieldCheck,
  Sparkles,
  Upload,
  UserMinus,
  Users,
  X,
} from 'lucide-react'
import { type ChangeEvent, memo, useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { VerifiedTick } from '@/components/ochat/verified-tick'
import {
  assignRoomAdmin,
  deleteRoomEvent,
  fetchRoomFollowers,
  removeRoomAdmin,
  removeRoomFollower,
  type RoomEventSummary,
  type RoomFollowerItem,
  type RoomProfileDetail,
  toggleRoomEventAttendance,
  updateRoomProfile,
  uploadRoomDp,
} from '@/lib/rooms-client'
import { cn } from '@/lib/utils'
import { useUserProfileSheet } from '../../user-profile-sheet'
import { RoomEventCard } from './room-event-card'
import { RoomEventCreateForm } from './room-event-create-form'

type SheetTab = 'overview' | 'followers' | 'events'

type RoomProfileSheetProps = {
  open: boolean
  room: RoomProfileDetail | null
  liveCountFallback: number
  isFollowed: boolean
  isFollowPending?: boolean
  onClose: () => void
  onToggleFollow: () => void
  onShare: () => void
  onRoomUpdated?: (updated: RoomProfileDetail) => void
  onNotify?: (message: string) => void
}

const BADGE_CONFIG: Record<string, { label: string; className: string }> = {
  official: {
    label: 'Official',
    className: 'border-amber-300/40 bg-amber-400/15 text-amber-200',
  },
  verified: {
    label: 'Verified',
    className: 'border-sky-300/40 bg-sky-400/15 text-sky-200',
  },
  'top-lounge': {
    label: 'Top Lounge',
    className: 'border-fuchsia-300/40 bg-fuchsia-400/15 text-fuchsia-200',
  },
  'party-hub': {
    label: 'Party Hub',
    className: 'border-violet-300/40 bg-violet-400/15 text-violet-200',
  },
  active: {
    label: 'Active',
    className: 'border-emerald-300/40 bg-emerald-400/15 text-emerald-200',
  },
}

const TAG_PILL_CLASSES = [
  'border-fuchsia-300/30 bg-fuchsia-500/15 text-fuchsia-100',
  'border-sky-300/30 bg-sky-500/15 text-sky-100',
  'border-amber-300/30 bg-amber-500/15 text-amber-100',
  'border-emerald-300/30 bg-emerald-500/15 text-emerald-100',
]

const ROOM_WALLPAPER_GALLERY = [
  { id: 'wp-palace', label: 'Royal Palace', src: '/images/rooms/official-chat-room.jpg' },
  { id: 'wp-party', label: 'Game Party', src: '/images/rooms/game-party-room.jpg' },
  { id: 'wp-blind', label: 'Midnight Date', src: '/images/rooms/blind-date-room.jpg' },
  { id: 'wp-cafe', label: 'Twilight Café', src: '/images/events/event-cafe-date.jpg' },
  { id: 'wp-stage', label: 'Live Stage', src: '/images/live-room.png' },
  { id: 'wp-royale', label: 'Gift Royale', src: '/images/gift-showcase.png' },
] as const

function formatRoomType(type: RoomProfileDetail['type']): string {
  switch (type) {
    case 'OFFICIAL':
      return 'Official Lounge'
    case 'GAME_PARTY':
      return 'Game Party'
    case 'BLIND_DATE':
      return 'Blind Date'
    default:
      return 'Custom Room'
  }
}

export const RoomProfileSheet = memo(function RoomProfileSheet({
  open,
  room,
  liveCountFallback,
  isFollowed,
  isFollowPending = false,
  onClose,
  onToggleFollow,
  onShare,
  onRoomUpdated,
  onNotify,
}: RoomProfileSheetProps) {
  const { openUserProfile } = useUserProfileSheet()
  const [mounted, setMounted] = useState(false)
  const [activeTab, setActiveTab] = useState<SheetTab>('overview')
  const [copiedId, setCopiedId] = useState(false)

  // Followers tab state
  const [followers, setFollowers] = useState<RoomFollowerItem[]>([])
  const [followersLoadedFor, setFollowersLoadedFor] = useState<string | null>(null)

  // Room Events state
  const [eventsList, setEventsList] = useState<RoomEventSummary[]>([])
  const [isCreatingEvent, setIsCreatingEvent] = useState(false)
  const attendInflightRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    setEventsList(room?.events ?? [])
  }, [room?.events, room?.roomCode])
  const [followersCursor, setFollowersCursor] = useState<string | null>(null)
  const [followersLoading, setFollowersLoading] = useState(false)
  const [followersError, setFollowersError] = useState<string | null>(null)
  const [pendingFollowerId, setPendingFollowerId] = useState<string | null>(null)
  const [openFollowerMenuId, setOpenFollowerMenuId] = useState<string | null>(null)

  useEffect(() => {
    if (!open || activeTab !== 'followers') {
      setOpenFollowerMenuId(null)
    }
  }, [open, activeTab])

  useEffect(() => {
    if (!openFollowerMenuId) return
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (!target?.closest('[data-follower-menu]')) {
        setOpenFollowerMenuId(null)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenFollowerMenuId(null)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [openFollowerMenuId])

  const handleToggleFollowerAdmin = useCallback(
    async (follower: RoomFollowerItem) => {
      if (!room || !room.canManageAdmins || pendingFollowerId) return
      setOpenFollowerMenuId(null)
      setPendingFollowerId(follower.id)
      try {
        const result = follower.isRoomAdmin
          ? await removeRoomAdmin(room.roomCode, follower.id)
          : await assignRoomAdmin(room.roomCode, follower.id)
        setFollowers((prev) =>
          prev.map((item) =>
            item.id === follower.id ? { ...item, isRoomAdmin: result.isRoomAdmin } : item,
          ),
        )
        onNotify?.(
          result.isRoomAdmin
            ? `${follower.name} is now an admin of this room`
            : `Removed admin role from ${follower.name}`,
        )
      } catch (err) {
        onNotify?.(err instanceof Error ? err.message : 'Failed to update admin role.')
      } finally {
        setPendingFollowerId(null)
      }
    },
    [room, pendingFollowerId, onNotify],
  )

  const handleRemoveFollower = useCallback(
    async (follower: RoomFollowerItem) => {
      if (!room || !room.canManageAdmins || pendingFollowerId) return
      setOpenFollowerMenuId(null)
      setPendingFollowerId(follower.id)
      try {
        const result = await removeRoomFollower(room.roomCode, follower.id)
        setFollowers((prev) => prev.filter((item) => item.id !== follower.id))
        onRoomUpdated?.({ ...room, followersCount: result.followersCount })
        onNotify?.(`Removed ${follower.name} from followers`)
      } catch (err) {
        onNotify?.(err instanceof Error ? err.message : 'Failed to remove follower.')
      } finally {
        setPendingFollowerId(null)
      }
    },
    [room, pendingFollowerId, onNotify, onRoomUpdated],
  )

  // Official-only edit mode & DP Lightbox state
  const [isEditing, setIsEditing] = useState(false)
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const [isDpViewerOpen, setIsDpViewerOpen] = useState(false)
  const [isUploadingDp, setIsUploadingDp] = useState(false)
  const dpFileInputRef = useRef<HTMLInputElement>(null)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftAvatarUrl, setDraftAvatarUrl] = useState('')
  const [draftAnnouncement, setDraftAnnouncement] = useState('')
  const [draftTags, setDraftTags] = useState('')
  const [draftCountry, setDraftCountry] = useState('')
  const [draftLanguage, setDraftLanguage] = useState('')

  useEffect(() => {
    setMounted(true)
  }, [])

  // Reset transient state when sheet closes or room changes
  useEffect(() => {
    if (!open) {
      setIsEditing(false)
      setIsDpViewerOpen(false)
      return
    }
    setActiveTab('overview')
  }, [open, room?.roomCode])

  const loadFollowers = useCallback(
    async (roomCode: string, cursor?: string | null) => {
      setFollowersLoading(true)
      setFollowersError(null)
      try {
        const page = await fetchRoomFollowers(roomCode, { limit: 20, cursor })
        setFollowers((prev) => (cursor ? [...prev, ...page.followers] : page.followers))
        setFollowersCursor(page.nextCursor)
        setFollowersLoadedFor(roomCode)
      } catch {
        setFollowersError('Could not load followers right now.')
      } finally {
        setFollowersLoading(false)
      }
    },
    [],
  )

  useEffect(() => {
    if (!open || !room || activeTab !== 'followers') return
    if (followersLoadedFor === room.roomCode && followers.length > 0) return
    void loadFollowers(room.roomCode, null)
  }, [open, room, activeTab, followersLoadedFor, followers.length, loadFollowers])

  const handleEventCreated = useCallback(
    (created: RoomEventSummary) => {
      if (!room) return
      setEventsList((prev) => {
        const next = [created, ...prev]
        onRoomUpdated?.({ ...room, events: next })
        return next
      })
      setIsCreatingEvent(false)
      onNotify?.('Event scheduled!')
    },
    [room, onRoomUpdated, onNotify],
  )

  const handleToggleEventAttend = useCallback(
    async (eventId: string) => {
      if (!room || attendInflightRef.current.has(eventId)) return
      const target = eventsList.find((e) => e.id === eventId)
      if (!target) return

      attendInflightRef.current.add(eventId)
      const prevAttending = target.isAttending
      const prevCount = target.attendeesCount
      const nextAttending = !prevAttending

      setEventsList((prev) =>
        prev.map((e) =>
          e.id === eventId
            ? {
                ...e,
                isAttending: nextAttending,
                attendeesCount: Math.max(0, prevCount + (nextAttending ? 1 : -1)),
              }
            : e,
        ),
      )

      try {
        const res = await toggleRoomEventAttendance(room.roomCode, eventId)
        setEventsList((prev) =>
          prev.map((e) =>
            e.id === eventId
              ? { ...e, isAttending: res.isAttending, attendeesCount: res.attendeesCount }
              : e,
          ),
        )
      } catch (err) {
        setEventsList((prev) =>
          prev.map((e) =>
            e.id === eventId
              ? { ...e, isAttending: prevAttending, attendeesCount: prevCount }
              : e,
          ),
        )
        onNotify?.(err instanceof Error ? err.message : 'Could not update attendance.')
      } finally {
        attendInflightRef.current.delete(eventId)
      }
    },
    [room, eventsList, onNotify],
  )

  const handleDeleteEvent = useCallback(
    async (eventId: string) => {
      if (!room) return
      try {
        await deleteRoomEvent(room.roomCode, eventId)
        const nextEvents = eventsList.filter((e) => e.id !== eventId)
        setEventsList(nextEvents)
        onRoomUpdated?.({ ...room, events: nextEvents })
        onNotify?.('Event cancelled')
      } catch (err) {
        onNotify?.(err instanceof Error ? err.message : 'Could not cancel event.')
      }
    },
    [room, eventsList, onRoomUpdated, onNotify],
  )

  const handleCopyId = async () => {
    if (!room) return
    try {
      await navigator.clipboard.writeText(room.roomCode)
      setCopiedId(true)
      onNotify?.(`Copied Room ID ${room.roomCode}`)
      window.setTimeout(() => setCopiedId(false), 1800)
    } catch {
      onNotify?.('Unable to copy Room ID')
    }
  }

  const startEdit = () => {
    if (!room) return
    setDraftTitle(room.title)
    setDraftAvatarUrl(room.avatarUrl)
    setDraftAnnouncement(room.announcement)
    setDraftTags(room.tags.join(', '))
    setDraftCountry(room.country)
    setDraftLanguage(room.language)
    setIsEditing(true)
  }

  const handleSaveEdit = async () => {
    if (!room) return
    const trimmedTitle = draftTitle.trim()
    if (!trimmedTitle) {
      onNotify?.('Room name cannot be empty')
      return
    }

    setIsSavingEdit(true)
    try {
      const updated = await updateRoomProfile(room.roomCode, {
        title: trimmedTitle,
        ...(room.canEditDp
          ? {
              avatarUrl: draftAvatarUrl.trim() || room.avatarUrl,
              coverUrl: draftAvatarUrl.trim() || room.coverUrl,
            }
          : {}),
        announcement: draftAnnouncement.trim(),
        tags: draftTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 6),
        country: draftCountry.trim() || room.country,
        language: draftLanguage.trim() || room.language,
      })
      onRoomUpdated?.(updated)
      setIsEditing(false)
      onNotify?.('Room profile updated')
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to update room')
    } finally {
      setIsSavingEdit(false)
    }
  }

  const handleDpFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !room || !room.canEditDp) return
    setIsUploadingDp(true)
    try {
      const updated = await uploadRoomDp(room.roomCode, file)
      setDraftAvatarUrl(updated.avatarUrl)
      onRoomUpdated?.(updated)
      onNotify?.('Room DP updated')
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to upload room DP')
    } finally {
      setIsUploadingDp(false)
    }
  }

  const handleSelectWallpaper = async (src: string) => {
    if (!room || !room.canEditDp || isUploadingDp) return
    setIsUploadingDp(true)
    try {
      const updated = await updateRoomProfile(room.roomCode, {
        avatarUrl: src,
        coverUrl: src,
      })
      setDraftAvatarUrl(updated.avatarUrl)
      onRoomUpdated?.(updated)
      onNotify?.('Room wallpaper DP updated')
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to update wallpaper')
    } finally {
      setIsUploadingDp(false)
    }
  }

  if (!mounted) return null

  const liveCount = Math.max(liveCountFallback, room?.liveCount ?? 0)
  const xpPct = room
    ? Math.min(100, Math.round((room.xp / Math.max(1, room.nextLevelXp)) * 100))
    : 0

  return createPortal(
    <AnimatePresence>
      {open && room && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center md:mx-auto md:max-w-md"
          role="dialog"
          aria-modal="true"
          aria-label={`${room.title} room profile`}
        >
          {/* Backdrop */}
          <motion.button
            type="button"
            aria-label="Close room profile"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/65"
          />

          {/* Velvet Stage Pass Sheet */}
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 340 }}
            className="relative flex max-h-[86dvh] w-full flex-col overflow-hidden rounded-t-[28px] border-t border-white/15 bg-[#161224] text-surface shadow-[0_-18px_48px_rgba(0,0,0,0.55)] will-change-transform"
          >
            {/* Atmospheric Hero Cover */}
            <div className="relative shrink-0 overflow-hidden px-4 pt-2.5 pb-4">
              <img
                src={room.coverUrl || room.avatarUrl}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 size-full scale-110 object-cover opacity-35 blur-xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#161224]/35 via-[#161224]/75 to-[#161224]"
              />

              {/* Top Actions Row */}
              <div className="relative z-10 flex items-center justify-between pt-1 pb-3">
                <div className="flex min-w-12 items-center">
                  {room.isLive && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[9px] font-black tracking-wide text-emerald-300">
                      <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
                      LIVE
                    </span>
                  )}
                </div>
                <div className="flex min-w-12 items-center justify-end gap-1.5">
                  {room.canEdit && !isEditing && (
                    <button
                      type="button"
                      onClick={startEdit}
                      aria-label="Edit room profile"
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-amber-300/35 bg-amber-400/15 px-2.5 text-[11px] font-bold text-amber-200 transition active:scale-95"
                    >
                      <Pencil className="size-3" aria-hidden="true" />
                      Edit
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onShare}
                    aria-label="Share room"
                    className="grid size-8 place-items-center rounded-full border border-white/15 bg-black/35 text-surface/85 transition active:scale-95"
                  >
                    <Share className="size-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close"
                    className="grid size-8 place-items-center rounded-full border border-white/15 bg-black/35 text-surface/85 transition active:scale-95"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Hero Identity Row */}
              <div className="relative z-10 flex items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => setIsDpViewerOpen(true)}
                  aria-label="View room profile picture"
                  className="group relative size-18 shrink-0 overflow-hidden rounded-2xl border-2 border-amber-200/45 bg-white/10 shadow-[0_8px_24px_rgba(0,0,0,0.4)] transition-transform active:scale-95"
                >
                  <img
                    src={room.avatarUrl || '/images/ochat-logo.png'}
                    alt={room.title}
                    onError={(e) => {
                      if (e.currentTarget.src !== window.location.origin + '/images/ochat-logo.png') {
                        e.currentTarget.src = '/images/ochat-logo.png'
                      }
                    }}
                    className="size-full object-cover"
                  />
                  {room.canEditDp && (
                    <span className="absolute right-1 bottom-1 grid size-5 place-items-center rounded-full border border-white/25 bg-black/70 text-amber-200">
                      <Camera className="size-3" aria-hidden="true" />
                    </span>
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {room.isOfficial && (
                      <Crown
                        className="size-4 shrink-0 fill-amber-300 text-amber-300"
                        aria-hidden="true"
                      />
                    )}
                    <h2 className="truncate text-lg leading-tight font-black tracking-tight text-surface">
                      {room.title}
                    </h2>
                    {room.isOfficial && (
                      <VerifiedTick className="size-4 shrink-0" label="Official" />
                    )}
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyId}
                      className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-surface/90 transition active:scale-95"
                    >
                      <span className="tabular-nums">ID:{room.roomCode}</span>
                      {copiedId ? (
                        <Check className="size-3 text-emerald-300" aria-hidden="true" />
                      ) : (
                        <Copy className="size-3 text-surface/65" aria-hidden="true" />
                      )}
                    </button>

                    <span className="inline-flex items-center gap-1 rounded-full border border-violet-300/30 bg-violet-500/20 px-2 py-0.5 text-[10px] font-bold text-violet-100">
                      <Sparkles className="size-2.5 text-amber-300" aria-hidden="true" />
                      {formatRoomType(room.type)}
                    </span>

                    <button
                      type="button"
                      onClick={onToggleFollow}
                      disabled={isFollowPending}
                      aria-pressed={isFollowed}
                      aria-label={isFollowed ? 'Following room — tap to unfollow' : 'Follow room'}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold transition-all active:scale-95 disabled:opacity-60',
                        isFollowed
                          ? 'border border-white/25 bg-white/10 text-surface/90 hover:border-rose-400/50 hover:bg-rose-500/15 hover:text-rose-200'
                          : 'bg-white text-[#161224] shadow-xs hover:bg-white/90',
                      )}
                    >
                      {isFollowPending ? (
                        <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                      ) : isFollowed ? (
                        'Following'
                      ) : (
                        'Follow'
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* 3-Tile Bento Stats Strip */}
              <div className="relative z-10 mt-4 grid grid-cols-3 gap-2">
                <div className="rounded-[14px] border border-white/12 bg-white/[0.06] px-2.5 py-2">
                  <div className="flex items-center justify-between text-[10px] font-bold text-surface/65">
                    <span>LEVEL</span>
                    <span className="text-amber-300 tabular-nums">LV.{room.level}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/12">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-300 via-fuchsia-400 to-violet-400"
                      style={{ width: `${xpPct}%` }}
                    />
                  </div>
                  <p className="mt-1 truncate text-[9px] font-semibold text-surface/55 tabular-nums">
                    {room.xp.toLocaleString()} / {room.nextLevelXp.toLocaleString()} XP
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsEditing(false)
                    setActiveTab('followers')
                  }}
                  className="rounded-[14px] border border-white/12 bg-white/[0.06] px-2.5 py-2 text-left transition hover:bg-white/10 active:scale-[0.98]"
                >
                  <p className="text-[10px] font-bold text-surface/65">FOLLOWERS</p>
                  <p className="mt-1 text-base leading-none font-black text-surface tabular-nums">
                    {room.followersCount.toLocaleString()}
                  </p>
                  <p className="mt-1 text-[9px] font-semibold text-fuchsia-200/80">Tap to view</p>
                </button>

                <div className="rounded-[14px] border border-white/12 bg-white/[0.06] px-2.5 py-2">
                  <p className="text-[10px] font-bold text-surface/65">LIVE NOW</p>
                  <p className="mt-1 flex items-center gap-1 text-base leading-none font-black text-emerald-300 tabular-nums">
                    <Radio className="size-3.5 animate-pulse" aria-hidden="true" />
                    {liveCount}
                  </p>
                  <p className="mt-1 text-[9px] font-semibold text-surface/55">
                    {room.maxSeats} seats
                  </p>
                </div>
              </div>
            </div>

            {/* Segmented Pill Tabs (hidden while editing) */}
            {!isEditing && (
              <div className="shrink-0 px-4 pb-2.5">
                <div className="grid grid-cols-3 gap-1 rounded-2xl border border-white/10 bg-white/[0.05] p-1">
                  {(
                    [
                      { id: 'overview', label: 'Overview' },
                      {
                        id: 'followers',
                        label: `Followers`,
                        badge: room.followersCount,
                      },
                      { id: 'events', label: 'Events', badge: room.events.length || undefined },
                    ] as const
                  ).map((tab) => {
                    const active = activeTab === tab.id
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={cn(
                          'relative flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold transition-all',
                          active
                            ? 'bg-gradient-to-r from-violet-500/80 to-fuchsia-500/80 text-white shadow-sm'
                            : 'text-surface/65 hover:text-surface/90',
                        )}
                      >
                        <span>{tab.label}</span>
                        {'badge' in tab && tab.badge !== undefined && (
                          <span
                            className={cn(
                              'rounded-full px-1.5 py-0.5 text-[9px] leading-none font-black tabular-nums',
                              active ? 'bg-white/25 text-white' : 'bg-white/10 text-surface/70',
                            )}
                          >
                            {tab.badge}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Scrollable Body */}
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(env(safe-area-inset-bottom),1.25rem)]">
              {isEditing ? (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-black tracking-wide text-amber-200 uppercase">
                      Official Room Editor
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="text-[11px] font-semibold text-surface/65 hover:text-surface"
                    >
                      Cancel
                    </button>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-surface/75">Room Name</span>
                    <input
                      type="text"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      maxLength={60}
                      className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-sm text-surface outline-none focus:border-violet-400"
                    />
                  </label>

                  {room.canEditDp && (
                    <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-surface/85">
                          Room DP (Internal Official)
                        </span>
                        <button
                          type="button"
                          disabled={isUploadingDp}
                          onClick={() => dpFileInputRef.current?.click()}
                          className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[10px] font-bold text-amber-200 transition active:scale-95 disabled:opacity-60"
                        >
                          {isUploadingDp ? (
                            <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                          ) : (
                            <Upload className="size-3" aria-hidden="true" />
                          )}
                          Upload from Gallery
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        {ROOM_WALLPAPER_GALLERY.map((wp) => {
                          const active = (draftAvatarUrl || room.avatarUrl) === wp.src
                          return (
                            <button
                              key={wp.id}
                              type="button"
                              onClick={() => setDraftAvatarUrl(wp.src)}
                              className={cn(
                                'relative overflow-hidden rounded-xl border text-left transition active:scale-95',
                                active ? 'border-amber-300 ring-1 ring-amber-300' : 'border-white/15',
                              )}
                            >
                              <img
                                src={wp.src}
                                alt={wp.label}
                                className="h-12 w-full object-cover"
                              />
                              <span className="block truncate bg-black/70 px-1.5 py-0.5 text-[9px] font-bold text-white">
                                {wp.label}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-surface/75">Announcement</span>
                    <textarea
                      value={draftAnnouncement}
                      onChange={(e) => setDraftAnnouncement(e.target.value)}
                      maxLength={280}
                      rows={3}
                      className="w-full resize-none rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs text-surface outline-none focus:border-violet-400"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-surface/75">
                      Tags (comma separated, max 6)
                    </span>
                    <input
                      type="text"
                      value={draftTags}
                      onChange={(e) => setDraftTags(e.target.value)}
                      placeholder="Chat, Music, Party"
                      className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs text-surface outline-none focus:border-violet-400"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-surface/75">Country</span>
                      <input
                        type="text"
                        value={draftCountry}
                        onChange={(e) => setDraftCountry(e.target.value)}
                        maxLength={40}
                        className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs text-surface outline-none focus:border-violet-400"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-surface/75">Language</span>
                      <input
                        type="text"
                        value={draftLanguage}
                        onChange={(e) => setDraftLanguage(e.target.value)}
                        maxLength={40}
                        className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs text-surface outline-none focus:border-violet-400"
                      />
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    disabled={isSavingEdit}
                    className="mt-1 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 py-2.5 text-sm font-black text-ink transition active:scale-[0.98] disabled:opacity-60"
                  >
                    {isSavingEdit ? (
                      <>
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                        Saving...
                      </>
                    ) : (
                      'Save Room Changes'
                    )}
                  </button>
                </div>
              ) : activeTab === 'overview' ? (
                <div className="space-y-3 pt-1">
                  {/* Pinned Announcement Card */}
                  <div className="rounded-2xl border border-amber-300/25 bg-gradient-to-br from-amber-500/12 via-white/[0.04] to-transparent p-3.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-black tracking-wider text-amber-200 uppercase">
                      <Megaphone className="size-3.5" aria-hidden="true" />
                      Stage Notice
                    </div>
                    <p className="mt-1.5 text-[13px] leading-relaxed font-medium text-surface/90">
                      {room.announcement || 'Welcome to the room! Say hi and enjoy the vibe.'}
                    </p>
                  </div>

                  {/* Host Spotlight Card */}
                  <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-3">
                    <p className="text-[10px] font-bold tracking-wider text-surface/55 uppercase">
                      Host
                    </p>
                    {room.host ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose()
                          openUserProfile(room.host!.id, {
                            name: room.host!.name,
                            avatarUrl: room.host!.avatarUrl,
                          })
                        }}
                        className="mt-2 flex w-full items-center gap-2.5 text-left transition active:scale-[0.99]"
                      >
                        <img
                          src={room.host.avatarUrl}
                          alt={room.host.name}
                          className="size-10 rounded-full border border-white/20 object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <span className="truncate text-sm font-bold text-surface">
                              {room.host.name}
                            </span>
                            {room.host.officialTier !== 'NONE' && (
                              <VerifiedTick className="size-3.5 shrink-0" label="Official" />
                            )}
                          </div>
                          <p className="text-[11px] font-medium text-surface/60 tabular-nums">
                            ID:{room.host.numericId} · LV.{room.host.level}
                          </p>
                        </div>
                      </button>
                    ) : (
                      <div className="mt-2 flex items-center gap-2.5">
                        <div className="grid size-10 place-items-center rounded-full border border-amber-300/30 bg-amber-400/15 text-amber-200">
                          <ShieldCheck className="size-5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-surface">OChat Official Team</p>
                          <p className="text-[11px] text-surface/60">Managed official lounge</p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Vibe Tags Cloud */}
                  {room.tags.length > 0 && (
                    <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-3">
                      <p className="text-[10px] font-bold tracking-wider text-surface/55 uppercase">
                        Room Vibe & Tags
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {room.tags.map((tag, idx) => (
                          <span
                            key={tag}
                            className={cn(
                              'rounded-full border px-2.5 py-1 text-[11px] font-bold',
                              TAG_PILL_CLASSES[idx % TAG_PILL_CLASSES.length],
                            )}
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Badges Showcase */}
                  {room.badges.length > 0 && (
                    <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-3">
                      <p className="text-[10px] font-bold tracking-wider text-surface/55 uppercase">
                        Honors & Badges
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {room.badges.map((badgeKey) => {
                          const cfg = BADGE_CONFIG[badgeKey] ?? {
                            label: badgeKey,
                            className: 'border-white/20 bg-white/10 text-surface/85',
                          }
                          return (
                            <span
                              key={badgeKey}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold',
                                cfg.className,
                              )}
                            >
                              <Award className="size-3" aria-hidden="true" />
                              {cfg.label}
                            </span>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* Details Grid */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-3 py-2.5">
                      <Globe2 className="size-4 shrink-0 text-sky-300" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-[9px] font-bold text-surface/55 uppercase">Region</p>
                        <p className="truncate text-xs font-bold text-surface">{room.country}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-3 py-2.5">
                      <Languages className="size-4 shrink-0 text-fuchsia-300" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-[9px] font-bold text-surface/55 uppercase">Language</p>
                        <p className="truncate text-xs font-bold text-surface">{room.language}</p>
                      </div>
                    </div>
                  </div>
                </div>
              ) : activeTab === 'followers' ? (
                <div className="space-y-2 pt-1">
                  {followersLoading && followers.length === 0 ? (
                    <div className="flex items-center justify-center gap-2 py-10 text-xs font-semibold text-surface/65">
                      <Loader2 className="size-4 animate-spin text-violet-300" aria-hidden="true" />
                      Loading followers...
                    </div>
                  ) : followersError ? (
                    <div className="rounded-2xl border border-rose-300/25 bg-rose-500/10 p-4 text-center">
                      <p className="text-xs font-semibold text-rose-200">{followersError}</p>
                      <button
                        type="button"
                        onClick={() => void loadFollowers(room.roomCode, null)}
                        className="mt-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-surface"
                      >
                        Retry
                      </button>
                    </div>
                  ) : followers.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-10 text-center">
                      <Users className="size-8 text-surface/35" aria-hidden="true" />
                      <p className="mt-2 text-sm font-bold text-surface/85">No followers yet</p>
                      <p className="mt-0.5 text-xs text-surface/55">
                        Be the first to follow this room!
                      </p>
                    </div>
                  ) : (
                    <>
                      <ul className="space-y-2">
                        {followers.map((follower) => {
                          const canManageRow =
                            Boolean(room.canManageAdmins) && follower.officialTier !== 'INTERNAL'
                          const isBusy = pendingFollowerId === follower.id
                          const isMenuOpen = openFollowerMenuId === follower.id
                          return (
                            <li
                              key={follower.id}
                              className="relative flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-3 py-2.5 transition hover:bg-white/[0.08]"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  onClose()
                                  openUserProfile(follower.id, {
                                    name: follower.name,
                                    avatarUrl: follower.avatarUrl ?? undefined,
                                  })
                                }}
                                className="flex min-w-0 flex-1 items-center gap-3 text-left active:scale-[0.99]"
                              >
                                <img
                                  src={follower.avatarUrl || '/images/ochat-logo.png'}
                                  alt={follower.name}
                                  className="size-10 shrink-0 rounded-full border border-white/15 object-cover"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate text-sm font-bold text-surface">
                                      {follower.name}
                                    </span>
                                    {follower.officialTier !== 'NONE' && (
                                      <VerifiedTick className="size-3.5 shrink-0" label="Official" />
                                    )}
                                    {follower.isRoomAdmin && (
                                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-amber-300/45 bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black tracking-wide text-amber-200">
                                        <ShieldCheck className="size-2.5" aria-hidden="true" />
                                        ADMIN
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] font-medium text-surface/60 tabular-nums">
                                    ID:{follower.numericId}
                                  </p>
                                </div>
                              </button>

                              <div
                                data-follower-menu
                                className="relative flex shrink-0 items-center gap-1.5"
                              >
                                <span className="inline-flex min-w-[46px] items-center justify-center rounded-full border border-amber-300/30 bg-amber-400/15 px-2 py-0.5 text-[10px] font-black text-amber-200 tabular-nums">
                                  LV.{follower.level}
                                </span>
                                {canManageRow ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        setOpenFollowerMenuId((prev) =>
                                          prev === follower.id ? null : follower.id,
                                        )
                                      }
                                      aria-label={`Manage ${follower.name}`}
                                      aria-haspopup="menu"
                                      aria-expanded={isMenuOpen}
                                      className="grid size-7 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-surface/80 transition hover:bg-white/15 active:scale-95 disabled:opacity-60"
                                    >
                                      {isBusy ? (
                                        <Loader2
                                          className="size-3.5 animate-spin"
                                          aria-hidden="true"
                                        />
                                      ) : (
                                        <MoreVertical className="size-3.5" aria-hidden="true" />
                                      )}
                                    </button>
                                    {isMenuOpen && (
                                      <div
                                        role="menu"
                                        className="absolute top-9 right-0 z-30 min-w-[164px] overflow-hidden rounded-2xl border border-white/15 bg-[#241838] p-1 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md"
                                      >
                                        <button
                                          type="button"
                                          role="menuitem"
                                          disabled={isBusy}
                                          onClick={() => void handleToggleFollowerAdmin(follower)}
                                          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-amber-200 transition hover:bg-amber-400/15 disabled:opacity-60"
                                        >
                                          <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
                                          {follower.isRoomAdmin ? 'Remove Admin' : 'Make Admin'}
                                        </button>
                                        <button
                                          type="button"
                                          role="menuitem"
                                          disabled={isBusy}
                                          onClick={() => void handleRemoveFollower(follower)}
                                          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-rose-300 transition hover:bg-rose-500/15 disabled:opacity-60"
                                        >
                                          <UserMinus className="size-3.5 shrink-0" aria-hidden="true" />
                                          Remove Follower
                                        </button>
                                      </div>
                                    )}
                                  </>
                                ) : room.canManageAdmins ? (
                                  <span aria-hidden="true" className="size-7 shrink-0" />
                                ) : null}
                              </div>
                            </li>
                          )
                        })}
                      </ul>

                      {followersCursor && (
                        <button
                          type="button"
                          disabled={followersLoading}
                          onClick={() => void loadFollowers(room.roomCode, followersCursor)}
                          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/[0.06] py-2.5 text-xs font-bold text-surface/90 transition hover:bg-white/10 disabled:opacity-60"
                        >
                          {followersLoading && (
                            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                          )}
                          Load more
                        </button>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  {room.canManageEvents && !isCreatingEvent && (
                    <button
                      type="button"
                      onClick={() => setIsCreatingEvent(true)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-fuchsia-300/40 bg-gradient-to-r from-violet-500/25 to-fuchsia-500/25 py-2.5 text-xs font-extrabold text-white transition hover:brightness-110 active:scale-[0.99]"
                    >
                      <Plus className="size-4" aria-hidden="true" />
                      Create Room Event
                    </button>
                  )}

                  {isCreatingEvent && (
                    <RoomEventCreateForm
                      roomCode={room.roomCode}
                      onCreated={handleEventCreated}
                      onCancel={() => setIsCreatingEvent(false)}
                    />
                  )}

                  {eventsList.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-10 text-center">
                      <CalendarClock className="size-8 text-surface/35" aria-hidden="true" />
                      <p className="mt-2 text-sm font-bold text-surface/85">No upcoming events</p>
                      <p className="mt-0.5 text-xs text-surface/55">
                        {room.canManageEvents
                          ? 'Schedule an event above to track attendees and room gift coins.'
                          : 'Stay tuned for live shows and community nights.'}
                      </p>
                    </div>
                  ) : (
                    eventsList.map((evt) => (
                      <RoomEventCard
                        key={evt.id}
                        evt={evt}
                        canManage={room.canManageEvents}
                        onToggleAttend={(id) => void handleToggleEventAttend(id)}
                        onDelete={(id) => void handleDeleteEvent(id)}
                      />
                    ))
                  )}
                </div>
              )}
            </div>
          </motion.div>

          {/* Full-Screen Room DP Viewer + Internal Official Wallpaper/Gallery Picker */}
          {room.canEditDp && (
            <input
              ref={dpFileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={(e) => void handleDpFileChange(e)}
              className="hidden"
            />
          )}

          <AnimatePresence>
            {isDpViewerOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                role="dialog"
                aria-modal="true"
                aria-label={`${room.title} profile picture`}
                className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-black/85 p-5 md:mx-auto md:max-w-md"
                onClick={() => setIsDpViewerOpen(false)}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#161224] p-4 text-surface shadow-2xl"
                >
                  <div className="flex items-center justify-between pb-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-black text-white">{room.title}</p>
                      <p className="text-[11px] font-semibold text-white/60 tabular-nums">
                        ID:{room.roomCode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsDpViewerOpen(false)}
                      aria-label="Close DP viewer"
                      className="grid size-8 place-items-center rounded-full bg-white/10 text-white/85"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-white/15 bg-black/40">
                    <img
                      src={room.avatarUrl || '/images/ochat-logo.png'}
                      alt={room.title}
                      onError={(e) => {
                        if (e.currentTarget.src !== window.location.origin + '/images/ochat-logo.png') {
                          e.currentTarget.src = '/images/ochat-logo.png'
                        }
                      }}
                      className="size-full object-cover"
                    />
                  </div>

                  {room.canEditDp && (
                    <div className="mt-4 space-y-3">
                      <button
                        type="button"
                        disabled={isUploadingDp}
                        onClick={() => dpFileInputRef.current?.click()}
                        className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 py-2.5 text-xs font-black text-ink transition active:scale-[0.98] disabled:opacity-60"
                      >
                        {isUploadingDp ? (
                          <>
                            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                            Updating DP...
                          </>
                        ) : (
                          <>
                            <Upload className="size-4" aria-hidden="true" />
                            Upload from Device Gallery
                          </>
                        )}
                      </button>

                      <div>
                        <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-white/75">
                          <ImageIcon className="size-3.5 text-amber-300" aria-hidden="true" />
                          Wallpaper Gallery
                        </p>
                        <div className="grid grid-cols-3 gap-2">
                          {ROOM_WALLPAPER_GALLERY.map((wp) => {
                            const isSelected = room.avatarUrl === wp.src
                            return (
                              <button
                                key={wp.id}
                                type="button"
                                disabled={isUploadingDp}
                                onClick={() => void handleSelectWallpaper(wp.src)}
                                className={cn(
                                  'relative overflow-hidden rounded-xl border text-left transition active:scale-95 disabled:opacity-60',
                                  isSelected
                                    ? 'border-amber-300 ring-1 ring-amber-300'
                                    : 'border-white/15 hover:border-white/35',
                                )}
                              >
                                <img
                                  src={wp.src}
                                  alt={wp.label}
                                  className="h-14 w-full object-cover"
                                />
                                <span className="block truncate bg-black/75 px-1.5 py-0.5 text-[9px] font-bold text-white">
                                  {wp.label}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
})
