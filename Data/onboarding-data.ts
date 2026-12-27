export type PresetAvatar = {
  id: string
  label: string
  gender: 'BOY' | 'GIRL'
  src: string
}

export const PRESET_AVATARS: PresetAvatar[] = [
  { id: 'boy-1', label: 'Beats', gender: 'BOY', src: '/images/avatars/boy-1.webp' },
  { id: 'boy-2', label: 'Royal', gender: 'BOY', src: '/images/avatars/boy-2.webp' },
  { id: 'boy-3', label: 'Gamer', gender: 'BOY', src: '/images/avatars/boy-3.webp' },
  { id: 'boy-4', label: 'Cyber', gender: 'BOY', src: '/images/avatars/boy-4.webp' },
  { id: 'boy-5', label: 'Prince', gender: 'BOY', src: '/images/avatars/boy-5.webp' },
  { id: 'boy-6', label: 'Neon', gender: 'BOY', src: '/images/avatars/boy-6.webp' },
  { id: 'girl-1', label: 'Blush', gender: 'GIRL', src: '/images/avatars/girl-1.webp' },
  { id: 'girl-2', label: 'Dreamy', gender: 'GIRL', src: '/images/avatars/girl-2.webp' },
  { id: 'girl-3', label: 'Starlight', gender: 'GIRL', src: '/images/avatars/girl-3.webp' },
  { id: 'girl-4', label: 'Luna', gender: 'GIRL', src: '/images/avatars/girl-4.webp' },
  { id: 'girl-5', label: 'Aura', gender: 'GIRL', src: '/images/avatars/girl-5.webp' },
  { id: 'girl-6', label: 'Velvet', gender: 'GIRL', src: '/images/avatars/girl-6.webp' },
]

export function getAvatarsForGender(gender?: 'BOY' | 'GIRL' | 'OTHER' | null): PresetAvatar[] {
  if (gender === 'BOY') return PRESET_AVATARS.filter((av) => av.gender === 'BOY')
  if (gender === 'GIRL') return PRESET_AVATARS.filter((av) => av.gender === 'GIRL')
  return PRESET_AVATARS
}

export const OCHAT_INTEREST_OPTIONS = [
  '🎵 Midnight Music',
  '🎮 Game Party',
  '💘 Blind Date',
  '🎤 Voice Rooms',
  '⚡ Truth & Dare',
  '🎬 Late-Night Films',
  '♟️ Chess & Ludo',
  '☕ Chill Coffee',
  '🎭 Talent Stage',
  '✨ Astrology',
  '🎨 Art & Design',
  '✈️ Travel',
] as const
