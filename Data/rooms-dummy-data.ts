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
    roomId: '20000',
    level: 'LVL 18',
    vibeEmoji: '🔥',
    hostName: 'Neo Sultan',
    hostAvatar: '/images/stories/jonah.jpg',
    meta: '24 min ago · Games',
    roomTitle: 'Official chat room',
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
  },
  {
    id: 'room-2',
    roomId: '20001',
    level: 'LVL 24',
    vibeEmoji: '🎮',
    hostName: 'Neo Sultan',
    hostAvatar: '/images/stories/jonah.jpg',
    meta: '24 min ago · Games',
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
    backdropImage: '/images/live-room.png',
  },
  {
    id: 'room-3',
    roomId: '20002',
    level: 'LVL 15',
    vibeEmoji: '💘',
    hostName: 'Neo Sultan',
    hostAvatar: '/images/stories/jonah.jpg',
    meta: '24 min ago · Games',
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
    backdropImage: '/images/gift-showcase.png',
  },
]
