import type { FastifyInstance } from 'fastify'
import { z } from 'zod'

import { prisma } from '../../db/prisma.js'

const GOLD_COIN_PACKAGES = [
  { id: 1, coins: 1000, priceInr: 99 },
  { id: 2, coins: 2500, priceInr: 199 },
  { id: 3, coins: 5000, priceInr: 299 },
  { id: 4, coins: 11000, priceInr: 499 },
  { id: 5, coins: 20000, priceInr: 749 },
  { id: 6, coins: 45000, priceInr: 1299 },
  { id: 7, coins: 75000, priceInr: 1599 },
  { id: 8, coins: 125000, priceInr: 2006 },
  { id: 9, coins: 250000, priceInr: 3012 },
  { id: 10, coins: 500000, priceInr: 4097 },
]

const SUBSCRIPTION_PLANS = [
  {
    id: 'BASIC',
    name: 'Basic VIP',
    rank: 1,
    priceInrMonthly: 99,
    coinCost: 200,
    perks: ['Golden VIP badge on Profile & Chats', 'Highlighted presence in DMs'],
  },
  {
    id: 'PREMIUM',
    name: 'Premium VIP',
    rank: 2,
    priceInrMonthly: 299,
    coinCost: 500,
    perks: ['All Basic VIP perks', '+25% Mission XP boost', 'Priority DM & Profile shine'],
  },
  {
    id: 'VIP_PRO',
    name: 'VIP Pro',
    rank: 3,
    priceInrMonthly: 499,
    coinCost: 1000,
    perks: ['All Premium VIP perks', 'Royal VIP Pro prestige crown everywhere', 'Priority room spotlight'],
  },
] as const

const TIER_RANK: Record<string, number> = {
  FREE: 0,
  BASIC: 1,
  PREMIUM: 2,
  VIP_PRO: 3,
}

const vipUpgradeSchema = z.object({
  tier: z.enum(['BASIC', 'PREMIUM', 'VIP_PRO']),
})

export async function economyRoutes(app: FastifyInstance) {
  app.get('/api/v1/economy/packages', async () => {
    return {
      packages: GOLD_COIN_PACKAGES,
      subscriptions: SUBSCRIPTION_PLANS,
      customRoomCrownCost: 25,
      streamerConversion: { earnedCoins: 1000, inrValue: 100 },
    }
  })

  // Upgrade current user's VIP subscription tier using Gold Coins (atomic debit)
  app.post('/api/v1/economy/vip/upgrade', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const parsed = vipUpgradeSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid VIP tier selected.' })
    }

    const userId = decoded.sub
    const plan = SUBSCRIPTION_PLANS.find((p) => p.id === parsed.data.tier)
    if (!plan) {
      return reply.code(400).send({ error: 'VIP plan not found.' })
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, subscriptionTier: true },
    })
    if (!user) {
      return reply.code(404).send({ error: 'User not found.' })
    }

    const currentRank = TIER_RANK[user.subscriptionTier] ?? 0
    if (plan.rank <= currentRank) {
      return reply.code(400).send({
        error: `You already have ${user.subscriptionTier.replace('_', ' ')} or higher active.`,
      })
    }

    // Atomic conditional coin debit prevents race-condition double spend
    const debit = await prisma.wallet.updateMany({
      where: {
        userId,
        purchasedGoldCoins: { gte: plan.coinCost },
      },
      data: {
        purchasedGoldCoins: { decrement: plan.coinCost },
      },
    })
    if (debit.count === 0) {
      return reply.code(400).send({
        error: `You need ${plan.coinCost} Gold Coins to upgrade to ${plan.name}.`,
      })
    }

    const [updatedUser, updatedWallet] = await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { subscriptionTier: plan.id },
        select: { subscriptionTier: true },
      }),
      prisma.wallet.findUniqueOrThrow({ where: { userId } }),
      prisma.coinTransaction.create({
        data: {
          userId,
          kind: 'VIP_UPGRADE',
          amount: -plan.coinCost,
          balanceType: 'PURCHASED',
          referenceId: plan.id,
        },
      }),
    ])

    return reply.send({
      ok: true,
      subscriptionTier: updatedUser.subscriptionTier,
      wallet: updatedWallet,
    })
  })
}
