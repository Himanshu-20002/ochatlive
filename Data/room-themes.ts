export type RoomThemeId =
  | 'royal-twilight'
  | 'midnight-velvet'
  | 'rose-lounge'
  | 'emerald-aurora'
  | 'amber-palace'
  | 'ocean-neon'

export type RoomThemePreset = {
  id: RoomThemeId
  name: string
  description: string
  gradient: string
  glowColor: string
  swatchGradient: string
}

export const ROOM_THEMES: RoomThemePreset[] = [
  {
    id: 'royal-twilight',
    name: 'Royal Twilight',
    description: 'Signature palace purple & lavender glow',
    gradient:
      'linear-gradient(180deg, #261847 0%, #583889 34%, #9e69be 56%, #4b296b 76%, #24163e 100%)',
    glowColor: 'rgba(168, 85, 247, 0.35)',
    swatchGradient: 'linear-gradient(135deg, #261847 0%, #7d4eb2 55%, #24163e 100%)',
  },
  {
    id: 'midnight-velvet',
    name: 'Midnight Velvet',
    description: 'Deep obsidian & cosmic indigo',
    gradient:
      'linear-gradient(180deg, #0b0e1e 0%, #192252 38%, #2d3478 60%, #151738 82%, #090a14 100%)',
    glowColor: 'rgba(99, 102, 241, 0.38)',
    swatchGradient: 'linear-gradient(135deg, #0b0e1e 0%, #2d3478 55%, #090a14 100%)',
  },
  {
    id: 'rose-lounge',
    name: 'Crimson Rose',
    description: 'Warm ruby & velvet magenta',
    gradient:
      'linear-gradient(180deg, #3b0d24 0%, #7c1c48 36%, #b83b6d 58%, #5b1535 78%, #260918 100%)',
    glowColor: 'rgba(244, 63, 94, 0.36)',
    swatchGradient: 'linear-gradient(135deg, #3b0d24 0%, #b83b6d 55%, #260918 100%)',
  },
  {
    id: 'emerald-aurora',
    name: 'Emerald Aurora',
    description: 'Northern teal & deep jade',
    gradient:
      'linear-gradient(180deg, #082321 0%, #114c45 36%, #1b7a6b 58%, #0e3d38 78%, #061817 100%)',
    glowColor: 'rgba(16, 185, 129, 0.35)',
    swatchGradient: 'linear-gradient(135deg, #082321 0%, #1b7a6b 55%, #061817 100%)',
  },
  {
    id: 'amber-palace',
    name: 'Golden Palace',
    description: 'Royal bronze & warm burgundy',
    gradient:
      'linear-gradient(180deg, #2e1512 0%, #72321e 36%, #b25c2b 58%, #592216 78%, #240c0a 100%)',
    glowColor: 'rgba(245, 158, 11, 0.35)',
    swatchGradient: 'linear-gradient(135deg, #2e1512 0%, #b25c2b 55%, #240c0a 100%)',
  },
  {
    id: 'ocean-neon',
    name: 'Oceanic Neon',
    description: 'Deep abyssal blue & cyan glow',
    gradient:
      'linear-gradient(180deg, #07192e 0%, #0e3b66 36%, #146a94 58%, #0a3454 78%, #051221 100%)',
    glowColor: 'rgba(34, 211, 238, 0.34)',
    swatchGradient: 'linear-gradient(135deg, #07192e 0%, #146a94 55%, #051221 100%)',
  },
]

export function getRoomTheme(themeId?: string | null): RoomThemePreset {
  return ROOM_THEMES.find((t) => t.id === themeId) ?? ROOM_THEMES[0]
}
