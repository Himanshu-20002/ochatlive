export type SeatGender = 'boy' | 'girl'

export type PartySeat = {
  id: string
  seatNumber: number
  occupant?: {
    userId?: string
    name: string
    avatar: string
    gender: SeatGender
    officialTier?: string
    isSpeaking?: boolean
    isMuted?: boolean
    isCurrentUser?: boolean
  }
}

export type RoomChatMessage = {
  id: string
  author: string
  text: string
  isSystem?: boolean
  gender?: SeatGender
}

export type RoomMiniGame = {
  id: string
  title: string
  emoji: string
  players: string
  status: string
}

export type RoomGiftItem = {
  id: string
  name: string
  emoji: string
  coins: number
}

export const THRONE_IMAGES: Record<SeatGender, string> = {
  boy: '/images/rooms/throne-purple.webp',
  girl: '/images/rooms/throne-pink.webp',
}

export const gamePartyRoomMeta = {
  title: 'Game Party',
  roomId: '2001',
  liveCount: '1,248',
  avatar: '/images/rooms/game-party-room.jpg',
}

export const initialPartySeats: PartySeat[] = [
  { id: 'seat-1', seatNumber: 1, occupant: { name: 'Priya', avatar: '/images/stories/jessica.jpg', gender: 'girl', isSpeaking: true } },
  { id: 'seat-2', seatNumber: 2, occupant: { name: 'Aarav', avatar: '/images/stories/micheal.jpg', gender: 'boy' } },
  { id: 'seat-3', seatNumber: 3, occupant: { name: 'Ananya', avatar: '/images/stories/amara.jpg', gender: 'girl' } },
  { id: 'seat-4', seatNumber: 4, occupant: { name: 'Vihaan', avatar: '/images/stories/jonah.jpg', gender: 'boy', isSpeaking: true } },
  { id: 'seat-5', seatNumber: 5, occupant: { name: 'Sneha', avatar: '/images/stories/sofia.jpg', gender: 'girl' } },

  { id: 'seat-6', seatNumber: 6, occupant: { name: 'Rohan', avatar: '/images/stories/micheal.jpg', gender: 'boy' } },
  { id: 'seat-7', seatNumber: 7, occupant: { name: 'Maya', avatar: '/images/stories/scarlett.jpg', gender: 'girl' } },
  { id: 'seat-8', seatNumber: 8, occupant: { name: 'Rudra', avatar: '/images/stories/jonah.jpg', gender: 'boy' } },
  { id: 'seat-9', seatNumber: 9, occupant: { name: 'Diya', avatar: '/images/stories/jessica.jpg', gender: 'girl' } },
  { id: 'seat-10', seatNumber: 10, occupant: { name: 'Kabir', avatar: '/images/stories/micheal.jpg', gender: 'boy', isMuted: true } },

  { id: 'seat-11', seatNumber: 11, occupant: { name: 'Tanvi', avatar: '/images/stories/sofia.jpg', gender: 'girl' } },
  { id: 'seat-12', seatNumber: 12, occupant: { name: 'Arjun', avatar: '/images/stories/jonah.jpg', gender: 'boy' } },
  { id: 'seat-13', seatNumber: 13, occupant: { name: 'Riya', avatar: '/images/stories/amara.jpg', gender: 'girl', isSpeaking: true } },
  { id: 'seat-14', seatNumber: 14, occupant: undefined },
  { id: 'seat-15', seatNumber: 15, occupant: { name: 'Ishqi', avatar: '/images/stories/scarlett.jpg', gender: 'girl' } },

  { id: 'seat-16', seatNumber: 16, occupant: { name: 'Aditya', avatar: '/images/stories/micheal.jpg', gender: 'boy' } },
  { id: 'seat-17', seatNumber: 17, occupant: { name: 'Kiara', avatar: '/images/stories/jessica.jpg', gender: 'girl' } },
  { id: 'seat-18', seatNumber: 18, occupant: undefined },
  { id: 'seat-19', seatNumber: 19, occupant: { name: 'Neha', avatar: '/images/stories/sofia.jpg', gender: 'girl', isMuted: true } },
  { id: 'seat-20', seatNumber: 20, occupant: undefined },
]

export const initialRoomChatMessages: RoomChatMessage[] = [
  { id: 'rc-1', author: 'OChat', text: 'Welcome to Game Party! Tap any empty seat to pick your throne.', isSystem: true },
  { id: 'rc-2', author: 'Vihaan', text: 'Quick Ludo Round 2 starting in 30s! 🎲', gender: 'boy' },
  { id: 'rc-3', author: 'Priya', text: 'Save me a spot on the next table!', gender: 'girl' },
  { id: 'rc-4', author: 'Riya', text: 'Drop a rose if you are ready 🌹', gender: 'girl' },
]

export const roomMiniGames: RoomMiniGame[] = [
  { id: 'ludo', title: 'Quick Ludo', emoji: '🎲', players: '4/4 playing', status: 'Round 2' },
  { id: 'tod', title: 'Truth or Dare', emoji: '⚡', players: '6 playing', status: 'Live' },
  { id: 'chess', title: 'Rapid Chess', emoji: '♟️', players: '2/2 playing', status: 'Open' },
]

export const roomGifts: RoomGiftItem[] = [
  { id: 'gift-rose', name: 'Velvet Rose', emoji: '🌹', coins: 20 },
  { id: 'gift-dice', name: 'Lucky Dice', emoji: '🎲', coins: 50 },
  { id: 'gift-crown', name: 'Royal Crown', emoji: '👑', coins: 150 },
  { id: 'gift-gem', name: 'Star Gem', emoji: '💎', coins: 300 },
]
