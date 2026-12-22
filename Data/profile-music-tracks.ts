import type { OChatProfileMusic } from '@/lib/auth-client'

export type PlatformMusicTrack = OChatProfileMusic & {
  mood: string
}

export const PLATFORM_MUSIC_TRACKS: PlatformMusicTrack[] = [
  {
    trackId: 'ochat-midnight-piano',
    title: 'Midnight Piano',
    artist: 'OchatLive Originals',
    mood: 'Romantic',
    coverUrl: '/images/rooms/blind-date-room.jpg',
    previewUrl: '/audio/midnight-piano.wav',
    duration: 12,
  },
  {
    trackId: 'ochat-velvet-lofi',
    title: 'Velvet Lo-Fi',
    artist: 'OchatLive Originals',
    mood: 'Lo-Fi',
    coverUrl: '/images/events/event-cafe-date.jpg',
    previewUrl: '/audio/velvet-lofi.wav',
    duration: 12,
  },
  {
    trackId: 'ochat-royal-lounge',
    title: 'Royal Lounge Harp',
    artist: 'OchatLive Originals',
    mood: 'Dreamy',
    coverUrl: '/images/rooms/official-chat-room.jpg',
    previewUrl: '/audio/royal-lounge.wav',
    duration: 12,
  },
  {
    trackId: 'ochat-sunset-rooftop',
    title: 'Sunset Rooftop',
    artist: 'OchatLive Originals',
    mood: 'Chill',
    coverUrl: '/images/live-room.png',
    previewUrl: '/audio/sunset-rooftop.wav',
    duration: 12,
  },
  {
    trackId: 'ochat-starlight-echo',
    title: 'Starlight Echo',
    artist: 'OchatLive Originals',
    mood: 'Acoustic',
    coverUrl: '/images/blind-date-bg.jpg',
    previewUrl: '/audio/starlight-echo.wav',
    duration: 12,
  },
]
