export type ProfileZoneIconId = 'home' | 'moon' | 'gamepad' | 'music' | 'users' | 'crown' | 'sparkles'

export type ProfileZoneOption = {
  id: string
  label: string
  tagline: string
  icon: ProfileZoneIconId
  pillClass: string
  iconClass: string
  cardClass: string
}

export const OCHAT_PROFILE_ZONES: ProfileZoneOption[] = [
  {
    id: 'love-zone',
    label: 'Love Zone',
    tagline: 'Romantic vibes & blind dates',
    icon: 'home',
    pillClass: 'border-blush/60 bg-brand-romantic text-plum-text',
    iconClass: 'text-rose-500',
    cardClass: 'border-rose-200/80 bg-linear-to-br from-rose-50 via-blush/25 to-cream/70',
  },
  {
    id: 'chill-lounge',
    label: 'Chill Lounge',
    tagline: 'Late-night talks & lo-fi',
    icon: 'moon',
    pillClass: 'border-lavender/50 bg-linear-to-r from-lavender-light/45 to-indigo-100/80 text-ink',
    iconClass: 'text-indigo-500',
    cardClass: 'border-indigo-200/80 bg-linear-to-br from-indigo-50 via-lavender-light/25 to-canvas',
  },
  {
    id: 'game-arena',
    label: 'Game Arena',
    tagline: 'Quick Ludo, Dyno & party games',
    icon: 'gamepad',
    pillClass: 'border-amber-300/70 bg-linear-to-r from-amber-100/90 to-orange-100/80 text-amber-950',
    iconClass: 'text-amber-600',
    cardClass: 'border-amber-200/80 bg-linear-to-br from-amber-50 via-cream to-orange-50/80',
  },
  {
    id: 'music-stage',
    label: 'Music Stage',
    tagline: 'Singing, guitar & live jams',
    icon: 'music',
    pillClass: 'border-fuchsia-300/65 bg-linear-to-r from-fuchsia-100/85 to-purple-100/80 text-purple-950',
    iconClass: 'text-fuchsia-600',
    cardClass: 'border-fuchsia-200/80 bg-linear-to-br from-fuchsia-50 via-purple-50 to-blush/30',
  },
  {
    id: 'friend-club',
    label: 'Friend Club',
    tagline: 'New friends & group hangouts',
    icon: 'users',
    pillClass: 'border-emerald-300/70 bg-linear-to-r from-emerald-100/85 to-teal-100/75 text-emerald-950',
    iconClass: 'text-emerald-600',
    cardClass: 'border-emerald-200/80 bg-linear-to-br from-emerald-50 via-teal-50/70 to-canvas',
  },
  {
    id: 'vip-palace',
    label: 'VIP Palace',
    tagline: 'Royal rooms & throne vibes',
    icon: 'crown',
    pillClass: 'border-amber-400/75 bg-linear-to-r from-amber-200/70 via-cream to-yellow-100/85 text-amber-950',
    iconClass: 'text-amber-600',
    cardClass: 'border-amber-300/80 bg-linear-to-br from-amber-100/70 via-cream to-rose-50/60',
  },
]

export function resolveProfileZone(label?: string | null): ProfileZoneOption {
  const clean = label?.trim() || 'Love Zone'
  const match = OCHAT_PROFILE_ZONES.find((z) => z.label.toLowerCase() === clean.toLowerCase())
  if (match) return match

  return {
    id: 'custom',
    label: clean,
    tagline: 'Custom personal zone',
    icon: 'sparkles',
    pillClass: 'border-lavender/55 bg-linear-to-r from-lavender-light/40 via-blush/35 to-cream text-plum-text',
    iconClass: 'text-lavender',
    cardClass: 'border-lavender/40 bg-canvas',
  }
}
