import type { FastifyInstance } from 'fastify'
import sharp from 'sharp'
import { z } from 'zod'

import { BRAND } from '../../config/brand.js'
import {
  isCloudinaryImageUploadRequired,
  uploadImageBufferToCloudinary,
} from '../../config/cloudinary.js'
import { prisma } from '../../db/prisma.js'
import { emitToUser, isUserOnline } from '../../sockets/index.js'
import { getMomentStorageProvider } from '../moments/moment-media-storage.js'
import { uploadPhotoToStorage } from '../photos/photo-storage.js'

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
const MAX_CHAT_IMAGE_BYTES = 5 * 1024 * 1024
const STORY_TTL_MS = 24 * 60 * 60 * 1000

const startConversationSchema = z.object({
  targetUserId: z.string().min(1),
})

const sendMessageSchema = z.object({
  kind: z.enum(['TEXT', 'IMAGE', 'GIFT', 'CALL']).default('TEXT'),
  text: z.string().trim().max(1000).optional(),
  mediaUrl: z.string().trim().max(600).optional(),
  giftName: z.string().trim().max(60).optional(),
  giftEmoji: z.string().trim().max(16).optional(),
  giftCoins: z.number().int().min(1).max(50000).optional(),
  callDuration: z.number().int().min(0).max(7200).optional(),
})

function parseUnreadMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      out[k] = v
    }
  }
  return out
}

const officialThreadLocks = new Map<string, Promise<void>>()
const verifiedOfficialThreadUsers = new Set<string>()
const OBJECT_ID_RE = /^[a-f0-9]{24}$/i
const STORIES_CACHE_TTL_MS = 15_000

type CachedStoryRow = {
  id: string
  userId: string
  mediaUrl: string
  caption: string | null
  viewedBy: string[]
  createdAt: Date
  expiresAt: Date
  user: {
    id: string
    name: string
    avatarUrl: string | null
    subscriptionTier: string
  }
}

let storiesCache: { expiresAt: number; rows: CachedStoryRow[] } | null = null

async function getActiveStoriesForViewer(viewerId: string) {
  const now = new Date()
  let rows: CachedStoryRow[]
  if (storiesCache && storiesCache.expiresAt > now.getTime()) {
    rows = storiesCache.rows
  } else {
    rows = await prisma.userStory.findMany({
      where: { expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
      take: 40,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            subscriptionTier: true,
          },
        },
      },
    })
    storiesCache = { expiresAt: now.getTime() + STORIES_CACHE_TTL_MS, rows }
  }

  const seenUsers = new Set<string>()
  const grouped = []
  for (const s of rows) {
    if (seenUsers.has(s.userId)) continue
    seenUsers.add(s.userId)
    grouped.push({
      id: s.id,
      userId: s.userId,
      userName: s.user.name,
      userAvatar: s.user.avatarUrl ?? '/images/avatars/boy-1.webp',
      mediaUrl: s.mediaUrl,
      caption: s.caption,
      viewedByMe: s.viewedBy.includes(viewerId),
      online: isUserOnline(s.userId),
      createdAt: s.createdAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
    })
  }
  return grouped
}

function encodeChatCursor(ts: Date, id: string): string {
  return Buffer.from(JSON.stringify({ ts: ts.toISOString(), id })).toString('base64url')
}

