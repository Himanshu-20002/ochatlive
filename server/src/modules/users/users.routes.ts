import type { FastifyInstance } from 'fastify'

import { sanitizePublicMediaUrl } from '../../config/env.js'
import { prisma } from '../../db/prisma.js'
import { emitToUser, isUserOnline } from '../../sockets/index.js'

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i
const VISIT_THROTTLE_MS = 10 * 60 * 1000 // 10 min per (viewer, target) to prevent tap spam
const visitThrottleMap = new Map<string, number>()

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

    // Throttled visitor increment + real-time push to the visited user's active session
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
        avatarUrl: sanitizePublicMediaUrl(user.avatarUrl) || '/images/avatars/boy-1.webp',
        age: user.age,
        gender: user.gender,
        bio: user.bio,
        zone: user.zone?.trim() || 'Love Zone',
        interests: user.interests.slice(0, 6),
        level: user.level,
        isHost: Boolean(user.isHost),
        subscriptionTier: user.subscriptionTier,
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
}
