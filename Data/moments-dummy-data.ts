export type MomentVisibility = 'public' | 'followers'

export type MomentMediaKind = 'image' | 'video'

export type MomentMediaItem = {
  id: string
  kind: MomentMediaKind
  url: string
  alt?: string
  posterUrl?: string
}

export type MomentReply = {
  id: string
  authorId: string
  authorName: string
  authorAvatar: string
  isVerified?: boolean
  text: string
  createdAt: string
  likesCount: number
  isLiked: boolean
}

export type MomentComment = {
  id: string
  momentId: string
  authorId: string
  authorName: string
  authorAvatar: string
  isVerified?: boolean
  text: string
  createdAt: string
  likesCount: number
  isLiked: boolean
  replies: MomentReply[]
}

export type MomentPost = {
  id: string
  authorId: string
  authorName: string
  authorUsername?: string
  authorAvatar: string
  isVerified?: boolean
  officialTier?: 'NONE' | 'INTERNAL' | 'EXTERNAL'
  caption: string
  hashtags: string[]
  location?: string
  visibility: MomentVisibility
  media: MomentMediaItem[]
  createdAt: string
  likesCount: number
  commentsCount: number
  sharesCount: number
  isLiked: boolean
}

export type MomentShareRecipient = {
  id: string
  name: string
  username: string
  avatar: string
  lastActive: string
  isOnline: boolean
}

export const MOMENT_REPORT_REASONS = [
  'Spam or misleading content',
  'Harassment or hate speech',
  'Inappropriate or explicit media',
  'Impersonation or scam',
  'Other safety concern',
] as const

export const MOCK_SHARE_RECIPIENTS: MomentShareRecipient[] = [
  {
    id: 'user-amara',
    name: 'Amara',
    username: 'amara.vibes',
    avatar: '/images/stories/amara.jpg',
    lastActive: 'Active now',
    isOnline: true,
  },
  {
    id: 'user-jonah',
    name: 'Jonah',
    username: 'jonah.live',
    avatar: '/images/stories/jonah.jpg',
    lastActive: 'Active now',
    isOnline: true,
  },
  {
    id: 'user-scarlett',
    name: 'Scarlett',
    username: 'scarlett.sings',
    avatar: '/images/stories/scarlett.jpg',
    lastActive: '5m ago',
    isOnline: false,
  },
  {
    id: 'user-micheal',
    name: 'Micheal',
    username: 'micheal.gg',
    avatar: '/images/stories/micheal.jpg',
    lastActive: '18m ago',
    isOnline: false,
  },
  {
    id: 'user-sofia',
    name: 'Sofia',
    username: 'sofia.night',
    avatar: '/images/stories/sofia.jpg',
    lastActive: '1h ago',
    isOnline: false,
  },
]

const now = Date.now()
const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString()
const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString()

