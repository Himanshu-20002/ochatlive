export type ReelItem = {
  id: string
  creatorName: string
  handle: string
  avatar: string
  verified: boolean
  location: string
  caption: string
  hashtags: string[]
  soundTitle: string
  mediaImage: string
  vibeActionLabel: string
  vibeActionHref: string
  likes: number
  comments: number
  gifts: number
  shares: number
  category: 'for-you' | 'live-clips' | 'nearby'
}

export const reelsData: ReelItem[] = [
  {
    id: 'reel-1',
    creatorName: 'Amara & Kai',
    handle: '@amara.live',
    avatar: '/images/stories/amara.jpg',
    verified: true,
    location: 'Malibu · 4 km',
    caption: 'First 60 seconds of our candlelit Blind Date — the vibe was instant ✨',
    hashtags: ['#BlindDate', '#OChatLive', '#DateNight'],
    soundTitle: 'Midnight Piano · Kai Original',
    mediaImage: '/images/blind-date-bg.jpg',
    vibeActionLabel: 'Try Blind Date · 224 live',
    vibeActionHref: '/dashboard/rooms',
    likes: 1842,
    comments: 146,
    gifts: 92,
    shares: 64,
    category: 'for-you',
  },
  {
    id: 'reel-2',
    creatorName: 'Jessica',
    handle: '@jess.malibu',
    avatar: '/images/stories/jessica.jpg',
    verified: true,
    location: 'Santa Monica · 6 km',
    caption: 'Golden hour walk before hosting tonight’s Truth or Dare lobby 🌅',
    hashtags: ['#GoldenHour', '#TruthOrDare', '#Vibes'],
    soundTitle: 'Ocean Breeze · Acoustic Mix',
    mediaImage: '/images/stories/jessica.jpg',
    vibeActionLabel: 'Join Official Chat Room',
    vibeActionHref: '/dashboard/rooms',
    likes: 964,
    comments: 82,
    gifts: 47,
    shares: 31,
    category: 'nearby',
  },
  {
    id: 'reel-3',
    creatorName: 'Royal Lounge',
    handle: '@royallounge.fm',
    avatar: '/images/stories/sofia.jpg',
    verified: true,
    location: 'Global Stage',
    caption: 'When the whole live room dropped golden crowns during the final chorus 👑',
    hashtags: ['#HostRoom', '#LiveMusic', '#OChatStage'],
    soundTitle: 'Evening Piano & Poetry · Live',
    mediaImage: '/images/live-room.png',
    vibeActionLabel: 'Enter Live Stage · 1,248',
    vibeActionHref: '/dashboard/rooms',
    likes: 3420,
    comments: 312,
    gifts: 285,
    shares: 190,
    category: 'live-clips',
  },
  {
    id: 'reel-4',
    creatorName: 'Scarlett',
    handle: '@scarlett.vibe',
    avatar: '/images/stories/scarlett.jpg',
    verified: true,
    location: 'Downtown · 3 km',
    caption: 'Undefeated 5-game streak in Quick Ludo — who wants the rematch? 🎲',
    hashtags: ['#QuickLudo', '#GameParty', '#OChatGames'],
    soundTitle: 'Neon Arcade · Beat Drop',
    mediaImage: '/images/stories/scarlett.jpg',
    vibeActionLabel: 'Join Game Party Room',
    vibeActionHref: '/dashboard/rooms',
    likes: 1290,
    comments: 109,
    gifts: 63,
    shares: 45,
    category: 'for-you',
  },
]

export type CreatorFeedTab = 'events' | 'missions' | 'featured' | 'following'

export type CreatorLiveCard = {
  id: string
  creatorName: string
  handle: string
  avatar: string
  thumbnail: string
  title: string
  viewers: string
  section: 'featured' | 'new' | 'trending'
  tab: CreatorFeedTab
}

export const creatorLiveCards: CreatorLiveCard[] = [
  {
    id: 'c-feat-1',
    creatorName: 'Jessica',
    handle: 'jess.malibu',
    avatar: '/images/stories/jessica.jpg',
    thumbnail: '/images/stories/jessica.jpg',
    title: 'Sunset chat',
    viewers: '3,150',
    section: 'featured',
    tab: 'featured',
  },
  {
    id: 'c-feat-2',
    creatorName: 'Micheal',
    handle: 'mike.live',
    avatar: '/images/stories/micheal.jpg',
    thumbnail: '/images/stories/micheal.jpg',
    title: 'Late Ludo',
    viewers: '2,480',
    section: 'featured',
    tab: 'featured',
  },
  {
    id: 'c-new-1',
    creatorName: 'Amara',
    handle: 'amara.live',
    avatar: '/images/stories/amara.jpg',
    thumbnail: '/images/blind-date-bg.jpg',
    title: 'Chat',
    viewers: '3,150',
    section: 'new',
    tab: 'featured',
  },
  {
    id: 'c-new-2',
    creatorName: 'Sofia',
    handle: 'sofia.fm',
    avatar: '/images/stories/sofia.jpg',
    thumbnail: '/images/stories/sofia.jpg',
    title: 'Good morning',
    viewers: '1,840',
    section: 'new',
    tab: 'featured',
  },
  {
    id: 'c-trend-1',
    creatorName: 'Jonah',
    handle: 'jonah.live',
    avatar: '/images/stories/jonah.jpg',
    thumbnail: '/images/stories/jonah.jpg',
    title: 'Acoustic jam',
    viewers: '1,223',
    section: 'trending',
    tab: 'featured',
  },
  {
    id: 'c-trend-2',
    creatorName: 'Scarlett',
    handle: 'scarlett.vibe',
    avatar: '/images/stories/scarlett.jpg',
    thumbnail: '/images/stories/scarlett.jpg',
    title: 'Just chatting',
    viewers: '2,095',
    section: 'trending',
    tab: 'featured',
  },
  {
    id: 'c-trend-3',
    creatorName: 'Royal Lounge',
    handle: 'royallounge',
    avatar: '/images/stories/amara.jpg',
    thumbnail: '/images/live-room.png',
    title: 'Piano & poetry',
    viewers: '4,610',
    section: 'trending',
    tab: 'events',
  },
  {
    id: 'c-trend-4',
    creatorName: 'Gift Royale',
    handle: 'ochat.vip',
    avatar: '/images/stories/sofia.jpg',
    thumbnail: '/images/gift-showcase.png',
    title: 'Crown mission',
    viewers: '1,910',
    section: 'trending',
    tab: 'missions',
  },
]
