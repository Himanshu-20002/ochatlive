'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  Check,
  Copy,
  Crown,
  Gift,
  Heart,
  Link2,
  Loader2,
  MessageCircle,
  Music2,
  Pause,
  Pencil,
  Play,
  Shield,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { resolveAvatarUrl } from '@/lib/auth-client'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'

import { isOfficialMember, isOfficialTier, OfficialAvatarFrame } from '@/components/ochat/official-avatar-frame'
import { OfficialTag } from '@/components/ochat/official-tag'
import { VerifiedTick } from '@/components/ochat/verified-tick'
import { startConversation } from '@/lib/chat-client'
import {
  type ConnectionKind,
  fetchUserProfileCard,
  followUser,
  getCachedUserProfileCard,
  PROFILE_GIFT_CATALOG,
  sendConnectionRequest,
  sendProfileGift,
  unfollowUser,
  type PublicUserProfileCard,
} from '@/lib/users-client'
import { cn } from '@/lib/utils'
import { useDashboardSession } from './dashboard-session-provider'

export type UserProfileSeed = {
  name?: string
  avatarUrl?: string
  zone?: string
}

type UserProfileSheetContextValue = {
  openUserProfile: (userId: string, seed?: UserProfileSeed) => void
  closeUserProfile: () => void
}

const UserProfileSheetContext = createContext<UserProfileSheetContextValue | null>(null)

const FALLBACK_AVATAR = '/images/avatars/boy-1.webp'

export function useUserProfileSheet(): UserProfileSheetContextValue {
  const ctx = useContext(UserProfileSheetContext)
  if (!ctx) {
    return {
      openUserProfile: () => {},
      closeUserProfile: () => {},
    }
  }
  return ctx
}

