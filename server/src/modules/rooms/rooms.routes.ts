import { RoomType } from '@prisma/client'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { AccessToken } from 'livekit-server-sdk'

import { BRAND } from '../../config/brand.js'
import { env } from '../../config/env.js'
import { prisma } from '../../db/prisma.js'
import {
  broadcastRoomThemeUpdated,
  clearRoomChatMessages,
  getLivePresenceSnapshot,
} from '../../sockets/index.js'
import { uploadPhotoToStorage } from '../photos/photo-storage.js'

const ALLOWED_DP_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
const MAX_DP_BYTES = 5 * 1024 * 1024 // 5 MB

const VALID_ROOM_THEMES = new Set([
  'royal-twilight',
  'midnight-velvet',
  'rose-lounge',
  'emerald-aurora',
  'amber-palace',
  'ocean-neon',
])

type OfficialRoomSeed = {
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

const OFFICIAL_ROOM_SEEDS: OfficialRoomSeed[] = [
  {
    roomCode: '2000',
    title: `${BRAND.officialRoomName} room`,
    type: RoomType.OFFICIAL,
    isOfficial: true,
    maxSeats: 10,
    avatarUrl: '/images/rooms/official-chat-room.jpg',
    coverUrl: '/images/rooms/official-chat-room.jpg',
    announcement: 'Welcome to the official community lounge. Keep vibes warm, respectful, and fun for everyone.',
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
    announcement: 'Jump on a throne seat, challenge friends to quick mini-games, and climb the party leaderboard!',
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

const ROOM_EVENTS_BY_CODE: Record<
  string,
  Array<{ id: string; title: string; subtitle: string; tag: string; timeLabel: string }>
> = {
  '2000': [
    {
      id: 'evt-off-1',
      title: 'Royal Welcome Hour',
      subtitle: 'Meet new members, grab a VIP seat, and earn bonus community XP.',
      tag: 'DAILY',
      timeLabel: '8:00 PM IST',
    },
    {
      id: 'evt-off-2',
      title: 'Acoustic & Poetry Night',
      subtitle: 'Live mic sessions hosted by featured OChat creators.',
      tag: 'WEEKEND',
      timeLabel: 'Sat · 9:30 PM',
    },
  ],
  '2001': [
    {
      id: 'evt-gp-1',
      title: 'Quick Ludo Showdown',
      subtitle: '20-seat knockout lobby with surprise gift drops for winners.',
      tag: 'LIVE SERIES',
      timeLabel: '9:00 PM IST',
    },
    {
      id: 'evt-gp-2',
      title: 'Midnight Trivia Blitz',
      subtitle: 'Fast-paced music & pop culture rounds right from your throne seat.',
      tag: 'TONIGHT',
      timeLabel: '11:00 PM IST',
    },
  ],
}

function getNextLevelXp(level: number): number {
  return Math.max(1, level) * 500
}

function sanitizeRoomImageUrl(raw: unknown): string | null {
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

async function getOptionalUserId(request: FastifyRequest): Promise<string | null> {
  const authHeader = request.headers.authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null
  try {
    const decoded = await request.jwtVerify<{ sub: string }>()
    return decoded?.sub ?? null
  } catch {
    return null
  }
}

async function ensureRoomByCode(roomCode: string) {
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

async function buildRoomProfileResponse(roomCode: string, viewerUserId: string | null) {
  const room = await ensureRoomByCode(roomCode)
  if (!room) return null

  const presence = getLivePresenceSnapshot()
  const liveCount = presence.rooms[room.roomCode]?.liveCount ?? 0

  const [host, followRecord, viewerUser] = await Promise.all([
    room.hostId
      ? prisma.user.findUnique({
          where: { id: room.hostId },
          select: {
            id: true,
            numericId: true,
            name: true,
            avatarUrl: true,
            officialTier: true,
            level: true,
          },
        })
      : Promise.resolve(null),
    viewerUserId
      ? prisma.roomFollow.findUnique({
          where: {
            roomId_userId: {
              roomId: room.id,
              userId: viewerUserId,
            },
          },
          select: { id: true },
        })
      : Promise.resolve(null),
    viewerUserId
      ? prisma.user.findUnique({
          where: { id: viewerUserId },
          select: { officialTier: true, isBanned: true },
        })
      : Promise.resolve(null),
  ])

  const canEdit = Boolean(
    viewerUser &&
      !viewerUser.isBanned &&
      (viewerUser.officialTier === 'INTERNAL' || viewerUser.officialTier === 'EXTERNAL'),
  )
  const canEditDp = Boolean(
    viewerUser && !viewerUser.isBanned && viewerUser.officialTier === 'INTERNAL',
  )

  return {
    id: room.id,
    roomCode: room.roomCode,
    title: room.title,
    type: room.type,
    isOfficial: room.isOfficial,
    avatarUrl: room.avatarUrl ?? '/images/ochat-logo.png',
    coverUrl: room.coverUrl ?? room.avatarUrl ?? '/images/ochat-logo.png',
    announcement: room.announcement ?? '',
    tags: room.tags,
    country: room.country,
    language: room.language,
    level: room.level,
    xp: room.xp,
    nextLevelXp: getNextLevelXp(room.level),
    followersCount: Math.max(0, room.followersCount),
    liveCount,
    badges: room.badges,
    theme: room.theme || 'royal-twilight',
    maxSeats: room.maxSeats,
    isLive: room.isLive,
    createdAt: room.createdAt.toISOString(),
    updatedAt: room.updatedAt.toISOString(),
    host: host
      ? {
          id: host.id,
          numericId: host.numericId,
          name: host.name,
          avatarUrl: host.avatarUrl ?? '/images/ochat-logo.png',
          officialTier: host.officialTier,
          level: host.level,
        }
      : null,
    isFollowed: Boolean(followRecord),
    canEdit,
    canEditDp,
    events: ROOM_EVENTS_BY_CODE[room.roomCode] ?? [],
  }
}

export async function roomsRoutes(app: FastifyInstance) {
  app.get('/api/v1/rooms/live', async () => {
    return getLivePresenceSnapshot()
  })

  app.get('/api/v1/rooms', async () => {
    const presence = getLivePresenceSnapshot()
    const rooms = await Promise.all(
      OFFICIAL_ROOM_SEEDS.map(async (seed) => {
        const dbRoom = await ensureRoomByCode(seed.roomCode)
        return {
          roomCode: seed.roomCode,
          title: dbRoom?.title ?? seed.title,
          type: dbRoom?.type ?? seed.type,
          isOfficial: dbRoom?.isOfficial ?? seed.isOfficial,
          maxSeats: dbRoom?.maxSeats ?? seed.maxSeats,
          avatarUrl: dbRoom?.avatarUrl ?? seed.avatarUrl,
          tags: dbRoom?.tags ?? seed.tags,
          level: dbRoom?.level ?? seed.level,
          followersCount: Math.max(0, dbRoom?.followersCount ?? 0),
          liveCount: presence.rooms[seed.roomCode]?.liveCount ?? 0,
        }
      }),
    )
    return { rooms }
  })

  app.get<{ Params: { roomCode: string } }>('/api/v1/rooms/:roomCode', async (request, reply) => {
    const viewerUserId = await getOptionalUserId(request)
    const room = await buildRoomProfileResponse(request.params.roomCode.trim(), viewerUserId)
    if (!room) {
      return reply.code(404).send({ error: 'Room not found' })
    }
    return { room }
  })

  app.get<{
    Params: { roomCode: string }
    Querystring: { limit?: string; cursor?: string }
  }>('/api/v1/rooms/:roomCode/followers', async (request, reply) => {
    const room = await ensureRoomByCode(request.params.roomCode.trim())
    if (!room) {
      return reply.code(404).send({ error: 'Room not found' })
    }

    const parsedLimit = Number.parseInt(request.query.limit ?? '20', 10)
    const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 50) : 20
    const cursor = request.query.cursor?.trim() || undefined

    const follows = await prisma.roomFollow.findMany({
      where: { roomId: room.id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor
        ? {
            cursor: { id: cursor },
            skip: 1,
          }
        : {}),
    })

    const hasMore = follows.length > limit
    const pageRows = hasMore ? follows.slice(0, limit) : follows
    const nextCursor = hasMore ? pageRows[pageRows.length - 1]?.id ?? null : null

    const userIds = pageRows.map((row) => row.userId)
    const users = userIds.length
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: {
            id: true,
            numericId: true,
            name: true,
            avatarUrl: true,
            level: true,
            officialTier: true,
          },
        })
      : []

    const userById = new Map(users.map((u) => [u.id, u]))
    const followers = pageRows
      .map((row) => {
        const u = userById.get(row.userId)
        if (!u) return null
        return {
          id: u.id,
          numericId: u.numericId,
          name: u.name,
          avatarUrl: u.avatarUrl ?? null,
          level: u.level,
          officialTier: u.officialTier,
          followedAt: row.createdAt.toISOString(),
        }
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)

    return {
      followers,
      followersCount: Math.max(0, room.followersCount),
      nextCursor,
    }
  })

  app.post<{ Params: { roomCode: string } }>(
    '/api/v1/rooms/:roomCode/follow',
    async (request, reply) => {
      let decoded: { sub: string }
      try {
        decoded = await request.jwtVerify<{ sub: string }>()
      } catch {
        return reply.code(401).send({ error: 'Unauthorized' })
      }

      const room = await ensureRoomByCode(request.params.roomCode.trim())
      if (!room) {
        return reply.code(404).send({ error: 'Room not found' })
      }

      const existing = await prisma.roomFollow.findUnique({
        where: {
          roomId_userId: {
            roomId: room.id,
            userId: decoded.sub,
          },
        },
      })

      if (!existing) {
        try {
          await prisma.roomFollow.create({
            data: {
              roomId: room.id,
              userId: decoded.sub,
            },
          })
          const updated = await prisma.room.update({
            where: { id: room.id },
            data: { followersCount: { increment: 1 } },
            select: { followersCount: true },
          })
          return reply.send({ isFollowed: true, followersCount: Math.max(0, updated.followersCount) })
        } catch {
          // Concurrent follow insert; fall through and return current count
        }
      }

      const fresh = await prisma.room.findUnique({
        where: { id: room.id },
        select: { followersCount: true },
      })
      return reply.send({ isFollowed: true, followersCount: Math.max(0, fresh?.followersCount ?? room.followersCount) })
    },
  )

  app.delete<{ Params: { roomCode: string } }>(
    '/api/v1/rooms/:roomCode/follow',
    async (request, reply) => {
      let decoded: { sub: string }
      try {
        decoded = await request.jwtVerify<{ sub: string }>()
      } catch {
        return reply.code(401).send({ error: 'Unauthorized' })
      }

      const room = await ensureRoomByCode(request.params.roomCode.trim())
      if (!room) {
        return reply.code(404).send({ error: 'Room not found' })
      }

      const deleted = await prisma.roomFollow.deleteMany({
        where: {
          roomId: room.id,
          userId: decoded.sub,
        },
      })

      if (deleted.count > 0) {
        const nextCount = Math.max(0, room.followersCount - deleted.count)
        await prisma.room.update({
          where: { id: room.id },
          data: { followersCount: nextCount },
        })
        return reply.send({ isFollowed: false, followersCount: nextCount })
      }

      return reply.send({ isFollowed: false, followersCount: Math.max(0, room.followersCount) })
    },
  )

  // Official-only room profile edit (title, DP/cover, announcement, tags, country, language)
  app.patch<{
    Params: { roomCode: string }
    Body: {
      title?: string
      announcement?: string
      tags?: string[]
      country?: string
      language?: string
      avatarUrl?: string
      coverUrl?: string
      theme?: string
    }
  }>('/api/v1/rooms/:roomCode', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: { id: true, name: true, officialTier: true, isBanned: true },
    })
    if (!user || user.isBanned) {
      return reply.code(401).send({ error: 'Unauthorized' })
    }
    if (user.officialTier !== 'INTERNAL' && user.officialTier !== 'EXTERNAL') {
      return reply.code(403).send({ error: 'Only official users can edit room details' })
    }

    const room = await ensureRoomByCode(request.params.roomCode.trim())
    if (!room) {
      return reply.code(404).send({ error: 'Room not found' })
    }

    const body = request.body ?? {}
    const updateData: {
      title?: string
      announcement?: string
      tags?: string[]
      country?: string
      language?: string
      avatarUrl?: string
      coverUrl?: string
      theme?: string
    } = {}

    if (typeof body.title === 'string') {
      const title = body.title.trim().slice(0, 60)
      if (!title) {
        return reply.code(400).send({ error: 'Room title cannot be empty' })
      }
      updateData.title = title
    }

    if (typeof body.announcement === 'string') {
      updateData.announcement = body.announcement.trim().slice(0, 280)
    }

    if (Array.isArray(body.tags)) {
      const cleaned = Array.from(
        new Set(
          body.tags
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.trim().slice(0, 20))
            .filter(Boolean),
        ),
      ).slice(0, 6)
      updateData.tags = cleaned
    }

    if (typeof body.country === 'string') {
      const country = body.country.trim().slice(0, 40)
      if (country) updateData.country = country
    }

    if (typeof body.language === 'string') {
      const language = body.language.trim().slice(0, 40)
      if (language) updateData.language = language
    }

    if (body.avatarUrl !== undefined) {
      if (user.officialTier !== 'INTERNAL') {
        return reply.code(403).send({ error: 'Only internal official members can change the room DP' })
      }
      const safeUrl = sanitizeRoomImageUrl(body.avatarUrl)
      if (!safeUrl) {
        return reply.code(400).send({ error: 'Invalid avatar URL' })
      }
      updateData.avatarUrl = safeUrl
    }

    if (body.coverUrl !== undefined) {
      if (user.officialTier !== 'INTERNAL') {
        return reply.code(403).send({ error: 'Only internal official members can change the room cover' })
      }
      const safeUrl = sanitizeRoomImageUrl(body.coverUrl)
      if (!safeUrl) {
        return reply.code(400).send({ error: 'Invalid cover URL' })
      }
      updateData.coverUrl = safeUrl
    }

    if (typeof body.theme === 'string') {
      const candidate = body.theme.trim()
      if (!VALID_ROOM_THEMES.has(candidate)) {
        return reply.code(400).send({ error: 'Invalid room theme' })
      }
      updateData.theme = candidate
    }

    await prisma.room.update({
      where: { id: room.id },
      data: updateData,
    })

    if (updateData.theme) {
      broadcastRoomThemeUpdated(room.roomCode, updateData.theme, user.name)
    }

    const updatedRoom = await buildRoomProfileResponse(room.roomCode, user.id)
    return reply.send({ room: updatedRoom })
  })

  // Internal-official-only: upload room DP from device gallery and save to DB
  app.post<{ Params: { roomCode: string } }>(
    '/api/v1/rooms/:roomCode/dp',
    async (request, reply) => {
      let decoded: { sub: string }
      try {
        decoded = await request.jwtVerify<{ sub: string }>()
      } catch {
        return reply.code(401).send({ error: 'Unauthorized' })
      }

      const user = await prisma.user.findUnique({
        where: { id: decoded.sub },
        select: { id: true, officialTier: true, isBanned: true },
      })
      if (!user || user.isBanned) {
        return reply.code(401).send({ error: 'Unauthorized' })
      }
      if (user.officialTier !== 'INTERNAL') {
        return reply.code(403).send({ error: 'Only internal official members can change the room DP' })
      }

      const room = await ensureRoomByCode(request.params.roomCode.trim())
      if (!room) {
        return reply.code(404).send({ error: 'Room not found' })
      }

      let file
      try {
        file = await request.file()
      } catch {
        return reply.code(400).send({ error: 'Invalid image upload or file exceeds 5 MB limit.' })
      }

      if (!file) {
        return reply.code(400).send({ error: 'Image file is required.' })
      }

      if (!ALLOWED_DP_MIME_TYPES.has(file.mimetype)) {
        return reply.code(400).send({
          error: 'Unsupported image format. Use JPEG, PNG, WebP, or AVIF.',
        })
      }

      const buffer = await file.toBuffer()
      if (buffer.length === 0) {
        return reply.code(400).send({ error: 'Uploaded file is empty.' })
      }
      if (buffer.length > MAX_DP_BYTES) {
        return reply.code(400).send({ error: 'Image must be 5 MB or smaller.' })
      }

      const uploaded = await uploadPhotoToStorage({
        buffer,
        mimetype: file.mimetype,
        userId: `room-${room.roomCode}`,
      })

      await prisma.room.update({
        where: { id: room.id },
        data: {
          avatarUrl: uploaded.url,
          coverUrl: uploaded.url,
        },
      })

      const updatedRoom = await buildRoomProfileResponse(room.roomCode, user.id)
      return reply.send({ room: updatedRoom })
    },
  )

  // Official/Admin-only: clear live chat history for everyone in a room
  app.post<{ Params: { roomCode: string } }>(
    '/api/v1/rooms/:roomCode/chat/clear',
    async (request, reply) => {
      let decoded: { sub: string }
      try {
        decoded = await request.jwtVerify<{ sub: string }>()
      } catch {
        return reply.code(401).send({ error: 'Unauthorized' })
      }

      const user = await prisma.user.findUnique({
        where: { id: decoded.sub },
        select: { id: true, name: true, officialTier: true, isBanned: true },
      })
      if (!user || user.isBanned) {
        return reply.code(401).send({ error: 'Unauthorized' })
      }
      if (user.officialTier !== 'INTERNAL' && user.officialTier !== 'EXTERNAL') {
        return reply.code(403).send({ error: 'Only admins can clear room chat' })
      }

      const roomCode = request.params.roomCode.trim()
      if (!roomCode) {
        return reply.code(400).send({ error: 'Invalid room code' })
      }

      clearRoomChatMessages(roomCode, user.name)
      return reply.send({ cleared: true, roomCode, clearedBy: user.name })
    },
  )

  // Mint short-lived LiveKit SFU voice token for an authenticated user entering a room
  app.post<{ Params: { roomCode: string } }>(
    '/api/v1/rooms/:roomCode/voice-token',
    async (request, reply) => {
      let decoded: { sub: string }
      try {
        decoded = await request.jwtVerify<{ sub: string }>()
      } catch {
        return reply.code(401).send({ error: 'Unauthorized' })
      }

      const livekitUrl = env.LIVEKIT_URL.trim()
      const apiKey = env.LIVEKIT_API_KEY.trim()
      const apiSecret = env.LIVEKIT_API_SECRET.trim()

      if (!livekitUrl || !apiKey || !apiSecret) {
        return reply.code(503).send({
          error: 'Voice server is not configured yet (missing LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET).',
        })
      }

      const roomCode = request.params.roomCode?.trim().replace(/[^a-zA-Z0-9_-]/g, '')
      if (!roomCode) {
        return reply.code(400).send({ error: 'Invalid room code' })
      }

      const user = await prisma.user.findUnique({
        where: { id: decoded.sub },
        select: { id: true, name: true, isBanned: true },
      })
      if (!user || user.isBanned) {
        return reply.code(404).send({ error: 'User not found' })
      }

      const at = new AccessToken(apiKey, apiSecret, {
        identity: user.id,
        name: user.name,
        ttl: '2h',
      })
      at.addGrant({
        room: `ochat-room-${roomCode}`,
        roomJoin: true,
        canPublish: true,
        canSubscribe: true,
        canPublishData: false,
      })

      const token = await at.toJwt()
      return reply.send({
        token,
        url: livekitUrl,
        roomName: `ochat-room-${roomCode}`,
      })
    },
  )
}