export const INITIAL_MOMENTS: MomentPost[] = [
  {
    id: 'moment-101',
    authorId: 'user-amara',
    authorName: 'Amara',
    authorUsername: 'amara.vibes',
    authorAvatar: '/images/stories/amara.jpg',
    isVerified: true,
    officialTier: 'INTERNAL',
    caption: 'Golden hour before tonight’s acoustic lounge opens. Drop by seat #3 if you want to sing! ✨🎤',
    hashtags: ['AcousticNight', 'OChatLive', 'GoldenHour'],
    location: 'Mumbai, India',
    visibility: 'public',
    media: [
      { id: 'm101-1', kind: 'image', url: '/images/events/event-cafe-date.jpg', alt: 'Twilight cafe lounge' },
      { id: 'm101-2', kind: 'image', url: '/images/live-room.png', alt: 'Live stage setup' },
      { id: 'm101-3', kind: 'image', url: '/images/gift-showcase.png', alt: 'Royal gift stage' },
    ],
    createdAt: minsAgo(12),
    likesCount: 148,
    commentsCount: 3,
    sharesCount: 19,
    isLiked: false,
  },
  {
    id: 'moment-102',
    authorId: 'user-jonah',
    authorName: 'Jonah',
    authorUsername: 'jonah.live',
    authorAvatar: '/images/stories/jonah.jpg',
    isVerified: true,
    officialTier: 'EXTERNAL',
    caption: 'Quick backstage clip before our 20-seat Ludo tournament kicks off tonight 🎮🔥',
    hashtags: ['GameParty', 'QuickLudo', 'LiveStage'],
    location: 'Bengaluru, India',
    visibility: 'public',
    media: [
      {
        id: 'm102-1',
        kind: 'video',
        url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
        posterUrl: '/images/rooms/game-party-room.jpg',
        alt: 'Game party backstage clip',
      },
    ],
    createdAt: minsAgo(38),
    likesCount: 94,
    commentsCount: 2,
    sharesCount: 11,
    isLiked: true,
  },
  {
    id: 'moment-103',
    authorId: 'user-scarlett',
    authorName: 'Scarlett',
    authorUsername: 'scarlett.sings',
    authorAvatar: '/images/stories/scarlett.jpg',
    isVerified: true,
    caption: 'Rooftop breeze and late-night voice notes. What’s on your playlist tonight? 🎧💜',
    hashtags: ['MidnightVibes', 'Playlist', 'VoiceChat'],
    location: 'New Delhi, India',
    visibility: 'public',
    media: [
      { id: 'm103-1', kind: 'image', url: '/images/events/event-blind-date.jpg', alt: 'Rooftop twilight view' },
    ],
    createdAt: hoursAgo(2),
    likesCount: 215,
    commentsCount: 1,
    sharesCount: 27,
    isLiked: false,
  },
  {
    id: 'moment-104',
    authorId: 'user-micheal',
    authorName: 'Micheal',
    authorUsername: 'micheal.gg',
    authorAvatar: '/images/stories/micheal.jpg',
    caption: 'Royal Palace room looking unreal tonight with the new twilight theme 👑',
    hashtags: ['RoyalPalace', 'OChat', 'Weekend'],
    visibility: 'public',
    media: [
      { id: 'm104-1', kind: 'image', url: '/images/rooms/official-chat-room.jpg', alt: 'Official royal palace' },
      { id: 'm104-2', kind: 'image', url: '/images/rooms/game-party-room.jpg', alt: 'Game party thrones' },
    ],
    createdAt: hoursAgo(4),
    likesCount: 67,
    commentsCount: 1,
    sharesCount: 5,
    isLiked: false,
  },
  {
    id: 'moment-105',
    authorId: 'user-sofia',
    authorName: 'Sofia',
    authorUsername: 'sofia.night',
    authorAvatar: '/images/stories/sofia.jpg',
    caption: 'Weekend gift royale rewards are live! Good luck to everyone climbing the board 🏆✨',
    hashtags: ['GiftRoyale', 'Creators'],
    location: 'Pune, India',
    visibility: 'public',
    media: [
      { id: 'm105-1', kind: 'image', url: '/images/gift-showcase.png', alt: 'Weekend gift showcase' },
    ],
    createdAt: hoursAgo(6),
    likesCount: 183,
    commentsCount: 0,
    sharesCount: 14,
    isLiked: false,
  },
  {
    id: 'moment-106',
    authorId: 'user-jessica',
    authorName: 'Jessica',
    authorUsername: 'jessica.m',
    authorAvatar: '/images/stories/jessica.jpg',
    caption: 'Cozy Sunday coffee & catching up with friends in the lounge ☕🌸',
    hashtags: ['SundayChill', 'CoffeeTime'],
    location: 'Hyderabad, India',
    visibility: 'public',
    media: [
      { id: 'm106-1', kind: 'image', url: '/images/stories/jessica.jpg', alt: 'Sunday portrait' },
      { id: 'm106-2', kind: 'image', url: '/images/events/event-cafe-date.jpg', alt: 'Cafe lights' },
    ],
    createdAt: hoursAgo(9),
    likesCount: 112,
    commentsCount: 0,
    sharesCount: 8,
    isLiked: false,
  },
  {
    id: 'moment-107',
    authorId: 'user-amara',
    authorName: 'Amara',
    authorUsername: 'amara.vibes',
    authorAvatar: '/images/stories/amara.jpg',
    isVerified: true,
    officialTier: 'INTERNAL',
    caption: 'Behind the scenes testing new stage lighting for Friday’s Star Host Festival 🌟',
    hashtags: ['StarHost', 'BehindTheScenes'],
    visibility: 'followers',
    media: [
      { id: 'm107-1', kind: 'image', url: '/images/live-room.png', alt: 'Stage lights' },
    ],
    createdAt: hoursAgo(14),
    likesCount: 79,
    commentsCount: 0,
    sharesCount: 4,
    isLiked: false,
  },
  {
    id: 'moment-108',
    authorId: 'user-jonah',
    authorName: 'Jonah',
    authorUsername: 'jonah.live',
    authorAvatar: '/images/stories/jonah.jpg',
    isVerified: true,
    officialTier: 'EXTERNAL',
    caption: 'Chess & chill tonight—who wants next? ♟️',
    hashtags: ['Chess', 'NightOwl'],
    visibility: 'public',
    media: [
      { id: 'm108-1', kind: 'image', url: '/images/rooms/game-party-room.jpg', alt: 'Game party room' },
    ],
    createdAt: hoursAgo(20),
    likesCount: 54,
    commentsCount: 0,
    sharesCount: 2,
    isLiked: false,
  },
  {
    id: 'moment-109',
    authorId: 'user-scarlett',
    authorName: 'Scarlett',
    authorUsername: 'scarlett.sings',
    authorAvatar: '/images/stories/scarlett.jpg',
    isVerified: true,
    caption: 'Thank you all for 1,000+ listeners in last night’s poetry session! 💫',
    hashtags: ['Grateful', 'PoetryNight', 'OChatFamily'],
    visibility: 'public',
    media: [
      { id: 'm109-1', kind: 'image', url: '/images/rooms/blind-date-room.jpg', alt: 'Twilight room' },
    ],
    createdAt: hoursAgo(28),
    likesCount: 304,
    commentsCount: 0,
    sharesCount: 31,
    isLiked: true,
  },
  {
    id: 'moment-110',
    authorId: 'user-sofia',
    authorName: 'Sofia',
    authorUsername: 'sofia.night',
    authorAvatar: '/images/stories/sofia.jpg',
    caption: 'New week, fresh energy. Let’s make some memories on OChat ✨',
    hashtags: ['NewWeek', 'GoodVibes'],
    visibility: 'public',
    media: [
      { id: 'm110-1', kind: 'image', url: '/images/events/event-security.jpg', alt: 'City night glow' },
    ],
    createdAt: hoursAgo(36),
    likesCount: 89,
    commentsCount: 0,
    sharesCount: 6,
    isLiked: false,
  },
]