export function UserProfileSheetProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const { updateFollowingCount, updateWallet } = useDashboardSession()

  const [mounted, setMounted] = useState(false)
  const [activeUserId, setActiveUserId] = useState<string | null>(null)
  const [seed, setSeed] = useState<UserProfileSeed | null>(null)
  const [profile, setProfile] = useState<PublicUserProfileCard | null>(null)
  const [loading, setLoading] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)
  const [successText, setSuccessText] = useState<string | null>(null)

  const [followBusy, setFollowBusy] = useState(false)
  const [chatBusy, setChatBusy] = useState(false)
  const [actionPanel, setActionPanel] = useState<'none' | 'connect' | 'gift'>('none')
  const [actionBusy, setActionBusy] = useState(false)
  const [copiedId, setCopiedId] = useState(false)
  const [isPlayingSong, setIsPlayingSong] = useState(false)
  const [failedPhotoIds, setFailedPhotoIds] = useState<Record<string, boolean>>({})
  const audioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  const stopSong = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
    }
    setIsPlayingSong(false)
  }, [])

  const closeUserProfile = useCallback(() => {
    stopSong()
    setActiveUserId(null)
    setSeed(null)
    setErrorText(null)
  }, [stopSong])

  const openUserProfile = useCallback(
    (userId: string, initialSeed?: UserProfileSeed) => {
      if (!userId) return
      stopSong()
      setActiveUserId(userId)
      setSeed(initialSeed ?? null)
      setErrorText(null)
      setSuccessText(null)
      setActionPanel('none')
      setCopiedId(false)
      setFailedPhotoIds({})

      const cached = getCachedUserProfileCard(userId)
      if (cached) {
        setProfile(cached)
        setLoading(false)
      } else {
        setProfile(null)
        setLoading(true)
      }

      fetchUserProfileCard(userId)
        .then((live) => {
          setProfile((prev) => (prev?.id === userId || !prev ? live : prev))
        })
        .catch((err) => {
          setErrorText(err instanceof Error ? err.message : 'Could not load profile')
        })
        .finally(() => {
          setLoading(false)
        })
    },
    [stopSong],
  )

  // Close on Escape and lock body scroll while open
  useEffect(() => {
    if (!activeUserId) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeUserProfile()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [activeUserId, closeUserProfile])

  const handleToggleFollow = async () => {
    if (!profile || profile.isSelf || followBusy) return
    const prevFollowing = profile.isFollowing
    const prevCount = profile.followersCount
    const nextFollowing = !prevFollowing

    // Optimistic instant update
    setProfile({
      ...profile,
      isFollowing: nextFollowing,
      followersCount: Math.max(0, prevCount + (nextFollowing ? 1 : -1)),
    })
    setFollowBusy(true)
    setErrorText(null)

    try {
      const res = nextFollowing ? await followUser(profile.id) : await unfollowUser(profile.id)
      setProfile((curr) =>
        curr && curr.id === profile.id
          ? {
              ...curr,
              isFollowing: res.isFollowing,
              followsMe: res.followsMe,
              followersCount: res.followersCount,
            }
          : curr,
      )
      if (typeof res.myFollowingCount === 'number') {
        updateFollowingCount(res.myFollowingCount)
      }
    } catch (err) {
      // Rollback on failure
      setProfile((curr) =>
        curr && curr.id === profile.id
          ? { ...curr, isFollowing: prevFollowing, followersCount: prevCount }
          : curr,
      )
      setErrorText(err instanceof Error ? err.message : 'Could not update follow status')
    } finally {
      setFollowBusy(false)
    }
  }

  const handleStartMessage = async () => {
    if (!profile || profile.isSelf || chatBusy) return
    setChatBusy(true)
    setErrorText(null)
    try {
      const conv = await startConversation(profile.id)
      closeUserProfile()
      router.push(`/dashboard/chat?open=${encodeURIComponent(conv.id)}`)
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not start chat')
    } finally {
      setChatBusy(false)
    }
  }

  const handleSendConnection = async (kind: ConnectionKind) => {
    if (!profile || profile.isSelf || actionBusy) return
    setActionBusy(true)
    setErrorText(null)
    setSuccessText(null)
    try {
      await sendConnectionRequest(profile.id, kind)
      const label =
        kind === 'LOVER'
          ? 'Lover'
          : kind === 'FRIEND'
            ? 'Friend'
            : kind === 'BRO'
              ? 'Bro'
              : 'Sis'
      setSuccessText(`${label} connection request sent to ${profile.name}!`)
      setActionPanel('none')
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not send connection request')
    } finally {
      setActionBusy(false)
    }
  }

  const handleSendGift = async (giftId: string) => {
    if (!profile || profile.isSelf || actionBusy) return
    setActionBusy(true)
    setErrorText(null)
    setSuccessText(null)
    try {
      const res = await sendProfileGift(profile.id, giftId)
      updateWallet(res.wallet)
      setSuccessText(`Sent ${res.giftEmoji} ${res.giftName} to ${profile.name}!`)
      setActionPanel('none')
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not send gift')
    } finally {
      setActionBusy(false)
    }
  }

  const handleCopyId = () => {
    if (!profile?.numericId) return
    navigator.clipboard?.writeText(String(profile.numericId)).catch(() => {})
    setCopiedId(true)
    window.setTimeout(() => setCopiedId(false), 1600)
  }

  const handleToggleSong = () => {
    const audio = audioRef.current
    if (!audio || !profile?.profileMusic?.previewUrl) return
    if (isPlayingSong) {
      audio.pause()
      setIsPlayingSong(false)
    } else {
      audio
        .play()
        .then(() => setIsPlayingSong(true))
        .catch(() => setIsPlayingSong(false))
    }
  }

  const displayName = profile?.name ?? seed?.name ?? 'OchatLive Member'
  const displayAvatar = resolveAvatarUrl(profile?.avatarUrl ?? seed?.avatarUrl) || FALLBACK_AVATAR
  const displayZone = profile?.zone ?? seed?.zone ?? 'Love Zone'
  const genderSymbol =
    profile?.gender === 'BOY' ? '♂' : profile?.gender === 'GIRL' ? '♀' : '✦'

  const sheetNode = (
    <AnimatePresence>
      {activeUserId && (
        <motion.div
          key="user-profile-sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={closeUserProfile}
          className="fixed inset-0 z-[95] flex items-end justify-center bg-[#14081f]/60 backdrop-blur-[3px]"
        >
          <motion.div
            key="user-profile-sheet-card"
            role="dialog"
            aria-modal="true"
            aria-label={`${displayName} profile preview`}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="relative mt-14 w-full max-w-md rounded-t-[30px] bg-gradient-to-b from-[#fdf9ff] via-[#fbf6ff] to-white px-5 pt-14 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-ink shadow-[0_-18px_50px_rgba(32,12,56,0.38)]"
          >
            {/* Floating Overlapping Avatar — Tap to Open Full Profile Page */}
            <div className="absolute -top-12 left-1/2 -translate-x-1/2">
              <button
                type="button"
                onClick={() => {
                  const targetId = profile?.id ?? activeUserId
                  const goSelf = Boolean(profile?.isSelf)
                  closeUserProfile()
                  if (goSelf) {
                    router.push('/dashboard/profile')
                  } else if (targetId) {
                    router.push(`/dashboard/profile/${encodeURIComponent(targetId)}`)
                  }
                }}
                aria-label={`Open ${displayName}'s full profile`}
                title="View full profile"
                className="group relative flex items-center justify-center rounded-full transition-transform hover:scale-[1.04] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lavender"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-1.5 rounded-full bg-gradient-to-tr from-rose-400/55 via-fuchsia-400/45 to-violet-500/55 blur-sm transition-opacity group-hover:opacity-90"
                />
                <OfficialAvatarFrame tier={profile?.officialTier}>
                  <div
                    className={cn(
                      'relative size-24 overflow-hidden rounded-full shadow-[0_10px_28px_rgba(124,58,237,0.28)]',
                      isOfficialTier(profile?.officialTier) ? 'bg-transparent' : 'bg-white p-[3px]',
                    )}
                  >
                    <img
                      src={displayAvatar}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.src = FALLBACK_AVATAR
                      }}
                      className="size-full rounded-full object-cover"
                    />
                  </div>
                </OfficialAvatarFrame>
                {profile?.online && !isOfficialTier(profile?.officialTier) && (
                  <span
                    title="Online now"
                    className="absolute right-1 bottom-1 z-20 size-4 rounded-full bg-emerald-400 ring-[3px] ring-white"
                  />
                )}
              </button>
            </div>

            {/* Top Utility Row: Copy ID + Official Tag Below + Close */}
            <div className="absolute top-3.5 right-4 left-4 flex items-start justify-between">
              {profile?.numericId ? (
                <div className="flex flex-col items-start gap-1">
                  <button
                    type="button"
                    onClick={handleCopyId}
                    className="inline-flex items-center gap-1 rounded-full bg-lavender/10 px-2.5 py-1 text-[11px] font-bold text-ink-soft transition hover:bg-lavender/18 hover:text-ink"
                  >
                    <span>ID {profile.numericId}</span>
                    {copiedId ? (
                      <Check className="size-3 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="size-3" aria-hidden="true" />
                    )}
                  </button>
                  <OfficialTag tier={profile.officialTier} />
                </div>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={closeUserProfile}
                aria-label="Close profile sheet"
                className="grid size-8 place-items-center rounded-full bg-canvas text-ink-soft transition hover:bg-lavender/15 hover:text-ink"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            {/* Name + Verified Tick + Role */}
            <div className="flex flex-col items-center text-center">
              <div className="flex items-center justify-center gap-1.5">
                <h2 className="max-w-[230px] truncate font-serif text-2xl font-bold tracking-tight text-ink">
                  {displayName}
                </h2>
                {isOfficialMember(profile) && <VerifiedTick className="size-5" label="Official" />}
                {profile?.isHost && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                    <Crown className="size-2.5 fill-amber-500 text-amber-500" aria-hidden="true" />
                    HOST
                  </span>
                )}
              </div>

              {/* Compact Badges Row: External Official Crest, Age/Gender, Level, Zone */}
              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                <OfficialTag tier={profile?.officialTier} variant="crest" className="h-8" />
                {profile?.age && (
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                      profile.gender === 'BOY'
                        ? 'bg-sky-100/90 text-sky-700'
                        : profile.gender === 'GIRL'
                          ? 'bg-rose-100/85 text-rose-700'
                          : 'bg-lavender/15 text-plum-text',
                    )}
                  >
                    {genderSymbol} {profile.age}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100/85 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800">
                  Lv. {profile?.level ?? 1}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-rose-500/12 to-fuchsia-500/12 px-2.5 py-0.5 text-[11px] font-bold text-plum-text">
                  <Heart className="size-3 fill-rose-500 text-rose-500" aria-hidden="true" />
                  {displayZone}
                </span>
              </div>
            </div>

            {/* Loading Shimmer (only when uncached first load) */}
            {loading && !profile ? (
              <div className="mt-5 flex flex-col items-center gap-3 py-6">
                <Loader2 className="size-5 animate-spin text-lavender" />
                <p className="text-xs font-medium text-ink-soft">Loading profile...</p>
              </div>
            ) : (
              <>
                {/* Live Stats Capsule */}
                <div className="mt-4 grid grid-cols-3 divide-x divide-line/60 rounded-[18px] bg-white/90 py-2.5 shadow-[0_2px_12px_rgba(91,59,138,0.06)] ring-1 ring-lavender/12">
                  <div className="flex flex-col items-center">
                    <span className="text-base font-extrabold text-ink tabular-nums">
                      {profile?.followersCount ?? 0}
                    </span>
                    <span className="text-[10px] font-semibold text-ink-soft">Followers</span>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="text-base font-extrabold text-ink tabular-nums">
                      {profile?.followingCount ?? 0}
                    </span>
                    <span className="text-[10px] font-semibold text-ink-soft">Following</span>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="text-base font-extrabold text-ink tabular-nums">
                      {profile?.photosCount ?? 0}
                    </span>
                    <span className="text-[10px] font-semibold text-ink-soft">Moments</span>
                  </div>
                </div>

                {/* Bio */}
                {profile?.bio && (
                  <p className="mt-3 line-clamp-2 text-center text-xs leading-relaxed text-ink-soft">
                    {profile.bio}
                  </p>
                )}

                {/* Interest Tags */}
                {profile && profile.interests.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                    {profile.interests.slice(0, 4).map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 rounded-full bg-lavender/10 px-2.5 py-1 text-[11px] font-semibold text-plum-text"
                      >
                        <Sparkles className="size-2.5 text-lavender" aria-hidden="true" />
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Mini Playable Profile Song Pill */}
                {profile?.profileMusic?.previewUrl && (
                  <div className="mt-3.5 flex items-center gap-2.5 rounded-[18px] bg-gradient-to-r from-[#2c1444] via-[#3c1b5c] to-[#4f216f] px-3 py-2 text-white shadow-sm">
                    <audio
                      ref={audioRef}
                      src={profile.profileMusic.previewUrl}
                      onEnded={() => setIsPlayingSong(false)}
                      preload="none"
                    />
                    <button
                      type="button"
                      onClick={handleToggleSong}
                      aria-label={isPlayingSong ? 'Pause profile song' : 'Play profile song'}
                      className="grid size-8 shrink-0 place-items-center rounded-full bg-white/18 text-white transition hover:bg-white/28"
                    >
                      {isPlayingSong ? (
                        <Pause className="size-3.5 fill-current" aria-hidden="true" />
                      ) : (
                        <Play className="size-3.5 translate-x-[1px] fill-current" aria-hidden="true" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold leading-tight">
                        {profile.profileMusic.title}
                      </p>
                      <p className="truncate text-[10px] text-white/70">
                        {profile.profileMusic.artist}
                      </p>
                    </div>
                    <Music2
                      className={cn(
                        'size-4 shrink-0 text-rose-300',
                        isPlayingSong && 'animate-pulse',
                      )}
                      aria-hidden="true"
                    />
                  </div>
                )}

                {/* Moments Thumbnail Strip (up to 3 real playable photos; gracefully hides legacy 404s) */}
                {(() => {
                  const visiblePhotos = (profile?.photos ?? [])
                    .filter((photo) => !failedPhotoIds[photo.id])
                    .slice(0, 3)
                  if (visiblePhotos.length === 0) return null
                  return (
                    <div className="mt-3.5 grid grid-cols-3 gap-2">
                      {visiblePhotos.map((photo) => (
                        <div
                          key={photo.id}
                          className="relative aspect-square overflow-hidden rounded-[14px] bg-canvas"
                        >
                          <img
                            src={photo.url}
                            alt=""
                            loading="eager"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedPhotoIds((prev) => ({ ...prev, [photo.id]: true }))
                            }
                            className="size-full object-cover"
                          />
                        </div>
                      ))}
                    </div>
                  )
                })()}

                {errorText && (
                  <p
                    role="alert"
                    className="mt-3 rounded-[14px] bg-rose-50 px-3 py-2 text-center text-xs font-semibold text-rose-700"
                  >
                    {errorText}
                  </p>
                )}

                {successText && (
                  <p
                    role="status"
                    className="mt-3 rounded-[14px] bg-emerald-50 px-3 py-2 text-center text-xs font-semibold text-emerald-700"
                  >
                    {successText}
                  </p>
                )}

                {/* Inline Connect or Gift Picker when expanded */}
                {!profile?.isSelf && actionPanel === 'connect' && (
                  <div className="mt-3 rounded-[18px] border border-lavender/20 bg-white p-2.5 shadow-xs">
                    <p className="mb-2 text-center text-[11px] font-bold text-ink-soft">
                      Send Connection Request to {displayName}
                    </p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(
                        [
                          { kind: 'LOVER', label: 'Lover', icon: Heart, cls: 'bg-rose-50 text-rose-700 border-rose-200' },
                          { kind: 'FRIEND', label: 'Friend', icon: Users, cls: 'bg-purple-50 text-plum-text border-purple-200' },
                          { kind: 'BRO', label: 'Bro', icon: Shield, cls: 'bg-amber-50 text-amber-800 border-amber-200' },
                          { kind: 'SIS', label: 'Sis', icon: Sparkles, cls: 'bg-pink-50 text-pink-700 border-pink-200' },
                        ] as const
                      ).map((opt) => {
                        const Icon = opt.icon
                        return (
                          <button
                            key={opt.kind}
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void handleSendConnection(opt.kind)}
                            className={cn(
                              'flex flex-col items-center gap-1 rounded-[14px] border py-2 text-[11px] font-extrabold transition active:scale-95 disabled:opacity-50',
                              opt.cls,
                            )}
                          >
                            <Icon className="size-4" aria-hidden="true" />
                            <span>{opt.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {!profile?.isSelf && actionPanel === 'gift' && (
                  <div className="mt-3 rounded-[18px] border border-amber-200/80 bg-amber-50/40 p-2.5 shadow-xs">
                    <p className="mb-2 text-center text-[11px] font-bold text-amber-900">
                      Send a Real Gift to {displayName}
                    </p>
                    <div className="grid grid-cols-5 gap-1.5">
                      {PROFILE_GIFT_CATALOG.map((gift) => (
                        <button
                          key={gift.id}
                          type="button"
                          disabled={actionBusy}
                          onClick={() => void handleSendGift(gift.id)}
                          className="flex flex-col items-center gap-0.5 rounded-[12px] border border-amber-200/70 bg-white py-1.5 text-center transition hover:border-amber-400 active:scale-95 disabled:opacity-50"
                        >
                          <span className="text-lg leading-none">{gift.emoji}</span>
                          <span className="text-[9.5px] font-extrabold text-amber-800">{gift.coins}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Bottom Action Bar */}
                <div className="mt-4 flex items-center gap-2">
                  {profile?.isSelf ? (
                    <button
                      type="button"
                      onClick={() => {
                        closeUserProfile()
                        router.push('/dashboard/profile')
                      }}
                      className="flex flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-plum via-lavender to-rose-500 px-5 py-3 text-sm font-bold text-white shadow-md transition hover:brightness-105"
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                      View My Profile
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={!profile || followBusy}
                        onClick={() => void handleToggleFollow()}
                        className={cn(
                          'flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-3 text-xs font-bold transition active:scale-[0.98] disabled:opacity-60',
                          profile?.isFollowing
                            ? 'bg-lavender/14 text-plum-text ring-1 ring-lavender/30 hover:bg-lavender/22'
                            : 'bg-gradient-to-r from-rose-500 via-fuchsia-500 to-violet-500 text-white shadow-[0_8px_22px_rgba(236,72,153,0.32)] hover:brightness-105',
                        )}
                      >
                        {followBusy ? (
                          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                        ) : profile?.isFollowing ? (
                          <UserCheck className="size-4" aria-hidden="true" />
                        ) : (
                          <UserPlus className="size-4" aria-hidden="true" />
                        )}
                        <span>
                          {profile?.isFollowing
                            ? profile.followsMe
                              ? 'Mutual'
                              : 'Following'
                            : 'Follow'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={!profile || chatBusy}
                        onClick={() => void handleStartMessage()}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-ink px-4 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-ink/90 active:scale-[0.98] disabled:opacity-60"
                      >
                        {chatBusy ? (
                          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <MessageCircle className="size-4" aria-hidden="true" />
                        )}
                        <span>Message</span>
                      </button>

                      <button
                        type="button"
                        disabled={!profile}
                        onClick={() =>
                          setActionPanel((prev) => (prev === 'connect' ? 'none' : 'connect'))
                        }
                        aria-label="Send connection request"
                        title="Connect (Lover / Friend / Bro-Sis)"
                        className={cn(
                          'grid size-11 shrink-0 place-items-center rounded-full border transition active:scale-95 disabled:opacity-50',
                          actionPanel === 'connect'
                            ? 'border-fuchsia-400 bg-fuchsia-100 text-fuchsia-700'
                            : 'border-line bg-white text-plum-text hover:bg-canvas',
                        )}
                      >
                        <Link2 className="size-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        disabled={!profile}
                        onClick={() =>
                          setActionPanel((prev) => (prev === 'gift' ? 'none' : 'gift'))
                        }
                        aria-label="Send gift"
                        title="Send Gift"
                        className={cn(
                          'grid size-11 shrink-0 place-items-center rounded-full border transition active:scale-95 disabled:opacity-50',
                          actionPanel === 'gift'
                            ? 'border-amber-400 bg-amber-100 text-amber-800'
                            : 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100',
                        )}
                      >
                        <Gift className="size-4" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )

  return (
    <UserProfileSheetContext.Provider value={{ openUserProfile, closeUserProfile }}>
      {children}
      {mounted ? createPortal(sheetNode, document.body) : null}
    </UserProfileSheetContext.Provider>
  )
}
