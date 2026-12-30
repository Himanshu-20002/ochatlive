import type { FastifyInstance } from 'fastify'
import sharp from 'sharp'
import { z } from 'zod'

import {
  deleteFromCloudinary,
  extractCloudinaryPublicId,
  isCloudinaryImageUploadRequired,
  uploadImageBufferToCloudinary,
} from '../../config/cloudinary.js'
import { sanitizePublicMediaUrl } from '../../config/env.js'
import { prisma } from '../../db/prisma.js'
import { emitToUser, isUserOnline } from '../../sockets/index.js'
import { serializeUser } from '../auth/auth.routes.js'
import { getMomentStorageProvider } from '../moments/moment-media-storage.js'

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i
const ALLOWED_AVATAR_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
const MAX_AVATAR_BYTES = 5 * 1024 * 1024 // 5 MB
const AVATAR_CHANGE_COIN_COST = 100
const VISIT_THROTTLE_MS = 10 * 60 * 1000 // 10 min per (viewer, target) to prevent tap spam
const visitThrottleMap = new Map<string, number>()

const CONNECTION_SLOT_LIMITS = {
  LOVER: 1,
  FRIEND: 1,
  BRO: 1,
  SIS: 1,
  BRO_SIS: 1,
} as const
const MAX_TOTAL_CONNECTIONS = 4

const PROFILE_GIFT_CATALOG = [
  { id: 'rose', name: 'Rose', emoji: '🌹', coins: 10 },
  { id: 'heart', name: 'Love Heart', emoji: '💖', coins: 20 },
  { id: 'bouquet', name: 'Bouquet', emoji: '💐', coins: 50 },
  { id: 'crown', name: 'Royal Crown', emoji: '👑', coins: 100 },
  { id: 'ring', name: 'Diamond Ring', emoji: '💍', coins: 250 },
] as const

const connectionRequestSchema = z.object({
  kind: z.enum(['LOVER', 'FRIEND', 'BRO', 'SIS']),
})

const connectionRespondSchema = z.object({
  action: z.enum(['accept', 'decline']),
})

const profileGiftSchema = z.object({
  giftId: z.string().trim().min(1).max(32),
  source: z.enum(['PROFILE', 'CHAT', 'ROOM']).optional(),
  roomCode: z.string().trim().max(32).optional(),
})

type ActiveConnectionKind = 'LOVER' | 'FRIEND' | 'BRO' | 'SIS' | 'BRO_SIS'

async function checkConnectionSlotAvailable(
  userId: string,
  kind: ActiveConnectionKind,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const accepted = await prisma.relationshipTag.findMany({
    where: {
      accepted: true,
      OR: [{ senderId: userId }, { receiverId: userId }],
    },
    select: { kind: true },
  })
  if (accepted.length >= MAX_TOTAL_CONNECTIONS) {
    return { ok: false, reason: `Maximum ${MAX_TOTAL_CONNECTIONS} connections reached.` }
  }
  const kindCount = accepted.filter((item) => item.kind === kind).length
  if (kindCount >= CONNECTION_SLOT_LIMITS[kind]) {
    const label =
      kind === 'LOVER'
        ? 'Lover'
        : kind === 'FRIEND'
          ? 'Friend'
          : kind === 'BRO'
            ? 'Bro'
            : kind === 'SIS'
              ? 'Sis'
              : 'Bro / Sis'
    return { ok: false, reason: `${label} slot limit (${CONNECTION_SLOT_LIMITS[kind]}) reached.` }
  }
  return { ok: true }
}

function shouldRecordVisit(viewerId: string, targetId: string): boolean {
  if (viewerId === targetId) return false
  const now = Date.now()
  if (visitThrottleMap.size > 4000) {
    for (const [key, expiresAt] of visitThrottleMap.entries()) {
      if (expiresAt <= now) visitThrottleMap.delete(key)
    }
    if (visitThrottleMap.size > 4000) visitThrottleMap.clear()
  }
  const key = `${viewerId}:${targetId}`
  const existing = visitThrottleMap.get(key)
  if (existing && existing > now) return false
  visitThrottleMap.set(key, now + VISIT_THROTTLE_MS)
  return true
}

