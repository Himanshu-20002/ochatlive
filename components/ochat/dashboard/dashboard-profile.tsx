'use client'

import {
  BadgeCheck,
  Bell,
  Check,
  ChevronRight,
  CircleDollarSign,
  Copy,
  Crown,
  Gift,
  Heart,
  HelpCircle,
  Home,
  LifeBuoy,
  LogOut,
  Pause,
  Pencil,
  Play,
  Plus,
  Radio,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  type LucideIcon,
} from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'

import { profileInterests } from '@/Data/dashboard-data'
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
  const [copiedId, setCopiedId] = useState(false)
  const [isPlayingVoice, setIsPlayingVoice] = useState(false)
  const [voiceSecondsLeft, setVoiceSecondsLeft] = useState(profileIdentity.voiceBioSeconds)

  useEffect(() => {
    if (!isPlayingVoice) return
    const timer = window.setInterval(() => {
      setVoiceSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsPlayingVoice(false)
          return profileIdentity.voiceBioSeconds
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [isPlayingVoice])

  const handleCopyId = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(profileIdentity.userId).catch(() => {})
    }
    setCopiedId(true)
    window.setTimeout(() => setCopiedId(false), 1800)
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
              {profileWallet.map((item) => (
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
            <button
              type="button"
              onClick={() => setIsPlayingVoice((prev) => !prev)}
              aria-label={isPlayingVoice ? 'Pause voice intro' : 'Play 7-second voice intro'}
              className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-linear-to-r from-lavender/90 via-plum/90 to-rose-500/85 py-1.5 pr-3 pl-2 text-xs font-bold text-surface shadow-card backdrop-blur-md transition-transform active:scale-95"
            >
              <span className="grid size-6 place-items-center rounded-full bg-surface text-plum-text">
                {isPlayingVoice ? (
                  <Pause className="size-3 fill-plum-text" aria-hidden="true" />
                ) : (
                  <Play className="ml-0.5 size-3 fill-plum-text" aria-hidden="true" />
                )}
              </span>

              <span aria-hidden="true" className="flex h-3.5 items-center gap-[2px]">
                {[0.55, 1, 0.7, 0.9, 0.45, 0.85, 0.6].map((h, i) => (
                  <span
                    key={i}
                    style={{
                      height: `${Math.round(h * 14)}px`,
                      animationDelay: `${i * 110}ms`,
                    }}
                    className={cn(
                      'w-[2px] rounded-full bg-surface/90',
                      isPlayingVoice && 'animate-eq-bar',
                    )}
                  />
                ))}
              </span>

              <span className="tabular-nums">{voiceSecondsLeft}s</span>
            </button>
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
              <Image
                src={profileIdentity.avatar}
                alt={profileIdentity.name}
                fill
                sizes="80px"
                className="object-cover"
              />
            </span>
            <span
              aria-hidden="true"
              className="absolute right-1 bottom-1 size-3.5 rounded-full bg-emerald-400 ring-2 ring-surface"
            />
          </div>

          {/* OChat Love Zone quick badge */}
          <Link
            href="/dashboard/rooms"
            className="inline-flex items-center gap-1.5 rounded-full border border-blush/60 bg-brand-romantic px-3 py-1.5 text-xs font-bold text-plum-text shadow-xs transition-transform active:scale-95"
          >
            <Home className="size-3.5 text-rose-500" aria-hidden="true" />
            {profileIdentity.loungeLabel}
          </Link>
        </div>

        {/* Name, Verified, Age, Copyable ID */}
        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-2">
            <h1 id="profile-heading" className="font-serif text-2xl font-bold tracking-tight text-ink">
              {profileIdentity.name}
            </h1>
            <BadgeCheck className="size-5 text-lavender" aria-label="Verified" />
            <span className="inline-flex items-center rounded-full bg-blush/55 px-2.5 py-0.5 text-[11px] font-bold text-plum-text">
              ♀ {profileIdentity.age}
            </span>
          </div>

          <div className="mt-1 flex items-center gap-2">
            <span className="text-xs font-medium text-ink-soft">ID: {profileIdentity.userId}</span>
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
            ROYAL {profileIdentity.vipTier}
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
              {badge.label}
            </span>
          ))}
        </div>
      </section>

      {/* Social Stats Card (Following | Followers | Visitors) */}
      <dl className="mx-3.5 mt-3 grid grid-cols-3 divide-x divide-line rounded-[22px] border border-line bg-surface py-3.5 text-center shadow-card">
        {profileSocialStats.map((stat) => (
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

      {/* OChat Quick Action Tiles */}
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
            <span className="text-xs font-semibold text-ink-soft">({profileConnections.length}/9)</span>
            <HelpCircle className="size-3.5 text-ink-soft" aria-hidden="true" />
          </div>
          <Link
            href="/dashboard/chat"
            aria-label="View all connections"
            className="text-ink-soft transition-colors hover:text-ink"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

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
          <span className="text-[11px] font-semibold text-plum-text">88 received</span>
        </div>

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
          <ChevronRight className="size-4 text-ink-soft" aria-hidden="true" />
        </div>
        <p className="mt-2 text-xs leading-relaxed text-ink-soft">{profileIdentity.bio}</p>

        <ul className="mt-3 flex flex-wrap gap-1.5">
          {profileInterests.map((interest) => (
            <li
              key={interest}
              className="rounded-full bg-lavender-light/40 px-2.5 py-1 text-[11px] font-semibold text-plum-text"
            >
              {interest}
            </li>
          ))}
        </ul>
      </section>

      {/* Account Settings List + Exit Dashboard */}
      <section aria-labelledby="account-heading" className="mx-3.5 mt-3 pb-2">
        <ul className="divide-y divide-line overflow-hidden rounded-[22px] border border-line bg-surface shadow-card">
          {settingsItems.map((item) => {
            const Icon = item.icon

            return (
              <li key={item.label}>
                <button
                  type="button"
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

        <Link
          href="/"
          className="mt-3 flex items-center justify-center gap-2 rounded-full border border-line bg-surface py-3 text-xs font-bold text-plum-text shadow-xs transition-colors hover:bg-cream/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <LogOut className="size-4" aria-hidden="true" />
          Exit dashboard
        </Link>
      </section>
      </div>
    </div>
  )
}
