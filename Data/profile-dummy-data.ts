export type ProfileWalletItem = {
  id: string
  label: string
  amount: string
  accent: 'gold-coin' | 'crown' | 'exp'
}

export type ProfileBadge = {
  id: string
  label: string
  className: string
  icon: 'level' | 'star' | 'heart'
}

export type ProfileSocialStat = {
  label: string
  value: string
  hasDot?: boolean
}

export type ProfileQuickAction = {
  id: string
  label: string
  sublabel: string
  href: string
  icon: 'gift' | 'crown' | 'radio' | 'sparkles'
  tint: string
}

export const profileIdentity = {
  name: 'Amara',
  age: 27,
  userId: '240059764',
  avatar: '/images/stories/amara.jpg',
  coverImage: '/images/live-room.png',
  vipTier: 'VIP 2',
  loungeLabel: 'Love Zone',
  voiceBioSeconds: 7,
  bio: 'Here for midnight piano rooms, spontaneous Blind Dates, and undefeated Quick Ludo streaks. ✨🌹',
}

export const profileWallet: ProfileWalletItem[] = [
  { id: 'coins', label: 'Gold Coins', amount: '640', accent: 'gold-coin' },
  { id: 'crown', label: 'Crowns', amount: '545', accent: 'crown' },
  { id: 'exp', label: 'EXP', amount: '2.4K', accent: 'exp' },
]

export const profileBadges: ProfileBadge[] = [
  { id: 'lvl', label: 'Lv. 33', className: 'bg-linear-to-r from-lavender to-plum text-surface', icon: 'level' },
  { id: 'host', label: '43', className: 'bg-linear-to-r from-fuchsia-500 to-purple-600 text-surface', icon: 'star' },
  { id: 'charm', label: '38', className: 'bg-linear-to-r from-rose-500 to-pink-500 text-surface', icon: 'heart' },
]

export const profileSocialStats: ProfileSocialStat[] = [
  { label: 'Following', value: '142' },
  { label: 'Followers', value: '2,308' },
  { label: 'Visitors', value: '6,556', hasDot: true },
]

export type ProfileConnection = {
  id: string
  name: string
  avatar: string
  level: string
  role: string
  emblem: string
  levelBg: string
  cardBg: string
}

export type ProfileGiftStat = {
  id: string
  name: string
  emoji: string
  count: number
}

export const profileConnections: ProfileConnection[] = [
  {
    id: 'conn-1',
    name: 'Jessica',
    avatar: '/images/stories/jessica.jpg',
    level: 'Lv.49',
    role: 'Soulmate',
    emblem: '👑',
    levelBg: 'bg-linear-to-r from-violet-500 to-lavender',
    cardBg: 'from-amber-50 via-cream to-blush/45 border-amber-200/80',
  },
  {
    id: 'conn-2',
    name: 'Micheal',
    avatar: '/images/stories/micheal.jpg',
    level: 'Lv.26',
    role: 'Soulmate',
    emblem: '🌹',
    levelBg: 'bg-linear-to-r from-rose-500 to-pink-500',
    cardBg: 'from-amber-100/85 via-amber-200/55 to-rose-100/65 border-amber-300/70',
  },
  {
    id: 'conn-3',
    name: 'Sofia',
    avatar: '/images/stories/sofia.jpg',
    level: 'Lv.13',
    role: 'Bestie',
    emblem: '💎',
    levelBg: 'bg-linear-to-r from-pink-400 to-rose-400',
    cardBg: 'from-rose-50 via-amber-100/75 to-lavender-light/45 border-rose-200/80',
  },
]

export const profileReceivedGifts: ProfileGiftStat[] = [
  { id: 'rg-1', name: 'Royal Crown', emoji: '👑', count: 12 },
  { id: 'rg-2', name: 'Velvet Rose', emoji: '🌹', count: 48 },
  { id: 'rg-3', name: 'Sparkle Gem', emoji: '💎', count: 9 },
  { id: 'rg-4', name: 'Ludo Cup', emoji: '🏆', count: 19 },
]

export const profileQuickActions: ProfileQuickAction[] = [
  {
    id: 'vault',
    label: 'Gift Vault',
    sublabel: '92 gifts',
    href: '/dashboard/reels',
    icon: 'gift',
    tint: 'bg-amber-400/20 text-amber-700',
  },
  {
    id: 'vip',
    label: 'Royal VIP',
    sublabel: 'Level 2',
    href: '/dashboard/rooms',
    icon: 'crown',
    tint: 'bg-lavender-light/45 text-plum-text',
  },
  {
    id: 'rooms',
    label: 'My Rooms',
    sublabel: '14 hosted',
    href: '/dashboard/rooms',
    icon: 'radio',
    tint: 'bg-blush/45 text-plum-text',
  },
  {
    id: 'missions',
    label: 'Missions',
    sublabel: 'Daily rewards',
    href: '/dashboard/missions',
    icon: 'sparkles',
    tint: 'bg-cream text-amber-800',
  },
]
