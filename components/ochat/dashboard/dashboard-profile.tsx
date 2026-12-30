'use client'

import { isOfficialMember, isOfficialTier, OfficialAvatarFrame } from '@/components/ochat/official-avatar-frame'
import { OfficialTag } from '@/components/ochat/official-tag'
import { VerifiedTick } from '@/components/ochat/verified-tick'
import {
  Bell,
  Check,
  ChevronRight,
  CircleDollarSign,
  Copy,
  Crown,
  Gift,
  Heart,
  HelpCircle,
  LifeBuoy,
  Loader2,
  Lock,
  LogOut,
  Pencil,
  Plus,
  Radio,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Upload,
  User,
  X,
  type LucideIcon,
} from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { type ChangeEvent, type FormEvent, useCallback, useEffect, useRef, useState } from 'react'

import { resolveAvatarUrl, uploadUserAvatar } from '@/lib/auth-client'

import { profileInterests } from '@/Data/dashboard-data'
import { getAvatarsForGender, OCHAT_INTEREST_OPTIONS } from '@/Data/onboarding-data'
import {
  profileBadges,
  profileIdentity,
  profileSocialStats,
  profileWallet,
  type ProfileWalletItem,
} from '@/Data/profile-dummy-data'
import { getDmSocket } from '@/lib/chat-client'
import {
  fetchUserSocialShowcase,
  respondToConnectionRequest,
  type UserSocialShowcase,
} from '@/lib/users-client'
import { cn } from '@/lib/utils'
import { ConnectionCard } from './connection-card'
import { ConnectionsGuideDrawer } from './connections-guide-drawer'
import { useDashboardSession } from './dashboard-session-provider'
import { HelpCentreDrawer } from './help-centre-drawer'
import { ManageConnectionsDrawer } from './manage-connections-drawer'
import { ProfileMomentsCard } from './profile-moments-card'
import { MomentCard } from './moments/moment-card'
import { BlockedUsersSheet } from './moments/blocked-users-sheet'
import { useMoments } from './moments/moments-provider'
import { UserMomentsSection } from './moments/user-moments-section'
import { ProfileMusicPlayer } from './profile-music-player'
import { OfficialPromoteDrawer } from './official-promote-drawer'
import { ProfileSettingsDrawer } from './profile-settings-drawer'
import { ProfileZoneBadge } from './profile-zone-badge'
import { useUserProfileSheet } from './user-profile-sheet'
import { CoinStoreDrawer } from './coin-store-drawer'
import {
  SocialConnectionsSheet,
  type SocialConnectionsTab,
} from './social-connections-sheet'
import { VipUpgradeDrawer } from './vip-upgrade-drawer'

type SettingsItem = {
  label: string
  icon: LucideIcon
}

const settingsItems: SettingsItem[] = [
  { label: 'Edit profile', icon: Pencil },
  { label: 'Privacy and safety', icon: ShieldCheck },
  { label: 'Notifications', icon: Bell },
  { label: 'Help centre', icon: LifeBuoy },
]

function WalletIcon({ accent }: { accent: ProfileWalletItem['accent'] }) {
  if (accent === 'gold-coin') {
    return <CircleDollarSign className="size-3.5 fill-amber-300 text-amber-600" aria-hidden="true" />
  }
  if (accent === 'exp') {
    return (
      <span
        aria-hidden="true"
        className="rounded-full bg-linear-to-r from-fuchsia-500 to-purple-600 px-1.5 py-0.5 text-[9px] font-black tracking-tight text-surface"
      >
        XP
      </span>
    )
  }
  return <Crown className="size-3.5 fill-amber-300 text-amber-500" aria-hidden="true" />
}

