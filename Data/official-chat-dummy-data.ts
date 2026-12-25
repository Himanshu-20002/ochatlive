export type OfficialSeatTier = 'vip' | 'guest'

export type OfficialChatMessage = {
  id: string
  sender: string
  text: string
  badge?: string
  isSystem?: boolean
}

export type OfficialGiftItem = {
  id: string
  name: string
  icon: string
  coins: number
  accent: string
}

export type OfficialSeat = {
  id: string
  seatNumber: number
  tier: OfficialSeatTier
  label: string
  occupant?: {
    userId?: string
    name: string
    avatar: string
    badge?: string
    officialTier?: string
    isSpeaking?: boolean
    isCurrentUser?: boolean
    isMuted?: boolean
  }
}

export const officialChatRoomMeta = {
  title: 'Ochat Official Room',
  roomId: '2000',
  liveCount: '2,480',
  avatar: '/images/rooms/official-chat-room.jpg',
}

export const initialOfficialSeats: OfficialSeat[] = [
  {
    id: 'vip-1',
    seatNumber: 1,
    tier: 'vip',
    label: 'Host',
    occupant: {
      name: 'Jonah',
      avatar: '/images/stories/jonah.jpg',
      badge: 'HOST',
      isSpeaking: true,
    },
  },
  {
    id: 'vip-2',
    seatNumber: 2,
    tier: 'vip',
    label: 'Co-Host',
    occupant: {
      name: 'Scarlett',
      avatar: '/images/stories/scarlett.jpg',
      badge: 'VIP',
      isSpeaking: false,
    },
  },
  {
    id: 'guest-1',
    seatNumber: 1,
    tier: 'guest',
    label: '1',
    occupant: {
      name: 'Jessica',
      avatar: '/images/stories/jessica.jpg',
      isSpeaking: true,
    },
  },
  {
    id: 'guest-2',
    seatNumber: 2,
    tier: 'guest',
    label: '2',
    occupant: {
      name: 'Micheal',
      avatar: '/images/stories/micheal.jpg',
      isSpeaking: false,
    },
  },
  {
    id: 'guest-3',
    seatNumber: 3,
    tier: 'guest',
    label: '3',
    occupant: {
      name: 'Sofia',
      avatar: '/images/stories/sofia.jpg',
      isSpeaking: false,
      isMuted: true,
    },
  },
  {
    id: 'guest-4',
    seatNumber: 4,
    tier: 'guest',
    label: '4',
  },
  {
    id: 'guest-5',
    seatNumber: 5,
    tier: 'guest',
    label: '5',
    occupant: {
      name: 'Amara',
      avatar: '/images/stories/amara.jpg',
      isSpeaking: false,
    },
  },
  {
    id: 'guest-6',
    seatNumber: 6,
    tier: 'guest',
    label: '6',
  },
]

export const initialOfficialMessages: OfficialChatMessage[] = [
  {
    id: 'oc-1',
    sender: 'System',
    text: 'Welcome to Ochat Official Room (ID: 2000). Tap any open throne to take the mic!',
    isSystem: true,
  },
  {
    id: 'oc-2',
    sender: 'Jonah',
    text: 'Evening everyone! Grab a seat on the stage and say hi.',
    badge: 'HOST',
  },
  {
    id: 'oc-3',
    sender: 'Jessica',
    text: 'Loving the royal palace stage vibes tonight!',
    badge: 'Lv.18',
  },
]

export const officialRoomGifts: OfficialGiftItem[] = [
  { id: 'gift-rose', name: 'Lavender Rose', icon: '💐', coins: 49, accent: 'from-pink-400 to-rose-500' },
  { id: 'gift-mic', name: 'Golden Mic', icon: '🎤', coins: 199, accent: 'from-amber-300 to-orange-500' },
  { id: 'gift-crown', name: 'Royal Crown', icon: '👑', coins: 499, accent: 'from-yellow-300 to-amber-500' },
  { id: 'gift-palace', name: 'Palace Castle', icon: '🏰', coins: 1299, accent: 'from-purple-400 to-fuchsia-600' },
]
