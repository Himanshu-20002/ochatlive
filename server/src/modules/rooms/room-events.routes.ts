import { Prisma } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import sharp from 'sharp'
import { z } from 'zod'

import {
  deleteFromCloudinary,
  extractCloudinaryPublicId,
  isCloudinaryImageUploadRequired,
  uploadImageBufferToCloudinary,
} from '../../config/cloudinary.js'
import { prisma } from '../../db/prisma.js'
import { getMomentStorageProvider } from '../moments/moment-media-storage.js'
import { buildRoomHref, notifyRoomEventFollowers } from '../notifications/notification.service.js'
import {
  ALLOWED_DP_MIME_TYPES,
  MAX_DP_BYTES,
  MAX_EVENT_DURATION_MS,
  MAX_ROOM_EVENTS_PER_ROOM,
  OBJECT_ID_RE,
  canManageRoomEvents,
  computeEventStatus,
  ensureRoomByCode,
  getOptionalUserId,
  getSerializedRoomEvents,
  requireActiveUser,
  sanitizeRoomImageUrl,
} from './room-helpers.js'

const ROOM_EVENT_IMAGE_PREFIX = '/api/v1/rooms/events/image/'

function extractEventImageFileId(imageUrl: string | null | undefined): string | null {
  if (!imageUrl || !imageUrl.startsWith(ROOM_EVENT_IMAGE_PREFIX)) return null
  const id = imageUrl.slice(ROOM_EVENT_IMAGE_PREFIX.length).trim()
  return OBJECT_ID_RE.test(id) ? id : null
}

