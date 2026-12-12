import type { DashboardStory, DashboardTone } from './dashboard-data'

export type FloatingUser = {
  id: string
  name: string
  initial: string
  tone: DashboardTone
  left: string
  duration: string
  delay: string
  size: 'sm' | 'md' | 'lg'
}

export type GlobalChatSnippet = {
  id: string
  location: string
  distance: string
  author: string
  initial: string
  tone: DashboardTone
  text: string
}

export type HotGame = {
  id: string
  title: string
  subtitle: string
  gradient: string
  accent: string
  href?: string
}

export type FeedPollOption = {
  id: string
  label: string
  votes: number
}

export type FeedPost = {
  id: string
  kind: 'poll' | 'text' | 'live-right' | 'live-left'
  author: string
  initial: string
  tone: DashboardTone
  verified?: boolean
  meta: string
  caption?: string
  pollOptions?: FeedPollOption[]
  liveTitle?: string
  liveImage?: string
  likes: number
  comments: number
  hasFlame?: boolean
  category: 'for-you' | 'following'
}

export type RisingHeart = {
  id: string
  right: string
  bottom: string
  size: string
  duration: string
  delay: string
}

export type SuperChatItem = {
  id: string
  name: string
  initial: string
  tone: DashboardTone
  message: string
  durationSeconds: number
  initialRemaining: number
}

export const superChats: SuperChatItem[] = [
  {
    id: 'sc-1',
    name: 'Liam',
    initial: 'L',
    tone: 'gold',
    message: 'Hosting a chill acoustic room in 5 mins — come say hi!',
    durationSeconds: 30,
    initialRemaining: 28,
  },
  {
    id: 'sc-2',
    name: 'Marcus',
    initial: 'M',
    tone: 'plum',
    message: 'Anyone down for Quick Ludo or Chess right now?',
    durationSeconds: 30,
    initialRemaining: 19,
  },
  {
    id: 'sc-3',
    name: 'Elena',
    initial: 'E',
    tone: 'blush',
    message: 'Just landed in Malibu! Who is awake for late coffee?',
    durationSeconds: 30,
    initialRemaining: 11,
  },
  {
    id: 'sc-4',
    name: 'Sofia',
    initial: 'S',
    tone: 'lavender',
    message: 'Blind Date lobby is warming up — join us!',
    durationSeconds: 30,
    initialRemaining: 30,
  },
  {
    id: 'sc-5',
    name: 'Noah',
    initial: 'N',
    tone: 'gold',
    message: 'Truth or Dare with 6 people — 2 spots left!',
    durationSeconds: 30,
    initialRemaining: 30,
  },
]

export const pinnedProfiles: DashboardStory[] = [
  { name: 'Liam', initial: 'L', tone: 'gold' },
  { name: 'Marcus', initial: 'M', tone: 'plum' },
  { name: 'Elena', initial: 'E', tone: 'blush' },
]

export const floatingUsers: FloatingUser[] = [
  { id: 'f1', name: 'Jessica', initial: 'J', tone: 'blush', left: '16%', duration: '13.5s', delay: '0s', size: 'md' },
  { id: 'f2', name: 'Micheal', initial: 'M', tone: 'lavender', left: '48%', duration: '15.2s', delay: '-4.2s', size: 'lg' },
  { id: 'f3', name: 'Scarlett', initial: 'S', tone: 'gold', left: '66%', duration: '12.8s', delay: '-8.1s', size: 'md' },
  { id: 'f4', name: 'Noah', initial: 'N', tone: 'plum', left: '34%', duration: '16.4s', delay: '-5.8s', size: 'sm' },
  { id: 'f5', name: 'Chloe', initial: 'C', tone: 'blush', left: '78%', duration: '14.2s', delay: '-2.6s', size: 'md' },
]

export const risingHearts: RisingHeart[] = [
  { id: 'h1', right: '14%', bottom: '18%', size: 'size-6', duration: '4.2s', delay: '0s' },
  { id: 'h2', right: '6%', bottom: '28%', size: 'size-4', duration: '5.1s', delay: '-1.4s' },
  { id: 'h3', right: '18%', bottom: '42%', size: 'size-5', duration: '4.6s', delay: '-2.6s' },
  { id: 'h4', right: '8%', bottom: '10%', size: 'size-4', duration: '3.9s', delay: '-0.8s' },
  { id: 'h5', right: '22%', bottom: '24%', size: 'size-3.5', duration: '5.4s', delay: '-3.1s' },
]

export const globalChatSnippets: GlobalChatSnippet[] = [
  {
    id: 'g1',
    location: 'MALIBU',
    distance: '20 KMS AWAY',
    author: 'Jessica',
    initial: 'J',
    tone: 'blush',
    text: 'Anyone up for late coffee?',
  },
  {
    id: 'g2',
    location: 'MALIBU',
    distance: '20 KMS AWAY',
    author: 'Liam',
    initial: 'L',
    tone: 'gold',
    text: 'Quick Ludo lobby open!',
  },
  {
    id: 'g3',
    location: 'MALIBU',
    distance: '20 KMS AWAY',
    author: 'Elena',
    initial: 'E',
    tone: 'plum',
    text: 'Sunset vibes in voice room',
  },
]

