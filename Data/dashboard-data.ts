export type DashboardTone = 'lavender' | 'blush' | 'plum' | 'gold'

export type DashboardStory = {
  name: string
  initial: string
  tone: DashboardTone
}

export type DashboardRoom = {
  id: string
  title: string
  host: string
  hostInitial: string
  hostTone: DashboardTone
  listeners: number
  tags: string[]
}

export type DashboardPerson = {
  name: string
  initial: string
  tone: DashboardTone
  interests: string
  mutualConnections: number
}

export type DashboardConversation = {
  name: string
  initial: string
  tone: DashboardTone
  preview: string
  time: string
  unread: number
  online: boolean
}

export type DashboardStat = {
  label: string
  value: string
}

export const dashboardStories: DashboardStory[] = [
  { name: 'Sofia', initial: 'S', tone: 'blush' },
  { name: 'Jonah', initial: 'J', tone: 'lavender' },
  { name: 'Mira', initial: 'M', tone: 'gold' },
  { name: 'Leo', initial: 'L', tone: 'plum' },
  { name: 'Noor', initial: 'N', tone: 'blush' },
]

export const featuredRoom: DashboardRoom = {
  id: 'piano-poetry',
  title: 'Evening piano and poetry',
  host: 'Kai',
  hostInitial: 'K',
  hostTone: 'plum',
  listeners: 128,
  tags: ['Music', 'Poetry'],
}

export const dashboardRooms: DashboardRoom[] = [
  featuredRoom,
  {
    id: 'board-night',
    title: 'Board game night',
    host: 'Noor',
    hostInitial: 'N',
    hostTone: 'gold',
    listeners: 64,
    tags: ['Games', 'Friends'],
  },
  {
    id: 'coffee-talk',
    title: 'Coffee and city stories',
    host: 'Amara',
    hostInitial: 'A',
    hostTone: 'lavender',
    listeners: 39,
    tags: ['Talk', 'Travel'],
  },
]

export const suggestedPeople: DashboardPerson[] = [
  {
    name: 'Jonah',
    initial: 'J',
    tone: 'lavender',
    interests: 'Live music and board games',
    mutualConnections: 4,
  },
  {
    name: 'Sofia',
    initial: 'S',
    tone: 'blush',
    interests: 'Photography and late-night films',
    mutualConnections: 2,
  },
  {
    name: 'Leo',
    initial: 'L',
    tone: 'plum',
    interests: 'Cooking, running and podcasts',
    mutualConnections: 7,
  },
]

export const dashboardConversations: DashboardConversation[] = [
  {
    name: 'Sofia',
    initial: 'S',
    tone: 'blush',
    preview: 'Yes, let us do it. Next room?',
    time: '2m',
    unread: 2,
    online: true,
  },
  {
    name: 'Jonah',
    initial: 'J',
    tone: 'lavender',
    preview: 'Game lobby at nine?',
    time: '18m',
    unread: 0,
    online: true,
  },
  {
    name: 'Mira',
    initial: 'M',
    tone: 'gold',
    preview: 'Thanks for the rose!',
    time: '1h',
    unread: 1,
    online: false,
  },
  {
    name: 'Leo',
    initial: 'L',
    tone: 'plum',
    preview: 'Sent you a voice note',
    time: 'Yesterday',
    unread: 0,
    online: false,
  },
]

export const profileStats: DashboardStat[] = [
  { label: 'Connections', value: '128' },
  { label: 'Rooms hosted', value: '14' },
  { label: 'Games won', value: '32' },
]

export const profileInterests: string[] = ['Live music', 'Board games', 'Coffee dates', 'Poetry', 'Travel']
