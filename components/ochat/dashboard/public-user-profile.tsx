'use client'

import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Gift,
  Heart,
  Link2,
  Loader2,
  MessageCircle,
  Shield,
  Sparkles,
  UserCheck,
  UserPlus,
} from 'lucide-react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'

import { isOfficialMember, isOfficialTier, OfficialAvatarFrame } from '@/components/ochat/official-avatar-frame'
import { OfficialTag } from '@/components/ochat/official-tag'
import { VerifiedTick } from '@/components/ochat/verified-tick'
import { resolveAvatarUrl } from '@/lib/auth-client'
import { profileIdentity } from '@/Data/profile-dummy-data'
import type { OChatUserPhoto } from '@/lib/auth-client'
import { startConversation } from '@/lib/chat-client'
import {
  fetchUserProfileCard,
  fetchUserSocialShowcase,
  followUser,
  PROFILE_GIFT_CATALOG,
  sendConnectionRequest,
  sendProfileGift,
  unfollowUser,
  type ConnectionKind,
  type PublicUserProfileCard,
  type UserSocialShowcase,
} from '@/lib/users-client'
import { cn } from '@/lib/utils'
import { ConnectionCard } from './connection-card'
import { useDashboardSession } from './dashboard-session-provider'
import { ProfileMomentsCard } from './profile-moments-card'
import { MomentCard } from './moments/moment-card'
import { UserMomentsSection } from './moments/user-moments-section'
import { ProfileMusicPlayer } from './profile-music-player'
import { ProfileZoneBadge } from './profile-zone-badge'
import { useUserProfileSheet } from './user-profile-sheet'

type PublicUserProfileProps = {
  userId: string
}

