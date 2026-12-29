import { RoomType, type Room } from '@prisma/client'
import type { FastifyReply, FastifyRequest } from 'fastify'

import { BRAND } from '../../config/brand.js'
import { prisma } from '../../db/prisma.js'

export const ALLOWED_DP_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
export const MAX_DP_BYTES = 5 * 1024 * 1024 // 5 MB
export const MAX_ROOM_EVENTS_PER_ROOM = 20
export const MAX_EVENT_DURATION_MS = 7 * 24 * 60 * 60 * 1000
export const OBJECT_ID_RE = /^[a-f\d]{24}$/i

export type OfficialRoomSeed = {
  roomCode: string
  title: string
  type: RoomType
  isOfficial: boolean
  maxSeats: number
  avatarUrl: string
  coverUrl: string
  announcement: string
  tags: string[]
  country: string
  language: string
  level: number
  xp: number
  badges: string[]
}

export const OFFICIAL_ROOM_SEEDS: OfficialRoomSeed[] = [
  {
    roomCode: '2000',
    title: `${BRAND.officialRoomName} room`,
    type: RoomType.OFFICIAL,
    isOfficial: true,
    maxSeats: 10,
    avatarUrl: '/images/rooms/official-chat-room.jpg',
    coverUrl: '/images/rooms/official-chat-room.jpg',
    announcement:
      'Welcome to the official community lounge. Keep vibes warm, respectful, and fun for everyone.',
    tags: ['Official', 'Chat', 'Music', 'Chill'],
    country: 'India',
    language: 'English / Hindi',
    level: 12,
    xp: 3450,
    badges: ['official', 'verified', 'top-lounge'],
  },
  {
    roomCode: '2001',
    title: 'Game party room',
    type: RoomType.GAME_PARTY,
    isOfficial: true,
    maxSeats: 20,
    avatarUrl: '/images/rooms/game-party-room.jpg',
    coverUrl: '/images/rooms/game-party-room.jpg',
    announcement:
      'Jump on a throne seat, challenge friends to quick mini-games, and climb the party leaderboard!',
    tags: ['Games', 'Party', 'Voice', 'Fun'],
    country: 'India',
    language: 'English / Hindi',
    level: 9,
    xp: 2150,
    badges: ['official', 'party-hub', 'active'],
  },
  {
    roomCode: '2004',
    title: 'Truth dare - Talent room',
    type: RoomType.CUSTOM,
    isOfficial: true,
    maxSeats: 12,
    avatarUrl: '/images/gift-showcase.png',
    coverUrl: '/images/gift-showcase.png',
    announcement: 'Show off your talent, spin the wheel, and enjoy friendly Truth or Dare sessions.',
    tags: ['Talent', 'Truth & Dare', 'Stage'],
    country: 'India',
    language: 'English / Hindi',
    level: 4,
    xp: 680,
    badges: ['official'],
  },
  {
    roomCode: '2006',
    title: 'Blind date room',
    type: RoomType.BLIND_DATE,
    isOfficial: true,
    maxSeats: 8,
    avatarUrl: '/images/rooms/blind-date-room.jpg',
    coverUrl: '/images/rooms/blind-date-room.jpg',
    announcement: 'Voice-first blind dating lounge. Connect through conversation first!',
    tags: ['Dating', 'Voice', 'Twilight'],
    country: 'India',
    language: 'English / Hindi',
    level: 5,
    xp: 920,
    badges: ['official'],
  },
]

export type ActiveRoomUser = {
  id: string
  name: string
  isHost: boolean
  officialTier: string
  isBanned: boolean
}

/**
 * Verifies JWT and ensures the user exists and is not banned.
 * Sends 401/403 and returns null if unauthorized.
 */
export async function requireActiveUser(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<ActiveRoomUser | null> {
  let decoded: { sub: string }
  try {
    decoded = await request.jwtVerify<{ sub: string }>()
  } catch {
    await reply.code(401).send({ error: 'Unauthorized' })
    return null
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
    select: { id: true, name: true, isHost: true, officialTier: true, isBanned: true },
  })
  if (!user || user.isBanned) {
    await reply.code(401).send({ error: 'Unauthorized' })
    return null
  }
  return user
}

export async function getOptionalUserId(request: FastifyRequest): Promise<string | null> {
  const authHeader = request.headers.authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null
  try {
    const decoded = await request.jwtVerify<{ sub: string }>()
    return decoded?.sub ?? null
  } catch {
    return null
  }
}

export function isDefaultInternalAdminRoom(room: { type: RoomType }): boolean {
  return room.type === RoomType.OFFICIAL || room.type === RoomType.GAME_PARTY
}

export function canManageRoomEvents(
  user: { id: string; isHost?: boolean; officialTier: string; isBanned?: boolean } | null,
  room: { hostId: string | null },
): boolean {
  if (!user || user.isBanned) return false
  return (
    room.hostId === user.id ||
    Boolean(user.isHost) ||
    user.officialTier === 'INTERNAL' ||
    user.officialTier === 'EXTERNAL'
  )
}

