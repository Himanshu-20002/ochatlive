import { MomentVisibility, NotificationKind, Prisma } from '@prisma/client'

import { sanitizePublicMediaUrl } from '../../config/env.js'
import { prisma } from '../../db/prisma.js'
import { emitToUser } from '../../sockets/index.js'
import { getViewerFilterContext, isBlockedBetween, isValidObjectId } from '../moments/moment-auth.js'

export const MAX_MENTIONS_PER_ITEM = 10
const MAX_PREVIEW_LEN = 120
const DEFAULT_LIKE_WINDOW_MS = 10 * 60 * 1000

function getLikeNotificationWindowMs(): number {
  const raw = Number(process.env.MOMENT_LIKE_NOTIFICATION_WINDOW_MS ?? '')
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_LIKE_WINDOW_MS
}

export function buildNotificationPreview(text?: string | null): string | null {
  if (!text) return null
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (!normalized) return null
  if (normalized.length <= MAX_PREVIEW_LEN) return normalized
  return `${normalized.slice(0, MAX_PREVIEW_LEN - 3).trimEnd()}...`
}

export function buildRoomHref(roomCode?: string | null): string {
  if (roomCode === '2000') return '/dashboard/rooms/official'
  if (roomCode === '2001') return '/dashboard/rooms/game-party'
  return '/dashboard/rooms'
}

export function buildNotificationTargetUrl(
  momentId: string | null,
  commentId?: string | null,
  kind?: NotificationKind,
  roomCode?: string | null,
): string | null {
  if (kind === NotificationKind.ROOM_EVENT) {
    return buildRoomHref(roomCode)
  }
  if (!momentId) return null
  if (commentId) {
    return `/dashboard/moments/${momentId}?commentId=${commentId}`
  }
  return `/dashboard/moments/${momentId}`
}

export function buildLikeDedupeKey(momentId: string, actorId: string, nowMs = Date.now()): string {
  const windowMs = getLikeNotificationWindowMs()
  const bucket = Math.floor(nowMs / windowMs)
  return `like:${momentId}:${actorId}:${bucket}`
}

export type PendingNotificationInput = {
  recipientId: string
  actorId: string
  kind: NotificationKind
  momentId?: string | null
  commentId?: string | null
  parentCommentId?: string | null
  roomCode?: string | null
  roomEventId?: string | null
  preview?: string | null
  dedupeKey: string
}

export type CreatedNotificationRecord = {
  id: string
  recipientId: string
  actorId: string
  kind: NotificationKind
  momentId: string | null
  commentId: string | null
  parentCommentId: string | null
  roomCode?: string | null
  roomEventId?: string | null
  preview: string | null
  isRead: boolean
  createdAt: Date
}

/**
 * Persists a notification inside an existing Prisma transaction.
 * Skips self-notifications and existing dedupeKey matches without aborting the MongoDB transaction.
 */
export async function createNotificationInTx(
  tx: Prisma.TransactionClient,
  input: PendingNotificationInput,
): Promise<CreatedNotificationRecord | null> {
  if (!input.recipientId || input.recipientId === input.actorId) {
    return null
  }

  const existing = await tx.notification.findUnique({
    where: { dedupeKey: input.dedupeKey },
    select: { id: true },
  })
  if (existing) {
    return null
  }

  return tx.notification.create({
    data: {
      recipientId: input.recipientId,
      actorId: input.actorId,
      kind: input.kind,
      momentId: input.momentId ?? null,
      commentId: input.commentId ?? null,
      parentCommentId: input.parentCommentId ?? null,
      roomCode: input.roomCode ?? null,
      roomEventId: input.roomEventId ?? null,
      preview: input.preview ?? null,
      dedupeKey: input.dedupeKey,
    },
    select: {
      id: true,
      recipientId: true,
      actorId: true,
      kind: true,
      momentId: true,
      commentId: true,
      parentCommentId: true,
      roomCode: true,
      roomEventId: true,
      preview: true,
      isRead: true,
      createdAt: true,
    },
  })
}

