import { MomentVisibility, Prisma } from '@prisma/client'
import type { FastifyRequest } from 'fastify'

import { prisma } from '../../db/prisma.js'

const OBJECT_ID_RE = /^[a-f\d]{24}$/i

export function isValidObjectId(value: string): boolean {
  return OBJECT_ID_RE.test(value)
}

export function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(`${createdAt.toISOString()}|${id}`, 'utf8').toString('base64url')
}

export function decodeCursor(raw?: string): { createdAt: Date; id: string } | null {
  if (!raw) return null
  try {
    const decoded = Buffer.from(raw.trim(), 'base64url').toString('utf8')
    const sep = decoded.indexOf('|')
    if (sep <= 0) return null
    const createdAt = new Date(decoded.slice(0, sep))
    const id = decoded.slice(sep + 1)
    if (Number.isNaN(createdAt.getTime()) || !isValidObjectId(id)) return null
    return { createdAt, id }
  } catch {
    return null
  }
}

export async function getOptionalViewerId(request: FastifyRequest): Promise<string | null> {
  const auth = request.headers.authorization
  if (!auth || !auth.startsWith('Bearer ')) return null
  try {
    const decoded = await request.jwtVerify<{ sub: string; purpose?: string }>()
    if (decoded?.purpose === 'moment-media') return null
    return decoded?.sub && isValidObjectId(decoded.sub) ? decoded.sub : null
  } catch {
    return null
  }
}

export async function requireActiveUser(request: FastifyRequest) {
  let decoded: { sub: string; purpose?: string }
  try {
    decoded = await request.jwtVerify<{ sub: string; purpose?: string }>()
  } catch {
    return null
  }
  if (decoded?.purpose === 'moment-media') return null
  if (!decoded?.sub || !isValidObjectId(decoded.sub)) return null
  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
    select: { id: true, name: true, avatarUrl: true, officialTier: true, isBanned: true },
  })
  if (!user || user.isBanned) return null
  return user
}

export async function isBlockedBetween(userA: string, userB: string): Promise<boolean> {
  if (userA === userB) return false
  const block = await prisma.userBlock.findFirst({
    where: {
      OR: [
        { blockerId: userA, blockedId: userB },
        { blockerId: userB, blockedId: userA },
      ],
    },
    select: { id: true },
  })
  return Boolean(block)
}

export async function getViewerFilterContext(viewerId: string | null) {
  if (!viewerId) {
    return {
      blockedUserIds: [] as string[],
      hiddenMomentIds: [] as string[],
      followingIds: [] as string[],
    }
  }

  const [blocks, hidden, follows] = await Promise.all([
    prisma.userBlock.findMany({
      where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
      select: { blockerId: true, blockedId: true },
    }),
    prisma.hiddenMoment.findMany({
      where: { userId: viewerId },
      select: { momentId: true },
    }),
    prisma.userFollow.findMany({
      where: { followerId: viewerId },
      select: { followingId: true },
    }),
  ])

  const blockedSet = new Set<string>()
  for (const b of blocks) {
    if (b.blockerId !== viewerId) blockedSet.add(b.blockerId)
    if (b.blockedId !== viewerId) blockedSet.add(b.blockedId)
  }

  return {
    blockedUserIds: Array.from(blockedSet),
    hiddenMomentIds: hidden.map((h) => h.momentId),
    followingIds: follows.map((f) => f.followingId),
  }
}

export type MomentAccessResult =
  | {
      ok: true
      moment: {
        id: string
        authorId: string
        caption: string | null
        visibility: MomentVisibility
        likesCount: number
        commentsCount: number
        sharesCount: number
        isDeleted: boolean
      }
    }
  | { ok: false; status: 403 | 404; error: string }

/**
 * Single source of truth for checking whether viewerId can view/interact with a Moment.
 * Enforces: soft-delete, banned author, bidirectional UserBlock, HiddenMoment, and PUBLIC/FOLLOWERS visibility.
 */
export async function assertCanAccessMoment(
  momentId: string,
  viewerId: string | null,
  options?: { allowHidden?: boolean },
): Promise<MomentAccessResult> {
  const moment = await prisma.moment.findUnique({
    where: { id: momentId },
    select: {
      id: true,
      authorId: true,
      caption: true,
      visibility: true,
      likesCount: true,
      commentsCount: true,
      sharesCount: true,
      isDeleted: true,
      author: { select: { isBanned: true } },
    },
  })

  if (!moment || moment.isDeleted || moment.author.isBanned) {
    return { ok: false, status: 404, error: 'Moment not found.' }
  }

  if (viewerId) {
    const blocked = await isBlockedBetween(viewerId, moment.authorId)
    if (blocked) {
      return { ok: false, status: 404, error: 'Moment not found.' }
    }

    if (!options?.allowHidden) {
      const hidden = await prisma.hiddenMoment.findUnique({
        where: { userId_momentId: { userId: viewerId, momentId: moment.id } },
        select: { id: true },
      })
      if (hidden) {
        return { ok: false, status: 404, error: 'Moment not found.' }
      }
    }
  }

  if (moment.visibility === MomentVisibility.FOLLOWERS) {
    if (!viewerId) {
      return { ok: false, status: 403, error: 'This Moment is visible to followers only.' }
    }
    if (viewerId !== moment.authorId) {
      const follow = await prisma.userFollow.findUnique({
        where: {
          followerId_followingId: { followerId: viewerId, followingId: moment.authorId },
        },
        select: { id: true },
      })
      if (!follow) {
        return { ok: false, status: 403, error: 'This Moment is visible to followers only.' }
      }
    }
  }

  return {
    ok: true,
    moment: {
      id: moment.id,
      authorId: moment.authorId,
      caption: moment.caption,
      visibility: moment.visibility,
      likesCount: moment.likesCount,
      commentsCount: moment.commentsCount,
      sharesCount: moment.sharesCount,
      isDeleted: moment.isDeleted,
    },
  }
}

function isTransientTxError(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2034') {
    return true
  }
  const msg = err instanceof Error ? err.message : String(err)
  return (
    msg.includes('TransientTransactionError') ||
    msg.includes('WriteConflict') ||
    msg.includes('write conflict') ||
    msg.includes('deadlock')
  )
}

export async function runTransactionWithRetry<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  maxRetries = 5,
): Promise<T> {
  let attempt = 0
  while (true) {
    try {
      return await prisma.$transaction(fn)
    } catch (err) {
      attempt++
      if (attempt >= maxRetries || !isTransientTxError(err)) {
        throw err
      }
      await new Promise((resolve) => setTimeout(resolve, 30 * attempt + Math.floor(Math.random() * 25)))
    }
  }
}

/**
 * Internal counter reconciliation utility for a single Moment.
 * Safe to invoke on-demand when repairing drift without scanning unrelated user data.
 */
export async function reconcileMomentCounters(momentId: string) {
  const [likesCount, commentsCount, sharesCount] = await Promise.all([
    prisma.momentLike.count({ where: { momentId } }),
    prisma.momentComment.count({ where: { momentId, isDeleted: false } }),
    prisma.momentShare.count({ where: { momentId } }),
  ])

  return prisma.moment.update({
    where: { id: momentId },
    data: { likesCount, commentsCount, sharesCount },
    select: { id: true, likesCount: true, commentsCount: true, sharesCount: true },
  })
}