export function computeEventStatus(
  startsAt: Date,
  endsAt: Date,
  nowMs = Date.now(),
): 'LIVE' | 'UPCOMING' | 'ENDED' {
  const s = startsAt.getTime()
  const e = endsAt.getTime()
  if (nowMs >= s && nowMs <= e) return 'LIVE'
  if (nowMs < s) return 'UPCOMING'
  return 'ENDED'
}

export function sanitizeRoomImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('/')) {
    return trimmed.startsWith('//') ? null : trimmed.slice(0, 500)
  }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed.slice(0, 500)
    }
  } catch {
    return null
  }
  return null
}

export async function ensureRoomByCode(roomCode: string): Promise<Room | null> {
  const existing = await prisma.room.findUnique({ where: { roomCode } })
  if (existing) return existing

  const seed = OFFICIAL_ROOM_SEEDS.find((item) => item.roomCode === roomCode)
  if (!seed) return null

  return prisma.room.upsert({
    where: { roomCode: seed.roomCode },
    update: {},
    create: {
      roomCode: seed.roomCode,
      title: seed.title,
      type: seed.type,
      isOfficial: seed.isOfficial,
      maxSeats: seed.maxSeats,
      avatarUrl: seed.avatarUrl,
      coverUrl: seed.coverUrl,
      announcement: seed.announcement,
      tags: seed.tags,
      country: seed.country,
      language: seed.language,
      level: seed.level,
      xp: seed.xp,
      badges: seed.badges,
      followersCount: 0,
      isLive: true,
    },
  })
}

/**
 * Batch-fetches all official rooms in 1 query (and upserts only missing seeds),
 * avoiding N+1 lookups on `GET /api/v1/rooms`.
 */
export async function ensureOfficialRoomsBatch(): Promise<Map<string, Room>> {
  const seedCodes = OFFICIAL_ROOM_SEEDS.map((s) => s.roomCode)
  const existing = await prisma.room.findMany({
    where: { roomCode: { in: seedCodes } },
  })
  const byCode = new Map<string, Room>(existing.map((r) => [r.roomCode, r]))

  const missing = OFFICIAL_ROOM_SEEDS.filter((s) => !byCode.has(s.roomCode))
  if (missing.length > 0) {
    const created = await Promise.all(
      missing.map((seed) =>
        prisma.room.upsert({
          where: { roomCode: seed.roomCode },
          update: {},
          create: {
            roomCode: seed.roomCode,
            title: seed.title,
            type: seed.type,
            isOfficial: seed.isOfficial,
            maxSeats: seed.maxSeats,
            avatarUrl: seed.avatarUrl,
            coverUrl: seed.coverUrl,
            announcement: seed.announcement,
            tags: seed.tags,
            country: seed.country,
            language: seed.language,
            level: seed.level,
            xp: seed.xp,
            badges: seed.badges,
            followersCount: 0,
            isLive: true,
          },
        }),
      ),
    )
    for (const r of created) byCode.set(r.roomCode, r)
  }

  return byCode
}

export async function getSerializedRoomEvents(roomId: string, viewerUserId: string | null) {
  const rows = await prisma.roomEvent.findMany({
    where: { roomId, isCancelled: false },
    orderBy: [{ startsAt: 'asc' }],
    take: MAX_ROOM_EVENTS_PER_ROOM,
  })

  const attendingSet = new Set<string>()
  if (viewerUserId && rows.length > 0) {
    const attendees = await prisma.roomEventAttendee.findMany({
      where: {
        userId: viewerUserId,
        eventId: { in: rows.map((r) => r.id) },
      },
      select: { eventId: true },
    })
    for (const a of attendees) attendingSet.add(a.eventId)
  }

  const nowMs = Date.now()
  const mapped = rows.map((evt) => ({
    id: evt.id,
    roomId: evt.roomId,
    creatorId: evt.creatorId,
    title: evt.title,
    subtitle: evt.subtitle ?? '',
    imageUrl: evt.imageUrl ?? null,
    tag: evt.tag,
    startsAt: evt.startsAt.toISOString(),
    endsAt: evt.endsAt.toISOString(),
    status: computeEventStatus(evt.startsAt, evt.endsAt, nowMs),
    attendeesCount: Math.max(0, evt.attendeesCount),
    giftsCoinsTotal: Math.max(0, evt.giftsCoinsTotal),
    giftsCount: Math.max(0, evt.giftsCount),
    isAttending: attendingSet.has(evt.id),
    createdAt: evt.createdAt.toISOString(),
  }))

  const rank: Record<'LIVE' | 'UPCOMING' | 'ENDED', number> = { LIVE: 0, UPCOMING: 1, ENDED: 2 }
  mapped.sort((a, b) => rank[a.status] - rank[b.status])
  return mapped
}