export function PublicUserProfile({ userId }: PublicUserProfileProps) {
  const router = useRouter()
  const { user: currentUser, updateFollowingCount, updateWallet } = useDashboardSession()
  const { openUserProfile } = useUserProfileSheet()

  const [profile, setProfile] = useState<PublicUserProfileCard | null>(null)
  const [social, setSocial] = useState<UserSocialShowcase>({
    connections: [],
    maxConnections: 4,
    pendingRequests: [],
    gifts: [],
    totalGiftsReceived: 0,
  })
  const [photos, setPhotos] = useState<OChatUserPhoto[]>([])
  const [loading, setLoading] = useState(true)
  const [errorText, setErrorText] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState(false)
  const [followBusy, setFollowBusy] = useState(false)
  const [chatBusy, setChatBusy] = useState(false)
  const [actionPanel, setActionPanel] = useState<'none' | 'connect' | 'gift'>('none')
  const [actionBusy, setActionBusy] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)

  const loadAll = useCallback(async () => {
    setLoading(true)
    setErrorText(null)
    try {
      const [card, showcase] = await Promise.all([
        fetchUserProfileCard(userId),
        fetchUserSocialShowcase(userId).catch(() => ({
          connections: [],
          maxConnections: 4,
          pendingRequests: [],
          gifts: [],
          totalGiftsReceived: 0,
        })),
      ])

      if (card.isSelf) {
        router.replace('/dashboard/profile')
        return
      }

      setProfile(card)
      setSocial(showcase)
      setPhotos(
        card.photos.map((p, idx) => ({
          id: p.id,
          url: p.url,
          position: idx,
          likesCount: p.likesCount,
          likedByMe: false,
          createdAt: new Date().toISOString(),
        })),
      )
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not load profile')
    } finally {
      setLoading(false)
    }
  }, [router, userId])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const handleCopyId = () => {
    if (!profile?.numericId) return
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(String(profile.numericId)).catch(() => {})
    }
    setCopiedId(true)
    window.setTimeout(() => setCopiedId(false), 1800)
  }

  const handleToggleFollow = async () => {
    if (!profile || followBusy) return
    const nextFollowing = !profile.isFollowing
    const prevFollowers = profile.followersCount
    setProfile((curr) =>
      curr
        ? {
            ...curr,
            isFollowing: nextFollowing,
            followersCount: Math.max(0, curr.followersCount + (nextFollowing ? 1 : -1)),
          }
        : curr,
    )
    setFollowBusy(true)
    setFeedback(null)
    try {
      const res = nextFollowing ? await followUser(profile.id) : await unfollowUser(profile.id)
      setProfile((curr) =>
        curr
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
      setProfile((curr) =>
        curr ? { ...curr, isFollowing: !nextFollowing, followersCount: prevFollowers } : curr,
      )
      setFeedback(err instanceof Error ? err.message : 'Could not update follow status')
    } finally {
      setFollowBusy(false)
    }
  }

  const handleStartMessage = async () => {
    if (!profile || chatBusy) return
    setChatBusy(true)
    setFeedback(null)
    try {
      const conv = await startConversation(profile.id)
      router.push(`/dashboard/chat?open=${encodeURIComponent(conv.id)}`)
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not start chat')
    } finally {
      setChatBusy(false)
    }
  }

  const handleSendConnection = async (kind: ConnectionKind) => {
    if (!profile || actionBusy) return
    setActionBusy(true)
    setFeedback(null)
    try {
      await sendConnectionRequest(profile.id, kind)
      const label = kind === 'LOVER' ? 'Lover' : kind === 'FRIEND' ? 'Friend' : kind === 'BRO' ? 'Bro' : 'Sis'
      setFeedback(`${label} connection request sent to ${profile.name}!`)
      setActionPanel('none')
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not send connection request')
    } finally {
      setActionBusy(false)
    }
  }

  const handleSendGift = async (giftId: string) => {
    if (!profile || actionBusy) return
    setActionBusy(true)
    setFeedback(null)
    try {
      const res = await sendProfileGift(profile.id, giftId)
      updateWallet(res.wallet)
      setFeedback(`Sent ${res.giftEmoji} ${res.giftName} to ${profile.name}!`)
      setActionPanel('none')
      fetchUserSocialShowcase(profile.id)
        .then((next) => setSocial(next))
        .catch(() => {})
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not send gift')
    } finally {
      setActionBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-3 bg-canvas">
        <Loader2 className="size-7 animate-spin text-lavender" />
        <p className="text-xs font-semibold text-ink-soft">Loading profile...</p>
      </div>
    )
  }

  if (errorText || !profile) {
    return (
      <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-3 bg-canvas px-6 text-center">
        <p className="text-sm font-bold text-ink">{errorText ?? 'Profile not found'}</p>
        <button
          type="button"
          onClick={() => router.back()}
          className="rounded-full bg-lavender px-4 py-2 text-xs font-bold text-white"
        >
          Go back
        </button>
      </div>
    )
  }

  const genderSymbol = profile.gender === 'BOY' ? '♂' : profile.gender === 'GIRL' ? '♀' : '✦'
  const displayTier =
    profile.subscriptionTier && profile.subscriptionTier !== 'FREE'
      ? profile.subscriptionTier === 'VIP_PRO'
        ? 'VIP PRO'
        : profile.subscriptionTier
      : 'MEMBER'

  return (
    <div className="relative flex flex-col bg-canvas pb-6">
      {/* Pinned Cover Poster */}
      <div aria-hidden="true" className="sticky top-0 z-0 h-56 w-full overflow-hidden bg-night-deep">
        <Image
          src={profileIdentity.coverImage}
          alt=""
          fill
          priority
          sizes="(max-width: 767px) 100vw, 448px"
          className="object-cover object-center"
        />
        <div className="absolute inset-0 bg-linear-to-b from-night-deep/65 via-plum/20 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-28 bg-linear-to-b from-transparent via-canvas/60 to-canvas" />
      </div>

      {/* Foreground Content */}
      <div className="relative z-10 -mt-56 flex flex-col">
        {/* Top Header: Back Button + Compact Music Disc */}
        <div className="flex h-48 flex-col justify-between">
          <div className="flex items-center justify-between px-3.5 pt-[max(env(safe-area-inset-top),0.85rem)]">
            <button
              type="button"
              onClick={() => router.back()}
              aria-label="Go back"
              className="grid size-9 place-items-center rounded-full border border-white/25 bg-night-deep/50 text-surface backdrop-blur-md transition-transform active:scale-95"
            >
              <ArrowLeft className="size-4.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex justify-end px-4 pb-10">
            <ProfileMusicPlayer
              music={profile.profileMusic}
              isOwner={false}
              onMusicChange={() => {}}
            />
          </div>
        </div>

        {/* Identity Card */}
        <section className="relative z-20 mx-3.5 -mt-8 rounded-[24px] border border-line bg-surface p-4 pt-3 shadow-card">
          <div className="flex items-end justify-between gap-3">
            <div className="relative -mt-12">
              <OfficialAvatarFrame tier={profile.officialTier}>
                <span
                  className={cn(
                    'relative grid size-20 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-lavender/25 to-blush/35 shadow-card',
                    !isOfficialTier(profile.officialTier) && 'ring-4 ring-surface',
                  )}
                >
                  {resolveAvatarUrl(profile.avatarUrl) ? (
                    <img
                      src={resolveAvatarUrl(profile.avatarUrl) || ''}
                      alt={profile.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-xl font-black text-plum-text">
                      {profile.name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                </span>
              </OfficialAvatarFrame>
              {profile.online && !isOfficialTier(profile.officialTier) && (
                <span
                  title="Online now"
                  className="absolute right-1 bottom-1 z-20 size-3.5 rounded-full bg-emerald-400 ring-2 ring-surface"
                />
              )}
            </div>

            <ProfileZoneBadge zone={profile.zone} isOwner={false} onChangeZone={async () => {}} />
          </div>

          {/* Name, Verified, Age, Copyable ID + Official Tag */}
          <div className="mt-3">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-serif text-2xl font-bold tracking-tight text-ink">{profile.name}</h1>
              {isOfficialMember(profile) && <VerifiedTick className="size-5" label="Official" />}
              {profile.age && (
                <span
                  className={cn(
                    'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold',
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
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-ink-soft">ID: {profile.numericId}</span>
              <button
                type="button"
                onClick={handleCopyId}
                aria-label={copiedId ? 'Copied user ID' : 'Copy user ID'}
                className="grid size-5 place-items-center rounded-full bg-canvas text-ink-soft transition-colors hover:bg-lavender-light/40 hover:text-plum-text"
              >
                {copiedId ? (
                  <Check className="size-3 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="size-3" aria-hidden="true" />
                )}
              </button>
              <OfficialTag tier={profile.officialTier} />
            </div>
          </div>

          {/* VIP & Level Badges */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <OfficialTag tier={profile.officialTier} variant="crest" />
            {profile.subscriptionTier && profile.subscriptionTier !== 'FREE' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/70 bg-linear-to-r from-night-deep via-plum to-amber-600 px-3 py-1 text-[11px] font-black tracking-wider text-amber-200 uppercase shadow-xs">
                <Crown className="size-3.5 fill-amber-300 text-amber-300" aria-hidden="true" />
                {displayTier}
              </span>
            )}
            <span className="inline-flex items-center rounded-full bg-amber-100/90 px-2.5 py-1 text-[11px] font-extrabold text-amber-800">
              Lv. {profile.level}
            </span>
          </div>

          {/* Action Bar: Follow, Message, Connect, Gift */}
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              disabled={followBusy}
              onClick={() => void handleToggleFollow()}
              className={cn(
                'inline-flex flex-1 items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-extrabold shadow-sm transition-transform active:scale-95 disabled:opacity-60',
                profile.isFollowing
                  ? 'border border-line bg-canvas text-ink'
                  : 'bg-gradient-to-r from-rose-500 via-fuchsia-500 to-violet-600 text-white',
              )}
            >
              {profile.isFollowing ? (
                <>
                  <UserCheck className="size-3.5" aria-hidden="true" />
                  Following
                </>
              ) : (
                <>
                  <UserPlus className="size-3.5" aria-hidden="true" />
                  Follow
                </>
              )}
            </button>

            <button
              type="button"
              disabled={chatBusy}
              onClick={() => void handleStartMessage()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-night-deep py-2.5 text-xs font-extrabold text-white shadow-sm transition-transform active:scale-95 disabled:opacity-60"
            >
              <MessageCircle className="size-3.5" aria-hidden="true" />
              Message
            </button>

            <button
              type="button"
              onClick={() => setActionPanel((p) => (p === 'connect' ? 'none' : 'connect'))}
              aria-label="Send connection request"
              className={cn(
                'grid size-10 shrink-0 place-items-center rounded-full border transition-transform active:scale-95',
                actionPanel === 'connect'
                  ? 'border-fuchsia-400 bg-fuchsia-50 text-fuchsia-700'
                  : 'border-line bg-canvas text-ink',
              )}
            >
              <Link2 className="size-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setActionPanel((p) => (p === 'gift' ? 'none' : 'gift'))}
              aria-label="Send gift"
              className={cn(
                'grid size-10 shrink-0 place-items-center rounded-full border transition-transform active:scale-95',
                actionPanel === 'gift'
                  ? 'border-amber-400 bg-amber-100 text-amber-800'
                  : 'border-amber-200 bg-amber-50 text-amber-700',
              )}
            >
              <Gift className="size-4" aria-hidden="true" />
            </button>
          </div>

          {feedback && (
            <p className="mt-2.5 rounded-2xl bg-canvas px-3 py-2 text-center text-[11px] font-semibold text-plum-text">
              {feedback}
            </p>
          )}

          {/* Inline Connect Picker */}
          {actionPanel === 'connect' && (
            <div className="mt-3 grid grid-cols-4 gap-1.5 rounded-2xl border border-line bg-canvas p-2">
              {(
                [
                  { kind: 'LOVER' as const, label: 'Lover', icon: Heart, cls: 'bg-rose-50 text-rose-700 border-rose-200' },
                  { kind: 'FRIEND' as const, label: 'Friend', icon: Sparkles, cls: 'bg-amber-50 text-amber-800 border-amber-200' },
                  { kind: 'BRO' as const, label: 'Bro', icon: Shield, cls: 'bg-sky-50 text-sky-700 border-sky-200' },
                  { kind: 'SIS' as const, label: 'Sis', icon: Heart, cls: 'bg-orange-50 text-orange-700 border-orange-200' },
                ]
              ).map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.kind}
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleSendConnection(item.kind)}
                    className={cn(
                      'flex flex-col items-center gap-1 rounded-[14px] border py-2 text-[10.5px] font-extrabold transition active:scale-95 disabled:opacity-50',
                      item.cls,
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                    {item.label}
                  </button>
                )
              })}
            </div>
          )}

          {/* Inline Gift Picker */}
          {actionPanel === 'gift' && (
            <div className="mt-3 grid grid-cols-5 gap-1.5 rounded-2xl border border-line bg-canvas p-2">
              {PROFILE_GIFT_CATALOG.map((gift) => (
                <button
                  key={gift.id}
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleSendGift(gift.id)}
                  className="flex flex-col items-center gap-0.5 rounded-[14px] border border-line bg-surface py-1.5 text-center transition hover:border-amber-300 active:scale-95 disabled:opacity-50"
                >
                  <span className="text-lg leading-none">{gift.emoji}</span>
                  <span className="text-[9px] font-bold text-ink">{gift.coins}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Stats Card */}
        <dl className="mx-3.5 mt-3 grid grid-cols-3 divide-x divide-line rounded-[22px] border border-line bg-surface py-3.5 text-center shadow-card">
          <div className="flex flex-col items-center gap-0.5 px-2">
            <dd className="text-lg font-extrabold tracking-tight text-ink">{profile.followingCount}</dd>
            <dt className="text-[11px] font-medium text-ink-soft">Following</dt>
          </div>
          <div className="flex flex-col items-center gap-0.5 px-2">
            <dd className="text-lg font-extrabold tracking-tight text-ink">{profile.followersCount}</dd>
            <dt className="text-[11px] font-medium text-ink-soft">Followers</dt>
          </div>
          <div className="flex flex-col items-center gap-0.5 px-2">
            <dd className="text-lg font-extrabold tracking-tight text-ink">{profile.visitorsCount ?? 0}</dd>
            <dt className="text-[11px] font-medium text-ink-soft">Visitors</dt>
          </div>
        </dl>

        {/* Connections Showcase */}
        <section className="mx-3.5 mt-3 rounded-[22px] border border-line bg-surface p-4 shadow-card">
          <div className="flex items-center gap-1.5">
            <h2 className="text-base font-extrabold tracking-tight text-ink">Connections</h2>
            <span className="text-xs font-semibold text-ink-soft">
              ({social.connections.length}/{social.maxConnections})
            </span>
          </div>

          {social.connections.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-dashed border-line bg-canvas px-4 py-5 text-center text-xs text-ink-soft">
              No connections yet.
            </div>
          ) : (
            <ul className="mt-3 grid grid-cols-2 gap-2.5">
              {social.connections.map((conn) => (
                <li key={conn.id}>
                  <ConnectionCard
                    connection={conn}
                    currentUserId={currentUser?.id}
                    onOpenProfile={openUserProfile}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Gift Showcase */}
        <section className="mx-3.5 mt-3 rounded-[22px] border border-line bg-surface p-4 shadow-card">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold tracking-tight text-ink">Gift Showcase</h2>
            <span className="text-[11px] font-semibold text-plum-text">
              {social.totalGiftsReceived} received
            </span>
          </div>

          {social.gifts.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-dashed border-line bg-canvas px-4 py-5 text-center text-xs text-ink-soft">
              No gifts received yet.
            </div>
          ) : (
            <ul className="mt-3 grid grid-cols-3 gap-2">
              {social.gifts.map((gift) => (
                <li key={gift.id}>
                  <button
                    type="button"
                    onClick={() =>
                      openUserProfile(gift.sender.id, {
                        name: gift.sender.name,
                        avatarUrl: gift.sender.avatarUrl,
                        zone: gift.sender.zone,
                      })
                    }
                    className="flex w-full flex-col items-center gap-1 rounded-[16px] border border-line/70 bg-canvas px-2 py-2.5 text-center transition hover:border-lavender/50 active:scale-95"
                  >
                    <span aria-hidden="true" className="text-2xl leading-none">
                      {gift.giftEmoji}
                    </span>
                    <span className="max-w-full truncate text-[10.5px] font-extrabold text-ink">
                      {gift.giftName}
                    </span>
                    <span className="max-w-full truncate text-[9.5px] font-semibold text-plum-text">
                      From {gift.sender.name}
                    </span>
                    <span className="rounded-full bg-amber-100/80 px-1.5 py-0.2 text-[8.5px] font-extrabold text-amber-800">
                      {gift.coins} 🪙
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Introduction & Interests */}
        <section className="mx-3.5 mt-3 rounded-[22px] border border-line bg-surface p-4 shadow-card">
          <h2 className="text-base font-bold tracking-tight text-ink">Introduction</h2>
          <p className="mt-2 text-xs leading-relaxed text-ink-soft">
            {profile.bio?.trim() || 'Vibing live on OchatLive ✨'}
          </p>
          {profile.interests.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {profile.interests.map((interest) => (
                <li
                  key={interest}
                  className="rounded-full bg-lavender-light/40 px-2.5 py-1 text-[11px] font-semibold text-plum-text"
                >
                  {interest}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Moments Photo Gallery */}
        {photos.length > 0 && (
          <ProfileMomentsCard photos={photos} isOwner={false} onPhotosChange={setPhotos} />
        )}

        {/* Owner's Published Moments (filtered by author & visibility) */}
        <PublicUserPublishedMoments
          ownerId={profile?.id ?? userId}
          ownerName={profile?.name ?? 'User'}
          isFollowing={Boolean(profile?.isFollowing)}
        />
      </div>
    </div>
  )
}

function PublicUserPublishedMoments({
  ownerId,
  ownerName,
  isFollowing,
}: {
  ownerId: string
  ownerName: string
  isFollowing: boolean
}) {
  return (
    <UserMomentsSection
      userId={ownerId}
      isOwnProfile={false}
      ownerName={ownerName}
      reloadKey={isFollowing}
    />
  )
}