export function DashboardProfile() {
  const { user, wallet, livePresence, isGuest, refreshSession, saveProfile, updatePhotos, updateProfileMusic, logout } =
    useDashboardSession()
  const [copiedId, setCopiedId] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const { openUserProfile } = useUserProfileSheet()
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isOfficialManagerOpen, setIsOfficialManagerOpen] = useState(false)
  const [isBlockedUsersOpen, setIsBlockedUsersOpen] = useState(false)
  const { openNotifications } = useMoments()
  const [isConnectionsOpen, setIsConnectionsOpen] = useState(false)
  const [isManageConnectionsOpen, setIsManageConnectionsOpen] = useState(false)
  const [isVipOpen, setIsVipOpen] = useState(false)
  const [social, setSocial] = useState<UserSocialShowcase>({
    connections: [],
    maxConnections: 4,
    pendingRequests: [],
    gifts: [],
    totalGiftsReceived: 0,
  })
  const [respondingId, setRespondingId] = useState<string | null>(null)
  const [socialError, setSocialError] = useState<string | null>(null)

  const loadSocial = useCallback(() => {
    if (!user?.id) return
    fetchUserSocialShowcase(user.id)
      .then((res) => setSocial(res))
      .catch(() => { })
  }, [user?.id])

  useEffect(() => {
    loadSocial()
    const socket = getDmSocket()
    const onSocialUpdated = () => loadSocial()
    socket?.on('profile:social_updated', onSocialUpdated)
    return () => {
      socket?.off('profile:social_updated', onSocialUpdated)
    }
  }, [loadSocial])

  const handleRespondRequest = async (id: string, action: 'accept' | 'decline') => {
    setRespondingId(id)
    setSocialError(null)
    try {
      await respondToConnectionRequest(id, action)
      loadSocial()
    } catch (err) {
      setSocialError(err instanceof Error ? err.message : 'Could not update request')
    } finally {
      setRespondingId(null)
    }
  }
  const [editName, setEditName] = useState('')
  const [editBio, setEditBio] = useState('')
  const [editAvatarUrl, setEditAvatarUrl] = useState('')
  const [editInterests, setEditInterests] = useState<string[]>([])
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [avatarUploading, setAvatarUploading] = useState(false)
  const avatarFileInputRef = useRef<HTMLInputElement>(null)
  const [socialSheetTab, setSocialSheetTab] = useState<SocialConnectionsTab | null>(null)
  const [visitorsSeenInSession, setVisitorsSeenInSession] = useState(false)
  const [isCoinStoreOpen, setIsCoinStoreOpen] = useState(false)

  const displayInterests = user?.interests?.length ? user.interests : profileInterests

  const displayName = user?.name ?? profileIdentity.name
  const displayId = user ? String(user.numericId) : profileIdentity.userId
  const displayAvatar = isGuest ? profileIdentity.avatar : resolveAvatarUrl(user?.avatarUrl)
  const isFreeAvatarChange =
    Boolean(user?.isHost) ||
    user?.officialTier === 'INTERNAL' ||
    user?.officialTier === 'EXTERNAL'
  const purchasedCoins = wallet?.purchasedGoldCoins ?? 0
  const displayAge = user?.age ?? profileIdentity.age
  const displayGenderSymbol = user?.gender === 'BOY' ? '♂' : user?.gender === 'GIRL' ? '♀' : '✦'
  const displayBio = user?.bio?.trim() || (user ? 'Tap Edit profile to add your bio & vibe ✨' : profileIdentity.bio)
  const displayLevel = user?.level ?? 1
  const isNewUser = Boolean(user?.isNewUser)
  const currentVipTier = user?.subscriptionTier ?? 'FREE'
  const isVipActive = currentVipTier !== 'FREE'
  const vipTileSublabel =
    currentVipTier === 'VIP_PRO'
      ? 'VIP Pro Active'
      : currentVipTier === 'PREMIUM'
        ? 'Premium Active'
        : currentVipTier === 'BASIC'
          ? 'Basic Active'
          : 'Unlock perks'
  const displayTier = isVipActive
    ? currentVipTier === 'VIP_PRO'
      ? 'VIP PRO'
      : currentVipTier
    : isNewUser
      ? 'NEW'
      : isGuest
        ? profileIdentity.vipTier
        : 'MEMBER'

  const liveSocialStats = user
    ? [
      { key: 'following' as const, label: 'Following', value: String(user.followingCount ?? 0), hasDot: false },
      { key: 'followers' as const, label: 'Followers', value: String(user.followersCount ?? 0), hasDot: false },
      {
        key: 'visitors' as const,
        label: 'Visitors',
        value: String(user.visitorsCount ?? 0),
        hasDot: (user.visitorsCount ?? 0) > 0 && !user.lastVisitorsSeenAt && !visitorsSeenInSession,
      },
    ]
    : profileSocialStats.map((stat) => ({
      ...stat,
      key: stat.label.toLowerCase() as SocialConnectionsTab,
    }))

  const liveWallet: ProfileWalletItem[] = [
    {
      id: 'coins',
      label: 'Gold Coins',
      amount: wallet ? String(wallet.purchasedGoldCoins + wallet.earnedGoldCoins) : profileWallet[0].amount,
      accent: 'gold-coin',
    },
    {
      id: 'crown',
      label: 'Crowns',
      amount: wallet ? String(wallet.crowns) : profileWallet[1].amount,
      accent: 'crown',
    },
    {
      id: 'exp',
      label: 'EXP',
      amount: user ? String(user.xp) : profileWallet[2].amount,
      accent: 'exp',
    },
  ]

  const handleCopyId = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(displayId).catch(() => { })
    }
    setCopiedId(true)
    window.setTimeout(() => setCopiedId(false), 1800)
  }

  const openEditModal = () => {
    setEditName(user?.name ?? '')
    setEditBio(user?.bio ?? '')
    setEditAvatarUrl(user?.avatarUrl ?? '')
    setEditInterests(user?.interests ?? [])
    setEditError(null)
    setIsEditOpen(true)
  }

  const handleAvatarFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      setEditError('Profile picture must be 5 MB or smaller.')
      return
    }
    if (!isFreeAvatarChange && purchasedCoins < 100) {
      setEditError('You need 100 Gold Coins to upload and change your profile picture.')
      return
    }
    setAvatarUploading(true)
    setEditError(null)
    try {
      const res = await uploadUserAvatar(file)
      setEditAvatarUrl(res.avatarUrl)
      await refreshSession()
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to upload profile picture')
    } finally {
      setAvatarUploading(false)
    }
  }

  const toggleEditInterest = (tag: string) => {
    setEditInterests((prev) => {
      if (prev.includes(tag)) return prev.filter((item) => item !== tag)
      if (prev.length >= 6) return prev
      return [...prev, tag]
    })
  }

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setEditSaving(true)
    setEditError(null)
    try {
      await saveProfile({
        name: editName.trim(),
        bio: editBio.trim(),
        avatarUrl: editAvatarUrl || undefined,
        interests: editInterests,
      })
      setIsEditOpen(false)
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update profile')
    } finally {
      setEditSaving(false)
    }
  }

  return (
    <div className="relative flex flex-col bg-canvas pb-4">
      {/* Pinned Cover Poster: stays fixed at top while foreground UI scrolls over it */}
      <div aria-hidden="true" className="sticky top-0 z-0 h-60 w-full overflow-hidden bg-night-deep">
        <Image
          src={profileIdentity.coverImage}
          alt=""
          fill
          priority
          sizes="(max-width: 767px) 100vw, 448px"
          className="object-cover object-center"
        />
        {/* Top readability tint + smooth fade into canvas at the bottom */}
        <div className="absolute inset-0 bg-linear-to-b from-night-deep/65 via-plum/20 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-28 bg-linear-to-b from-transparent via-canvas/60 to-canvas" />
      </div>

      {/* Scrolling foreground layer over the pinned poster */}
      <div className="relative z-10 -mt-60 flex flex-col">
        {/* Header overlay: Wallet Pills, Settings Gear & Interactive Voice Bio */}
        <section aria-label="Profile wallet and voice intro" className="relative flex h-52 flex-col justify-between">
          <div className="flex items-center justify-between gap-2 px-3.5 pt-[max(env(safe-area-inset-top),0.85rem)]">
            <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {liveWallet.map((item) =>
                item.id === 'exp' ? (
                  <Link
                    key={item.id}
                    href="/dashboard/missions"
                    aria-label={`${item.amount} ${item.label}, go to missions`}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/30 bg-surface/90 py-1 pr-1 pl-2 text-xs font-extrabold text-ink shadow-xs backdrop-blur-md transition-transform active:scale-95"
                  >
                    <WalletIcon accent={item.accent} />
                    <span>{item.amount}</span>
                    <span className="grid size-4.5 place-items-center rounded-full bg-lavender text-surface">
                      <Plus className="size-3 stroke-[3]" aria-hidden="true" />
                    </span>
                  </Link>
                ) : (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === 'coins') setIsCoinStoreOpen(true)
                    }}
                    aria-label={`${item.amount} ${item.label}, add more`}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/30 bg-surface/90 py-1 pr-1 pl-2 text-xs font-extrabold text-ink shadow-xs backdrop-blur-md transition-transform active:scale-95"
                  >
                    <WalletIcon accent={item.accent} />
                    <span>{item.amount}</span>
                    <span className="grid size-4.5 place-items-center rounded-full bg-lavender text-surface">
                      <Plus className="size-3 stroke-[3]" aria-hidden="true" />
                    </span>
                  </button>
                ),
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {user?.officialTier === 'INTERNAL' && (
                <button
                  type="button"
                  onClick={() => setIsOfficialManagerOpen(true)}
                  aria-label="Manage external officials"
                  className="grid size-9 shrink-0 place-items-center rounded-full border border-amber-300/40 bg-night-deep/55 text-amber-300 backdrop-blur-md transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                >
                  <ShieldCheck className="size-4.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsSettingsOpen(true)}
                aria-label="Profile settings"
                className="grid size-9 shrink-0 place-items-center rounded-full border border-white/25 bg-night-deep/45 text-surface backdrop-blur-md transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface"
              >
                <Settings className="size-4.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex justify-end px-4 pb-11">
            <ProfileMusicPlayer
              music={user?.profileMusic ?? null}
              isOwner={!isGuest}
              onMusicChange={updateProfileMusic}
            />
          </div>
        </section>

        {/* Overlapping Identity Card */}
        <section
          aria-labelledby="profile-heading"
          className="relative z-20 mx-3.5 -mt-8 rounded-[24px] border border-line bg-surface p-4 pt-3 shadow-card"
        >
          <div className="flex items-end justify-between gap-3">
            {/* Overlapping portrait avatar (tap to open Settings bottom sheet) */}
            <div className="relative -mt-12">
              <button
                type="button"
                onClick={() => setIsSettingsOpen(true)}
                aria-label="Open profile settings"
                className="block cursor-pointer rounded-full transition-transform hover:scale-[1.02] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <OfficialAvatarFrame tier={user?.officialTier}>
                  <span
                    className={cn(
                      'relative grid size-20 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-lavender/25 to-blush/35 shadow-card',
                      !isOfficialTier(user?.officialTier) && 'ring-4 ring-surface',
                    )}
                  >
                    {displayAvatar ? (
                      <img
                        src={displayAvatar}
                        alt={displayName}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <User className="size-8 text-plum-text/75" aria-hidden="true" />
                    )}
                  </span>
                </OfficialAvatarFrame>
              </button>
              {!isOfficialTier(user?.officialTier) && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-1 bottom-1 z-20 size-3.5 rounded-full bg-emerald-400 ring-2 ring-surface"
                />
              )}
            </div>

            {/* Dynamic User Zone Badge (backend-linked, tap to change) */}
            <ProfileZoneBadge
              zone={user?.zone ?? profileIdentity.loungeLabel}
              isOwner={!isGuest}
              onChangeZone={(zone) => saveProfile({ zone })}
            />
          </div>

          {/* Name, Verified, Age, Copyable ID */}
          <div className="mt-3">
            <div className="flex flex-wrap items-center gap-2">
              <h1 id="profile-heading" className="font-serif text-2xl font-bold tracking-tight text-ink">
                {displayName}
              </h1>
              {!isGuest && isOfficialMember(user) && <VerifiedTick className="size-5" label="Official" />}
              <span
                className={cn(
                  'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                  user?.gender === 'BOY'
                    ? 'bg-sky-100/90 text-sky-700'
                    : user?.gender === 'GIRL'
                      ? 'bg-rose-100/85 text-rose-700'
                      : 'bg-lavender/15 text-plum-text',
                )}
              >
                {displayGenderSymbol} {displayAge}
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-ink-soft">ID: {displayId}</span>
              <button
                type="button"
                onClick={handleCopyId}
                aria-label={copiedId ? 'Copied user ID' : 'Copy user ID'}
                title={copiedId ? 'Copied!' : 'Copy ID'}
                className="grid size-5 place-items-center rounded-full bg-canvas text-ink-soft transition-colors hover:bg-lavender-light/40 hover:text-plum-text"
              >
                {copiedId ? (
                  <Check className="size-3 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="size-3" aria-hidden="true" />
                )}
              </button>
              <OfficialTag tier={user?.officialTier} />
            </div>
          </div>

          {/* Gamified VIP Crest & Level Badges */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <OfficialTag tier={user?.officialTier} variant="crest" />
            {(isVipActive || isNewUser || isGuest) && (
              <button
                type="button"
                onClick={() => setIsVipOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/70 bg-linear-to-r from-night-deep via-plum to-amber-600 px-3 py-1 text-[11px] font-black tracking-wider text-amber-200 uppercase shadow-xs transition-transform active:scale-95"
              >
                <Crown className="size-3.5 fill-amber-300 text-amber-300" aria-hidden="true" />
                {displayTier}
              </button>
            )}

            {profileBadges.map((badge) => (
              <span
                key={badge.id}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold shadow-xs',
                  badge.className,
                )}
              >
                {badge.icon === 'star' && <Star className="size-3 fill-amber-200 text-amber-200" aria-hidden="true" />}
                {badge.icon === 'heart' && <Heart className="size-3 fill-surface text-surface" aria-hidden="true" />}
                {badge.id === 'lvl' ? `Lv. ${displayLevel}` : isNewUser ? '0' : badge.label}
              </span>
            ))}
          </div>

          {isGuest && (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-lavender/30 bg-canvas px-3 py-2">
              <span className="text-[11px] font-semibold text-ink-soft">
                Browsing as Guest — sign in to save your profile &amp; 50 Gold Coins.
              </span>
              <Link
                href="/signup"
                className="shrink-0 rounded-full bg-lavender px-3 py-1 text-[11px] font-bold text-surface"
              >
                Sign in
              </Link>
            </div>
          )}
        </section>

        {/* Social Stats Card (Following | Followers | Visitors) */}
        <dl className="mx-3.5 mt-3 grid grid-cols-3 divide-x divide-line rounded-[22px] border border-line bg-surface py-2 text-center shadow-card">
          {liveSocialStats.map((stat) => (
            <button
              key={stat.label}
              type="button"
              onClick={() => {
                if (!user) return
                if (stat.key === 'visitors') setVisitorsSeenInSession(true)
                setSocialSheetTab(stat.key)
              }}
              className="flex flex-col items-center gap-0.5 px-2 py-1.5 transition-transform active:scale-95"
            >
              <dd className="relative inline-flex items-center text-lg font-extrabold tracking-tight text-ink">
                {stat.value}
                {stat.hasDot && (
                  <span aria-hidden="true" className="absolute -top-0.5 -right-2.5 size-2 rounded-full bg-rose-500" />
                )}
              </dd>
              <dt className="text-[11px] font-medium text-ink-soft">{stat.label}</dt>
            </button>
          ))}
        </dl>

        {/* OchatLive Quick Action Tiles — 100% Real Live Data */}
        <section aria-label="Quick profile shortcuts" className="mx-3.5 mt-3 grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() =>
              document.getElementById('gift-wall-heading')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
            }
            className="flex flex-col items-center gap-1.5 rounded-[20px] border border-line bg-surface px-2 py-3 text-center shadow-card transition-transform active:scale-95"
          >
            <span className="grid size-10 place-items-center rounded-2xl bg-amber-100/90 text-amber-700">
              <Gift className="size-4.5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-bold leading-tight text-ink">Gift Vault</span>
            <span className="text-[10px] text-ink-soft">{social.totalGiftsReceived} received</span>
          </button>

          <button
            type="button"
            onClick={() => setIsVipOpen(true)}
            className={cn(
              'flex flex-col items-center gap-1.5 rounded-[20px] border px-2 py-3 text-center shadow-card transition-transform active:scale-95',
              isVipActive
                ? 'border-amber-300/80 bg-gradient-to-b from-amber-50/80 to-surface'
                : 'border-line bg-surface',
            )}
          >
            <span
              className={cn(
                'grid size-10 place-items-center rounded-2xl',
                isVipActive ? 'bg-amber-200/80 text-amber-800' : 'bg-lavender/20 text-plum-text',
              )}
            >
              <Crown className="size-4.5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-bold leading-tight text-ink">
              {isVipActive ? 'Royal VIP' : 'Upgrade VIP'}
            </span>
            <span className={cn('text-[10px]', isVipActive ? 'font-semibold text-amber-700' : 'text-ink-soft')}>
              {vipTileSublabel}
            </span>
          </button>

          <Link
            href="/dashboard/rooms"
            className="flex flex-col items-center gap-1.5 rounded-[20px] border border-line bg-surface px-2 py-3 text-center shadow-card transition-transform active:scale-95"
          >
            <span className="grid size-10 place-items-center rounded-2xl bg-rose-100/80 text-rose-700">
              <Radio className="size-4.5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-bold leading-tight text-ink">Live Rooms</span>
            <span className="text-[10px] text-ink-soft">
              {user?.isHost ? 'Host access' : `${livePresence.activeNowCount} live`}
            </span>
          </Link>

          <Link
            href="/dashboard/missions"
            className="flex flex-col items-center gap-1.5 rounded-[20px] border border-line bg-surface px-2 py-3 text-center shadow-card transition-transform active:scale-95"
          >
            <span className="grid size-10 place-items-center rounded-2xl bg-amber-100/75 text-amber-800">
              <Sparkles className="size-4.5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-bold leading-tight text-ink">Missions</span>
            <span className="text-[10px] text-ink-soft">Lv. {displayLevel} · Daily</span>
          </Link>
        </section>

        {/* Connections (0/4) — 100% Real Data Only */}
        <section
          aria-labelledby="connections-heading"
          className="mx-3.5 mt-3 rounded-[22px] border border-line bg-surface p-4 shadow-card"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <h2 id="connections-heading" className="text-base font-extrabold tracking-tight text-ink">
                Connections
              </h2>
              <span className="text-xs font-semibold text-ink-soft">
                ({social.connections.length}/{social.maxConnections})
              </span>
              <button
                type="button"
                onClick={() => setIsConnectionsOpen(true)}
                aria-label="Learn about OchatLive connection types"
                className="text-ink-soft transition-colors hover:text-ink"
              >
                <HelpCircle className="size-3.5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              {!isGuest && social.connections.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsManageConnectionsOpen(true)}
                  aria-label="Manage connections"
                  className="inline-flex items-center gap-1 rounded-full bg-canvas px-2.5 py-1 text-[11px] font-bold text-plum-text transition-colors hover:bg-lavender-light/35"
                >
                  <Pencil className="size-3" aria-hidden="true" />
                  Manage
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsConnectionsOpen(true)}
                aria-label="View platform connection types"
                className="grid size-7 place-items-center rounded-full text-ink-soft transition-colors hover:bg-canvas hover:text-ink"
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {socialError && (
            <p role="alert" className="mt-2 rounded-xl bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-700">
              {socialError}
            </p>
          )}

          {/* Incoming Pending Connection Requests */}
          {social.pendingRequests.length > 0 && (
            <div className="mt-3 space-y-2">
              {social.pendingRequests.map((req) => {
                const roleLabel =
                  req.kind === 'LOVER'
                    ? 'Lover'
                    : req.kind === 'FRIEND'
                      ? 'Friend'
                      : req.kind === 'BRO'
                        ? 'Bro'
                        : req.kind === 'SIS'
                          ? 'Sis'
                          : 'Bro / Sis'
                return (
                  <div
                    key={req.id}
                    className="flex items-center gap-2.5 rounded-[16px] border border-fuchsia-200/80 bg-fuchsia-50/55 px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        openUserProfile(req.sender.id, {
                          name: req.sender.name,
                          avatarUrl: req.sender.avatarUrl,
                          zone: req.sender.zone,
                        })
                      }
                      className="size-8 shrink-0 overflow-hidden rounded-full ring-2 ring-white"
                    >
                      <img
                        src={req.sender.avatarUrl}
                        alt={req.sender.name}
                        referrerPolicy="no-referrer"
                        className="size-full object-cover"
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-ink">{req.sender.name}</p>
                      <p className="truncate text-[10.5px] text-ink-soft">
                        Requested <strong className="text-plum-text">{roleLabel}</strong> bond
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={respondingId === req.id}
                        onClick={() => void handleRespondRequest(req.id, 'accept')}
                        className="rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 px-2.5 py-1 text-[10.5px] font-bold text-white shadow-xs transition active:scale-95 disabled:opacity-50"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={respondingId === req.id}
                        onClick={() => void handleRespondRequest(req.id, 'decline')}
                        className="rounded-full border border-line bg-white px-2 py-1 text-[10.5px] font-bold text-ink-soft transition hover:text-ink disabled:opacity-50"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {social.connections.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-dashed border-line bg-canvas px-4 py-5 text-center text-xs text-ink-soft">
              No connections yet — open any profile card to send your first Friend, Bro/Sis, or Lover request!
            </div>
          ) : (
            <ul className="mt-3 grid grid-cols-2 gap-2.5">
              {social.connections.map((conn) => (
                <li key={conn.id}>
                  <ConnectionCard
                    connection={conn}
                    currentUserId={user?.id}
                    onOpenProfile={openUserProfile}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Gift Showcase — 100% Real Received Gifts Only (with sender attribution) */}
        <section
          aria-labelledby="gift-wall-heading"
          className="mx-3.5 mt-3 rounded-[22px] border border-line bg-surface p-4 shadow-card"
        >
          <div className="flex items-center justify-between">
            <h2 id="gift-wall-heading" className="text-base font-bold tracking-tight text-ink">
              Gift Showcase
            </h2>
            <span className="text-[11px] font-semibold text-plum-text">
              {social.totalGiftsReceived} received
            </span>
          </div>

          {social.gifts.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-dashed border-line bg-canvas px-4 py-5 text-center text-xs text-ink-soft">
              No gifts received yet — gifts sent to you in Chats or on your Profile will appear here!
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
                    className="flex w-full flex-col items-center gap-1 rounded-2xl border border-line/70 bg-canvas px-2 py-2.5 text-center transition hover:border-lavender/50 active:scale-95"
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

        {/* Introduction & Interests Card */}
        <section
          aria-labelledby="intro-heading"
          className="mx-3.5 mt-3 rounded-[22px] border border-line bg-surface p-4 shadow-card"
        >
          <div className="flex items-center justify-between">
            <h2 id="intro-heading" className="text-base font-bold tracking-tight text-ink">
              Introduction
            </h2>
            <button
              type="button"
              onClick={openEditModal}
              aria-label="Edit introduction and interests"
              className="inline-flex items-center gap-1 rounded-full bg-canvas px-2.5 py-1 text-[11px] font-bold text-plum-text transition-colors hover:bg-lavender-light/35"
            >
              <Pencil className="size-3" aria-hidden="true" />
              Edit
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-ink-soft">{displayBio}</p>

          <ul className="mt-3 flex flex-wrap gap-1.5">
            {displayInterests.map((interest) => (
              <li
                key={interest}
                className="rounded-full bg-lavender-light/40 px-2.5 py-1 text-[11px] font-semibold text-plum-text"
              >
                {interest}
              </li>
            ))}
          </ul>
        </section>

        {/* Moments Photo Gallery */}
        <ProfileMomentsCard
          photos={user?.photos ?? []}
          isOwner={!isGuest}
          onPhotosChange={updatePhotos}
        />

        {/* My Published Moments (Unlimited Posts, independent of 6-photo gallery) */}
        <MyPublishedMomentsSection currentUserId={user?.id ?? 'guest-user'} />
      </div>

      {/* Internal Official Only: External Official Manager Drawer */}
      {user?.officialTier === 'INTERNAL' && (
        <OfficialPromoteDrawer
          open={isOfficialManagerOpen}
          onClose={() => setIsOfficialManagerOpen(false)}
        />
      )}

      {/* Settings Menu Drawer (opened from top-right Settings gear) */}
      <ProfileSettingsDrawer
        open={isSettingsOpen}
        isGuest={isGuest}
        onClose={() => setIsSettingsOpen(false)}
        onEditProfile={openEditModal}
        onOpenBlockedUsers={() => setIsBlockedUsersOpen(true)}
        onOpenNotifications={openNotifications}
        onOpenHelp={() => setIsHelpOpen(true)}
        onLogout={logout}
      />

      <BlockedUsersSheet
        open={isBlockedUsersOpen}
        onClose={() => setIsBlockedUsersOpen(false)}
      />

      {/* Help Centre + Danger Zone (Delete Account) Drawer */}
      <HelpCentreDrawer
        isOpen={isHelpOpen}
        isGuest={isGuest}
        onClose={() => setIsHelpOpen(false)}
        onAccountDeleted={logout}
      />

      {/* Edit Profile Modal */}
      {isEditOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Profile"
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 backdrop-blur-xs sm:items-center sm:p-4 md:mx-auto md:max-w-md"
          onClick={() => setIsEditOpen(false)}
        >
          <form
            onSubmit={handleEditSubmit}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85dvh] w-full overflow-y-auto rounded-t-3xl border border-line bg-surface p-5 shadow-lavender sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-semibold text-ink">Edit Profile</h2>
              <button
                type="button"
                onClick={() => setIsEditOpen(false)}
                aria-label="Close edit profile"
                className="grid size-8 place-items-center rounded-full border border-line text-ink-soft hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>

            {editError && (
              <p role="alert" className="mt-3 rounded-2xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                {editError}
              </p>
            )}

            <div className="mt-4 flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-xs font-bold text-ink">
                Display Name
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={40}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="rounded-2xl border border-line bg-canvas px-3.5 py-2 text-sm font-medium text-ink focus:border-lavender focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-bold text-ink">
                Bio
                <textarea
                  rows={3}
                  maxLength={160}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="Tell people about your vibe..."
                  className="resize-none rounded-2xl border border-line bg-canvas px-3.5 py-2 text-sm font-medium text-ink focus:border-lavender focus:outline-none"
                />
              </label>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-ink">Gender</span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-ink-soft">
                    <Lock className="size-3" aria-hidden="true" />
                    Set once at sign-up
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-line bg-canvas/70 px-3.5 py-2 text-xs font-bold text-ink-soft">
                  <span>
                    {user?.gender === 'BOY' ? 'Boy' : user?.gender === 'GIRL' ? 'Girl' : 'Other'}
                  </span>
                  <Lock className="size-3.5 opacity-60" aria-hidden="true" />
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-ink">Profile Picture</span>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold',
                      isFreeAvatarChange
                        ? 'bg-emerald-100 text-emerald-700'
                        : purchasedCoins >= 100
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-700',
                    )}
                  >
                    {isFreeAvatarChange
                      ? 'Upload DP: Free (Official / Host)'
                      : `Upload DP: 100 Coins (You have ${purchasedCoins})`}
                  </span>
                </div>

                <div className="flex items-center gap-3 rounded-2xl border border-line bg-canvas p-2.5">
                  <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-lavender/15 ring-2 ring-white shadow-xs">
                    {editAvatarUrl ? (
                      <img
                        src={resolveAvatarUrl(editAvatarUrl) || ''}
                        alt="Current avatar"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <User className="size-5 text-plum-text/70" aria-hidden="true" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold text-ink">
                      {editAvatarUrl ? 'Custom / Preset DP' : 'No profile picture set yet'}
                    </p>
                    <p className="text-[10px] text-ink-soft">
                      {isFreeAvatarChange
                        ? 'Upload any photo or pick a preset avatar for free'
                        : 'Uploading a photo costs 100 Gold Coins · Preset avatars are free'}
                    </p>
                  </div>

                  <input
                    ref={avatarFileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    onChange={(e) => void handleAvatarFileChange(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={avatarUploading || (!isFreeAvatarChange && purchasedCoins < 100)}
                    onClick={() => avatarFileInputRef.current?.click()}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-lavender to-plum-text px-3 py-1.5 text-[11px] font-extrabold text-white shadow-xs transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {avatarUploading ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Upload className="size-3.5" aria-hidden="true" />
                    )}
                    {avatarUploading ? 'Uploading...' : 'Upload'}
                  </button>
                </div>

                <div className="flex gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {getAvatarsForGender(user?.gender).map((av) => {
                    const isSelected = editAvatarUrl === av.src
                    return (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => setEditAvatarUrl(av.src)}
                        className={cn(
                          'flex shrink-0 flex-col items-center gap-1 rounded-[14px] border px-2.5 py-2 transition-all active:scale-95',
                          isSelected
                            ? 'border-lavender bg-lavender/12 ring-2 ring-lavender/35'
                            : 'border-line bg-canvas hover:border-lavender/45',
                        )}
                      >
                        <span className="relative size-11 overflow-hidden rounded-full ring-2 ring-white shadow-xs">
                          <img src={av.src} alt={av.label} className="h-full w-full object-cover" />
                        </span>
                        <span
                          className={cn(
                            'text-[10px] font-bold',
                            isSelected ? 'text-plum-text' : 'text-ink-soft',
                          )}
                        >
                          {av.label}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-ink">Interests (up to 6)</span>
                  <span className="text-[11px] font-bold text-plum-text">{editInterests.length}/6</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {OCHAT_INTEREST_OPTIONS.map((tag) => {
                    const selected = editInterests.includes(tag)
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleEditInterest(tag)}
                        className={cn(
                          'rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors',
                          selected
                            ? 'border-lavender bg-lavender text-white'
                            : 'border-line bg-canvas text-ink hover:border-lavender/50',
                        )}
                      >
                        {tag}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={editSaving}
              className="relative mt-5 w-full overflow-hidden rounded-full bg-gradient-to-r from-rose-500 via-fuchsia-500 to-violet-600 py-3 text-sm font-extrabold tracking-wide text-white shadow-[0_8px_22px_rgba(217,70,239,0.35)] transition-transform hover:brightness-105 active:scale-[0.98] disabled:opacity-60"
            >
              <span
                aria-hidden="true"
                className="animate-fx-gold-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent"
              />
              <span className="relative">{editSaving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </form>
        </div>
      )}

      <ConnectionsGuideDrawer
        open={isConnectionsOpen}
        onClose={() => setIsConnectionsOpen(false)}
        currentCount={social.connections.length}
      />

      <ManageConnectionsDrawer
        open={isManageConnectionsOpen}
        connections={social.connections}
        onClose={() => setIsManageConnectionsOpen(false)}
        onConnectionsChange={(next) =>
          setSocial((prev) => ({
            ...prev,
            connections: next,
          }))
        }
      />

      <VipUpgradeDrawer
        open={isVipOpen}
        onClose={() => setIsVipOpen(false)}
      />

      <CoinStoreDrawer
        open={isCoinStoreOpen}
        onClose={() => setIsCoinStoreOpen(false)}
      />

      {user && (
        <SocialConnectionsSheet
          open={Boolean(socialSheetTab)}
          initialTab={socialSheetTab ?? 'following'}
          userId={user.id}
          onClose={() => setSocialSheetTab(null)}
          onVisitorsOpened={() => setVisitorsSeenInSession(true)}
        />
      )}
    </div>
  )
}

function MyPublishedMomentsSection({ currentUserId }: { currentUserId: string }) {
  return <UserMomentsSection userId={currentUserId} isOwnProfile />
}
