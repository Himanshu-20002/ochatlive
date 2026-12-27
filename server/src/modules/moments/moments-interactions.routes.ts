import { MomentShareChannel, MomentVisibility, NotificationKind, Prisma } from '@prisma/client'
import crypto from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'

import { sanitizePublicMediaUrl } from '../../config/env.js'
import { prisma } from '../../db/prisma.js'
import { emitToUser } from '../../sockets/index.js'
import {
  buildLikeDedupeKey,
  buildNotificationPreview,
  createNotificationInTx,
  type CreatedNotificationRecord,
  dispatchNotificationsAfterCommit,
  MAX_MENTIONS_PER_ITEM,
  resolveEligibleMentionUserIds,
} from '../notifications/notification.service.js'
import {
  assertCanAccessMoment,
  getOptionalViewerId,
  getViewerFilterContext,
  isBlockedBetween,
  isValidObjectId,
  requireActiveUser,
  runTransactionWithRetry,
} from './moment-auth.js'

const MAX_COMMENT_LEN = 500
const MAX_REPORT_DETAILS_LEN = 500
const DEFAULT_COMMENTS_LIMIT = 20
const MAX_COMMENTS_LIMIT = 50

const REPORT_REASONS = [
  'Spam',
  'Harassment',
  'Inappropriate content',
  'Misleading content',
  'Other',
] as const

const createCommentSchema = z.object({
  text: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, { message: 'Comment text cannot be empty.' })
    .refine((v) => v.length <= MAX_COMMENT_LEN, {
      message: `Comment must be ${MAX_COMMENT_LEN} characters or fewer.`,
    }),
  parentCommentId: z
    .string()
    .trim()
    .refine(isValidObjectId, { message: 'Invalid parentCommentId.' })
    .optional(),
  replyToUserId: z
    .string()
    .trim()
    .refine(isValidObjectId, { message: 'Invalid replyToUserId.' })
    .optional(),
  mentionedUserIds: z
    .array(z.string().trim().refine(isValidObjectId, { message: 'Invalid mentioned user ID.' }))
    .max(MAX_MENTIONS_PER_ITEM)
    .optional(),
})

const shareMomentSchema = z
  .object({
    channel: z.nativeEnum(MomentShareChannel),
    recipientIds: z
      .array(z.string().trim().refine(isValidObjectId, { message: 'Invalid recipientId.' }))
      .min(1)
      .max(10)
      .optional(),
  })
  .refine((d) => d.channel !== MomentShareChannel.DM || (d.recipientIds && d.recipientIds.length > 0), {
    message: 'At least one recipientId is required for DM sharing.',
  })

const reportMomentSchema = z.object({
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(MAX_REPORT_DETAILS_LEN).optional(),
})

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(`${createdAt.toISOString()}|${id}`, 'utf8').toString('base64url')
}

function decodeCursor(raw?: string): { createdAt: Date; id: string } | null {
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

function parseUnreadMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const result: Record<string, number> = {}
  for (const [key, val] of Object.entries(raw)) {
    if (typeof val === 'number' && Number.isFinite(val)) result[key] = val
  }
  return result
}

type CommentWithAuthor = {
  id: string
  momentId: string
  authorId: string
  parentCommentId: string | null
  replyToUserId: string | null
  text: string
  likesCount: number
  repliesCount: number
  createdAt: Date
  updatedAt: Date
  author: {
    id: string
    numericId: number
    name: string
    avatarUrl: string | null
    officialTier: string
  }
}

function serializeComment(c: CommentWithAuthor, likedSet: Set<string>) {
  return {
    id: c.id,
    momentId: c.momentId,
    authorId: c.authorId,
    parentCommentId: c.parentCommentId,
    replyToUserId: c.replyToUserId,
    text: c.text,
    likesCount: Math.max(0, c.likesCount),
    repliesCount: Math.max(0, c.repliesCount),
    isLiked: likedSet.has(c.id),
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    author: {
      id: c.author.id,
      numericId: c.author.numericId,
      name: c.author.name,
      avatarUrl: sanitizePublicMediaUrl(c.author.avatarUrl) ?? '/images/ochat-logo.png',
      officialTier: c.author.officialTier,
      isVerified: c.author.officialTier !== 'NONE' || Boolean((c.author as { isHost?: boolean }).isHost),
    },
  }
}

const commentAuthorSelect = {
  id: true,
  numericId: true,
  name: true,
  avatarUrl: true,
  officialTier: true,
  isHost: true,
} as const