/**
 * Resolves explicit user IDs and optional @<numericId> tokens in text to eligible recipient IDs.
 * Never guesses by display name; enforces ban, block, and FOLLOWERS visibility rules.
 */
export async function resolveEligibleMentionUserIds(params: {
  actorId: string
  momentAuthorId: string
  visibility: MomentVisibility
  explicitUserIds?: string[]
  text?: string | null
  excludeUserIds?: string[]
}): Promise<string[]> {
  const { actorId, momentAuthorId, visibility, explicitUserIds = [], text, excludeUserIds = [] } = params
  const excluded = new Set<string>([actorId, ...excludeUserIds])

  const candidateIds = new Set<string>()
  for (const id of explicitUserIds) {
    if (isValidObjectId(id) && !excluded.has(id)) {
      candidateIds.add(id)
    }
  }

  const numericTokens = new Set<number>()
  if (text) {
    for (const match of text.matchAll(/(?:^|\s)@(\d{4,10})\b/g)) {
      const parsed = Number.parseInt(match[1], 10)
      if (Number.isSafeInteger(parsed) && parsed > 0) {
        numericTokens.add(parsed)
      }
    }
  }

  if (numericTokens.size > 0) {
    const byNumeric = await prisma.user.findMany({
      where: { numericId: { in: Array.from(numericTokens).slice(0, MAX_MENTIONS_PER_ITEM) }, isBanned: false },
      select: { id: true },
    })
    for (const u of byNumeric) {
      if (!excluded.has(u.id)) candidateIds.add(u.id)
    }
  }

  const boundedIds = Array.from(candidateIds).slice(0, MAX_MENTIONS_PER_ITEM)
  if (boundedIds.length === 0) return []

  const users = await prisma.user.findMany({
    where: { id: { in: boundedIds }, isBanned: false },
    select: { id: true },
  })
  const activeIds = users.map((u) => u.id)
  if (activeIds.length === 0) return []

  // Check bidirectional blocks against both actor and Moment author
  const blockParticipants = Array.from(new Set([actorId, momentAuthorId]))
  const blocks = await prisma.userBlock.findMany({
    where: {
      OR: [
        { blockerId: { in: blockParticipants }, blockedId: { in: activeIds } },
        { blockerId: { in: activeIds }, blockedId: { in: blockParticipants } },
      ],
    },
    select: { blockerId: true, blockedId: true },
  })
  const blockedIds = new Set<string>()
  for (const b of blocks) {
    if (activeIds.includes(b.blockerId)) blockedIds.add(b.blockerId)
    if (activeIds.includes(b.blockedId)) blockedIds.add(b.blockedId)
  }

  let followerSet: Set<string> | null = null
  if (visibility === MomentVisibility.FOLLOWERS) {
    const follows = await prisma.userFollow.findMany({
      where: { followerId: { in: activeIds }, followingId: momentAuthorId },
      select: { followerId: true },
    })
    followerSet = new Set(follows.map((f) => f.followerId))
  }

  return activeIds.filter((id) => {
    if (blockedIds.has(id)) return false
    if (visibility === MomentVisibility.FOLLOWERS && id !== momentAuthorId) {
      return Boolean(followerSet?.has(id))
    }
    return true
  })
}

export async function isRecipientEligibleForMoment(
  recipientId: string,
  actorId: string,
  moment: { authorId: string; visibility: MomentVisibility; isDeleted: boolean },
): Promise<boolean> {
  if (!recipientId || recipientId === actorId || moment.isDeleted) return false

  const [recipient, blockedWithActor, blockedWithAuthor] = await Promise.all([
    prisma.user.findUnique({ where: { id: recipientId }, select: { id: true, isBanned: true } }),
    isBlockedBetween(recipientId, actorId),
    moment.authorId !== actorId ? isBlockedBetween(recipientId, moment.authorId) : Promise.resolve(false),
  ])

  if (!recipient || recipient.isBanned || blockedWithActor || blockedWithAuthor) return false

  if (moment.visibility === MomentVisibility.FOLLOWERS && recipientId !== moment.authorId) {
    const follow = await prisma.userFollow.findUnique({
      where: { followerId_followingId: { followerId: recipientId, followingId: moment.authorId } },
      select: { id: true },
    })
    if (!follow) return false
  }

  return true
}

