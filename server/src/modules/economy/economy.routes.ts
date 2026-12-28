import crypto from 'node:crypto'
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

const createCoinOrderSchema = z.object({
  packageId: z.number().int().min(1).max(GOLD_COIN_PACKAGES.length),
})

const verifyCoinOrderSchema = z.object({
  orderId: z.string().trim().min(1).max(64),
  providerPaymentId: z.string().trim().max(128).optional(),
  signature: z.string().trim().max(256).optional(),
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

  // Create a Coin Purchase Order (server-authoritative pricing)
  app.post('/api/v1/economy/coins/order', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const parsed = createCoinOrderSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid coin package selected.' })
    }

    const pkg = GOLD_COIN_PACKAGES.find((p) => p.id === parsed.data.packageId)
    if (!pkg) {
      return reply.code(404).send({ error: 'Coin package not found.' })
    }

    const userId = decoded.sub
    const razorpayKeyId = process.env.RAZORPAY_KEY_ID?.trim()
    const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim()

    if (!razorpayKeyId || !razorpayKeySecret) {
      return reply.code(503).send({ error: 'Coin purchases are coming soon.' })
    }

    let provider: 'SANDBOX' | 'RAZORPAY' = 'SANDBOX'
    let providerOrderId = `sbx_${crypto.randomUUID()}`

    if (razorpayKeyId && razorpayKeySecret) {
      const auth = Buffer.from(`${razorpayKeyId}:${razorpayKeySecret}`).toString('base64')
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: pkg.priceInr * 100,
          currency: 'INR',
          receipt: `ochat_${userId.slice(-8)}_${Date.now()}`,
          notes: { userId, packageId: String(pkg.id), coins: String(pkg.coins) },
        }),
      })
      if (rzpRes.ok) {
        const rzpData = (await rzpRes.json()) as { id?: string }
        if (rzpData.id) {
          provider = 'RAZORPAY'
          providerOrderId = rzpData.id
        }
      }
    }

    const order = await prisma.coinOrder.create({
      data: {
        userId,
        packageId: pkg.id,
        coins: pkg.coins,
        amountInr: pkg.priceInr,
        provider,
        providerOrderId,
        status: 'PENDING',
      },
    })

    return reply.send({
      orderId: order.id,
      providerOrderId: order.providerOrderId,
      mode: provider === 'RAZORPAY' ? 'razorpay' : 'sandbox',
      razorpayKeyId: provider === 'RAZORPAY' ? razorpayKeyId : undefined,
      package: pkg,
    })
  })

  // Verify & Credit Coin Order (idempotent atomic credit)
  app.post('/api/v1/economy/coins/verify', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const parsed = verifyCoinOrderSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid verification payload.' })
    }

    const userId = decoded.sub
    const order = await prisma.coinOrder.findUnique({
      where: { id: parsed.data.orderId },
    })

    if (!order || order.userId !== userId) {
      return reply.code(404).send({ error: 'Order not found.' })
    }

    if (order.status === 'PAID') {
      const wallet = await prisma.wallet.findUnique({ where: { userId } })
      return reply.send({ ok: true, coinsAdded: order.coins, wallet })
    }

    if (order.provider === 'RAZORPAY') {
      const secret = process.env.RAZORPAY_KEY_SECRET?.trim()
      if (!secret || !parsed.data.providerPaymentId || !parsed.data.signature) {
        return reply.code(400).send({ error: 'Missing payment verification signature.' })
      }
      const expected = crypto
        .createHmac('sha256', secret)
        .update(`${order.providerOrderId}|${parsed.data.providerPaymentId}`)
        .digest('hex')
      if (expected !== parsed.data.signature) {
        await prisma.coinOrder.update({
          where: { id: order.id },
          data: { status: 'FAILED' },
        })
        return reply.code(400).send({ error: 'Payment signature verification failed.' })
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      const claimed = await tx.coinOrder.updateMany({
        where: { id: order.id, userId, status: 'PENDING' },
        data: {
          status: 'PAID',
          providerPaymentId: parsed.data.providerPaymentId ?? `sbx_pay_${Date.now()}`,
          paidAt: new Date(),
        },
      })

      if (claimed.count === 0) {
        const wallet = await tx.wallet.findUnique({ where: { userId } })
        return { wallet }
      }

      const wallet = await tx.wallet.upsert({
        where: { userId },
        create: { userId, purchasedGoldCoins: 50 + order.coins },
        update: { purchasedGoldCoins: { increment: order.coins } },
      })

      await tx.coinTransaction.create({
        data: {
          userId,
          kind: 'RECHARGE',
          amount: order.coins,
          balanceType: 'PURCHASED',
          referenceId: order.id,
        },
      })

      return { wallet }
    })

    return reply.send({
      ok: true,
      coinsAdded: order.coins,
      wallet: result.wallet,
    })
  })

  // Recent Coin Transactions History
  app.get('/api/v1/economy/coins/history', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const items = await prisma.coinTransaction.findMany({
      where: { userId: decoded.sub },
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        kind: true,
        amount: true,
        balanceType: true,
        createdAt: true,
      },
    })

    return reply.send({
      items: items.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
      })),
    })
  })
}
