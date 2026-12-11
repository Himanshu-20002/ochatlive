export type RoomCategoryTab = 'room' | 'live' | 'alien' | 'rank'

export type PopularRoomItem = {
  id: string
  roomId: string
  level: string
  vibeEmoji: string
  hostName: string
  hostAvatar: string
  meta: string
  roomTitle: string
  liveCount: string
  totalMembers: string
  listeners: string[]
  category: RoomCategoryTab
  experienceTag: 'blind-date' | 'truth-dare' | 'voice'
  backdropGradient: string
  backdropImage?: string
  rawBackdrop?: boolean
  isOfficial?: boolean
  href?: string
}

export type RoomEventBanner = {
  id: string
  tag: string
  title: string
  description: string
  ctaLabel: string
  image: string
  icon: 'lock' | 'heart' | 'sparkles' | 'gift'
}

export const roomEventBanners: RoomEventBanner[] = [
  {
    id: 'evt-security',
    tag: 'GUIDE',
    title: 'Room Security & Regulation',
    description: 'Cross 500 within the week to get a free One on One Class.',
    ctaLabel: 'Take tour now',
    image: '/images/events/event-security.jpg',
    icon: 'lock',
  },
  {
    id: 'evt-blind-date',
    tag: 'TONIGHT · 10 PM',
    title: 'Midnight Blind Date',
    description: 'Match by voice first in our twilight rooftop lounge.',
    ctaLabel: 'Reserve spot',
    image: '/images/events/event-blind-date.jpg',
    icon: 'heart',
  },
  {
    id: 'evt-festival',
    tag: 'LIVE EVENT',
    title: 'Star Host Festival',
    description: 'Live piano, poetry & acoustic sets with top hosts.',
    ctaLabel: 'Explore stage',
    image: '/images/live-room.png',
    icon: 'sparkles',
  },
  {
    id: 'evt-cafe-date',
    tag: 'EVENING SOCIAL',
    title: 'Twilight Café Lounge',
    description: 'Meet new faces over cozy conversations and warm city lights.',
    ctaLabel: 'Join lounge',
    image: '/images/events/event-cafe-date.jpg',
    icon: 'heart',
  },
  {
    id: 'evt-royale',
    tag: 'WEEKEND PRIZES',
    title: 'Weekend Gift Royale',
    description: 'Climb the host leaderboard & unlock exclusive crowns.',
    ctaLabel: 'View rewards',
    image: '/images/gift-showcase.png',
    icon: 'gift',
  },
]

export const currentRoomUser = {
  id: '124223',
  label: 'Room',
  avatar: '/images/stories/amara.jpg',
}

export const popularRooms: PopularRoomItem[] = [
  {
    id: 'room-1',
    roomId: '2000',
    level: 'OFFICIAL',
    vibeEmoji: '✨',
    hostName: 'OChat Official',
    hostAvatar: '/images/ochat-logo.png',
    meta: 'Platform Lounge · Always Live',
    roomTitle: 'Ochat official room',
    liveCount: '1,248',
    totalMembers: '15K',
    listeners: [
      '/images/stories/micheal.jpg',
      '/images/stories/jessica.jpg',
      '/images/stories/scarlett.jpg',
      '/images/stories/sofia.jpg',
    ],
    category: 'room',
    experienceTag: 'truth-dare',
    backdropGradient: 'bg-room-crimson',
    backdropImage: '/images/rooms/official-chat-room.jpg',
    rawBackdrop: true,
    isOfficial: true,
    href: '/dashboard/rooms/official',
  },
  {
    id: 'room-2',
    roomId: '2001',
    level: 'OFFICIAL',
    vibeEmoji: '🎮',
    hostName: 'OChat Official',
    hostAvatar: '/images/ochat-logo.png',
    meta: 'Multiplayer Lobbies · Always Live',
    roomTitle: 'Game party room',
    liveCount: '1,248',
    totalMembers: '15K',
    listeners: [
      '/images/stories/micheal.jpg',
      '/images/stories/jessica.jpg',
      '/images/stories/scarlett.jpg',
      '/images/stories/sofia.jpg',
    ],
    category: 'room',
    experienceTag: 'voice',
    backdropGradient: 'bg-room-blue',
    backdropImage: '/images/rooms/game-party-room.jpg',
    rawBackdrop: true,
    isOfficial: true,
    href: '/dashboard/rooms/game-party',
  },
  {
    id: 'room-3',
    roomId: '2006',
    level: 'OFFICIAL',
    vibeEmoji: '💘',
    hostName: 'OChat Official',
    hostAvatar: '/images/ochat-logo.png',
    meta: 'Voice First Dating · Always Live',
    roomTitle: 'Blind date room',
    liveCount: '1,248',
    totalMembers: '15K',
    listeners: [
      '/images/stories/micheal.jpg',
      '/images/stories/jessica.jpg',
      '/images/stories/scarlett.jpg',
      '/images/stories/sofia.jpg',
    ],
    category: 'live',
    experienceTag: 'blind-date',
    backdropGradient: 'bg-room-rose',
    backdropImage: '/images/rooms/blind-date-room.jpg',
    rawBackdrop: true,
    isOfficial: true,
  },
  {
    id: 'room-4',
    roomId: '2004',
    level: 'OFFICIAL',
    vibeEmoji: '⚡',
    hostName: 'OChat Official',
    hostAvatar: '/images/ochat-logo.png',
    meta: 'Truth, Dare & Talent Stage · Always Live',
    roomTitle: 'Truth dare - Talent room',
    liveCount: '980',
    totalMembers: '12K',
    listeners: [
      '/images/stories/scarlett.jpg',
      '/images/stories/jonah.jpg',
      '/images/stories/amara.jpg',
      '/images/stories/micheal.jpg',
    ],
    category: 'live',
    experienceTag: 'truth-dare',
    backdropGradient: 'bg-room-crimson',
    backdropImage: '/images/gift-showcase.png',
    isOfficial: true,
  },
]