export type SerializedNotification = {
  id: string
  kind: NotificationKind
  actor: {
    id: string
    numericId: number
    name: string
    avatarUrl: string | null
    officialTier: string
  }
  momentId: string | null
  commentId: string | null
  parentCommentId: string | null
  roomCode: string | null
  roomEventId: string | null
  preview: string | null
  thumbnailUrl: string | null
  targetUrl: string | null
  isRead: boolean
  createdAt: string
}

async function hydrateEligibleNotifications(
  viewerId: string,
  rows: CreatedNotificationRecord[],
): Promise<SerializedNotification[]> {
  if (rows.length === 0) return []

  const filterCtx = await getViewerFilterContext(viewerId)
  const blockedSet = new Set(filterCtx.blockedUserIds)
  const hiddenSet = new Set(filterCtx.hiddenMomentIds)
  const followingSet = new Set(filterCtx.followingIds)

  const actorIds = Array.from(new Set(rows.map((r) => r.actorId)))
  const momentIds = Array.from(new Set(rows.map((r) => r.momentId).filter((v): v is string => Boolean(v))))
  const commentIds = Array.from(new Set(rows.map((r) => r.commentId).filter((v): v is string => Boolean(v))))

  const [actors, moments, comments] = await Promise.all([
    prisma.user.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, numericId: true, name: true, avatarUrl: true, officialTier: true, isBanned: true },
    }),
    momentIds.length > 0
      ? prisma.moment.findMany({
          where: { id: { in: momentIds } },
          select: {
            id: true,
            authorId: true,
            visibility: true,
            isDeleted: true,
            media: true,
            author: { select: { isBanned: true } },
          },
        })
      : Promise.resolve([]),
    commentIds.length > 0
      ? prisma.momentComment.findMany({
          where: { id: { in: commentIds } },
          select: { id: true, authorId: true, isDeleted: true },
        })
      : Promise.resolve([]),
  ])

  const actorMap = new Map(actors.map((a) => [a.id, a]))
  const momentMap = new Map(moments.map((m) => [m.id, m]))
  const commentMap = new Map(comments.map((c) => [c.id, c]))

  const result: SerializedNotification[] = []

  for (const row of rows) {
    const actor = actorMap.get(row.actorId)
    if (!actor || actor.isBanned || blockedSet.has(actor.id)) continue

    let thumbnailUrl: string | null = null

    if (row.momentId) {
      const moment = momentMap.get(row.momentId)
      if (!moment || moment.isDeleted || moment.author.isBanned) continue
      if (blockedSet.has(moment.authorId) || hiddenSet.has(moment.id)) continue
      if (
        moment.visibility === MomentVisibility.FOLLOWERS &&
        moment.authorId !== viewerId &&
        !followingSet.has(moment.authorId)
      ) {
        continue
      }
      const firstMedia = moment.media[0]
      if (firstMedia) {
        thumbnailUrl = sanitizePublicMediaUrl(firstMedia.thumbnailUrl || firstMedia.url) ?? null
      }
    }

    if (row.commentId) {
      const comment = commentMap.get(row.commentId)
      if (!comment || comment.isDeleted || blockedSet.has(comment.authorId)) continue
    }

    result.push({
      id: row.id,
      kind: row.kind,
      actor: {
        id: actor.id,
        numericId: actor.numericId,
        name: actor.name,
        avatarUrl: sanitizePublicMediaUrl(actor.avatarUrl) ?? null,
        officialTier: actor.officialTier,
      },
      momentId: row.momentId,
      commentId: row.commentId,
      parentCommentId: row.parentCommentId,
      roomCode: row.roomCode ?? null,
      roomEventId: row.roomEventId ?? null,
      preview: row.preview,
      thumbnailUrl,
      targetUrl: buildNotificationTargetUrl(row.momentId, row.commentId, row.kind, row.roomCode),
      isRead: row.isRead,
      createdAt: row.createdAt.toISOString(),
    })
  }

  return result
}

