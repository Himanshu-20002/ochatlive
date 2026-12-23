import type { FastifyInstance } from 'fastify'
import { z } from 'zod'

import { sanitizePublicMediaUrl } from '../../config/env.js'
import { prisma } from '../../db/prisma.js'
import { broadcastSuperChatPin, getActiveSuperChats } from '../../sockets/index.js'

const SUPER_CHAT_TIERS = {
  30: { costCoins: 20, xpReward: 15 },
  60: { costCoins: 35, xpReward: 30 },
} as const

const SUPER_CHAT_COST_COINS = SUPER_CHAT_TIERS[30].costCoins
const SUPER_CHAT_XP_REWARD = SUPER_CHAT_TIERS[30].xpReward
const SUPER_CHAT_DURATION_SEC = 30
const SUPER_CHAT_COOLDOWN_MS = 5000
const STAGE_USERS_CACHE_TTL_MS = 60 * 1000

const superChatSchema = z.object({
  message: z.string().trim().min(2, 'Write at least 2 characters').max(80, 'Max 80 characters'),
  durationSeconds: z.union([z.literal(30), z.literal(60)]).default(30),
  effect: z.enum(['fire', 'love', 'royal', 'spark']).default('fire'),
})

type CachedStageUser = {
  id: string
  name: string
  avatarUrl: string
  zone: string
}

let stageUsersCache: { expiresAt: number; users: CachedStageUser[] } | null = null
let inflightStageUsers: Promise<CachedStageUser[]> | null = null
const superChatCooldowns = new Map<string, number>()

// Stampede-safe cached reader: at most 1 MongoDB query per 60s regardless of concurrency
async function getStageUsers(): Promise<CachedStageUser[]> {
  if (stageUsersCache && stageUsersCache.expiresAt > Date.now()) {
    return stageUsersCache.users
  }
  if (inflightStageUsers) return inflightStageUsers

  inflightStageUsers = prisma.user
    .findMany({
      where: { isBanned: false },
      orderBy: { updatedAt: 'desc' },
      take: 12,
      select: {
        id: true,
        name: true,
        avatarUrl: true,
        zone: true,
      },
    })
    .then((users) => {
      const normalized = users.map((u) => ({
        id: u.id,
        name: u.name,
        avatarUrl: sanitizePublicMediaUrl(u.avatarUrl) || '/images/avatars/boy-1.webp',
        zone: u.zone || 'Love Zone',
      }))
      stageUsersCache = {
        expiresAt: Date.now() + STAGE_USERS_CACHE_TTL_MS,
        users: normalized,
      }
      return normalized
    })
    .finally(() => {
      inflightStageUsers = null
    })

  return inflightStageUsers
}

export async function homeRoutes(app: FastifyInstance) {
  // Real registered users for Home Hero floating stage + currently active 30s Super Chats
  app.get('/api/v1/home/stage', async (_request, reply) => {
    const stageUsers = await getStageUsers()
    reply.header('Cache-Control', 'public, max-age=15, stale-while-revalidate=45')
    return {
      stageUsers,
      superChats: getActiveSuperChats(),
      superChatCostCoins: SUPER_CHAT_COST_COINS,
      superChatXpReward: SUPER_CHAT_XP_REWARD,
      superChatDurationSeconds: SUPER_CHAT_DURATION_SEC,
    }
  })

  // Send a real 30-second Pinned Super Chat (atomic coin deduction, cooldown, +15 XP, live broadcast)
  app.post('/api/v1/home/superchat', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const userId = decoded.sub
    const now = Date.now()
    const lastSent = superChatCooldowns.get(userId) ?? 0
    if (now - lastSent < SUPER_CHAT_COOLDOWN_MS) {
      const waitSec = Math.ceil((SUPER_CHAT_COOLDOWN_MS - (now - lastSent)) / 1000)
      return reply.code(429).send({ error: `Please wait ${waitSec}s before pinning another Super Chat.` })
    }

    const parsed = superChatSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message ?? 'Invalid Super Chat message.',
      })
    }

    const { message, durationSeconds, effect } = parsed.data
    const tier = SUPER_CHAT_TIERS[durationSeconds]

    // Atomic conditional deduction prevents race-condition negative balances under concurrent taps
    const debitResult = await prisma.wallet.updateMany({
      where: {
        userId,
        purchasedGoldCoins: { gte: tier.costCoins },
      },
      data: {
        purchasedGoldCoins: { decrement: tier.costCoins },
      },
    })

    if (debitResult.count === 0) {
      return reply.code(400).send({
        error: `You need ${tier.costCoins} Gold Coins to pin a ${durationSeconds}s Super Chat.`,
      })
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, avatarUrl: true, xp: true, level: true },
    })
    if (!user) return reply.code(404).send({ error: 'User not found.' })

    const prevLevel = user.level
    const nextXp = user.xp + tier.xpReward
    const nextLevel = Math.max(prevLevel, Math.floor(nextXp / 100) + 1)

    const [updatedWallet, updatedUser] = await prisma.$transaction([
      prisma.wallet.findUniqueOrThrow({ where: { userId } }),
      prisma.user.update({
        where: { id: userId },
        data: { xp: nextXp, level: nextLevel },
        select: { xp: true, level: true },
      }),
      prisma.coinTransaction.create({
        data: {
          userId,
          kind: 'SUPER_CHAT',
          amount: -tier.costCoins,
          balanceType: 'PURCHASED',
          referenceId: `sc-${now}`,
        },
      }),
    ])

    superChatCooldowns.set(userId, now)
    if (superChatCooldowns.size > 2000) {
      for (const [k, ts] of superChatCooldowns.entries()) {
        if (now - ts > SUPER_CHAT_COOLDOWN_MS) superChatCooldowns.delete(k)
      }
    }

    const pin = {
      id: `sc-${now}-${Math.random().toString(36).slice(2, 6)}`,
      userId: user.id,
      name: user.name,
      avatar: sanitizePublicMediaUrl(user.avatarUrl) || '/images/avatars/boy-1.webp',
      message,
      durationSeconds,
      effect,
      expiresAt: new Date(now + durationSeconds * 1000).toISOString(),
    }

    broadcastSuperChatPin(pin)

    return reply.code(201).send({
      superChat: pin,
      wallet: updatedWallet,
      xp: updatedUser.xp,
      level: updatedUser.level,
      leveledUp: updatedUser.level > prevLevel,
    })
  })
}