function decodeChatCursor(raw?: string): { ts: Date; id: string } | null {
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

async function ensureOfficialThread(userId: string): Promise<void> {
  const inflight = officialThreadLocks.get(userId)
  if (inflight) {
    await inflight
    return
  }

  const task = (async () => {
    const existingList = await prisma.conversation.findMany({
      where: {
        isOfficial: true,
        participantIds: { has: userId },
      },
      orderBy: { createdAt: 'asc' },
    })

    if (existingList.length > 1) {
      // Clean up any duplicate official threads created by concurrent requests
      const duplicateIds = existingList.slice(1).map((c) => c.id)
      await prisma.conversation.deleteMany({
        where: { id: { in: duplicateIds } },
      })
      return
    }

    if (existingList.length === 1) return

    const welcomeText = 'New Daily Missions are live! 🎯 Earn Gold Coins & Crowns by joining voice rooms.'
    await prisma.conversation.create({
      data: {
        participantIds: [userId],
        isOfficial: true,
        category: 'GENERAL',
        lastMessageText: welcomeText,
        lastMessageKind: 'SYSTEM',
        lastMessageAt: new Date(),
        unreadCounts: { [userId]: 1 },
        messages: {
          create: [
            {
              senderId: null,
              kind: 'SYSTEM',
              text: `Welcome to ${BRAND.name}! 🎉 Your 50 Free Gold Coins are ready. Say hi to new friends or join a live voice room!`,
            },
            {
              senderId: null,
              kind: 'SYSTEM',
              text: welcomeText,
            },
          ],
        },
      },
    })
  })().finally(() => {
    officialThreadLocks.delete(userId)
  })

  officialThreadLocks.set(userId, task)
  await task
}

export async function chatRoutes(app: FastifyInstance) {
  // 0. Fast Combined Inbox Endpoint (conversations + stories in 1 round-trip with cursor pagination)
  app.get<{ Querystring: { limit?: string; cursor?: string } }>(
    '/api/v1/chat/inbox',
    async (request, reply) => {
      let decoded: { sub: string }
      try {
        decoded = await request.jwtVerify<{ sub: string }>()
      } catch {
        return reply.code(401).send({ error: 'Unauthorized' })
      }

      const userId = decoded.sub
      const parsedLimit = Number(request.query.limit)
      const limit =
        Number.isFinite(parsedLimit) && parsedLimit > 0
          ? Math.min(50, Math.floor(parsedLimit))
          : 25
      const cursor = decodeChatCursor(request.query.cursor)

      let [conversations, stories] = await Promise.all([
        prisma.conversation.findMany({
          where: {
            participantIds: { has: userId },
            ...(cursor
              ? {
                  OR: [
                    { lastMessageAt: { lt: cursor.ts } },
                    { lastMessageAt: cursor.ts, id: { lt: cursor.id } },
                  ],
                }
              : {}),
          },
          orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
          take: limit + 1,
        }),
        cursor ? Promise.resolve([]) : getActiveStoriesForViewer(userId),
      ])

      if (!cursor && !verifiedOfficialThreadUsers.has(userId)) {
        const hasOfficial = conversations.some((c) => c.isOfficial)
        if (!hasOfficial) {
          await ensureOfficialThread(userId)
          conversations = await prisma.conversation.findMany({
            where: { participantIds: { has: userId } },
            orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
            take: limit + 1,
          })
        }
        verifiedOfficialThreadUsers.add(userId)
      }

      const hasMore = conversations.length > limit
      const pageRows = hasMore ? conversations.slice(0, limit) : conversations

      const peerIds = Array.from(
        new Set(
          pageRows
            .filter((c) => !c.isOfficial)
            .map((c) => c.participantIds.find((id) => id !== userId))
            .filter((id): id is string => Boolean(id)),
        ),
      )

      const [peers, relationships] = await Promise.all([
        peerIds.length > 0
          ? prisma.user.findMany({
              where: { id: { in: peerIds } },
              select: {
                id: true,
                numericId: true,
                name: true,
                avatarUrl: true,
                subscriptionTier: true,
                officialTier: true,
                isHost: true,
                zone: true,
              },
            })
          : [],
        peerIds.length > 0
          ? prisma.relationshipTag.findMany({
              where: {
                accepted: true,
                OR: [
                  { senderId: userId, receiverId: { in: peerIds } },
                  { receiverId: userId, senderId: { in: peerIds } },
                ],
              },
            })
          : [],
      ])

      const peerMap = new Map(peers.map((p) => [p.id, p]))
      const relMap = new Map<string, string>()
      for (const rel of relationships) {
        const other = rel.senderId === userId ? rel.receiverId : rel.senderId
        relMap.set(other, rel.kind)
      }

      let totalUnread = 0
      const hydrated = pageRows.map((c) => {
        const unreadMap = parseUnreadMap(c.unreadCounts)
        const unreadCount = unreadMap[userId] ?? 0
        totalUnread += unreadCount

        if (c.isOfficial) {
          return {
            id: c.id,
            isOfficial: true,
            category: 'OFFICIAL' as const,
            peer: {
              id: 'ochat-team',
              numericId: 100000,
              name: BRAND.officialTeamName,
              avatarUrl: '/images/ochat-logo.png',
              subscriptionTier: 'OFFICIAL',
              isVerified: true,
              online: true,
              zone: 'Official',
            },
            lastMessageText: c.lastMessageText ?? '',
            lastMessageKind: c.lastMessageKind,
            lastMessageAt: c.lastMessageAt.toISOString(),
            unreadCount,
          }
        }

        const peerId = c.participantIds.find((id) => id !== userId) ?? ''
        const peer = peerMap.get(peerId)
        const relKind = relMap.get(peerId)
        const computedCategory =
          relKind === 'LOVER' || c.category === 'MATCH'
            ? 'MATCH'
            : relKind === 'FRIEND' || relKind === 'BRO_SIS' || c.category === 'FRIEND'
              ? 'FRIEND'
              : 'GENERAL'

        return {
          id: c.id,
          isOfficial: false,
          category: computedCategory,
          peer: {
            id: peer?.id ?? peerId,
            numericId: peer?.numericId ?? 0,
            name: peer?.name ?? `${BRAND.name} User`,
            avatarUrl: peer?.avatarUrl ?? '/images/avatars/boy-1.webp',
            subscriptionTier: peer?.subscriptionTier ?? 'FREE',
            isVerified: Boolean(peer && (peer.officialTier !== 'NONE' || peer.isHost)),
            online: isUserOnline(peerId),
            zone: peer?.zone ?? 'Love Zone',
          },
          lastMessageText: c.lastMessageText ?? '',
          lastMessageKind: c.lastMessageKind,
          lastMessageAt: c.lastMessageAt.toISOString(),
          unreadCount,
        }
      })

      const last = pageRows[pageRows.length - 1]
      const nextCursor = hasMore && last ? encodeChatCursor(last.lastMessageAt, last.id) : null

      return reply.send({
        conversations: hydrated,
        totalUnread,
        stories,
        nextCursor,
      })
    },
  )

  // 1. List Conversations for current user (with filter + search + live online status)
  app.get('/api/v1/chat/conversations', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const userId = decoded.sub
    const { filter = 'all', q = '' } = (request.query ?? {}) as { filter?: string; q?: string }
    const search = q.trim().toLowerCase()

    let conversations = await prisma.conversation.findMany({
      where: {
        participantIds: { has: userId },
      },
      orderBy: { lastMessageAt: 'desc' },
      take: 60,
    })

    if (!verifiedOfficialThreadUsers.has(userId)) {
      const hasOfficial = conversations.some((c) => c.isOfficial)
      if (!hasOfficial) {
        await ensureOfficialThread(userId)
        conversations = await prisma.conversation.findMany({
          where: {
            participantIds: { has: userId },
          },
          orderBy: { lastMessageAt: 'desc' },
          take: 60,
        })
      }
      verifiedOfficialThreadUsers.add(userId)
    }

    // Collect all peer user IDs to hydrate in one query
    const peerIds = Array.from(
      new Set(
        conversations
          .filter((c) => !c.isOfficial)
          .map((c) => c.participantIds.find((id) => id !== userId))
          .filter((id): id is string => Boolean(id)),
      ),
    )

    const [peers, relationships] = await Promise.all([
      peerIds.length > 0
        ? prisma.user.findMany({
            where: { id: { in: peerIds } },
            select: {
              id: true,
              numericId: true,
              name: true,
              avatarUrl: true,
              subscriptionTier: true,
              officialTier: true,
              isHost: true,
              zone: true,
            },
          })
        : [],
      peerIds.length > 0
        ? prisma.relationshipTag.findMany({
            where: {
              accepted: true,
              OR: [
                { senderId: userId, receiverId: { in: peerIds } },
                { receiverId: userId, senderId: { in: peerIds } },
              ],
            },
          })
        : [],
    ])

    const peerMap = new Map(peers.map((p) => [p.id, p]))
    const relMap = new Map<string, string>()
    for (const rel of relationships) {
      const other = rel.senderId === userId ? rel.receiverId : rel.senderId
      relMap.set(other, rel.kind)
    }

    let totalUnread = 0
    const hydrated = conversations.map((c) => {
      const unreadMap = parseUnreadMap(c.unreadCounts)
      const unreadCount = unreadMap[userId] ?? 0
      totalUnread += unreadCount

      if (c.isOfficial) {
        return {
          id: c.id,
          isOfficial: true,
          category: 'OFFICIAL' as const,
          peer: {
            id: 'ochat-team',
            numericId: 100000,
            name: BRAND.officialTeamName,
            avatarUrl: '/images/ochat-logo.png',
            subscriptionTier: 'OFFICIAL',
            isVerified: true,
            online: true,
            zone: 'Official',
          },
          lastMessageText: c.lastMessageText ?? '',
          lastMessageKind: c.lastMessageKind,
          lastMessageAt: c.lastMessageAt.toISOString(),
          unreadCount,
        }
      }

      const peerId = c.participantIds.find((id) => id !== userId) ?? ''
      const peer = peerMap.get(peerId)
      const relKind = relMap.get(peerId)
      const computedCategory =
        relKind === 'LOVER' || c.category === 'MATCH'
          ? 'MATCH'
          : relKind === 'FRIEND' || relKind === 'BRO_SIS' || c.category === 'FRIEND'
            ? 'FRIEND'
            : 'GENERAL'

      return {
        id: c.id,
        isOfficial: false,
        category: computedCategory,
        peer: {
          id: peer?.id ?? peerId,
          numericId: peer?.numericId ?? 0,
          name: peer?.name ?? `${BRAND.name} User`,
          avatarUrl: peer?.avatarUrl ?? '/images/avatars/boy-1.webp',
          subscriptionTier: peer?.subscriptionTier ?? 'FREE',
          isVerified: Boolean(peer && (peer.officialTier !== 'NONE' || peer.isHost)),
          online: isUserOnline(peerId),
          zone: peer?.zone ?? 'Love Zone',
        },
        lastMessageText: c.lastMessageText ?? '',
        lastMessageKind: c.lastMessageKind,
        lastMessageAt: c.lastMessageAt.toISOString(),
        unreadCount,
      }
    })

    const filtered = hydrated.filter((item) => {
      if (filter === 'unread' && item.unreadCount <= 0) return false
      if (filter === 'friends' && item.category !== 'FRIEND') return false
      if (filter === 'matches' && item.category !== 'MATCH') return false
      if (search) {
        const hay = `${item.peer.name} ${item.peer.numericId} ${item.lastMessageText}`.toLowerCase()
        if (!hay.includes(search)) return false
      }
      return true
    })

    return reply.send({
      conversations: filtered,
      totalUnread,
    })
  })

  // 2. Search real OChat users by name or 6-digit numericId (for New Chat drawer)
  app.get('/api/v1/chat/users/search', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const q = ((request.query as { q?: string })?.q ?? '').trim()
    const numericCandidate = /^\d+$/.test(q) ? Number(q) : null

    const users = await prisma.user.findMany({
      where: {
        id: { not: decoded.sub },
        isBanned: false,
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                ...(numericCandidate !== null ? [{ numericId: numericCandidate }] : []),
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        numericId: true,
        name: true,
        avatarUrl: true,
        subscriptionTier: true,
        officialTier: true,
        isHost: true,
        zone: true,
        age: true,
        gender: true,
      },
    })

    return reply.send({
      users: users.map((u) => ({
        ...u,
        online: isUserOnline(u.id),
      })),
    })
  })

  // 3. Find or create a 1-on-1 conversation with another user
  app.post('/api/v1/chat/conversations', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const parsed = startConversationSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Valid targetUserId is required.' })
    }

    const userId = decoded.sub
    const rawTarget = parsed.data.targetUserId.trim()
    const isNumericTarget = /^\d{1,10}$/.test(rawTarget)
    const numericTarget = isNumericTarget ? Number(rawTarget) : NaN
    if (isNumericTarget && (!Number.isSafeInteger(numericTarget) || numericTarget > 2_147_483_647)) {
      return reply.code(400).send({ error: 'Invalid numeric user ID.' })
    }

    const target = await prisma.user.findUnique({
      where: isNumericTarget ? { numericId: numericTarget } : { id: rawTarget },
      select: {
        id: true,
        numericId: true,
        name: true,
        avatarUrl: true,
        subscriptionTier: true,
        officialTier: true,
        isHost: true,
        zone: true,
      },
    })
    if (!target) {
      return reply.code(404).send({ error: 'User not found.' })
    }
    if (userId === target.id) {
      return reply.code(400).send({ error: 'You cannot start a chat with yourself.' })
    }

    const sortedParticipants = [userId, target.id].sort()

    let conv = await prisma.conversation.findFirst({
      where: {
        isOfficial: false,
        participantIds: { equals: sortedParticipants },
      },
    })

    if (!conv) {
      conv = await prisma.conversation.create({
        data: {
          participantIds: sortedParticipants,
          isOfficial: false,
          category: 'GENERAL',
          lastMessageText: 'Say hi to start the conversation! 👋',
          lastMessageKind: 'TEXT',
          lastMessageAt: new Date(),
          unreadCounts: { [userId]: 0, [target.id]: 0 },
        },
      })
    }

    const unreadMap = parseUnreadMap(conv.unreadCounts)
    return reply.code(200).send({
      conversation: {
        id: conv.id,
        isOfficial: false,
        category: conv.category,
        peer: {
          ...target,
          isVerified: target.officialTier !== 'NONE' || Boolean(target.isHost),
          online: isUserOnline(target.id),
        },
        lastMessageText: conv.lastMessageText ?? '',
        lastMessageKind: conv.lastMessageKind,
        lastMessageAt: conv.lastMessageAt.toISOString(),
        unreadCount: unreadMap[userId] ?? 0,
      },
    })
  })

  // 4. Fetch messages in a conversation (and mark as read)
  app.get('/api/v1/chat/conversations/:id/messages', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const userId = decoded.sub
    const { id } = request.params as { id: string }

    const conv = await prisma.conversation.findUnique({ where: { id } })
    if (!conv || !conv.participantIds.includes(userId)) {
      return reply.code(404).send({ error: 'Conversation not found.' })
    }

    const messages = await prisma.directMessage.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: 'asc' },
      take: 100,
    })

    // Reset unread count for caller
    const unreadMap = parseUnreadMap(conv.unreadCounts)
    if ((unreadMap[userId] ?? 0) > 0) {
      unreadMap[userId] = 0
      await prisma.conversation.update({
        where: { id },
        data: { unreadCounts: unreadMap },
      })
    }

    const peerId = conv.participantIds.find((p) => p !== userId)
    if (peerId) {
      emitToUser(peerId, 'dm:read', { conversationId: id, readerId: userId })
    }

    return reply.send({
      messages: messages.map((m) => ({
        id: m.id,
        conversationId: m.conversationId,
        senderId: m.senderId,
        kind: m.kind,
        text: m.text,
        mediaUrl: m.mediaUrl,
        giftName: m.giftName,
        giftEmoji: m.giftEmoji,
        giftCoins: m.giftCoins,
        callDuration: m.callDuration,
        readByIds: m.readByIds,
        createdAt: m.createdAt.toISOString(),
      })),
    })
  })

  // 5. Mark conversation read explicitly
  app.post('/api/v1/chat/conversations/:id/read', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const userId = decoded.sub
    const { id } = request.params as { id: string }

    const conv = await prisma.conversation.findUnique({ where: { id } })
    if (!conv || !conv.participantIds.includes(userId)) {
      return reply.code(404).send({ error: 'Conversation not found.' })
    }

    const unreadMap = parseUnreadMap(conv.unreadCounts)
    unreadMap[userId] = 0
    await prisma.conversation.update({
      where: { id },
      data: { unreadCounts: unreadMap },
    })

    const peerId = conv.participantIds.find((p) => p !== userId)
    if (peerId) {
      emitToUser(peerId, 'dm:read', { conversationId: id, readerId: userId })
    }

    return reply.send({ ok: true })
  })

  // 6. Send a message (TEXT, IMAGE, GIFT with real Gold Coin wallet transfer, or CALL log)
  app.post('/api/v1/chat/conversations/:id/messages', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const userId = decoded.sub
    const { id } = request.params as { id: string }

    const parsed = sendMessageSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid message payload.' })
    }

    const conv = await prisma.conversation.findUnique({ where: { id } })
    if (!conv || !conv.participantIds.includes(userId)) {
      return reply.code(404).send({ error: 'Conversation not found.' })
    }
    if (conv.isOfficial) {
      return reply.code(400).send({ error: `${BRAND.officialTeamName} inbox is read-only.` })
    }

    const { kind, text, mediaUrl, giftName, giftEmoji, giftCoins, callDuration } = parsed.data
    const peerId = conv.participantIds.find((p) => p !== userId)

    if (kind === 'TEXT' && (!text || text.length === 0)) {
      return reply.code(400).send({ error: 'Message text cannot be empty.' })
    }
    if (kind === 'IMAGE' && !mediaUrl) {
      return reply.code(400).send({ error: 'Image URL is required.' })
    }

    let updatedWallet = null
    if (kind === 'GIFT') {
      const cost = giftCoins ?? 10
      const senderWallet = await prisma.wallet.findUnique({ where: { userId } })
      if (!senderWallet || senderWallet.purchasedGoldCoins < cost) {
        return reply.code(400).send({ error: `Not enough Gold Coins (need ${cost} coins).` })
      }

      const [deducted] = await prisma.$transaction([
        prisma.wallet.update({
          where: { userId },
          data: { purchasedGoldCoins: { decrement: cost } },
        }),
        prisma.coinTransaction.create({
          data: {
            userId,
            kind: 'GIFT_SENT',
            amount: -cost,
            balanceType: 'PURCHASED',
            referenceId: id,
          },
        }),
        ...(peerId
          ? [
              prisma.wallet.update({
                where: { userId: peerId },
                data: { earnedGoldCoins: { increment: cost } },
              }),
              prisma.coinTransaction.create({
                data: {
                  userId: peerId,
                  kind: 'GIFT_EARNED',
                  amount: cost,
                  balanceType: 'EARNED',
                  referenceId: id,
                },
              }),
              prisma.giftRecord.create({
                data: {
                  senderId: userId,
                  receiverId: peerId,
                  giftName: giftName ?? 'Gift',
                  giftEmoji: giftEmoji ?? '🎁',
                  coins: cost,
                  source: 'CHAT',
                },
              }),
            ]
          : []),
      ])
      updatedWallet = deducted
    }

    const previewText =
      kind === 'GIFT'
        ? `Sent a gift ${giftEmoji ?? '🎁'} ${giftName ?? ''}`.trim()
        : kind === 'IMAGE'
          ? '📷 Sent a photo'
          : kind === 'CALL'
            ? `Voice call ended${callDuration ? ` · ${callDuration}s` : ''}`
            : text ?? ''

    const created = await prisma.directMessage.create({
      data: {
        conversationId: id,
        senderId: userId,
        kind,
        text: text ?? previewText,
        mediaUrl,
        giftName,
        giftEmoji,
        giftCoins,
        callDuration,
        readByIds: [userId],
      },
    })

    const unreadMap = parseUnreadMap(conv.unreadCounts)
    unreadMap[userId] = 0
    if (peerId) {
      unreadMap[peerId] = (unreadMap[peerId] ?? 0) + 1
    }

    await prisma.conversation.update({
      where: { id },
      data: {
        lastMessageText: previewText,
        lastMessageKind: kind,
        lastMessageAt: created.createdAt,
        unreadCounts: unreadMap,
      },
    })

    const serialized = {
      id: created.id,
      conversationId: created.conversationId,
      senderId: created.senderId,
      kind: created.kind,
      text: created.text,
      mediaUrl: created.mediaUrl,
      giftName: created.giftName,
      giftEmoji: created.giftEmoji,
      giftCoins: created.giftCoins,
      callDuration: created.callDuration,
      readByIds: created.readByIds,
      createdAt: created.createdAt.toISOString(),
    }

    // Push live to recipient & sender's other tabs
    if (peerId) {
      emitToUser(peerId, 'dm:new_message', {
        conversationId: id,
        message: serialized,
        lastMessageText: previewText,
        lastMessageKind: kind,
        lastMessageAt: serialized.createdAt,
      })
    }
    emitToUser(userId, 'dm:new_message', {
      conversationId: id,
      message: serialized,
      lastMessageText: previewText,
      lastMessageKind: kind,
      lastMessageAt: serialized.createdAt,
    })

    return reply.code(201).send({
      message: serialized,
      wallet: updatedWallet,
    })
  })

  // 7. Upload a chat image attachment
  app.post('/api/v1/chat/upload', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    let file
    try {
      file = await request.file()
    } catch {
      return reply.code(400).send({ error: 'Invalid image upload or file exceeds size limit.' })
    }
    if (!file || !ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      return reply.code(400).send({ error: 'Please upload a JPEG, PNG, WebP, or AVIF image.' })
    }

    const buffer = await file.toBuffer()
    if (buffer.length === 0 || buffer.length > MAX_CHAT_IMAGE_BYTES) {
      return reply.code(400).send({ error: 'Chat image must be 5 MB or smaller.' })
    }

    const host = request.headers.host
    const fallbackOrigin = host ? `${request.protocol}://${host}` : undefined

    const stored = await uploadPhotoToStorage({
      buffer,
      mimetype: file.mimetype,
      userId: decoded.sub,
      fallbackOrigin,
    })

    return reply.code(201).send({ mediaUrl: stored.url })
  })

  // 8. List active 24h Stories + active online users
  app.get('/api/v1/chat/stories', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const grouped = await getActiveStoriesForViewer(decoded.sub)
    return reply.send({ stories: grouped })
  })

  // 9. Upload a new 24h Story
  app.post('/api/v1/chat/stories', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    let fileBuffer: Buffer | null = null
    let fileMime = ''
    let caption = ''

    try {
      for await (const part of request.parts()) {
        if (part.type === 'file') {
          fileMime = part.mimetype
          fileBuffer = await part.toBuffer()
        } else if (part.fieldname === 'caption' && typeof part.value === 'string') {
          caption = part.value.trim().slice(0, 140)
        }
      }
    } catch {
      return reply.code(400).send({ error: 'Invalid story upload.' })
    }

    if (!fileBuffer || fileBuffer.length === 0 || !ALLOWED_IMAGE_MIMES.has(fileMime)) {
      return reply.code(400).send({ error: 'Please select a JPEG, PNG, WebP, or AVIF photo for your story.' })
    }
    if (fileBuffer.length > MAX_CHAT_IMAGE_BYTES) {
      return reply.code(400).send({ error: 'Story image must be 5 MB or smaller.' })
    }

    const webpBuffer = await sharp(fileBuffer)
      .rotate()
      .resize({ width: 1080, height: 1920, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer()

    let mediaUrl: string
    if (isCloudinaryImageUploadRequired()) {
      const uploaded = await uploadImageBufferToCloudinary({
        buffer: webpBuffer,
        folder: `ochat/stories/${decoded.sub}`,
        deliveryType: 'upload',
      })
      mediaUrl = uploaded.optimizedUrl
    } else {
      const storage = getMomentStorageProvider('GRIDFS')
      const stored = await storage.uploadBuffer(webpBuffer, {
        filename: `chat-story-${decoded.sub}-${Date.now()}.webp`,
        contentType: 'image/webp',
        metadata: { userId: decoded.sub, kind: 'CHAT_STORY' },
      })
      mediaUrl = `/api/v1/chat/stories/media/${stored.storageRef}`
    }

    const expiresAt = new Date(Date.now() + STORY_TTL_MS)
    const created = await prisma.userStory.create({
      data: {
        userId: decoded.sub,
        mediaUrl,
        caption: caption || null,
        expiresAt,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
          },
        },
      },
    })
    storiesCache = null

    return reply.code(201).send({
      story: {
        id: created.id,
        userId: created.userId,
        userName: created.user.name,
        userAvatar: created.user.avatarUrl ?? '/images/avatars/boy-1.webp',
        mediaUrl: created.mediaUrl,
        caption: created.caption,
        viewedByMe: true,
        online: true,
        createdAt: created.createdAt.toISOString(),
        expiresAt: created.expiresAt.toISOString(),
      },
    })
  })

  // 10. Mark a story as viewed
  app.post('/api/v1/chat/stories/:storyId/view', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const { storyId } = request.params as { storyId: string }
    const story = await prisma.userStory.findUnique({ where: { id: storyId } })
    if (!story) {
      return reply.code(404).send({ error: 'Story not found.' })
    }

    if (!story.viewedBy.includes(decoded.sub)) {
      await prisma.userStory.update({
        where: { id: storyId },
        data: { viewedBy: [...story.viewedBy, decoded.sub] },
      })
    }

    return reply.send({ ok: true })
  })

  // 11. Stream compressed Story WebP from MongoDB GridFS
  app.get<{ Params: { fileId: string } }>(
    '/api/v1/chat/stories/media/:fileId',
    async (request, reply) => {
      const fileId = request.params.fileId.trim()
      if (!OBJECT_ID_RE.test(fileId)) {
        return reply.code(400).send({ error: 'Invalid story media ID.' })
      }

      const storage = getMomentStorageProvider('GRIDFS')
      const meta = await storage.getMetadata(fileId)
      if (!meta || !meta.filename.startsWith('chat-story-')) {
        return reply.code(404).send({ error: 'Story media not found.' })
      }

      reply.header('Content-Type', meta.contentType || 'image/webp')
      reply.header('Content-Length', String(meta.sizeBytes))
      reply.header('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800')
      reply.header('X-Content-Type-Options', 'nosniff')
      return reply.send(storage.openDownloadStream(fileId))
    },
  )
}
