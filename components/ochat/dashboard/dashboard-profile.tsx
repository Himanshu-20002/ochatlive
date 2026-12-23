'use client'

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
  Lock,
  LogOut,
  Pencil,
  Plus,
  Radio,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  X,
  type LucideIcon,
} from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { type FormEvent, useState } from 'react'

import { profileInterests } from '@/Data/dashboard-data'
import { OCHAT_INTEREST_OPTIONS, PRESET_AVATARS } from '@/Data/onboarding-data'
import {
  profileBadges,
  profileConnections,
  profileIdentity,
  profileQuickActions,
  profileReceivedGifts,
  profileSocialStats,
  profileWallet,
  type ProfileQuickAction,
  type ProfileWalletItem,
} from '@/Data/profile-dummy-data'
import { cn } from '@/lib/utils'
import { ConnectionsGuideDrawer } from './connections-guide-drawer'
import { useDashboardSession } from './dashboard-session-provider'
import { HelpCentreDrawer } from './help-centre-drawer'
import { ProfileMomentsCard } from './profile-moments-card'
import { ProfileMusicPlayer } from './profile-music-player'
import { ProfileZoneBadge } from './profile-zone-badge'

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

function QuickActionIcon({ icon }: { icon: ProfileQuickAction['icon'] }) {
  if (icon === 'gift') return <Gift className="size-4.5" aria-hidden="true" />
  if (icon === 'crown') return <Crown className="size-4.5" aria-hidden="true" />
  if (icon === 'radio') return <Radio className="size-4.5" aria-hidden="true" />
  return <Sparkles className="size-4.5" aria-hidden="true" />
}