export const INITIAL_MOMENT_COMMENTS: Record<string, MomentComment[]> = {
  'moment-101': [
    {
      id: 'c-101-1',
      momentId: 'moment-101',
      authorId: 'user-jonah',
      authorName: 'Jonah',
      authorAvatar: '/images/stories/jonah.jpg',
      isVerified: true,
      text: 'Saving seat #3 right now! 🔥',
      createdAt: minsAgo(9),
      likesCount: 12,
      isLiked: false,
      replies: [
        {
          id: 'r-101-1',
          authorId: 'user-amara',
          authorName: 'Amara',
          authorAvatar: '/images/stories/amara.jpg',
          isVerified: true,
          text: 'See you on stage in 10 mins!',
          createdAt: minsAgo(6),
          likesCount: 4,
          isLiked: true,
        },
      ],
    },
    {
      id: 'c-101-2',
      momentId: 'moment-101',
      authorId: 'user-scarlett',
      authorName: 'Scarlett',
      authorAvatar: '/images/stories/scarlett.jpg',
      isVerified: true,
      text: 'That lighting looks so cozy ✨',
      createdAt: minsAgo(4),
      likesCount: 5,
      isLiked: false,
      replies: [],
    },
  ],
  'moment-102': [
    {
      id: 'c-102-1',
      momentId: 'moment-102',
      authorId: 'user-micheal',
      authorName: 'Micheal',
      authorAvatar: '/images/stories/micheal.jpg',
      text: 'Ready to defend my Ludo streak 🏆',
      createdAt: minsAgo(20),
      likesCount: 7,
      isLiked: false,
      replies: [
        {
          id: 'r-102-1',
          authorId: 'user-jonah',
          authorName: 'Jonah',
          authorAvatar: '/images/stories/jonah.jpg',
          isVerified: true,
          text: 'Bring it on! 😎',
          createdAt: minsAgo(15),
          likesCount: 3,
          isLiked: false,
        },
      ],
    },
  ],
  'moment-103': [
    {
      id: 'c-103-1',
      momentId: 'moment-103',
      authorId: 'user-sofia',
      authorName: 'Sofia',
      authorAvatar: '/images/stories/sofia.jpg',
      text: 'Lo-fi & rain sounds all night 🌧️💜',
      createdAt: hoursAgo(1),
      likesCount: 9,
      isLiked: false,
      replies: [],
    },
  ],
  'moment-104': [
    {
      id: 'c-104-1',
      momentId: 'moment-104',
      authorId: 'user-amara',
      authorName: 'Amara',
      authorAvatar: '/images/stories/amara.jpg',
      isVerified: true,
      text: 'Love the new twilight palette!',
      createdAt: hoursAgo(3),
      likesCount: 6,
      isLiked: false,
      replies: [],
    },
  ],
}