export async function roomEventsRoutes(app: FastifyInstance) {
  // Feed of active & upcoming Room Events for Home Feed (For You / Following)
  app.get<{ Querystring: { tab?: string; limit?: string } }>(
    '/api/v1/rooms/events/feed',
    async (request, reply) => {
      const viewerId = await getOptionalUserId(request)
      const tab = request.query.tab === 'following' ? 'following' : 'for_you'
      const rawLimit = Number.parseInt(request.query.limit ?? '10', 10)
      const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 20) : 10

      let followedRoomIds: string[] = []
      let followedCreatorIds: string[] = []

      if (tab === 'following') {
        if (!viewerId) return reply.send({ events: [] })
        const [roomFollows, userFollows] = await Promise.all([
          prisma.roomFollow.findMany({ where: { userId: viewerId }, select: { roomId: true } }),
          prisma.userFollow.findMany({ where: { followerId: viewerId }, select: { followingId: true } }),
        ])
        followedRoomIds = roomFollows.map((r) => r.roomId)
        followedCreatorIds = userFollows.map((u) => u.followingId)
        if (followedRoomIds.length === 0 && followedCreatorIds.length === 0) {
          return reply.send({ events: [] })
        }
      }

      const now = new Date()
      const rows = await prisma.roomEvent.findMany({
        where: {
          isCancelled: false,
          endsAt: { gte: now },
          ...(tab === 'following'
            ? {
                OR: [
                  ...(followedRoomIds.length > 0 ? [{ roomId: { in: followedRoomIds } }] : []),
                  ...(followedCreatorIds.length > 0 ? [{ creatorId: { in: followedCreatorIds } }] : []),
                ],
              }
            : {}),
        },
        orderBy: [{ startsAt: 'asc' }],
        take: limit,
        include: {
          room: {
            select: {
              roomCode: true,
              title: true,
              avatarUrl: true,
              isOfficial: true,
              type: true,
            },
          },
          creator: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              officialTier: true,
            },
          },
        },
      })

      const attendingSet = new Set<string>()
      if (viewerId && rows.length > 0) {
        const attendees = await prisma.roomEventAttendee.findMany({
          where: { userId: viewerId, eventId: { in: rows.map((r) => r.id) } },
          select: { eventId: true },
        })
        for (const a of attendees) attendingSet.add(a.eventId)
      }

      const nowMs = now.getTime()
      const events = rows.map((evt) => ({
        id: evt.id,
        roomId: evt.roomId,
        roomCode: evt.room.roomCode,
        roomTitle: evt.room.title,
        roomAvatarUrl: evt.room.avatarUrl ?? '/images/ochat-logo.png',
        roomIsOfficial: evt.room.isOfficial,
        roomHref: buildRoomHref(evt.room.roomCode),
        creator: {
          id: evt.creator.id,
          name: evt.creator.name,
          avatarUrl: evt.creator.avatarUrl ?? '/images/ochat-logo.png',
          officialTier: evt.creator.officialTier,
        },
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
      events.sort((a, b) => rank[a.status] - rank[b.status])

      return reply.send({ events })
    },
  )

  // List Room Events
  app.get<{ Params: { roomCode: string } }>(
    '/api/v1/rooms/:roomCode/events',
    async (request, reply) => {
      const roomCode = request.params.roomCode.trim()
      const room = await ensureRoomByCode(roomCode)
      if (!room) return reply.code(404).send({ error: 'Room not found' })

      const viewerId = await getOptionalUserId(request)
      const viewerUser = viewerId
        ? await prisma.user.findUnique({
            where: { id: viewerId },
            select: { id: true, isHost: true, officialTier: true, isBanned: true },
          })
        : null

      const events = await getSerializedRoomEvents(room.id, viewerId)
      return reply.send({
        events,
        canManageEvents: canManageRoomEvents(viewerUser, room),
      })
    },
  )

  // Upload Optional Room Event Cover Image (host, cohost, admin, or official users only)
  app.post<{ Params: { roomCode: string } }>(
    '/api/v1/rooms/:roomCode/events/image',
    { config: { rateLimit: { max: 15, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const user = await requireActiveUser(request, reply)
      if (!user) return

      const room = await ensureRoomByCode(request.params.roomCode.trim())
      if (!room) return reply.code(404).send({ error: 'Room not found' })

      if (!canManageRoomEvents(user, room)) {
        return reply.code(403).send({ error: 'Forbidden' })
      }

      const file = await request.file({
        limits: { files: 1, fileSize: MAX_DP_BYTES },
      })
      if (!file) {
        return reply.code(400).send({ error: 'No image file provided.' })
      }
      if (!ALLOWED_DP_MIME_TYPES.has(file.mimetype)) {
        return reply
          .code(400)
          .send({ error: 'Unsupported image format. Use JPEG, PNG, WebP, or AVIF.' })
      }

      const buffer = await file.toBuffer()
      if (buffer.length > MAX_DP_BYTES) {
        return reply.code(400).send({ error: 'Image must be 5 MB or smaller.' })
      }

      const webpBuffer = await sharp(buffer)
        .rotate()
        .resize({ width: 720, height: 720, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer()

      if (isCloudinaryImageUploadRequired()) {
        const uploaded = await uploadImageBufferToCloudinary({
          buffer: webpBuffer,
          folder: `ochat/events/${room.roomCode}`,
          deliveryType: 'upload',
        })
        return reply.code(201).send({ imageUrl: uploaded.optimizedUrl })
      }

      const storage = getMomentStorageProvider('GRIDFS')
      const stored = await storage.uploadBuffer(webpBuffer, {
        filename: `room-event-${room.roomCode}-${Date.now()}.webp`,
        contentType: 'image/webp',
        metadata: { roomCode: room.roomCode, uploadedBy: user.id, kind: 'ROOM_EVENT' },
      })

      return reply.code(201).send({ imageUrl: `${ROOM_EVENT_IMAGE_PREFIX}${stored.storageRef}` })
    },
  )

  // Stream Room Event Cover Image from MongoDB GridFS (restricted to ROOM_EVENT assets)
  app.get<{ Params: { fileId: string } }>(
    '/api/v1/rooms/events/image/:fileId',
    async (request, reply) => {
      const fileId = request.params.fileId.trim()
      if (!OBJECT_ID_RE.test(fileId)) {
        return reply.code(400).send({ error: 'Invalid image ID.' })
      }

      const storage = getMomentStorageProvider('GRIDFS')
      const meta = await storage.getMetadata(fileId)
      if (!meta || !meta.filename.startsWith('room-event-')) {
        return reply.code(404).send({ error: 'Event image not found.' })
      }

      reply.header('Content-Type', meta.contentType || 'image/webp')
      reply.header('Content-Length', String(meta.sizeBytes))
      reply.header('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800')
      reply.header('X-Content-Type-Options', 'nosniff')
      return reply.send(storage.openDownloadStream(fileId))
    },
  )

  // Create Room Event (host, cohost/isHost, admin, or official users only)
  app.post<{ Params: { roomCode: string } }>(
    '/api/v1/rooms/:roomCode/events',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const user = await requireActiveUser(request, reply)
      if (!user) return

      const room = await ensureRoomByCode(request.params.roomCode.trim())
      if (!room) return reply.code(404).send({ error: 'Room not found' })

      if (!canManageRoomEvents(user, room)) {
        return reply.code(403).send({
          error: 'Only the room host, cohost, admin, or official members can create events.',
        })
      }

      const createEventSchema = z.object({
        title: z.string().trim().min(2).max(80),
        subtitle: z.string().trim().max(240).optional(),
        imageUrl: z.string().trim().max(500).optional(),
        tag: z.string().trim().min(1).max(24).default('LIVE'),
        startsAt: z.string().datetime(),
        endsAt: z.string().datetime(),
      })

      const parsed = createEventSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.code(400).send({
          error: parsed.error.issues[0]?.message ?? 'Invalid event details.',
        })
      }

      const startsAt = new Date(parsed.data.startsAt)
      const endsAt = new Date(parsed.data.endsAt)
      if (endsAt.getTime() <= startsAt.getTime()) {
        return reply.code(400).send({ error: 'End time must be after start time.' })
      }
      if (endsAt.getTime() - startsAt.getTime() > MAX_EVENT_DURATION_MS) {
        return reply.code(400).send({ error: 'Event duration cannot exceed 7 days.' })
      }

      const activeUpcomingCount = await prisma.roomEvent.count({
        where: {
          roomId: room.id,
          isCancelled: false,
          endsAt: { gte: new Date() },
        },
      })
      if (activeUpcomingCount >= MAX_ROOM_EVENTS_PER_ROOM) {
        return reply.code(400).send({
          error: `Maximum ${MAX_ROOM_EVENTS_PER_ROOM} active/upcoming events per room.`,
        })
      }

      const safeImageUrl = sanitizeRoomImageUrl(parsed.data.imageUrl)

      const created = await prisma.roomEvent.create({
        data: {
          roomId: room.id,
          creatorId: user.id,
          title: parsed.data.title,
          subtitle: parsed.data.subtitle?.trim() || null,
          imageUrl: safeImageUrl,
          tag: parsed.data.tag.toUpperCase(),
          startsAt,
          endsAt,
        },
      })

      void notifyRoomEventFollowers({
        eventId: created.id,
        roomId: room.id,
        roomCode: room.roomCode,
        roomTitle: room.title,
        eventTitle: created.title,
        creatorId: user.id,
      })

      return reply.code(201).send({
        event: {
          id: created.id,
          roomId: created.roomId,
          creatorId: created.creatorId,
          title: created.title,
          subtitle: created.subtitle ?? '',
          imageUrl: created.imageUrl ?? null,
          tag: created.tag,
          startsAt: created.startsAt.toISOString(),
          endsAt: created.endsAt.toISOString(),
          status: computeEventStatus(created.startsAt, created.endsAt),
          attendeesCount: 0,
          giftsCoinsTotal: 0,
          giftsCount: 0,
          isAttending: false,
          createdAt: created.createdAt.toISOString(),
        },
      })
    },
  )

  // Cancel / Delete Room Event (host, cohost/isHost, admin, or official users only)
  app.delete<{ Params: { roomCode: string; eventId: string } }>(
    '/api/v1/rooms/:roomCode/events/:eventId',
    async (request, reply) => {
      const user = await requireActiveUser(request, reply)
      if (!user) return

      const eventId = request.params.eventId.trim()
      if (!OBJECT_ID_RE.test(eventId)) {
        return reply.code(400).send({ error: 'Invalid event ID.' })
      }

      const room = await ensureRoomByCode(request.params.roomCode.trim())
      if (!room) return reply.code(404).send({ error: 'Room not found' })

      if (!canManageRoomEvents(user, room)) {
        return reply.code(403).send({ error: 'Forbidden' })
      }

      const existing = await prisma.roomEvent.findFirst({
        where: { id: eventId, roomId: room.id, isCancelled: false },
        select: { id: true, imageUrl: true },
      })
      if (!existing) {
        return reply.code(404).send({ error: 'Event not found.' })
      }

      await prisma.roomEvent.update({
        where: { id: existing.id },
        data: { isCancelled: true },
      })

      const fileId = extractEventImageFileId(existing.imageUrl)
      if (fileId) {
        const storage = getMomentStorageProvider('GRIDFS')
        void storage.delete(fileId).catch(() => {})
      } else {
        const publicId = extractCloudinaryPublicId(existing.imageUrl, 'ochat/events/')
        if (publicId) {
          void deleteFromCloudinary(publicId, { resourceType: 'image', deliveryType: 'upload' })
        }
      }

      return reply.send({ deleted: true, eventId })
    },
  )

  // Toggle RSVP / Attendance for a Room Event (atomic transaction)
  app.post<{ Params: { roomCode: string; eventId: string } }>(
    '/api/v1/rooms/:roomCode/events/:eventId/attend',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const user = await requireActiveUser(request, reply)
      if (!user) return

      const eventId = request.params.eventId.trim()
      if (!OBJECT_ID_RE.test(eventId)) {
        return reply.code(400).send({ error: 'Invalid event ID.' })
      }

      const room = await ensureRoomByCode(request.params.roomCode.trim())
      if (!room) return reply.code(404).send({ error: 'Room not found' })

      const evt = await prisma.roomEvent.findFirst({
        where: { id: eventId, roomId: room.id, isCancelled: false },
        select: { id: true },
      })
      if (!evt) return reply.code(404).send({ error: 'Event not found.' })

      const result = await prisma.$transaction(async (tx) => {
        const existing = await tx.roomEventAttendee.findUnique({
          where: { eventId_userId: { eventId, userId: user.id } },
          select: { id: true },
        })

        if (existing) {
          const deleted = await tx.roomEventAttendee.deleteMany({
            where: { eventId, userId: user.id },
          })
          if (deleted.count > 0) {
            await tx.roomEvent.updateMany({
              where: { id: eventId, attendeesCount: { gt: 0 } },
              data: { attendeesCount: { decrement: 1 } },
            })
          }
          const current = await tx.roomEvent.findUnique({
            where: { id: eventId },
            select: { attendeesCount: true },
          })
          return {
            isAttending: false,
            attendeesCount: Math.max(0, current?.attendeesCount ?? 0),
          }
        }

        try {
          await tx.roomEventAttendee.create({
            data: { eventId, userId: user.id },
          })
          const updated = await tx.roomEvent.update({
            where: { id: eventId },
            data: { attendeesCount: { increment: 1 } },
            select: { attendeesCount: true },
          })
          return {
            isAttending: true,
            attendeesCount: Math.max(0, updated.attendeesCount),
          }
        } catch (err) {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
            const current = await tx.roomEvent.findUnique({
              where: { id: eventId },
              select: { attendeesCount: true },
            })
            return {
              isAttending: true,
              attendeesCount: Math.max(0, current?.attendeesCount ?? 0),
            }
          }
          throw err
        }
      })

      return reply.send(result)
    },
  )
}