export function DashboardProfile() {
  const { user, wallet, isGuest, saveProfile, updatePhotos, updateProfileMusic, logout } = useDashboardSession()
  const [copiedId, setCopiedId] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const [isConnectionsOpen, setIsConnectionsOpen] = useState(false)
  const [editName, setEditName] = useState('')
  const [editBio, setEditBio] = useState('')
  const [editAvatarUrl, setEditAvatarUrl] = useState('')
  const [editInterests, setEditInterests] = useState<string[]>([])
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  const displayInterests = user?.interests?.length ? user.interests : profileInterests

  const displayName = user?.name ?? profileIdentity.name
  const displayId = user ? String(user.numericId) : profileIdentity.userId
  const displayAvatar = user?.avatarUrl || profileIdentity.avatar
  const displayAge = user?.age ?? profileIdentity.age
  const displayGenderSymbol = user?.gender === 'BOY' ? '♂' : user?.gender === 'GIRL' ? '♀' : '✦'
  const displayBio = user?.bio?.trim() || (user ? 'Tap Edit profile to add your bio & vibe ✨' : profileIdentity.bio)
  const displayLevel = user?.level ?? 33
  const isNewUser = Boolean(user?.isNewUser)
  const displayTier = isNewUser
    ? 'NEW'
    : user?.subscriptionTier && user.subscriptionTier !== 'FREE'
      ? user.subscriptionTier
      : isGuest
        ? profileIdentity.vipTier
        : 'MEMBER'

  const liveSocialStats = user
    ? [
        { label: 'Following', value: String(user.followingCount ?? 0), hasDot: false },
        { label: 'Followers', value: String(user.followersCount ?? 0), hasDot: false },
        {
          label: 'Visitors',
          value: String(user.visitorsCount ?? 0),
          hasDot: (user.visitorsCount ?? 0) > 0,
        },
      ]
    : profileSocialStats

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
      navigator.clipboard.writeText(displayId).catch(() => {})
    }
    setCopiedId(true)
    window.setTimeout(() => setCopiedId(false), 1800)
  }

  const openEditModal = () => {
    setEditName(user?.name ?? '')
    setEditBio(user?.bio ?? '')
    setEditAvatarUrl(user?.avatarUrl || PRESET_AVATARS[0].src)
    setEditInterests(user?.interests ?? [])
    setEditError(null)
    setIsEditOpen(true)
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
              {liveWallet.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-label={`${item.amount} ${item.label}, add more`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/30 bg-surface/90 py-1 pr-1 pl-2 text-xs font-extrabold text-ink shadow-xs backdrop-blur-md transition-transform active:scale-95"
                >
                  <WalletIcon accent={item.accent} />
                  <span>{item.amount}</span>
                  <span className="grid size-4.5 place-items-center rounded-full bg-lavender text-surface">
                    <Plus className="size-3 stroke-[3]" aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-label="Profile settings"
              className="grid size-9 shrink-0 place-items-center rounded-full border border-white/25 bg-night-deep/45 text-surface backdrop-blur-md transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface"
            >
              <Settings className="size-4.5" aria-hidden="true" />
            </button>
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
          {/* Overlapping portrait avatar */}
          <div className="relative -mt-12">
            <span className="relative block size-20 overflow-hidden rounded-full ring-4 ring-surface shadow-card">
              <img
                src={displayAvatar}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                    e.currentTarget.src = PRESET_AVATARS[0].src
                  }
                }}
                className="h-full w-full object-cover"
              />
            </span>
            <span
              aria-hidden="true"
              className="absolute right-1 bottom-1 size-3.5 rounded-full bg-emerald-400 ring-2 ring-surface"
            />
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
            <VerifiedTick className="size-5" />
            <span className="inline-flex items-center rounded-full bg-blush/55 px-2.5 py-0.5 text-[11px] font-bold text-plum-text">
              {displayGenderSymbol} {displayAge}
            </span>
          </div>

          <div className="mt-1 flex items-center gap-2">
            <span className="text-xs font-medium text-ink-soft">ID: {displayId}</span>
            <button
              type="button"
              onClick={handleCopyId}
              aria-label="Copy user ID"
              className="inline-flex items-center gap-1 rounded-full bg-canvas px-2 py-0.5 text-[10px] font-semibold text-plum-text transition-colors hover:bg-lavender-light/40"
            >
              {copiedId ? (
                <>
                  <Check className="size-3 text-emerald-600" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="size-3" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>

        {/* Gamified VIP Crest & Level Badges */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/70 bg-linear-to-r from-night-deep via-plum to-amber-600 px-3 py-1 text-[11px] font-black tracking-wider text-amber-200 uppercase shadow-xs">
            <Crown className="size-3.5 fill-amber-300 text-amber-300" aria-hidden="true" />
            {displayTier}
          </span>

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
      <dl className="mx-3.5 mt-3 grid grid-cols-3 divide-x divide-line rounded-[22px] border border-line bg-surface py-3.5 text-center shadow-card">
        {liveSocialStats.map((stat) => (
          <div key={stat.label} className="flex flex-col items-center gap-0.5 px-2">
            <dd className="relative inline-flex items-center text-lg font-extrabold tracking-tight text-ink">
              {stat.value}
              {stat.hasDot && (
                <span aria-hidden="true" className="absolute -top-0.5 -right-2.5 size-2 rounded-full bg-rose-500" />
              )}
            </dd>
            <dt className="text-[11px] font-medium text-ink-soft">{stat.label}</dt>
          </div>
        ))}
      </dl>

      {/* OchatLive Quick Action Tiles */}
      <section aria-label="Quick profile shortcuts" className="mx-3.5 mt-3 grid grid-cols-4 gap-2">
        {profileQuickActions.map((action) => (
          <Link
            key={action.id}
            href={action.href}
            className="flex flex-col items-center gap-1.5 rounded-[20px] border border-line bg-surface px-2 py-3 text-center shadow-card transition-transform active:scale-95"
          >
            <span className={cn('grid size-10 place-items-center rounded-2xl', action.tint)}>
              <QuickActionIcon icon={action.icon} />
            </span>
            <span className="text-[11px] font-bold leading-tight text-ink">{action.label}</span>
            <span className="text-[10px] text-ink-soft">{action.sublabel}</span>
          </Link>
        ))}
      </section>

      {/* Connections (3/9) Collectible Cards */}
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
              ({isNewUser ? 0 : Math.min(4, profileConnections.length)}/4)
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
          <button
            type="button"
            onClick={() => setIsConnectionsOpen(true)}
            aria-label="View platform connection types"
            className="grid size-7 place-items-center rounded-full text-ink-soft transition-colors hover:bg-canvas hover:text-ink"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>

        {isNewUser ? (
          <div className="mt-3 rounded-2xl border border-dashed border-line bg-canvas px-4 py-5 text-center text-xs text-ink-soft">
            No connections yet — meet people in live rooms to add your first Friend, Bro/Sis, or Lover!
          </div>
        ) : (
          <ul className="mt-3 grid grid-cols-3 gap-2.5">
          {profileConnections.map((conn) => (
            <li key={conn.id}>
              <Link
                href="/dashboard/chat"
                className={cn(
                  'group relative flex flex-col justify-between overflow-hidden rounded-[18px] border bg-linear-to-b p-2 shadow-xs transition-transform active:scale-95',
                  conn.cardBg,
                )}
              >
                {/* Top-left heart level badge */}
                <span
                  className={cn(
                    'inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-black text-surface shadow-xs',
                    conn.levelBg,
                  )}
                >
                  <Heart className="size-2.5 fill-surface text-surface" aria-hidden="true" />
                  {conn.level}
                </span>

                {/* Center collectible emblem */}
                <div className="my-2.5 flex justify-center">
                  <span
                    aria-hidden="true"
                    className="grid size-11 place-items-center rounded-full bg-surface/65 text-2xl shadow-inner backdrop-blur-xs transition-transform duration-300 group-hover:scale-110"
                  >
                    {conn.emblem}
                  </span>
                </div>

                {/* Bottom avatar + name + golden role pill */}
                <div className="flex items-center gap-1.5">
                  <span className="relative size-7 shrink-0 overflow-hidden rounded-full ring-2 ring-surface shadow-xs">
                    <Image src={conn.avatar} alt={conn.name} fill sizes="28px" className="object-cover" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[10px] font-extrabold text-ink">{conn.name}</p>
                    <span className="mt-0.5 inline-block rounded-full bg-amber-400/90 px-1.5 py-0.2 text-[8px] font-black text-ink">
                      {conn.role}
                    </span>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        )}
      </section>

      {/* Gift Showcase */}
      <section
        aria-labelledby="gift-wall-heading"
        className="mx-3.5 mt-3 rounded-[22px] border border-line bg-surface p-4 shadow-card"
      >
        <div className="flex items-center justify-between">
          <h2 id="gift-wall-heading" className="text-base font-bold tracking-tight text-ink">
            Gift Showcase
          </h2>
          <span className="text-[11px] font-semibold text-plum-text">
            {isNewUser ? '0 received' : '88 received'}
          </span>
        </div>

        {isNewUser ? (
          <div className="mt-3 rounded-2xl border border-dashed border-line bg-canvas px-4 py-5 text-center text-xs text-ink-soft">
            No gifts received yet — join a live room or stage to collect gifts!
          </div>
        ) : (
          <ul className="mt-3 grid grid-cols-4 gap-2">
          {profileReceivedGifts.map((gift) => (
            <li
              key={gift.id}
              className="flex flex-col items-center gap-1 rounded-2xl bg-canvas px-1.5 py-2.5 text-center"
            >
              <span aria-hidden="true" className="text-xl">
                {gift.emoji}
              </span>
              <span className="truncate text-[10px] font-bold text-ink">{gift.name}</span>
              <span className="rounded-full bg-lavender-light/45 px-2 py-0.2 text-[9px] font-extrabold text-plum-text">
                ×{gift.count}
              </span>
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

      {/* Account Settings List + Exit Dashboard */}
      <section aria-labelledby="account-heading" className="mx-3.5 mt-3 pb-2">
        <ul className="divide-y divide-line overflow-hidden rounded-[22px] border border-line bg-surface shadow-card">
          {settingsItems.map((item) => {
            const Icon = item.icon

            return (
              <li key={item.label}>
                <button
                  type="button"
                  onClick={
                    item.label === 'Edit profile' && !isGuest
                      ? openEditModal
                      : item.label === 'Help centre'
                        ? () => setIsHelpOpen(true)
                        : undefined
                  }
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-semibold text-ink transition-colors hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
                >
                  <Icon className="size-4 text-plum" aria-hidden="true" />
                  <span className="flex-1">{item.label}</span>
                  <ChevronRight className="size-4 text-ink-soft" aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>

        {isGuest ? (
          <Link
            href="/"
            className="mt-3 flex items-center justify-center gap-2 rounded-full border border-line bg-surface py-3 text-xs font-bold text-plum-text shadow-xs transition-colors hover:bg-cream/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Exit dashboard
          </Link>
        ) : (
          <button
            type="button"
            onClick={logout}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-rose-200 bg-surface py-3 text-xs font-bold text-rose-600 shadow-xs transition-colors hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Log out
          </button>
        )}
      </section>
      </div>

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
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-bold text-ink">Avatar</span>
                <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {PRESET_AVATARS.map((av) => (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => setEditAvatarUrl(av.src)}
                      className={cn(
                        'flex shrink-0 flex-col items-center gap-1 rounded-2xl border p-1.5 transition-all',
                        editAvatarUrl === av.src ? 'border-lavender bg-lavender/12' : 'border-line bg-canvas',
                      )}
                    >
                      <span className="relative size-10 overflow-hidden rounded-full">
                        <img src={av.src} alt={av.label} className="h-full w-full object-cover" />
                      </span>
                      <span className="text-[9px] font-bold text-ink-soft">{av.label}</span>
                    </button>
                  ))}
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
              className="bg-brand-primary mt-5 w-full rounded-full py-2.5 text-sm font-bold text-white shadow-card transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              {editSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </div>
      )}

      <ConnectionsGuideDrawer
        open={isConnectionsOpen}
        onClose={() => setIsConnectionsOpen(false)}
        currentCount={isNewUser ? 0 : profileConnections.length}
      />
    </div>
  )
}