/**
 * Returns authoritative unread notification count for viewerId,
 * enforcing the exact same visibility, block, hide, and deletion rules as the list endpoint.
 */
async function countEligibleNotifications(
  viewerId: string,
  rows: Array<{ actorId: string; momentId: string | null; commentId: string | null }>,
  filterCtx: { blockedUserIds: string[]; hiddenMomentIds: string[]; followingIds: string[] },
): Promise<number> {
  if (rows.length === 0) return 0

  const blockedSet = new Set(filterCtx.blockedUserIds)
  const hiddenSet = new Set(filterCtx.hiddenMomentIds)
  const followingSet = new Set(filterCtx.followingIds)

  const actorIds = Array.from(new Set(rows.map((r) => r.actorId)))
  const momentIds = Array.from(new Set(rows.map((r) => r.momentId).filter((v): v is string => Boolean(v))))
  const commentIds = Array.from(new Set(rows.map((r) => r.commentId).filter((v): v is string => Boolean(v))))

  const [actors, moments, comments] = await Promise.all([
    prisma.user.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, isBanned: true },
    }),
    momentIds.length > 0
      ? prisma.moment.findMany({
          where: { id: { in: momentIds } },
          select: {
            id: true,
            authorId: true,
            visibility: true,
            isDeleted: true,
            author: { select: { isBanned: true } },
          },
        })
      : Promise.resolve([]),
    commentIds.length > 0
      ? prisma.momentComment.findMany({
          where: { id: { in: commentIds } },
          select: { id: true, authorId: true, isDeleted: true },
        })
      : Promise.resolve([]),
  ])

  const actorMap = new Map(actors.map((a) => [a.id, a]))
  const momentMap = new Map(moments.map((m) => [m.id, m]))
  const commentMap = new Map(comments.map((c) => [c.id, c]))

  let count = 0
  for (const row of rows) {
    const actor = actorMap.get(row.actorId)
    if (!actor || actor.isBanned || blockedSet.has(actor.id)) continue

    if (row.momentId) {
      const moment = momentMap.get(row.momentId)
      if (!moment || moment.isDeleted || moment.author.isBanned) continue
      if (blockedSet.has(moment.authorId) || hiddenSet.has(moment.id)) continue
      if (
        moment.visibility === MomentVisibility.FOLLOWERS &&
        moment.authorId !== viewerId &&
        !followingSet.has(moment.authorId)
      ) {
        continue
      }
    }

    if (row.commentId) {
      const comment = commentMap.get(row.commentId)
      if (!comment || comment.isDeleted || blockedSet.has(comment.authorId)) continue
    }

    count++
  }

  return count
}