export const simulatedGlobalMessages: Omit<GlobalChatSnippet, 'id'>[] = [
  { location: 'MALIBU', distance: '12 KMS AWAY', author: 'Maya', initial: 'M', tone: 'blush', text: 'Who is playing Quick Ludo?' },
  { location: 'MALIBU', distance: '8 KMS AWAY', author: 'Noah', initial: 'N', tone: 'plum', text: 'Voice chat room is super chill rn' },
  { location: 'MALIBU', distance: '15 KMS AWAY', author: 'Scarlett', initial: 'S', tone: 'gold', text: 'Just joined Blind Date!' },
  { location: 'MALIBU', distance: '5 KMS AWAY', author: 'Leo', initial: 'L', tone: 'lavender', text: 'Rematch in Chess anyone? ♟️' },
  { location: 'MALIBU', distance: '19 KMS AWAY', author: 'Sofia', initial: 'S', tone: 'blush', text: 'Love the acoustic playlist tonight' },
  { location: 'MALIBU', distance: '9 KMS AWAY', author: 'Chloe', initial: 'C', tone: 'gold', text: 'Truth or Dare needs 2 more!' },
]

export const hotGames: HotGame[] = [
  {
    id: 'ludo',
    title: 'Quick Ludo',
    subtitle: '224 playing',
    gradient: 'from-[#1648A8] via-[#2563EB] to-[#3B82F6]',
    accent: '🎲',
  },
  {
    id: 'chess',
    title: 'Chess',
    subtitle: 'A little mystery',
    gradient: 'from-[#18181B] via-[#27272A] to-[#3F3F46]',
    accent: '♟️',
  },
  {
    id: 'fruit-ninja',
    title: 'Fruit ninja',
    subtitle: 'A little mystery',
    gradient: 'from-[#4A1238] via-[#701A52] to-[#9D174D]',
    accent: '🍉',
  },
  {
    id: 'dyno-run',
    title: 'Dyno Run',
    subtitle: 'Tap to jump & dodge!',
    gradient: 'from-[#065F46] via-[#059669] to-[#10B981]',
    accent: '🦖',
    href: '/dashboard/games/dyno-run',
  },
]

export type HomeStory = {
  name: string
  initial: string
  tone: DashboardTone
  image: string
  caption: string
}

export const currentUserStory = {
  name: 'Add Story',
  image: '/images/stories/amara.jpg',
}

export const homeStories: HomeStory[] = [
  {
    name: 'Jessica',
    initial: 'J',
    tone: 'blush',
    image: '/images/stories/jessica.jpg',
    caption: 'Sunny boardwalk afternoon in Malibu ☀️',
  },
  {
    name: 'Micheal',
    initial: 'M',
    tone: 'lavender',
    image: '/images/stories/micheal.jpg',
    caption: 'Coastal breeze before tonight’s Ludo lobby',
  },
  {
    name: 'Scarlett',
    initial: 'S',
    tone: 'gold',
    image: '/images/stories/scarlett.jpg',
    caption: 'Golden hour walk downtown ✨',
  },
  {
    name: 'Sofia',
    initial: 'S',
    tone: 'plum',
    image: '/images/stories/sofia.jpg',
    caption: 'New vinyl playlist ready for Voice chat 🎧',
  },
  {
    name: 'Jonah',
    initial: 'J',
    tone: 'blush',
    image: '/images/stories/jonah.jpg',
    caption: 'Espresso & 5-minute rapid chess ☕',
  },
]

export const feedPosts: FeedPost[] = [
  {
    id: 'p1',
    kind: 'poll',
    author: 'Maya',
    initial: 'M',
    tone: 'blush',
    verified: true,
    meta: '12 min ago · Global',
    caption: 'Settle this: the best first date?',
    pollOptions: [
      { id: 'opt-1', label: 'Coffee & a long walk', votes: 86 },
      { id: 'opt-2', label: 'Something spontaneous', votes: 40 },
    ],
    likes: 48,
    comments: 24,
    category: 'for-you',
  },
  {
    id: 'p2',
    kind: 'text',
    author: 'Leo',
    initial: 'L',
    tone: 'lavender',
    verified: true,
    meta: '24 min ago · Games',
    caption: 'Met my Ludo rival in global chat. Rematch tonight? 🎲',
    likes: 38,
    comments: 8,
    hasFlame: true,
    category: 'for-you',
  },
  {
    id: 'p3',
    kind: 'live-right',
    author: 'Leo',
    initial: 'L',
    tone: 'plum',
    verified: true,
    meta: '24 min ago · Games',
    liveTitle: 'Late night acoustic & Ludo',
    liveImage: '/images/live-room.png',
    likes: 38,
    comments: 8,
    category: 'for-you',
  },
  {
    id: 'p4',
    kind: 'live-left',
    author: 'Lily',
    initial: 'L',
    tone: 'gold',
    verified: true,
    meta: '24 min ago · Games',
    liveTitle: 'Cozy gaming & Q&A',
    liveImage: '/images/gift-showcase.png',
    likes: 38,
    comments: 8,
    category: 'for-you',
  },
  {
    id: 'p5',
    kind: 'poll',
    author: 'Sofia',
    initial: 'S',
    tone: 'blush',
    verified: true,
    meta: '18 min ago · Music',
    caption: 'What vibe for tonight’s Voice chat room?',
    pollOptions: [
      { id: 'opt-3', label: 'Acoustic & vinyl chill', votes: 54 },
      { id: 'opt-4', label: 'Late night trivia & games', votes: 37 },
    ],
    likes: 74,
    comments: 15,
    category: 'following',
  },
  {
    id: 'p6',
    kind: 'text',
    author: 'Jonah',
    initial: 'J',
    tone: 'gold',
    verified: true,
    meta: '1 hr ago · Chess',
    caption: 'Rapid 5-minute chess matches while sipping espresso. Drop your handle!',
    likes: 22,
    comments: 6,
    hasFlame: true,
    category: 'following',
  },
]
