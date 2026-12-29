import type { FastifyInstance } from 'fastify'
import { AccessToken } from 'livekit-server-sdk'
import sharp from 'sharp'
import { z } from 'zod'

import { env } from '../../config/env.js'
import { prisma } from '../../db/prisma.js'
import {
  broadcastRoomThemeUpdated,
  clearRoomChatMessages,
  getLivePresenceSnapshot,
} from '../../sockets/index.js'
import { uploadPhotoToStorage } from '../photos/photo-storage.js'
import { roomEventsRoutes } from './room-events.routes.js'
import {
  ALLOWED_DP_MIME_TYPES,
  MAX_DP_BYTES,
  OBJECT_ID_RE,
  OFFICIAL_ROOM_SEEDS,
  canManageRoomEvents,
  computeEventStatus,
  ensureOfficialRoomsBatch,
  ensureRoomByCode,
  getOptionalUserId,
  getSerializedRoomEvents,
  isDefaultInternalAdminRoom,
  requireActiveUser,
  sanitizeRoomImageUrl,
} from './room-helpers.js'

const VALID_ROOM_THEMES = new Set([
  'royal-twilight',
  'midnight-velvet',
  'rose-lounge',
  'emerald-aurora',
  'amber-palace',
  'ocean-neon',
])

function getNextLevelXp(level: number): number {
  return Math.max(1, level) * 500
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
          select: { id: true, isHost: true, officialTier: true, isBanned: true },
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
  const canManageAdmins = canEditDp
  const canManageEvents = canManageRoomEvents(viewerUser, room)
  const events = await getSerializedRoomEvents(room.id, viewerUserId)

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
    canManageAdmins,
    canManageEvents,
    events,
  }
}