export async function getAuthoritativeUnreadCount(
  viewerId: string,
): Promise<{ unreadCount: number; isApproximate: boolean }> {
  const filterCtx = await getViewerFilterContext(viewerId)
  const whereClause: Prisma.NotificationWhereInput = {
    recipientId: viewerId,
    isRead: false,
    ...(filterCtx.blockedUserIds.length > 0
      ? { actorId: { notIn: filterCtx.blockedUserIds } }
      : {}),
    ...(filterCtx.hiddenMomentIds.length > 0
      ? { OR: [{ momentId: null }, { momentId: { notIn: filterCtx.hiddenMomentIds } }] }
      : {}),
  }

  let totalEligible = 0
  let cursor: { createdAt: Date; id: string } | null = null
  const PAGE = 250
  const MAX_SCANS = 8 // Exact up to 2,000 unread records; signals isApproximate=true beyond that
  let isApproximate = false

  for (let i = 0; i < MAX_SCANS; i++) {
    const batch: Array<{
      id: string
      actorId: string
      momentId: string | null
      commentId: string | null
      createdAt: Date
    }> = await prisma.notification.findMany({
      where: {
        ...whereClause,
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                { createdAt: cursor.createdAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        actorId: true,
        momentId: true,
        commentId: true,
        createdAt: true,
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: PAGE + 1,
    })

    const hasMore = batch.length > PAGE
    const pageRows = hasMore ? batch.slice(0, PAGE) : batch
    if (pageRows.length === 0) break

    totalEligible += await countEligibleNotifications(viewerId, pageRows, filterCtx)

    if (!hasMore) break
    if (i === MAX_SCANS - 1) {
      isApproximate = true
      break
    }
    const last = pageRows[pageRows.length - 1]
    cursor = { createdAt: last.createdAt, id: last.id }
  }

  return { unreadCount: totalEligible, isApproximate }
}

export async function listUserNotifications(params: {
  viewerId: string
  limit: number
  cursor?: { createdAt: Date; id: string } | null
  unreadOnly?: boolean
}): Promise<{
  notifications: SerializedNotification[]
  unreadCount: number
  isApproximate: boolean
  nextCursor: string | null
}> {
  const { viewerId, limit, cursor, unreadOnly } = params

  const collected: SerializedNotification[] = []
  let scanCursor = cursor ?? null
  let hasMore = false
  let iterations = 0

  // Scan bounded pages until we fill `limit` eligible notifications or exhaust rows
  while (collected.length < limit && iterations < 4) {
    iterations++
    const batchSize = Math.min(50, limit * 2)
    const rows = await prisma.notification.findMany({
      where: {
        recipientId: viewerId,
        ...(unreadOnly ? { isRead: false } : {}),
        ...(scanCursor
          ? {
              OR: [
                { createdAt: { lt: scanCursor.createdAt } },
                { createdAt: scanCursor.createdAt, id: { lt: scanCursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: batchSize + 1,
      select: {
        id: true,
        recipientId: true,
        actorId: true,
        kind: true,
        momentId: true,
        commentId: true,
        parentCommentId: true,
        preview: true,
        isRead: true,
        createdAt: true,
      },
    })

    const pageRows = rows.slice(0, batchSize)
    hasMore = rows.length > batchSize

    if (pageRows.length === 0) break

    const eligible = await hydrateEligibleNotifications(viewerId, pageRows)
    let consumedAllEligible = true
    for (const item of eligible) {
      if (collected.length < limit) {
        collected.push(item)
      } else {
        consumedAllEligible = false
        hasMore = true
        break
      }
    }

    const lastRaw = pageRows[pageRows.length - 1]
    scanCursor = { createdAt: lastRaw.createdAt, id: lastRaw.id }
    if (!consumedAllEligible || !hasMore) break
  }

  const lastOut = collected[collected.length - 1]
  const nextCursor =
    hasMore && lastOut
      ? Buffer.from(`${lastOut.createdAt}|${lastOut.id}`, 'utf8').toString('base64url')
      : null

  const { unreadCount, isApproximate } = await getAuthoritativeUnreadCount(viewerId)

  return {
    notifications: collected,
    unreadCount,
    isApproximate,
    nextCursor,
  }
}

/**
 * Emits Socket.IO notification events ONLY after database transactions have committed.
 * Failures here never roll back committed interactions.
 */
export async function dispatchNotificationsAfterCommit(
  created: Array<CreatedNotificationRecord | null | undefined>,
): Promise<void> {
  const valid = created.filter((c): c is CreatedNotificationRecord => Boolean(c))
  if (valid.length === 0) return

  const byRecipient = new Map<string, CreatedNotificationRecord[]>()
  for (const item of valid) {
    const list = byRecipient.get(item.recipientId) ?? []
    list.push(item)
    byRecipient.set(item.recipientId, list)
  }

  await Promise.all(
    Array.from(byRecipient.entries()).map(async ([recipientId, items]) => {
      try {
        const [serialized, unreadSummary] = await Promise.all([
          hydrateEligibleNotifications(recipientId, items),
          getAuthoritativeUnreadCount(recipientId),
        ])

        for (const notification of serialized) {
          emitToUser(recipientId, 'notification:new', { notification })
        }
        emitToUser(recipientId, 'notification:unread_count', unreadSummary)
      } catch (err) {
        console.error('[notifications] socket dispatch error:', err)
      }
    }),
  )
}

export async function emitReadSyncEvents(
  recipientId: string,
  payload: {
    notificationIds?: string[]
    allReadBefore?: string
    unreadCount: number
    isApproximate?: boolean
  },
): Promise<void> {
  try {
    emitToUser(recipientId, 'notification:read', payload)
    emitToUser(recipientId, 'notification:unread_count', {
      unreadCount: payload.unreadCount,
      isApproximate: Boolean(payload.isApproximate),
    })
  } catch (err) {
    console.error('[notifications] read sync socket error:', err)
  }
}

/**
 * Fans out ROOM_EVENT notifications to eligible room followers & creator followers (max 200).
 * Runs non-blocking after event creation and dispatches Socket.IO events after DB commit.
 */
export async function notifyRoomEventFollowers(params: {
  eventId: string
  roomId: string
  roomCode: string
  roomTitle: string
  eventTitle: string
  creatorId: string
}): Promise<void> {
  const { eventId, roomId, roomCode, roomTitle, eventTitle, creatorId } = params
  try {
    const [roomFollows, userFollows, blocks] = await Promise.all([
      prisma.roomFollow.findMany({
        where: { roomId },
        select: { userId: true },
        take: 150,
      }),
      prisma.userFollow.findMany({
        where: { followingId: creatorId },
        select: { followerId: true },
        take: 150,
      }),
      prisma.userBlock.findMany({
        where: { OR: [{ blockerId: creatorId }, { blockedId: creatorId }] },
        select: { blockerId: true, blockedId: true },
      }),
    ])

    const blockedSet = new Set<string>()
    for (const b of blocks) {
      blockedSet.add(b.blockerId === creatorId ? b.blockedId : b.blockerId)
    }

    const candidateSet = new Set<string>()
    for (const rf of roomFollows) {
      if (rf.userId !== creatorId && !blockedSet.has(rf.userId)) candidateSet.add(rf.userId)
    }
    for (const uf of userFollows) {
      if (uf.followerId !== creatorId && !blockedSet.has(uf.followerId)) candidateSet.add(uf.followerId)
    }

    const candidateIds = Array.from(candidateSet).slice(0, 200)
    if (candidateIds.length === 0) return

    const activeUsers = await prisma.user.findMany({
      where: { id: { in: candidateIds }, isBanned: false },
      select: { id: true },
    })
    if (activeUsers.length === 0) return

    const preview = buildNotificationPreview(`${roomTitle}: ${eventTitle}`)
    const created: CreatedNotificationRecord[] = []

    for (const u of activeUsers) {
      try {
        const rec = await prisma.notification.create({
          data: {
            recipientId: u.id,
            actorId: creatorId,
            kind: NotificationKind.ROOM_EVENT,
            roomCode,
            roomEventId: eventId,
            preview,
            dedupeKey: `room_event:${eventId}:${u.id}`,
          },
          select: {
            id: true,
            recipientId: true,
            actorId: true,
            kind: true,
            momentId: true,
            commentId: true,
            parentCommentId: true,
            roomCode: true,
            roomEventId: true,
            preview: true,
            isRead: true,
            createdAt: true,
          },
        })
        created.push(rec)
      } catch {
        // Ignore duplicate dedupeKey
      }
    }

    if (created.length > 0) {
      await dispatchNotificationsAfterCommit(created)
    }
  } catch (err) {
    console.error('[notifications] notifyRoomEventFollowers failed:', err)
  }
}