export async function momentsInteractionsRoutes(app: FastifyInstance) {
  // 1A. Like Moment (idempotent, transactional)
  app.post<{ Params: { id: string } }>(
    '/api/v1/moments/:id/like',
    { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const user = await requireActiveUser(request)
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const momentId = request.params.id.trim()
      if (!isValidObjectId(momentId)) {
        return reply.code(400).send({ error: 'Invalid Moment ID.' })
      }

      const access = await assertCanAccessMoment(momentId, user.id)
      if (!access.ok) return reply.code(access.status).send({ error: access.error })

      let result: { isLiked: boolean; likesCount: number }
      let createdNotif: CreatedNotificationRecord | null = null
      try {
        const txRes = await runTransactionWithRetry(async (tx) => {
          await tx.momentLike.create({
            data: { momentId, userId: user.id },
          })
          const updated = await tx.moment.update({
            where: { id: momentId },
            data: { likesCount: { increment: 1 } },
            select: { likesCount: true },
          })
          const notif = await createNotificationInTx(tx, {
            recipientId: access.moment.authorId,
            actorId: user.id,
            kind: NotificationKind.MOMENT_LIKE,
            momentId,
            preview: buildNotificationPreview(access.moment.caption),
            dedupeKey: buildLikeDedupeKey(momentId, user.id),
          })
          return {
            response: { isLiked: true, likesCount: Math.max(0, updated.likesCount) },
            notif,
          }
        })
        result = txRes.response
        createdNotif = txRes.notif
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          const current = await prisma.moment.findUnique({
            where: { id: momentId },
            select: { likesCount: true },
          })
          result = { isLiked: true, likesCount: Math.max(0, current?.likesCount ?? 0) }
        } else {
          throw err
        }
      }

      if (createdNotif) {
        void dispatchNotificationsAfterCommit([createdNotif])
      }

      return reply.send(result)
    },
  )

  // 1B. Unlike Moment (idempotent, non-negative)
  app.delete<{ Params: { id: string } }>(
    '/api/v1/moments/:id/like',
    { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const user = await requireActiveUser(request)
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const momentId = request.params.id.trim()
      if (!isValidObjectId(momentId)) {
        return reply.code(400).send({ error: 'Invalid Moment ID.' })
      }

      const access = await assertCanAccessMoment(momentId, user.id)
      if (!access.ok) return reply.code(access.status).send({ error: access.error })

      const result = await runTransactionWithRetry(async (tx) => {
        const deleted = await tx.momentLike.deleteMany({
          where: { momentId, userId: user.id },
        })
        if (deleted.count > 0) {
          await tx.moment.updateMany({
            where: { id: momentId, likesCount: { gt: 0 } },
            data: { likesCount: { decrement: 1 } },
          })
        }
        const current = await tx.moment.findUnique({
          where: { id: momentId },
          select: { likesCount: true },
        })
        return { isLiked: false, likesCount: Math.max(0, current?.likesCount ?? 0) }
      })

      return reply.send(result)
    },
  )

  // 2A. List Top-Level Comments (cursor paginated, excludes blocked users)
  app.get<{
    Params: { id: string }
    Querystring: { cursor?: string; limit?: string }
  }>('/api/v1/moments/:id/comments', async (request, reply) => {
    const momentId = request.params.id.trim()
    if (!isValidObjectId(momentId)) {
      return reply.code(400).send({ error: 'Invalid Moment ID.' })
    }

    const viewerId = await getOptionalViewerId(request)
    const access = await assertCanAccessMoment(momentId, viewerId)
    if (!access.ok) return reply.code(access.status).send({ error: access.error })

    const cursor = decodeCursor(request.query.cursor)
    if (request.query.cursor && !cursor) {
      return reply.code(400).send({ error: 'Invalid cursor.' })
    }

    const rawLimit = Number.parseInt(request.query.limit ?? String(DEFAULT_COMMENTS_LIMIT), 10)
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(rawLimit, 1), MAX_COMMENTS_LIMIT)
      : DEFAULT_COMMENTS_LIMIT

    const { blockedUserIds } = await getViewerFilterContext(viewerId)

    const andConditions: Record<string, unknown>[] = [
      { momentId },
      { parentCommentId: null },
      { isDeleted: false },
      { author: { isBanned: false } },
    ]
    if (blockedUserIds.length > 0) {
      andConditions.push({ authorId: { notIn: blockedUserIds } })
    }
    if (cursor) {
      andConditions.push({
        OR: [
          { createdAt: { lt: cursor.createdAt } },
          { createdAt: cursor.createdAt, id: { lt: cursor.id } },
        ],
      })
    }

    const rows = await prisma.momentComment.findMany({
      where: { AND: andConditions },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: { author: { select: commentAuthorSelect } },
    })

    const hasMore = rows.length > limit
    const pageRows = hasMore ? rows.slice(0, limit) : rows
    const last = pageRows[pageRows.length - 1]
    const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null

    const likedRows =
      viewerId && pageRows.length > 0
        ? await prisma.momentCommentLike.findMany({
            where: { userId: viewerId, commentId: { in: pageRows.map((c) => c.id) } },
            select: { commentId: true },
          })
        : []
    const likedSet = new Set(likedRows.map((r) => r.commentId))

    return reply.send({
      comments: pageRows.map((c) => serializeComment(c, likedSet)),
      nextCursor,
    })
  })

  // 2B. Create Comment or 1-Level Reply
  app.post<{ Params: { id: string } }>(
    '/api/v1/moments/:id/comments',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const user = await requireActiveUser(request)
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const momentId = request.params.id.trim()
      if (!isValidObjectId(momentId)) {
        return reply.code(400).send({ error: 'Invalid Moment ID.' })
      }

      const parsed = createCommentSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.code(400).send({
          error: parsed.error.issues[0]?.message || 'Invalid comment payload.',
        })
      }

      const access = await assertCanAccessMoment(momentId, user.id)
      if (!access.ok) return reply.code(access.status).send({ error: access.error })

      const { text, parentCommentId, replyToUserId, mentionedUserIds } = parsed.data
      let parentAuthorId: string | null = null

      if (parentCommentId) {
        const parent = await prisma.momentComment.findUnique({
          where: { id: parentCommentId },
          select: {
            id: true,
            momentId: true,
            authorId: true,
            parentCommentId: true,
            isDeleted: true,
          },
        })
        if (!parent || parent.isDeleted || parent.momentId !== momentId) {
          return reply.code(404).send({ error: 'Parent comment not found.' })
        }
        if (parent.parentCommentId !== null) {
          return reply.code(400).send({ error: 'Replies cannot be nested deeper than one level.' })
        }
        if (await isBlockedBetween(user.id, parent.authorId)) {
          return reply.code(403).send({ error: 'You cannot reply to this comment.' })
        }
        parentAuthorId = parent.authorId

        if (replyToUserId) {
          const validReplyTarget =
            replyToUserId === parent.authorId ||
            Boolean(
              await prisma.momentComment.findFirst({
                where: {
                  parentCommentId: parent.id,
                  authorId: replyToUserId,
                  isDeleted: false,
                },
                select: { id: true },
              }),
            )
          if (!validReplyTarget) {
            return reply.code(400).send({
              error: 'replyToUserId must belong to this comment thread.',
            })
          }
        }
      } else if (replyToUserId) {
        return reply.code(400).send({ error: 'replyToUserId is only valid on replies.' })
      }

      const mentionIds = await resolveEligibleMentionUserIds({
        actorId: user.id,
        momentAuthorId: access.moment.authorId,
        visibility: access.moment.visibility,
        explicitUserIds: mentionedUserIds,
        text,
      })

      const { comment: created, notifications: createdNotifs } = await runTransactionWithRetry(
        async (tx) => {
          const comment = await tx.momentComment.create({
            data: {
              momentId,
              authorId: user.id,
              parentCommentId: parentCommentId ?? null,
              replyToUserId: replyToUserId ?? null,
              text,
            },
            include: { author: { select: commentAuthorSelect } },
          })

          await tx.moment.update({
            where: { id: momentId },
            data: { commentsCount: { increment: 1 } },
          })

          if (parentCommentId) {
            await tx.momentComment.update({
              where: { id: parentCommentId },
              data: { repliesCount: { increment: 1 } },
            })
          }

          const notifs: CreatedNotificationRecord[] = []
          const notifiedRecipients = new Set<string>()
          const preview = buildNotificationPreview(text)

          if (!parentCommentId) {
            const n = await createNotificationInTx(tx, {
              recipientId: access.moment.authorId,
              actorId: user.id,
              kind: NotificationKind.MOMENT_COMMENT,
              momentId,
              commentId: comment.id,
              preview,
              dedupeKey: `comment:${comment.id}:${access.moment.authorId}`,
            })
            if (n) {
              notifs.push(n)
              notifiedRecipients.add(access.moment.authorId)
            }
          } else {
            const primaryTargetId = replyToUserId ?? parentAuthorId
            const replyRecipients = Array.from(
              new Set([primaryTargetId, parentAuthorId].filter((v): v is string => Boolean(v))),
            )
            for (const rid of replyRecipients) {
              if (notifiedRecipients.has(rid)) continue
              const n = await createNotificationInTx(tx, {
                recipientId: rid,
                actorId: user.id,
                kind: NotificationKind.MOMENT_REPLY,
                momentId,
                commentId: comment.id,
                parentCommentId,
                preview,
                dedupeKey: `reply:${comment.id}:${rid}`,
              })
              if (n) {
                notifs.push(n)
                notifiedRecipients.add(rid)
              }
            }
          }

          for (const mentionId of mentionIds) {
            if (notifiedRecipients.has(mentionId)) continue
            const n = await createNotificationInTx(tx, {
              recipientId: mentionId,
              actorId: user.id,
              kind: NotificationKind.MOMENT_MENTION,
              momentId,
              commentId: comment.id,
              parentCommentId: parentCommentId ?? null,
              preview,
              dedupeKey: `mention:comment:${comment.id}:${mentionId}`,
            })
            if (n) {
              notifs.push(n)
              notifiedRecipients.add(mentionId)
            }
          }

          return { comment, notifications: notifs }
        },
      )

      if (createdNotifs.length > 0) {
        void dispatchNotificationsAfterCommit(createdNotifs)
      }

      return reply.code(201).send({ comment: serializeComment(created, new Set()) })
    },
  )

  // 2C. List Replies for a Parent Comment
  app.get<{
    Params: { commentId: string }
    Querystring: { cursor?: string; limit?: string }
  }>('/api/v1/moments/comments/:commentId/replies', async (request, reply) => {
    const commentId = request.params.commentId.trim()
    if (!isValidObjectId(commentId)) {
      return reply.code(400).send({ error: 'Invalid comment ID.' })
    }

    const parent = await prisma.momentComment.findUnique({
      where: { id: commentId },
      select: { id: true, momentId: true, authorId: true, parentCommentId: true, isDeleted: true },
    })
    if (!parent || parent.isDeleted || parent.parentCommentId !== null) {
      return reply.code(404).send({ error: 'Comment not found.' })
    }

    const viewerId = await getOptionalViewerId(request)
    const access = await assertCanAccessMoment(parent.momentId, viewerId)
    if (!access.ok) return reply.code(access.status).send({ error: access.error })

    if (viewerId && (await isBlockedBetween(viewerId, parent.authorId))) {
      return reply.code(404).send({ error: 'Comment not found.' })
    }

    const cursor = decodeCursor(request.query.cursor)
    if (request.query.cursor && !cursor) {
      return reply.code(400).send({ error: 'Invalid cursor.' })
    }

    const rawLimit = Number.parseInt(request.query.limit ?? String(DEFAULT_COMMENTS_LIMIT), 10)
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(rawLimit, 1), MAX_COMMENTS_LIMIT)
      : DEFAULT_COMMENTS_LIMIT

    const { blockedUserIds } = await getViewerFilterContext(viewerId)
    const andConditions: Record<string, unknown>[] = [
      { parentCommentId: commentId },
      { isDeleted: false },
      { author: { isBanned: false } },
    ]
    if (blockedUserIds.length > 0) {
      andConditions.push({ authorId: { notIn: blockedUserIds } })
    }
    if (cursor) {
      andConditions.push({
        OR: [
          { createdAt: { gt: cursor.createdAt } },
          { createdAt: cursor.createdAt, id: { gt: cursor.id } },
        ],
      })
    }

    const rows = await prisma.momentComment.findMany({
      where: { AND: andConditions },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit + 1,
      include: { author: { select: commentAuthorSelect } },
    })

    const hasMore = rows.length > limit
    const pageRows = hasMore ? rows.slice(0, limit) : rows
    const last = pageRows[pageRows.length - 1]
    const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null

    const likedRows =
      viewerId && pageRows.length > 0
        ? await prisma.momentCommentLike.findMany({
            where: { userId: viewerId, commentId: { in: pageRows.map((r) => r.id) } },
            select: { commentId: true },
          })
        : []
    const likedSet = new Set(likedRows.map((r) => r.commentId))

    return reply.send({
      replies: pageRows.map((r) => serializeComment(r, likedSet)),
      nextCursor,
    })
  })

  // 2D. Soft-Delete Comment or Reply (atomic counter decrement, idempotent)
  app.delete<{ Params: { commentId: string } }>(
    '/api/v1/moments/comments/:commentId',
    async (request, reply) => {
      const user = await requireActiveUser(request)
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const commentId = request.params.commentId.trim()
      if (!isValidObjectId(commentId)) {
        return reply.code(400).send({ error: 'Invalid comment ID.' })
      }

      const comment = await prisma.momentComment.findUnique({
        where: { id: commentId },
        select: {
          id: true,
          momentId: true,
          authorId: true,
          parentCommentId: true,
          isDeleted: true,
          moment: { select: { authorId: true, isDeleted: true } },
        },
      })

      if (!comment || comment.moment.isDeleted) {
        return reply.code(404).send({ error: 'Comment not found.' })
      }

      const canDelete =
        comment.authorId === user.id ||
        comment.moment.authorId === user.id ||
        user.officialTier === 'INTERNAL'

      if (!canDelete) {
        return reply.code(403).send({ error: 'You do not have permission to delete this comment.' })
      }

      if (comment.isDeleted) {
        return reply.send({ deleted: true, id: commentId, decrementedBy: 0 })
      }

      const decrementedBy = await runTransactionWithRetry(async (tx) => {
        const claimed = await tx.momentComment.updateMany({
          where: { id: commentId, isDeleted: false },
          data: { isDeleted: true },
        })
        if (claimed.count === 0) return 0

        let totalDeleted = 1
        if (comment.parentCommentId === null) {
          // Soft-delete all active replies under this parent comment
          const deletedReplies = await tx.momentComment.updateMany({
            where: { parentCommentId: commentId, isDeleted: false },
            data: { isDeleted: true },
          })
          totalDeleted += deletedReplies.count
          await tx.momentComment.update({
            where: { id: commentId },
            data: { repliesCount: 0 },
          })
        } else {
          await tx.momentComment.updateMany({
            where: { id: comment.parentCommentId, repliesCount: { gt: 0 } },
            data: { repliesCount: { decrement: 1 } },
          })
        }

        const currentMoment = await tx.moment.findUnique({
          where: { id: comment.momentId },
          select: { commentsCount: true },
        })
        const nextCommentsCount = Math.max(0, (currentMoment?.commentsCount ?? 0) - totalDeleted)
        await tx.moment.update({
          where: { id: comment.momentId },
          data: { commentsCount: nextCommentsCount },
        })

        return totalDeleted
      })

      return reply.send({ deleted: true, id: commentId, decrementedBy })
    },
  )

  // 3A. Like Comment or Reply
  app.post<{ Params: { commentId: string } }>(
    '/api/v1/moments/comments/:commentId/like',
    { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const user = await requireActiveUser(request)
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const commentId = request.params.commentId.trim()
      if (!isValidObjectId(commentId)) {
        return reply.code(400).send({ error: 'Invalid comment ID.' })
      }

      const comment = await prisma.momentComment.findUnique({
        where: { id: commentId },
        select: { id: true, momentId: true, authorId: true, isDeleted: true },
      })
      if (!comment || comment.isDeleted) {
        return reply.code(404).send({ error: 'Comment not found.' })
      }

      const access = await assertCanAccessMoment(comment.momentId, user.id)
      if (!access.ok) return reply.code(access.status).send({ error: access.error })

      if (await isBlockedBetween(user.id, comment.authorId)) {
        return reply.code(404).send({ error: 'Comment not found.' })
      }

      let result: { isLiked: boolean; likesCount: number }
      try {
        result = await runTransactionWithRetry(async (tx) => {
          await tx.momentCommentLike.create({
            data: { commentId, userId: user.id },
          })
          const updated = await tx.momentComment.update({
            where: { id: commentId },
            data: { likesCount: { increment: 1 } },
            select: { likesCount: true },
          })
          return { isLiked: true, likesCount: Math.max(0, updated.likesCount) }
        })
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          const current = await prisma.momentComment.findUnique({
            where: { id: commentId },
            select: { likesCount: true },
          })
          result = { isLiked: true, likesCount: Math.max(0, current?.likesCount ?? 0) }
        } else {
          throw err
        }
      }

      return reply.send(result)
    },
  )

  // 3B. Unlike Comment or Reply
  app.delete<{ Params: { commentId: string } }>(
    '/api/v1/moments/comments/:commentId/like',
    { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const user = await requireActiveUser(request)
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const commentId = request.params.commentId.trim()
      if (!isValidObjectId(commentId)) {
        return reply.code(400).send({ error: 'Invalid comment ID.' })
      }

      const comment = await prisma.momentComment.findUnique({
        where: { id: commentId },
        select: { id: true, momentId: true, authorId: true, isDeleted: true },
      })
      if (!comment || comment.isDeleted) {
        return reply.code(404).send({ error: 'Comment not found.' })
      }

      const access = await assertCanAccessMoment(comment.momentId, user.id)
      if (!access.ok) return reply.code(access.status).send({ error: access.error })

      const result = await runTransactionWithRetry(async (tx) => {
        const deleted = await tx.momentCommentLike.deleteMany({
          where: { commentId, userId: user.id },
        })
        if (deleted.count > 0) {
          await tx.momentComment.updateMany({
            where: { id: commentId, likesCount: { gt: 0 } },
            data: { likesCount: { decrement: 1 } },
          })
        }
        const current = await tx.momentComment.findUnique({
          where: { id: commentId },
          select: { likesCount: true },
        })
        return { isLiked: false, likesCount: Math.max(0, current?.likesCount ?? 0) }
      })

      return reply.send(result)
    },
  )

  // 4. Share Moment (DM or COPY_LINK)
  app.post<{ Params: { id: string } }>(
    '/api/v1/moments/:id/share',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const user = await requireActiveUser(request)
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const momentId = request.params.id.trim()
      if (!isValidObjectId(momentId)) {
        return reply.code(400).send({ error: 'Invalid Moment ID.' })
      }

      const parsed = shareMomentSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.code(400).send({
          error: parsed.error.issues[0]?.message || 'Invalid share payload.',
        })
      }

      const access = await assertCanAccessMoment(momentId, user.id)
      if (!access.ok) return reply.code(access.status).send({ error: access.error })

      const shareLink = `/dashboard/moments/${momentId}`

      if (parsed.data.channel === MomentShareChannel.COPY_LINK) {
        // Deduplicate COPY_LINK share inflation within 60 seconds
        const recentCopy = await prisma.momentShare.findFirst({
          where: {
            momentId,
            senderId: user.id,
            channel: MomentShareChannel.COPY_LINK,
            createdAt: { gte: new Date(Date.now() - 60_000) },
          },
          select: { id: true },
        })

        let sharesCount = Math.max(0, access.moment.sharesCount)
        if (!recentCopy) {
          const updated = await runTransactionWithRetry(async (tx) => {
            await tx.momentShare.create({
              data: { momentId, senderId: user.id, channel: MomentShareChannel.COPY_LINK },
            })
            return tx.moment.update({
              where: { id: momentId },
              data: { sharesCount: { increment: 1 } },
              select: { sharesCount: true },
            })
          })
          sharesCount = Math.max(0, updated.sharesCount)
        }

        return reply.send({ shared: true, channel: 'COPY_LINK', shareLink, sharesCount })
      }

      // DM Share: validate all recipients first
      const uniqueRecipients = Array.from(new Set(parsed.data.recipientIds ?? [])).filter(
        (rid) => rid !== user.id,
      )
      if (uniqueRecipients.length === 0) {
        return reply.code(400).send({ error: 'Cannot share a Moment to yourself via DM.' })
      }

      const recipients = await prisma.user.findMany({
        where: { id: { in: uniqueRecipients }, isBanned: false },
        select: { id: true, name: true },
      })
      if (recipients.length !== uniqueRecipients.length) {
        return reply.code(404).send({ error: 'One or more recipients were not found.' })
      }

      for (const rid of uniqueRecipients) {
        if (await isBlockedBetween(user.id, rid)) {
          return reply.code(403).send({ error: 'Cannot share to a blocked user.' })
        }
        if (
          access.moment.visibility === MomentVisibility.FOLLOWERS &&
          rid !== access.moment.authorId
        ) {
          // Recipient must follow the Moment author (and not be blocked by author)
          const [authorBlocked, recipientFollows] = await Promise.all([
            isBlockedBetween(rid, access.moment.authorId),
            prisma.userFollow.findUnique({
              where: {
                followerId_followingId: { followerId: rid, followingId: access.moment.authorId },
              },
              select: { id: true },
            }),
          ])
          if (authorBlocked || !recipientFollows) {
            return reply.code(403).send({
              error: 'One or more recipients do not have permission to view this followers-only Moment.',
            })
          }
        }
      }

      const snippet = access.moment.caption
        ? access.moment.caption.slice(0, 80)
        : 'Check out this Moment'
      const dmText = `Shared a Moment: "${snippet}"\n${shareLink}`

      for (const rid of uniqueRecipients) {
        const sortedParticipants = [user.id, rid].sort()
        let conv = await prisma.conversation.findFirst({
          where: { isOfficial: false, participantIds: { equals: sortedParticipants } },
        })
        if (!conv) {
          conv = await prisma.conversation.create({
            data: {
              participantIds: sortedParticipants,
              isOfficial: false,
              category: 'GENERAL',
              lastMessageText: dmText,
              lastMessageKind: 'TEXT',
              lastMessageAt: new Date(),
              unreadCounts: { [user.id]: 0, [rid]: 0 },
            },
          })
        }

        const dm = await prisma.directMessage.create({
          data: {
            conversationId: conv.id,
            senderId: user.id,
            kind: 'TEXT',
            text: dmText,
            readByIds: [user.id],
          },
        })

        const unreadMap = parseUnreadMap(conv.unreadCounts)
        unreadMap[user.id] = 0
        unreadMap[rid] = (unreadMap[rid] ?? 0) + 1

        await prisma.conversation.update({
          where: { id: conv.id },
          data: {
            lastMessageText: `Shared a Moment`,
            lastMessageKind: 'TEXT',
            lastMessageAt: dm.createdAt,
            unreadCounts: unreadMap,
          },
        })

        const serializedDm = {
          id: dm.id,
          conversationId: dm.conversationId,
          senderId: dm.senderId,
          kind: dm.kind,
          text: dm.text,
          mediaUrl: null,
          giftName: null,
          giftEmoji: null,
          giftCoins: null,
          callDuration: null,
          createdAt: dm.createdAt.toISOString(),
        }
        emitToUser(rid, 'dm:new_message', { conversationId: conv.id, message: serializedDm })
        emitToUser(user.id, 'dm:new_message', { conversationId: conv.id, message: serializedDm })
      }

      const shareBatchId = crypto.randomUUID()
      const { updated, shareNotif } = await runTransactionWithRetry(async (tx) => {
        await tx.momentShare.createMany({
          data: uniqueRecipients.map((rid) => ({
            momentId,
            senderId: user.id,
            recipientId: rid,
            channel: MomentShareChannel.DM,
          })),
        })
        const updatedMoment = await tx.moment.update({
          where: { id: momentId },
          data: { sharesCount: { increment: uniqueRecipients.length } },
          select: { sharesCount: true },
        })
        const notif = await createNotificationInTx(tx, {
          recipientId: access.moment.authorId,
          actorId: user.id,
          kind: NotificationKind.MOMENT_SHARE,
          momentId,
          preview: buildNotificationPreview(access.moment.caption),
          dedupeKey: `share:${momentId}:${user.id}:${shareBatchId}`,
        })
        return { updated: updatedMoment, shareNotif: notif }
      })

      if (shareNotif) {
        void dispatchNotificationsAfterCommit([shareNotif])
      }

      return reply.send({
        shared: true,
        channel: 'DM',
        recipientCount: uniqueRecipients.length,
        shareLink,
        sharesCount: Math.max(0, updated.sharesCount),
      })
    },
  )

  // 5. Report Moment (prevents self-report & duplicate report)
  app.post<{ Params: { id: string } }>(
    '/api/v1/moments/:id/report',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const user = await requireActiveUser(request)
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const momentId = request.params.id.trim()
      if (!isValidObjectId(momentId)) {
        return reply.code(400).send({ error: 'Invalid Moment ID.' })
      }

      const parsed = reportMomentSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.code(400).send({
          error: parsed.error.issues[0]?.message || 'Invalid report payload.',
        })
      }

      const access = await assertCanAccessMoment(momentId, user.id)
      if (!access.ok) return reply.code(access.status).send({ error: access.error })

      if (access.moment.authorId === user.id) {
        return reply.code(400).send({ error: 'You cannot report your own Moment.' })
      }

      try {
        await prisma.momentReport.create({
          data: {
            momentId,
            reporterId: user.id,
            reason: parsed.data.reason,
            details: parsed.data.details || null,
          },
        })
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          return reply.code(409).send({ error: 'You have already reported this Moment.' })
        }
        throw err
      }

      return reply.code(201).send({ reported: true, status: 'PENDING' })
    },
  )

  // 6A. Hide Moment (idempotent)
  app.post<{ Params: { id: string } }>(
    '/api/v1/moments/:id/hide',
    async (request, reply) => {
      const user = await requireActiveUser(request)
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const momentId = request.params.id.trim()
      if (!isValidObjectId(momentId)) {
        return reply.code(400).send({ error: 'Invalid Moment ID.' })
      }

      const access = await assertCanAccessMoment(momentId, user.id, { allowHidden: true })
      if (!access.ok) return reply.code(access.status).send({ error: access.error })

      try {
        await prisma.hiddenMoment.create({
          data: { userId: user.id, momentId },
        })
      } catch (err) {
        if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) {
          throw err
        }
      }

      return reply.send({ hidden: true, momentId })
    },
  )

  // 6B. Unhide Moment (idempotent, works even when hidden)
  app.delete<{ Params: { id: string } }>(
    '/api/v1/moments/:id/hide',
    async (request, reply) => {
      const user = await requireActiveUser(request)
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const momentId = request.params.id.trim()
      if (!isValidObjectId(momentId)) {
        return reply.code(400).send({ error: 'Invalid Moment ID.' })
      }

      await prisma.hiddenMoment.deleteMany({
        where: { userId: user.id, momentId },
      })

      return reply.send({ hidden: false, momentId })
    },
  )

  // 7A. Block User (prevents self-block, idempotent)
  app.post<{ Params: { userId: string } }>(
    '/api/v1/users/:userId/block',
    async (request, reply) => {
      const user = await requireActiveUser(request)
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const targetUserId = request.params.userId.trim()
      if (!isValidObjectId(targetUserId)) {
        return reply.code(400).send({ error: 'Invalid user ID.' })
      }
      if (targetUserId === user.id) {
        return reply.code(400).send({ error: 'You cannot block yourself.' })
      }

      const target = await prisma.user.findUnique({
        where: { id: targetUserId },
        select: { id: true },
      })
      if (!target) {
        return reply.code(404).send({ error: 'User not found.' })
      }

      try {
        await prisma.userBlock.create({
          data: { blockerId: user.id, blockedId: targetUserId },
        })
      } catch (err) {
        if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) {
          throw err
        }
      }

      return reply.send({ blocked: true, userId: targetUserId })
    },
  )

  // 7B. Unblock User (idempotent)
  app.delete<{ Params: { userId: string } }>(
    '/api/v1/users/:userId/block',
    async (request, reply) => {
      const user = await requireActiveUser(request)
      if (!user) return reply.code(401).send({ error: 'Unauthorized' })

      const targetUserId = request.params.userId.trim()
      if (!isValidObjectId(targetUserId)) {
        return reply.code(400).send({ error: 'Invalid user ID.' })
      }

      await prisma.userBlock.deleteMany({
        where: { blockerId: user.id, blockedId: targetUserId },
      })

      return reply.send({ blocked: false, userId: targetUserId })
    },
  )

  // 7C. List Blocked Users (for Me / Safety Unblock UI)
  app.get('/api/v1/users/blocks', async (request, reply) => {
    const user = await requireActiveUser(request)
    if (!user) return reply.code(401).send({ error: 'Unauthorized' })

    const blocks = await prisma.userBlock.findMany({
      where: { blockerId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        blockedId: true,
        createdAt: true,
        blocked: {
          select: {
            id: true,
            numericId: true,
            name: true,
            avatarUrl: true,
            officialTier: true,
          },
        },
      },
    })

    return reply.send({
      blockedUsers: blocks.map((b) => ({
        id: b.blocked.id,
        numericId: b.blocked.numericId,
        name: b.blocked.name,
        avatarUrl: sanitizePublicMediaUrl(b.blocked.avatarUrl),
        officialTier: b.blocked.officialTier,
        blockedAt: b.createdAt.toISOString(),
      })),
    })
  })

  // 8. Targeted Authorized Comment / Reply Lookup (for Notification Deep-Linking)
  app.get<{ Params: { id: string; commentId: string } }>(
    '/api/v1/moments/:id/comments/:commentId',
    async (request, reply) => {
      const momentId = request.params.id.trim()
      const commentId = request.params.commentId.trim()
      if (!isValidObjectId(momentId) || !isValidObjectId(commentId)) {
        return reply.code(400).send({ error: 'Invalid Moment or Comment ID.' })
      }

      const viewerId = await getOptionalViewerId(request)
      const access = await assertCanAccessMoment(momentId, viewerId)
      if (!access.ok) return reply.code(access.status).send({ error: access.error })

      const target = await prisma.momentComment.findUnique({
        where: { id: commentId },
        include: { author: { select: commentAuthorSelect } },
      })

      if (!target || target.isDeleted || target.momentId !== momentId) {
        return reply.code(404).send({ error: 'Comment not found.' })
      }

      const { blockedUserIds } = await getViewerFilterContext(viewerId)
      if (blockedUserIds.includes(target.authorId)) {
        return reply.code(404).send({ error: 'Comment not found.' })
      }

      let parentComment: CommentWithAuthor | null = null
      if (target.parentCommentId) {
        const parent = await prisma.momentComment.findUnique({
          where: { id: target.parentCommentId },
          include: { author: { select: commentAuthorSelect } },
        })
        if (!parent || parent.isDeleted || blockedUserIds.includes(parent.authorId)) {
          return reply.code(404).send({ error: 'Parent comment not found.' })
        }
        parentComment = parent
      }

      const checkIds = parentComment ? [target.id, parentComment.id] : [target.id]
      const likedRows = viewerId
        ? await prisma.momentCommentLike.findMany({
            where: { userId: viewerId, commentId: { in: checkIds } },
            select: { commentId: true },
          })
        : []
      const likedSet = new Set(likedRows.map((r) => r.commentId))

      return reply.send({
        comment: serializeComment(target, likedSet),
        parentComment: parentComment ? serializeComment(parentComment, likedSet) : null,
      })
    },
  )
}