export async function usersRoutes(app: FastifyInstance) {
  // Public profile preview card (projected, lightweight, with live follow & online state)
  app.get<{ Params: { userId: string } }>('/api/v1/users/:userId/card', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const viewerId = decoded.sub
    const targetId = request.params.userId?.trim()
    if (!targetId || !OBJECT_ID_RE.test(targetId)) {
      return reply.code(400).send({ error: 'Invalid user ID' })
    }

    const [user, followRow, reverseFollowRow] = await Promise.all([
      prisma.user.findUnique({
        where: { id: targetId },
        select: {
          id: true,
          numericId: true,
          name: true,
          avatarUrl: true,
          age: true,
          gender: true,
          bio: true,
          zone: true,
          interests: true,
          level: true,
          isHost: true,
          isBanned: true,
          subscriptionTier: true,
          officialTier: true,
          followersCount: true,
          followingCount: true,
          visitorsCount: true,
          profileMusic: true,
          photos: {
            orderBy: { position: 'asc' },
            take: 3,
            select: { id: true, url: true, likesCount: true },
          },
          _count: { select: { photos: true } },
        },
      }),
      viewerId === targetId
        ? Promise.resolve(null)
        : prisma.userFollow.findUnique({
            where: { followerId_followingId: { followerId: viewerId, followingId: targetId } },
            select: { id: true },
          }),
      viewerId === targetId
        ? Promise.resolve(null)
        : prisma.userFollow.findUnique({
            where: { followerId_followingId: { followerId: targetId, followingId: viewerId } },
            select: { id: true },
          }),
    ])

    if (!user || user.isBanned) {
      return reply.code(404).send({ error: 'User not found' })
    }

    // Throttled visitor increment + ProfileVisitor upsert + real-time push
    let visitorsCount = Math.max(0, user.visitorsCount)
    if (shouldRecordVisit(viewerId, targetId)) {
      visitorsCount += 1
      prisma.user
        .update({
          where: { id: targetId },
          data: { visitorsCount: { increment: 1 } },
          select: { visitorsCount: true },
        })
        .then((updated) => {
          emitToUser(targetId, 'profile:stats', {
            visitorsCount: Math.max(0, updated.visitorsCount),
          })
        })
        .catch(() => {})

      prisma.profileVisitor
        .upsert({
          where: { profileUserId_visitorId: { profileUserId: targetId, visitorId: viewerId } },
          create: { profileUserId: targetId, visitorId: viewerId, visitedAt: new Date(), visitCount: 1 },
          update: { visitedAt: new Date(), visitCount: { increment: 1 } },
        })
        .catch(() => {})
    }

    const safePhotos = user.photos
      .map((p) => ({
        id: p.id,
        url: sanitizePublicMediaUrl(p.url) ?? '',
        likesCount: p.likesCount,
      }))
      .filter((p) => Boolean(p.url))

    const safeMusic =
      user.profileMusic && sanitizePublicMediaUrl(user.profileMusic.previewUrl)
        ? {
            trackId: user.profileMusic.trackId,
            title: user.profileMusic.title,
            artist: user.profileMusic.artist,
            coverUrl: sanitizePublicMediaUrl(user.profileMusic.coverUrl) || '/images/ochat-logo.png',
            previewUrl: sanitizePublicMediaUrl(user.profileMusic.previewUrl)!,
            duration: user.profileMusic.duration,
          }
        : null

    return reply.send({
      profile: {
        id: user.id,
        numericId: user.numericId,
        name: user.name,
        avatarUrl: sanitizePublicMediaUrl(user.avatarUrl),
        age: user.age,
        gender: user.gender,
        bio: user.bio,
        zone: user.zone?.trim() || 'Love Zone',
        interests: user.interests.slice(0, 6),
        level: user.level,
        isHost: Boolean(user.isHost),
        subscriptionTier: user.subscriptionTier,
        officialTier: user.officialTier ?? 'NONE',
        followersCount: Math.max(0, user.followersCount),
        followingCount: Math.max(0, user.followingCount),
        visitorsCount,
        photosCount: user._count.photos,
        photos: safePhotos,
        profileMusic: safeMusic,
        online: isUserOnline(user.id),
        isSelf: viewerId === user.id,
        isFollowing: Boolean(followRow),
        followsMe: Boolean(reverseFollowRow),
      },
    })
  })

  // Idempotent, race-safe Follow
  app.post<{ Params: { userId: string } }>('/api/v1/users/:userId/follow', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const followerId = decoded.sub
    const followingId = request.params.userId?.trim()
    if (!followingId || !OBJECT_ID_RE.test(followingId)) {
      return reply.code(400).send({ error: 'Invalid user ID' })
    }
    if (followerId === followingId) {
      return reply.code(400).send({ error: 'You cannot follow yourself' })
    }

    const target = await prisma.user.findUnique({
      where: { id: followingId },
      select: { id: true, isBanned: true, followersCount: true },
    })
    if (!target || target.isBanned) {
      return reply.code(404).send({ error: 'User not found' })
    }

    let created = false
    try {
      await prisma.userFollow.create({
        data: { followerId, followingId },
      })
      created = true
    } catch (err: unknown) {
      // P2002 = unique constraint already exists -> idempotent success without double-increment
      const code = (err as { code?: string })?.code
      if (code !== 'P2002') {
        throw err
      }
    }

    let followersCount = Math.max(0, target.followersCount)
    let myFollowingCount: number | undefined

    if (created) {
      const [updatedTarget, updatedMe] = await Promise.all([
        prisma.user.update({
          where: { id: followingId },
          data: { followersCount: { increment: 1 } },
          select: { followersCount: true },
        }),
        prisma.user.update({
          where: { id: followerId },
          data: { followingCount: { increment: 1 } },
          select: { followingCount: true },
        }),
      ])
      followersCount = Math.max(0, updatedTarget.followersCount)
      myFollowingCount = Math.max(0, updatedMe.followingCount)
      emitToUser(followingId, 'profile:stats', { followersCount })
    } else {
      const me = await prisma.user.findUnique({
        where: { id: followerId },
        select: { followingCount: true },
      })
      myFollowingCount = Math.max(0, me?.followingCount ?? 0)
    }

    const reverseFollow = await prisma.userFollow.findUnique({
      where: { followerId_followingId: { followerId: followingId, followingId: followerId } },
      select: { id: true },
    })

    return reply.send({
      isFollowing: true,
      followsMe: Boolean(reverseFollow),
      followersCount,
      myFollowingCount,
    })
  })

  // Idempotent, race-safe Unfollow
  app.delete<{ Params: { userId: string } }>('/api/v1/users/:userId/follow', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const followerId = decoded.sub
    const followingId = request.params.userId?.trim()
    if (!followingId || !OBJECT_ID_RE.test(followingId)) {
      return reply.code(400).send({ error: 'Invalid user ID' })
    }

    const deleted = await prisma.userFollow.deleteMany({
      where: { followerId, followingId },
    })

    let followersCount = 0
    let myFollowingCount = 0

    if (deleted.count > 0) {
      const [targetDoc, meDoc] = await Promise.all([
        prisma.user.findUnique({ where: { id: followingId }, select: { followersCount: true } }),
        prisma.user.findUnique({ where: { id: followerId }, select: { followingCount: true } }),
      ])

      const nextFollowers = Math.max(0, (targetDoc?.followersCount ?? 1) - 1)
      const nextFollowing = Math.max(0, (meDoc?.followingCount ?? 1) - 1)

      await Promise.all([
        targetDoc
          ? prisma.user.update({
              where: { id: followingId },
              data: { followersCount: nextFollowers },
              select: { id: true },
            })
          : Promise.resolve(),
        meDoc
          ? prisma.user.update({
              where: { id: followerId },
              data: { followingCount: nextFollowing },
              select: { id: true },
            })
          : Promise.resolve(),
      ])

      followersCount = nextFollowers
      myFollowingCount = nextFollowing
      emitToUser(followingId, 'profile:stats', { followersCount })
    } else {
      const [targetDoc, meDoc] = await Promise.all([
        prisma.user.findUnique({ where: { id: followingId }, select: { followersCount: true } }),
        prisma.user.findUnique({ where: { id: followerId }, select: { followingCount: true } }),
      ])
      followersCount = Math.max(0, targetDoc?.followersCount ?? 0)
      myFollowingCount = Math.max(0, meDoc?.followingCount ?? 0)
    }

    const reverseFollow = await prisma.userFollow.findUnique({
      where: { followerId_followingId: { followerId: followingId, followingId: followerId } },
      select: { id: true },
    })

    return reply.send({
      isFollowing: false,
      followsMe: Boolean(reverseFollow),
      followersCount,
      myFollowingCount,
    })
  })

  // Real Connections (0/4) + Real Gift Showcase (who sent to whom) — zero fake data
  app.get<{ Params: { userId: string } }>('/api/v1/users/:userId/social', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const viewerId = decoded.sub
    const targetId = request.params.userId?.trim()
    if (!targetId || !OBJECT_ID_RE.test(targetId)) {
      return reply.code(400).send({ error: 'Invalid user ID' })
    }

    const isSelf = viewerId === targetId

    const [acceptedTags, pendingTags, receivedGifts, totalGiftsReceived] = await Promise.all([
      prisma.relationshipTag.findMany({
        where: {
          accepted: true,
          OR: [{ senderId: targetId }, { receiverId: targetId }],
        },
        orderBy: { createdAt: 'desc' },
        take: MAX_TOTAL_CONNECTIONS,
      }),
      isSelf
        ? prisma.relationshipTag.findMany({
            where: { receiverId: targetId, accepted: false },
            orderBy: { createdAt: 'desc' },
            take: 20,
          })
        : Promise.resolve([]),
      prisma.giftRecord.findMany({
        where: { receiverId: targetId },
        orderBy: { createdAt: 'desc' },
        take: 24,
      }),
      prisma.giftRecord.count({ where: { receiverId: targetId } }),
    ])

    // Collect all referenced user IDs in one batch query (no N+1)
    const userIds = new Set<string>([targetId])
    for (const t of acceptedTags) {
      userIds.add(t.senderId)
      userIds.add(t.receiverId)
    }
    for (const p of pendingTags) {
      userIds.add(p.senderId)
    }
    for (const g of receivedGifts) {
      userIds.add(g.senderId)
      userIds.add(g.receiverId)
    }

    const users = await prisma.user.findMany({
      where: { id: { in: Array.from(userIds) } },
      select: { id: true, name: true, avatarUrl: true, zone: true, connectionOrder: true },
    })
    const targetUserOrder =
      users.find((u) => u.id === targetId)?.connectionOrder ?? []
    const orderRank = new Map<string, number>(
      targetUserOrder.map((id, idx) => [id, idx]),
    )
    const userMap = new Map(
      users.map((u) => [
        u.id,
        {
          id: u.id,
          name: u.name,
          avatarUrl: sanitizePublicMediaUrl(u.avatarUrl) || '/images/avatars/boy-1.webp',
          zone: u.zone?.trim() || 'Love Zone',
        },
      ]),
    )

    const fallbackPerson = (id: string) =>
      userMap.get(id) ?? {
        id,
        name: 'OchatLive Member',
        avatarUrl: '/images/avatars/boy-1.webp',
        zone: 'Love Zone',
      }

    const connections = acceptedTags
      .map((tag) => {
        const sender = fallbackPerson(tag.senderId)
        const receiver = fallbackPerson(tag.receiverId)
        const peer = tag.senderId === targetId ? receiver : sender
        return {
          id: tag.id,
          kind: tag.kind,
          sender,
          receiver,
          peer,
          createdAt: tag.createdAt.toISOString(),
        }
      })
      .sort((a, b) => {
        const ra = orderRank.has(a.id) ? orderRank.get(a.id)! : Number.MAX_SAFE_INTEGER
        const rb = orderRank.has(b.id) ? orderRank.get(b.id)! : Number.MAX_SAFE_INTEGER
        return ra - rb
      })

    const pendingRequests = pendingTags.map((tag) => ({
      id: tag.id,
      kind: tag.kind,
      sender: fallbackPerson(tag.senderId),
      receiver: fallbackPerson(tag.receiverId),
      createdAt: tag.createdAt.toISOString(),
    }))

    const gifts = receivedGifts.map((gift) => ({
      id: gift.id,
      giftName: gift.giftName,
      giftEmoji: gift.giftEmoji,
      coins: gift.coins,
      source: gift.source,
      sender: fallbackPerson(gift.senderId),
      receiver: fallbackPerson(gift.receiverId),
      createdAt: gift.createdAt.toISOString(),
    }))

    return reply.send({
      connections,
      maxConnections: MAX_TOTAL_CONNECTIONS,
      pendingRequests,
      gifts,
      totalGiftsReceived,
    })
  })

  // Send a Connection Request (LOVER / FRIEND / BRO_SIS)
  app.post<{ Params: { userId: string } }>(
    '/api/v1/users/:userId/connection-request',
    async (request, reply) => {
      let decoded: { sub: string }
      try {
        decoded = await request.jwtVerify<{ sub: string }>()
      } catch {
        return reply.code(401).send({ error: 'Unauthorized' })
      }

      const senderId = decoded.sub
      const receiverId = request.params.userId?.trim()
      if (!receiverId || !OBJECT_ID_RE.test(receiverId)) {
        return reply.code(400).send({ error: 'Invalid user ID' })
      }
      if (senderId === receiverId) {
        return reply.code(400).send({ error: 'You cannot send a connection request to yourself.' })
      }

      const parsed = connectionRequestSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.code(400).send({ error: 'Invalid connection type.' })
      }
      const { kind } = parsed.data

      const receiver = await prisma.user.findUnique({
        where: { id: receiverId },
        select: { id: true, isBanned: true },
      })
      if (!receiver || receiver.isBanned) {
        return reply.code(404).send({ error: 'User not found.' })
      }

      // Check if any connection or request already exists between these two users
      const existing = await prisma.relationshipTag.findFirst({
        where: {
          OR: [
            { senderId, receiverId },
            { senderId: receiverId, receiverId: senderId },
          ],
        },
      })
      if (existing) {
        if (existing.accepted) {
          return reply.code(409).send({ error: 'You are already connected with this user.' })
        }
        return reply.code(409).send({ error: 'A connection request is already pending between you two.' })
      }

      const [senderSlot, receiverSlot] = await Promise.all([
        checkConnectionSlotAvailable(senderId, kind),
        checkConnectionSlotAvailable(receiverId, kind),
      ])
      if (!senderSlot.ok) return reply.code(400).send({ error: senderSlot.reason })
      if (!receiverSlot.ok) {
        return reply.code(400).send({ error: 'This user has no available slots for that connection type.' })
      }

      const created = await prisma.relationshipTag.create({
        data: {
          senderId,
          receiverId,
          kind,
          coinCost: 0,
          accepted: false,
        },
      })

      emitToUser(receiverId, 'profile:social_updated', { kind: 'connection_request' })

      return reply.code(201).send({
        ok: true,
        requestId: created.id,
        kind: created.kind,
      })
    },
  )

  // Accept or Decline an incoming Connection Request
  app.post<{ Params: { id: string } }>(
    '/api/v1/connections/:id/respond',
    async (request, reply) => {
      let decoded: { sub: string }
      try {
        decoded = await request.jwtVerify<{ sub: string }>()
      } catch {
        return reply.code(401).send({ error: 'Unauthorized' })
      }

      const userId = decoded.sub
      const connId = request.params.id?.trim()
      if (!connId || !OBJECT_ID_RE.test(connId)) {
        return reply.code(400).send({ error: 'Invalid connection ID' })
      }

      const parsed = connectionRespondSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.code(400).send({ error: 'Invalid action.' })
      }

      const tag = await prisma.relationshipTag.findUnique({ where: { id: connId } })
      if (!tag || tag.receiverId !== userId) {
        return reply.code(404).send({ error: 'Connection request not found.' })
      }
      if (tag.accepted) {
        return reply.send({ ok: true, accepted: true })
      }

      if (parsed.data.action === 'decline') {
        await prisma.relationshipTag.delete({ where: { id: connId } })
        emitToUser(tag.senderId, 'profile:social_updated', { kind: 'connection_declined' })
        return reply.send({ ok: true, accepted: false })
      }

      // Re-verify slot limits for both users before accepting
      const [senderSlot, receiverSlot] = await Promise.all([
        checkConnectionSlotAvailable(tag.senderId, tag.kind),
        checkConnectionSlotAvailable(tag.receiverId, tag.kind),
      ])
      if (!receiverSlot.ok) return reply.code(400).send({ error: receiverSlot.reason })
      if (!senderSlot.ok) {
        return reply.code(400).send({ error: 'The sender no longer has an open connection slot.' })
      }

      await prisma.relationshipTag.update({
        where: { id: connId },
        data: { accepted: true },
      })

      emitToUser(tag.senderId, 'profile:social_updated', { kind: 'connection_accepted' })
      emitToUser(tag.receiverId, 'profile:social_updated', { kind: 'connection_accepted' })

      return reply.send({ ok: true, accepted: true })
    },
  )

  // Reorder accepted connections placement for the current user's profile
  app.put('/api/v1/connections/reorder', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const userId = decoded.sub
    const body = request.body as { order?: unknown } | null
    const rawOrder = Array.isArray(body?.order) ? body.order : null
    if (!rawOrder || rawOrder.length > 10) {
      return reply.code(400).send({ error: 'Invalid connection order.' })
    }

    const uniqueIds: string[] = []
    for (const item of rawOrder) {
      if (typeof item !== 'string' || !OBJECT_ID_RE.test(item)) {
        return reply.code(400).send({ error: 'Invalid connection ID in order.' })
      }
      if (!uniqueIds.includes(item)) uniqueIds.push(item)
    }

    const accepted = await prisma.relationshipTag.findMany({
      where: {
        accepted: true,
        OR: [{ senderId: userId }, { receiverId: userId }],
      },
      select: { id: true },
    })
    const allowedSet = new Set(accepted.map((row) => row.id))
    const sanitizedOrder = uniqueIds.filter((id) => allowedSet.has(id))

    await prisma.user.update({
      where: { id: userId },
      data: { connectionOrder: sanitizedOrder },
    })

    return reply.send({ ok: true, order: sanitizedOrder })
  })

  // Remove an accepted connection or cancel a pending request
  app.delete<{ Params: { id: string } }>('/api/v1/connections/:id', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const userId = decoded.sub
    const connId = request.params.id?.trim()
    if (!connId || !OBJECT_ID_RE.test(connId)) {
      return reply.code(400).send({ error: 'Invalid connection ID' })
    }

    const tag = await prisma.relationshipTag.findUnique({ where: { id: connId } })
    if (!tag || (tag.senderId !== userId && tag.receiverId !== userId)) {
      return reply.code(404).send({ error: 'Connection not found.' })
    }

    await prisma.relationshipTag.delete({ where: { id: connId } })
    const otherId = tag.senderId === userId ? tag.receiverId : tag.senderId

    // Clean removed ID from both users' connectionOrder (best-effort)
    Promise.all([tag.senderId, tag.receiverId].map(async (uid) => {
      const u = await prisma.user.findUnique({
        where: { id: uid },
        select: { connectionOrder: true },
      })
      if (u?.connectionOrder?.includes(connId)) {
        await prisma.user.update({
          where: { id: uid },
          data: { connectionOrder: u.connectionOrder.filter((id) => id !== connId) },
        })
      }
    })).catch(() => {})

    emitToUser(otherId, 'profile:social_updated', { kind: 'connection_removed' })

    return reply.send({ ok: true })
  })

  // Send a real Gold Coin Gift directly to a user (records exact sender -> receiver in GiftRecord)
  app.post<{ Params: { userId: string } }>('/api/v1/users/:userId/gift', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const senderId = decoded.sub
    const receiverId = request.params.userId?.trim()
    if (!receiverId || !OBJECT_ID_RE.test(receiverId)) {
      return reply.code(400).send({ error: 'Invalid user ID' })
    }
    if (senderId === receiverId) {
      return reply.code(400).send({ error: 'You cannot send a gift to yourself.' })
    }

    const parsed = profileGiftSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid gift selection.' })
    }

    const gift = PROFILE_GIFT_CATALOG.find((g) => g.id === parsed.data.giftId)
    if (!gift) {
      return reply.code(400).send({ error: 'Gift not found.' })
    }

    const receiver = await prisma.user.findUnique({
      where: { id: receiverId },
      select: { id: true, name: true, isBanned: true },
    })
    if (!receiver || receiver.isBanned) {
      return reply.code(404).send({ error: 'User not found.' })
    }

    // Atomic conditional coin debit
    const debit = await prisma.wallet.updateMany({
      where: {
        userId: senderId,
        purchasedGoldCoins: { gte: gift.coins },
      },
      data: {
        purchasedGoldCoins: { decrement: gift.coins },
      },
    })
    if (debit.count === 0) {
      return reply.code(400).send({ error: `Not enough Gold Coins (need ${gift.coins} coins).` })
    }

    const giftSource = parsed.data.source ?? 'PROFILE'
    const giftRoomCode = parsed.data.roomCode?.trim() || null

    let activeRoomEventId: string | null = null
    if (giftSource === 'ROOM' && giftRoomCode) {
      const room = await prisma.room.findUnique({
        where: { roomCode: giftRoomCode },
        select: { id: true },
      })
      if (room) {
        const now = new Date()
        const evt = await prisma.roomEvent.findFirst({
          where: {
            roomId: room.id,
            isCancelled: false,
            startsAt: { lte: now },
            endsAt: { gte: now },
          },
          orderBy: { startsAt: 'asc' },
          select: { id: true },
        })
        activeRoomEventId = evt?.id ?? null
      }
    }

    const [updatedWallet, createdGift] = await prisma.$transaction([
      prisma.wallet.findUniqueOrThrow({ where: { userId: senderId } }),
      prisma.giftRecord.create({
        data: {
          senderId,
          receiverId,
          giftName: gift.name,
          giftEmoji: gift.emoji,
          coins: gift.coins,
          source: giftSource,
          roomCode: giftRoomCode,
          roomEventId: activeRoomEventId,
        },
      }),
      ...(activeRoomEventId
        ? [
            prisma.roomEvent.update({
              where: { id: activeRoomEventId },
              data: {
                giftsCoinsTotal: { increment: gift.coins },
                giftsCount: { increment: 1 },
              },
            }),
          ]
        : []),
      prisma.coinTransaction.create({
        data: {
          userId: senderId,
          kind: 'GIFT_SENT',
          amount: -gift.coins,
          balanceType: 'PURCHASED',
          referenceId: receiverId,
        },
      }),
      prisma.wallet.upsert({
        where: { userId: receiverId },
        update: { earnedGoldCoins: { increment: gift.coins } },
        create: {
          userId: receiverId,
          purchasedGoldCoins: 0,
          earnedGoldCoins: gift.coins,
          crowns: 0,
        },
      }),
      prisma.coinTransaction.create({
        data: {
          userId: receiverId,
          kind: 'GIFT_EARNED',
          amount: gift.coins,
          balanceType: 'EARNED',
          referenceId: senderId,
        },
      }),
    ])

    emitToUser(receiverId, 'profile:social_updated', { kind: 'gift_received' })

    return reply.code(201).send({
      ok: true,
      giftId: createdGift.id,
      giftName: gift.name,
      giftEmoji: gift.emoji,
      coins: gift.coins,
      wallet: updatedWallet,
    })
  })

  // Upload & Set Custom Profile Picture (free for Host/Co-host/Admin/Official; 100 Gold Coins for normal users)
  app.post(
    '/api/v1/users/me/avatar',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      let decoded: { sub: string }
      try {
        decoded = await request.jwtVerify<{ sub: string }>()
      } catch {
        return reply.code(401).send({ error: 'Unauthorized' })
      }

      const existingUser = await prisma.user.findUnique({
        where: { id: decoded.sub },
        select: { id: true, avatarUrl: true, isHost: true, officialTier: true, isBanned: true },
      })
      if (!existingUser || existingUser.isBanned) {
        return reply.code(401).send({ error: 'Unauthorized' })
      }

      const file = await request.file({
        limits: { files: 1, fileSize: MAX_AVATAR_BYTES },
      })
      if (!file) {
        return reply.code(400).send({ error: 'No image file provided.' })
      }
      if (!ALLOWED_AVATAR_MIME_TYPES.has(file.mimetype)) {
        return reply
          .code(400)
          .send({ error: 'Unsupported image format. Use JPEG, PNG, WebP, or AVIF.' })
      }

      const buffer = await file.toBuffer()
      if (buffer.length > MAX_AVATAR_BYTES) {
        return reply.code(400).send({ error: 'Image must be 5 MB or smaller.' })
      }

      const webpBuffer = await sharp(buffer)
        .rotate()
        .resize({ width: 512, height: 512, fit: 'cover' })
        .webp({ quality: 84 })
        .toBuffer()

      let avatarUrl: string
      let avatarStorageRef: string
      let storedInCloudinary = false
      const gridFsStorage = getMomentStorageProvider('GRIDFS')

      if (isCloudinaryImageUploadRequired()) {
        const uploaded = await uploadImageBufferToCloudinary({
          buffer: webpBuffer,
          folder: `ochat/avatars/${existingUser.id}`,
          deliveryType: 'upload',
        })
        avatarUrl = uploaded.optimizedUrl
        avatarStorageRef = uploaded.publicId
        storedInCloudinary = true
      } else {
        const stored = await gridFsStorage.uploadBuffer(webpBuffer, {
          filename: `user-avatar-${existingUser.id}-${Date.now()}.webp`,
          contentType: 'image/webp',
          metadata: { userId: existingUser.id, kind: 'USER_AVATAR' },
        })
        avatarUrl = `/api/v1/users/avatar/${stored.storageRef}`
        avatarStorageRef = stored.storageRef
      }

      const isFreeAvatarChange =
        Boolean(existingUser.isHost) ||
        existingUser.officialTier === 'INTERNAL' ||
        existingUser.officialTier === 'EXTERNAL'

      try {
        const updated = await prisma.$transaction(async (tx) => {
          if (!isFreeAvatarChange) {
            const debited = await tx.wallet.updateMany({
              where: {
                userId: existingUser.id,
                purchasedGoldCoins: { gte: AVATAR_CHANGE_COIN_COST },
              },
              data: {
                purchasedGoldCoins: { decrement: AVATAR_CHANGE_COIN_COST },
              },
            })
            if (debited.count === 0) {
              throw new Error('INSUFFICIENT_AVATAR_COINS')
            }
            await tx.coinTransaction.create({
              data: {
                userId: existingUser.id,
                kind: 'PROFILE_AVATAR',
                amount: -AVATAR_CHANGE_COIN_COST,
                balanceType: 'PURCHASED',
                referenceId: avatarStorageRef,
              },
            })
          }

          return tx.user.update({
            where: { id: existingUser.id },
            data: { avatarUrl },
            include: { wallet: true, photos: { orderBy: { position: 'asc' } } },
          })
        })

        const oldAvatarPrefix = '/api/v1/users/avatar/'
        if (existingUser.avatarUrl?.startsWith(oldAvatarPrefix)) {
          const oldFileId = existingUser.avatarUrl.slice(oldAvatarPrefix.length).trim()
          if (OBJECT_ID_RE.test(oldFileId) && oldFileId !== avatarStorageRef) {
            void gridFsStorage.delete(oldFileId).catch(() => {})
          }
        } else {
          const oldPublicId = extractCloudinaryPublicId(
            existingUser.avatarUrl,
            `ochat/avatars/${existingUser.id}/`,
          )
          if (oldPublicId && oldPublicId !== avatarStorageRef) {
            void deleteFromCloudinary(oldPublicId, { resourceType: 'image', deliveryType: 'upload' })
          }
        }

        return reply.code(200).send({
          user: serializeUser(updated),
          wallet: updated.wallet,
          avatarUrl,
          chargedCoins: isFreeAvatarChange ? 0 : AVATAR_CHANGE_COIN_COST,
        })
      } catch (err) {
        if (storedInCloudinary) {
          void deleteFromCloudinary(avatarStorageRef, { resourceType: 'image', deliveryType: 'upload' })
        } else {
          void gridFsStorage.delete(avatarStorageRef).catch(() => {})
        }
        if (err instanceof Error && err.message === 'INSUFFICIENT_AVATAR_COINS') {
          return reply.code(400).send({
            error: `You need ${AVATAR_CHANGE_COIN_COST} Gold Coins to upload and change your profile picture.`,
          })
        }
        throw err
      }
    },
  )

  // Stream User Custom Avatar from MongoDB GridFS
  app.get<{ Params: { fileId: string } }>(
    '/api/v1/users/avatar/:fileId',
    async (request, reply) => {
      const fileId = request.params.fileId.trim()
      if (!OBJECT_ID_RE.test(fileId)) {
        return reply.code(400).send({ error: 'Invalid avatar ID.' })
      }

      const storage = getMomentStorageProvider('GRIDFS')
      const meta = await storage.getMetadata(fileId)
      if (!meta || !meta.filename.startsWith('user-avatar-')) {
        return reply.code(404).send({ error: 'Avatar not found.' })
      }

      reply.header('Content-Type', meta.contentType || 'image/webp')
      reply.header('Content-Length', String(meta.sizeBytes))
      reply.header('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800')
      reply.header('X-Content-Type-Options', 'nosniff')
      return reply.send(storage.openDownloadStream(fileId))
    },
  )

  type SocialCursor = { ts: Date; id: string }

  function encodeSocialCursor(ts: Date, id: string): string {
    return Buffer.from(JSON.stringify({ ts: ts.toISOString(), id })).toString('base64url')
  }

  function decodeSocialCursor(raw?: string): SocialCursor | null {
    if (!raw) return null
    try {
      const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as {
        ts?: string
        id?: string
      }
      if (!parsed.ts || !parsed.id || !OBJECT_ID_RE.test(parsed.id)) return null
      const ts = new Date(parsed.ts)
      if (Number.isNaN(ts.getTime())) return null
      return { ts, id: parsed.id }
    } catch {
      return null
    }
  }

  function parseListLimit(raw?: string): number {
    const n = Number(raw)
    if (!Number.isFinite(n) || n <= 0) return 20
    return Math.min(50, Math.floor(n))
  }

  async function getBlockedUserSet(viewerId: string): Promise<Set<string>> {
    const blocks = await prisma.userBlock.findMany({
      where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
      select: { blockerId: true, blockedId: true },
    })
    const set = new Set<string>()
    for (const b of blocks) {
      set.add(b.blockerId === viewerId ? b.blockedId : b.blockerId)
    }
    return set
  }

  async function hydrateSocialUserMap(viewerId: string, userIds: string[]) {
    const uniqueIds = Array.from(new Set(userIds)).filter((id) => OBJECT_ID_RE.test(id))
    if (uniqueIds.length === 0) return new Map<string, Record<string, unknown>>()

    const [users, viewerFollows, reverseFollows] = await Promise.all([
      prisma.user.findMany({
        where: { id: { in: uniqueIds }, isBanned: false },
        select: {
          id: true,
          numericId: true,
          name: true,
          avatarUrl: true,
          gender: true,
          level: true,
          officialTier: true,
          subscriptionTier: true,
          bio: true,
        },
      }),
      prisma.userFollow.findMany({
        where: { followerId: viewerId, followingId: { in: uniqueIds } },
        select: { followingId: true },
      }),
      prisma.userFollow.findMany({
        where: { followerId: { in: uniqueIds }, followingId: viewerId },
        select: { followerId: true },
      }),
    ])

    const followingSet = new Set(viewerFollows.map((f) => f.followingId))
    const followerSet = new Set(reverseFollows.map((f) => f.followerId))
    const map = new Map<string, Record<string, unknown>>()

    for (const u of users) {
      map.set(u.id, {
        id: u.id,
        numericId: u.numericId,
        name: u.name,
        avatarUrl: sanitizePublicMediaUrl(u.avatarUrl),
        gender: u.gender,
        level: u.level,
        officialTier: u.officialTier ?? 'NONE',
        subscriptionTier: u.subscriptionTier,
        bio: u.bio,
        online: isUserOnline(u.id),
        isSelf: u.id === viewerId,
        isFollowing: followingSet.has(u.id),
        followsYou: followerSet.has(u.id),
      })
    }
    return map
  }

  // Paginated Following List
  app.get<{
    Params: { userId: string }
    Querystring: { limit?: string; cursor?: string }
  }>('/api/v1/users/:userId/following', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const viewerId = decoded.sub
    const targetId = request.params.userId === 'me' ? viewerId : request.params.userId
    if (!OBJECT_ID_RE.test(targetId)) {
      return reply.code(400).send({ error: 'Invalid user ID' })
    }

    const limit = parseListLimit(request.query.limit)
    const cursor = decodeSocialCursor(request.query.cursor)
    const blockedSet = await getBlockedUserSet(viewerId)

    const rows = await prisma.userFollow.findMany({
      where: {
        followerId: targetId,
        ...(blockedSet.size > 0 ? { followingId: { notIn: Array.from(blockedSet) } } : {}),
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.ts } },
                { createdAt: cursor.ts, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: { id: true, followingId: true, createdAt: true },
    })

    const hasMore = rows.length > limit
    const pageRows = hasMore ? rows.slice(0, limit) : rows
    const userMap = await hydrateSocialUserMap(
      viewerId,
      pageRows.map((r) => r.followingId),
    )

    const items = pageRows
      .map((r) => userMap.get(r.followingId))
      .filter((item): item is Record<string, unknown> => Boolean(item))

    const last = pageRows[pageRows.length - 1]
    const nextCursor = hasMore && last ? encodeSocialCursor(last.createdAt, last.id) : null
    return reply.send({ items, nextCursor })
  })

  // Paginated Followers List
  app.get<{
    Params: { userId: string }
    Querystring: { limit?: string; cursor?: string }
  }>('/api/v1/users/:userId/followers', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const viewerId = decoded.sub
    const targetId = request.params.userId === 'me' ? viewerId : request.params.userId
    if (!OBJECT_ID_RE.test(targetId)) {
      return reply.code(400).send({ error: 'Invalid user ID' })
    }

    const limit = parseListLimit(request.query.limit)
    const cursor = decodeSocialCursor(request.query.cursor)
    const blockedSet = await getBlockedUserSet(viewerId)

    const rows = await prisma.userFollow.findMany({
      where: {
        followingId: targetId,
        ...(blockedSet.size > 0 ? { followerId: { notIn: Array.from(blockedSet) } } : {}),
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.ts } },
                { createdAt: cursor.ts, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: { id: true, followerId: true, createdAt: true },
    })

    const hasMore = rows.length > limit
    const pageRows = hasMore ? rows.slice(0, limit) : rows
    const userMap = await hydrateSocialUserMap(
      viewerId,
      pageRows.map((r) => r.followerId),
    )

    const items = pageRows
      .map((r) => userMap.get(r.followerId))
      .filter((item): item is Record<string, unknown> => Boolean(item))

    const last = pageRows[pageRows.length - 1]
    const nextCursor = hasMore && last ? encodeSocialCursor(last.createdAt, last.id) : null
    return reply.send({ items, nextCursor })
  })

  // Paginated Profile Visitors List (self-only)
  app.get<{
    Querystring: { limit?: string; cursor?: string }
  }>('/api/v1/users/me/visitors', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const viewerId = decoded.sub
    const limit = parseListLimit(request.query.limit)
    const cursor = decodeSocialCursor(request.query.cursor)
    const blockedSet = await getBlockedUserSet(viewerId)

    if (!cursor) {
      prisma.user
        .update({
          where: { id: viewerId },
          data: { lastVisitorsSeenAt: new Date() },
        })
        .catch(() => {})
    }

    const rows = await prisma.profileVisitor.findMany({
      where: {
        profileUserId: viewerId,
        ...(blockedSet.size > 0 ? { visitorId: { notIn: Array.from(blockedSet) } } : {}),
        ...(cursor
          ? {
              OR: [
                { visitedAt: { lt: cursor.ts } },
                { visitedAt: cursor.ts, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ visitedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: { id: true, visitorId: true, visitedAt: true, visitCount: true },
    })

    const hasMore = rows.length > limit
    const pageRows = hasMore ? rows.slice(0, limit) : rows
    const userMap = await hydrateSocialUserMap(
      viewerId,
      pageRows.map((r) => r.visitorId),
    )

    const items = pageRows
      .map((r) => {
        const user = userMap.get(r.visitorId)
        if (!user) return null
        return {
          ...user,
          visitedAt: r.visitedAt.toISOString(),
          visitCount: r.visitCount,
        }
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))

    const last = pageRows[pageRows.length - 1]
    const nextCursor = hasMore && last ? encodeSocialCursor(last.visitedAt, last.id) : null
    return reply.send({ items, nextCursor })
  })

  // Discover People to Follow (excludes self, blocked, and already-followed users)
  app.get<{
    Querystring: { limit?: string; cursor?: string; q?: string }
  }>('/api/v1/users/discover', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const viewerId = decoded.sub
    const limit = parseListLimit(request.query.limit)
    const cursor = decodeSocialCursor(request.query.cursor)
    const q = (request.query.q ?? '').trim()

    const [blockedSet, alreadyFollowing] = await Promise.all([
      getBlockedUserSet(viewerId),
      prisma.userFollow.findMany({
        where: { followerId: viewerId },
        select: { followingId: true },
      }),
    ])

    const excludeIds = new Set<string>([viewerId, ...blockedSet, ...alreadyFollowing.map((f) => f.followingId)])
    const numericQuery = /^\d+$/.test(q) ? Number(q) : null

    const rows = await prisma.user.findMany({
      where: {
        isBanned: false,
        id: { notIn: Array.from(excludeIds) },
        ...(q
          ? numericQuery !== null
            ? {
                OR: [
                  { numericId: numericQuery },
                  { name: { contains: q, mode: 'insensitive' } },
                ],
              }
            : { name: { contains: q, mode: 'insensitive' } }
          : {}),
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.ts } },
                { createdAt: cursor.ts, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: {
        id: true,
        numericId: true,
        name: true,
        avatarUrl: true,
        gender: true,
        level: true,
        officialTier: true,
        subscriptionTier: true,
        bio: true,
        createdAt: true,
      },
    })

    const hasMore = rows.length > limit
    const pageRows = hasMore ? rows.slice(0, limit) : rows

    const reverseFollows =
      pageRows.length > 0
        ? await prisma.userFollow.findMany({
            where: {
              followerId: { in: pageRows.map((u) => u.id) },
              followingId: viewerId,
            },
            select: { followerId: true },
          })
        : []
    const followerSet = new Set(reverseFollows.map((f) => f.followerId))

    const items = pageRows.map((u) => ({
      id: u.id,
      numericId: u.numericId,
      name: u.name,
      avatarUrl: sanitizePublicMediaUrl(u.avatarUrl),
      gender: u.gender,
      level: u.level,
      officialTier: u.officialTier ?? 'NONE',
      subscriptionTier: u.subscriptionTier,
      bio: u.bio,
      online: isUserOnline(u.id),
      isSelf: false,
      isFollowing: false,
      followsYou: followerSet.has(u.id),
    }))

    const last = pageRows[pageRows.length - 1]
    const nextCursor = hasMore && last ? encodeSocialCursor(last.createdAt, last.id) : null
    return reply.send({ items, nextCursor })
  })

  // ── INTERNAL OFFICIAL ONLY: Promote / Manage External Official Users ──
  const requireInternalOfficial = async (request: { jwtVerify: <T>() => Promise<T> }) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return { status: 401 as const, error: 'Unauthorized' }
    }
    if (!decoded?.sub || !OBJECT_ID_RE.test(decoded.sub)) {
      return { status: 401 as const, error: 'Unauthorized' }
    }
    const caller = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: { id: true, officialTier: true, isBanned: true },
    })
    if (!caller || caller.isBanned) {
      return { status: 401 as const, error: 'Unauthorized' }
    }
    if (caller.officialTier !== 'INTERNAL') {
      return {
        status: 403 as const,
        error: 'Only internal official users can manage external officials.',
      }
    }
    return { status: 200 as const, caller }
  }

  const ADMIN_OFFICIAL_USER_SELECT = {
    id: true,
    numericId: true,
    name: true,
    avatarUrl: true,
    level: true,
    officialTier: true,
    wallet: { select: { purchasedGoldCoins: true } },
  } as const

  const serializeAdminOfficialUser = (u: {
    id: string
    numericId: number
    name: string
    avatarUrl: string | null
    level: number
    officialTier: string
    wallet: { purchasedGoldCoins: number } | null
  }) => ({
    id: u.id,
    numericId: u.numericId,
    name: u.name,
    avatarUrl: sanitizePublicMediaUrl(u.avatarUrl),
    level: u.level,
    officialTier: u.officialTier,
    purchasedGoldCoins: u.wallet?.purchasedGoldCoins ?? 0,
  })

  app.get('/api/v1/admin/officials', async (request, reply) => {
    const auth = await requireInternalOfficial(request)
    if (auth.status !== 200) return reply.code(auth.status).send({ error: auth.error })

    const officials = await prisma.user.findMany({
      where: { officialTier: 'EXTERNAL', isBanned: false },
      orderBy: { updatedAt: 'desc' },
      take: 50,
      select: ADMIN_OFFICIAL_USER_SELECT,
    })

    return reply.send({ users: officials.map(serializeAdminOfficialUser) })
  })

  app.get<{ Querystring: { q?: string } }>(
    '/api/v1/admin/users/lookup',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const auth = await requireInternalOfficial(request)
      if (auth.status !== 200) return reply.code(auth.status).send({ error: auth.error })

      const q = (request.query.q ?? '').trim()
      if (!q) return reply.send({ users: [] })

      const isNumeric = /^\d{1,10}$/.test(q)
      const numericVal = isNumeric ? Number(q) : NaN
      if (isNumeric && (!Number.isSafeInteger(numericVal) || numericVal > 2_147_483_647)) {
        return reply.code(400).send({ error: 'Invalid numeric user ID.' })
      }

      const users = await prisma.user.findMany({
        where: {
          isBanned: false,
          ...(isNumeric
            ? { numericId: numericVal }
            : { name: { contains: q, mode: 'insensitive' } }),
        },
        take: 10,
        select: ADMIN_OFFICIAL_USER_SELECT,
      })

      return reply.send({ users: users.map(serializeAdminOfficialUser) })
    },
  )

  app.post<{ Params: { userId: string } }>(
    '/api/v1/admin/users/:userId/promote-external',
    async (request, reply) => {
      const auth = await requireInternalOfficial(request)
      if (auth.status !== 200) return reply.code(auth.status).send({ error: auth.error })

      const targetId = request.params.userId.trim()
      if (!OBJECT_ID_RE.test(targetId)) {
        return reply.code(400).send({ error: 'Invalid user ID.' })
      }

      const target = await prisma.user.findUnique({
        where: { id: targetId },
        include: { wallet: true },
      })
      if (!target || target.isBanned) {
        return reply.code(404).send({ error: 'User not found.' })
      }
      if (target.officialTier === 'INTERNAL') {
        return reply.code(400).send({ error: 'Cannot modify an internal official user.' })
      }

      const prevCoins = target.wallet?.purchasedGoldCoins ?? 0
      const nextCoins = Math.max(prevCoins, 300)
      const coinDelta = nextCoins - prevCoins
      const nextLevel = Math.max(target.level, 5)

      const updated = await prisma.$transaction(async (tx) => {
        await tx.wallet.upsert({
          where: { userId: target.id },
          create: { userId: target.id, purchasedGoldCoins: 300 },
          update: { purchasedGoldCoins: nextCoins },
        })
        if (coinDelta > 0) {
          await tx.coinTransaction.create({
            data: {
              userId: target.id,
              kind: 'OFFICIAL_GRANT',
              amount: coinDelta,
              balanceType: 'PURCHASED',
              referenceId: auth.caller.id,
            },
          })
        }
        return tx.user.update({
          where: { id: target.id },
          data: {
            officialTier: 'EXTERNAL',
            level: nextLevel,
          },
          select: ADMIN_OFFICIAL_USER_SELECT,
        })
      })

      return reply.send({ user: serializeAdminOfficialUser(updated) })
    },
  )

  app.post<{ Params: { userId: string } }>(
    '/api/v1/admin/users/:userId/revoke-external',
    async (request, reply) => {
      const auth = await requireInternalOfficial(request)
      if (auth.status !== 200) return reply.code(auth.status).send({ error: auth.error })

      const targetId = request.params.userId.trim()
      if (!OBJECT_ID_RE.test(targetId)) {
        return reply.code(400).send({ error: 'Invalid user ID.' })
      }

      const target = await prisma.user.findUnique({
        where: { id: targetId },
        select: { id: true, officialTier: true, isBanned: true },
      })
      if (!target || target.isBanned) {
        return reply.code(404).send({ error: 'User not found.' })
      }
      if (target.officialTier === 'INTERNAL') {
        return reply.code(400).send({ error: 'Cannot demote an internal official user.' })
      }

      const updated = await prisma.user.update({
        where: { id: target.id },
        data: { officialTier: 'NONE' },
        select: ADMIN_OFFICIAL_USER_SELECT,
      })

      return reply.send({ user: serializeAdminOfficialUser(updated) })
    },
  )
}