export async function roomsRoutes(app: FastifyInstance) {
  app.get('/api/v1/rooms/live', async () => {
    return getLivePresenceSnapshot()
  })

  app.get('/api/v1/rooms', async () => {
    const presence = getLivePresenceSnapshot()
    const now = new Date()
    const nowMs = now.getTime()

    const roomsByCode = await ensureOfficialRoomsBatch()
    const roomIds = Array.from(roomsByCode.values()).map((r) => r.id)

    const upcomingEvents =
      roomIds.length > 0
        ? await prisma.roomEvent.findMany({
            where: {
              roomId: { in: roomIds },
              isCancelled: false,
              endsAt: { gte: now },
            },
            orderBy: { startsAt: 'asc' },
            select: {
              id: true,
              roomId: true,
              title: true,
              tag: true,
              startsAt: true,
              endsAt: true,
              attendeesCount: true,
            },
          })
        : []

    const nextEventByRoomId = new Map<string, (typeof upcomingEvents)[number]>()
    for (const evt of upcomingEvents) {
      if (!nextEventByRoomId.has(evt.roomId)) {
        nextEventByRoomId.set(evt.roomId, evt)
      }
    }

    const rooms = OFFICIAL_ROOM_SEEDS.map((seed) => {
      const dbRoom = roomsByCode.get(seed.roomCode)
      const nextEvt = dbRoom ? nextEventByRoomId.get(dbRoom.id) ?? null : null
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
        nextEvent: nextEvt
          ? {
              id: nextEvt.id,
              title: nextEvt.title,
              tag: nextEvt.tag,
              startsAt: nextEvt.startsAt.toISOString(),
              endsAt: nextEvt.endsAt.toISOString(),
              status: computeEventStatus(nextEvt.startsAt, nextEvt.endsAt, nowMs),
              attendeesCount: Math.max(0, nextEvt.attendeesCount),
            }
          : null,
      }
    })

    return { rooms }
  })

  await roomEventsRoutes(app)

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
    const [users, adminRows] = userIds.length
      ? await Promise.all([
          prisma.user.findMany({
            where: { id: { in: userIds } },
            select: {
              id: true,
              numericId: true,
              name: true,
              avatarUrl: true,
              level: true,
              officialTier: true,
            },
          }),
          prisma.roomAdmin.findMany({
            where: { roomId: room.id, userId: { in: userIds } },
            select: { userId: true },
          }),
        ])
      : [[], []]

    const defaultInternalAdmins = isDefaultInternalAdminRoom(room)
    const adminUserIds = new Set(adminRows.map((a) => a.userId))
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
          isRoomAdmin:
            adminUserIds.has(u.id) || (defaultInternalAdmins && u.officialTier === 'INTERNAL'),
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

  // Assign a user as admin for this specific room (INTERNAL official users only)
  app.post<{ Params: { roomCode: string } }>(
    '/api/v1/rooms/:roomCode/admins',
    async (request, reply) => {
      const caller = await requireActiveUser(request, reply)
      if (!caller) return

      if (caller.officialTier !== 'INTERNAL') {
        return reply.code(403).send({ error: 'Only internal official users can assign room admins.' })
      }

      const room = await ensureRoomByCode(request.params.roomCode.trim())
      if (!room) {
        return reply.code(404).send({ error: 'Room not found' })
      }

      const parsed = z.object({ userId: z.string().trim().min(1) }).safeParse(request.body)
      if (!parsed.success || !OBJECT_ID_RE.test(parsed.data.userId)) {
        return reply.code(400).send({ error: 'Valid userId is required.' })
      }

      const targetUser = await prisma.user.findUnique({
        where: { id: parsed.data.userId },
        select: { id: true, isBanned: true },
      })
      if (!targetUser || targetUser.isBanned) {
        return reply.code(404).send({ error: 'User not found.' })
      }

      await prisma.roomAdmin.upsert({
        where: {
          roomId_userId: {
            roomId: room.id,
            userId: targetUser.id,
          },
        },
        create: {
          roomId: room.id,
          userId: targetUser.id,
          assignedById: caller.id,
        },
        update: {
          assignedById: caller.id,
        },
      })

      return reply.send({ userId: targetUser.id, isRoomAdmin: true })
    },
  )

  // Remove a user's admin role for this specific room (INTERNAL official users only)
  app.delete<{ Params: { roomCode: string; userId: string } }>(
    '/api/v1/rooms/:roomCode/admins/:userId',
    async (request, reply) => {
      const caller = await requireActiveUser(request, reply)
      if (!caller) return

      if (caller.officialTier !== 'INTERNAL') {
        return reply.code(403).send({ error: 'Only internal official users can remove room admins.' })
      }

      const targetUserId = request.params.userId.trim()
      if (!OBJECT_ID_RE.test(targetUserId)) {
        return reply.code(400).send({ error: 'Invalid userId.' })
      }

      const room = await ensureRoomByCode(request.params.roomCode.trim())
      if (!room) {
        return reply.code(404).send({ error: 'Room not found' })
      }

      if (isDefaultInternalAdminRoom(room)) {
        const targetUser = await prisma.user.findUnique({
          where: { id: targetUserId },
          select: { officialTier: true },
        })
        if (targetUser?.officialTier === 'INTERNAL') {
          return reply.code(400).send({
            error: 'Internal official users are default admins of this room and cannot be removed.',
          })
        }
      }

      await prisma.roomAdmin.deleteMany({
        where: {
          roomId: room.id,
          userId: targetUserId,
        },
      })

      return reply.send({ userId: targetUserId, isRoomAdmin: false })
    },
  )

  // Remove a follower from a room (INTERNAL official users only)
  app.delete<{ Params: { roomCode: string; userId: string } }>(
    '/api/v1/rooms/:roomCode/followers/:userId',
    async (request, reply) => {
      const caller = await requireActiveUser(request, reply)
      if (!caller) return

      if (caller.officialTier !== 'INTERNAL') {
        return reply.code(403).send({ error: 'Only internal official users can remove followers.' })
      }

      const targetUserId = request.params.userId.trim()
      if (!OBJECT_ID_RE.test(targetUserId)) {
        return reply.code(400).send({ error: 'Invalid userId.' })
      }

      const room = await ensureRoomByCode(request.params.roomCode.trim())
      if (!room) {
        return reply.code(404).send({ error: 'Room not found' })
      }

      const followersCount = await prisma.$transaction(async (tx) => {
        const deleted = await tx.roomFollow.deleteMany({
          where: {
            roomId: room.id,
            userId: targetUserId,
          },
        })

        // Also clear room admin role if the removed follower was an admin
        await tx.roomAdmin.deleteMany({
          where: {
            roomId: room.id,
            userId: targetUserId,
          },
        })

        if (deleted.count > 0) {
          await tx.room.updateMany({
            where: { id: room.id, followersCount: { gt: 0 } },
            data: { followersCount: { decrement: 1 } },
          })
          const fresh = await tx.room.findUnique({
            where: { id: room.id },
            select: { followersCount: true },
          })
          return Math.max(0, fresh?.followersCount ?? 0)
        }

        return Math.max(0, room.followersCount)
      })

      return reply.send({ userId: targetUserId, removed: true, followersCount })
    },
  )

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
        folder: `ochat/rooms/${room.roomCode}`,
        maxDimensionPx: 1024,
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
      const user = await requireActiveUser(request, reply)
      if (!user) return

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
      const user = await requireActiveUser(request, reply)
      if (!user) return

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
