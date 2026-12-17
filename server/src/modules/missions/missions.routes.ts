import type { FastifyInstance } from 'fastify'

import { prisma } from '../../db/prisma.js'

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000 // UTC+5:30

const STREAK_REWARDS = [
  { day: 1, coins: 10, xp: 10, crowns: 0 },
  { day: 2, coins: 15, xp: 15, crowns: 0 },
  { day: 3, coins: 20, xp: 20, crowns: 0 },
  { day: 4, coins: 25, xp: 25, crowns: 0 },
  { day: 5, coins: 30, xp: 30, crowns: 0 },
  { day: 6, coins: 35, xp: 40, crowns: 0 },
  { day: 7, coins: 50, xp: 80, crowns: 1 },
] as const

const COMPLETION_BONUS = {
  key: 'completion-bonus',
  coins: 30,
  xp: 50,
  crowns: 1,
} as const

function getIstDayInfo(now = new Date()) {
  const istMs = now.getTime() + IST_OFFSET_MS
  const istDate = new Date(istMs)
  const y = istDate.getUTCFullYear()
  const m = String(istDate.getUTCMonth() + 1).padStart(2, '0')
  const d = String(istDate.getUTCDate()).padStart(2, '0')
  const istDay = `${y}-${m}-${d}`

  const yesterdayDate = new Date(istMs - 24 * 60 * 60 * 1000)
  const yy = yesterdayDate.getUTCFullYear()
  const ym = String(yesterdayDate.getUTCMonth() + 1).padStart(2, '0')
  const yd = String(yesterdayDate.getUTCDate()).padStart(2, '0')
  const yesterdayIstDay = `${yy}-${ym}-${yd}`

  // Start of current IST day in UTC
  const startOfIstDayUtc = new Date(Date.UTC(y, istDate.getUTCMonth(), istDate.getUTCDate()) - IST_OFFSET_MS)

  return { istDay, yesterdayIstDay, startOfIstDayUtc }
}

async function computeDailyState(userId: string) {
  const { istDay, yesterdayIstDay, startOfIstDayUtc } = getIstDayInfo()

  const [user, claims, messagesToday, storiesToday, giftsToday, photoCount] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        xp: true,
        level: true,
        checkInStreak: true,
        lastCheckInIstDay: true,
        profileMusic: true,
      },
    }),
    prisma.missionClaim.findMany({
      where: { userId, istDay },
      select: { missionKey: true },
    }),
    prisma.directMessage.count({
      where: { senderId: userId, createdAt: { gte: startOfIstDayUtc } },
    }),
    prisma.userStory.count({
      where: { userId, createdAt: { gte: startOfIstDayUtc } },
    }),
    prisma.coinTransaction.count({
      where: { userId, kind: 'GIFT_SENT', createdAt: { gte: startOfIstDayUtc } },
    }),
    prisma.userPhoto.count({
      where: { userId },
    }),
  ])

  if (!user) return null

  const claimedSet = new Set(claims.map((c) => c.missionKey))
  const checkedInToday = user.lastCheckInIstDay === istDay

  // Effective streak: keep if checked in today or yesterday, else reset to 0
  const effectiveStreak =
    checkedInToday || user.lastCheckInIstDay === yesterdayIstDay ? user.checkInStreak : 0
  const nextCheckInDay = checkedInToday
    ? Math.max(1, ((effectiveStreak - 1) % 7) + 1)
    : (effectiveStreak % 7) + 1

  const todayReward = STREAK_REWARDS[nextCheckInDay - 1] ?? STREAK_REWARDS[0]

  const vibeProgress = (user.profileMusic ? 1 : 0) + (photoCount >= 2 ? 1 : 0)

  const missions = [
    {
      key: 'social-connection',
      title: 'Social Connection',
      description: 'Send 3 messages in Chats today',
      icon: 'chat' as const,
      href: '/dashboard/chat',
      progress: Math.min(3, messagesToday),
      target: 3,
      coins: 15,
      xp: 20,
      crowns: 0,
      claimed: claimedSet.has('social-connection'),
    },
    {
      key: 'story-teller',
      title: 'Story Teller',
      description: 'Share a 24h photo Story today',
      icon: 'story' as const,
      href: '/dashboard/chat',
      progress: Math.min(1, storiesToday),
      target: 1,
      coins: 15,
      xp: 25,
      crowns: 0,
      claimed: claimedSet.has('story-teller'),
    },
    {
      key: 'gift-giver',
      title: 'Gift Giver',
      description: 'Send 1 gift to someone in chat',
      icon: 'gift' as const,
      href: '/dashboard/chat',
      progress: Math.min(1, giftsToday),
      target: 1,
      coins: 25,
      xp: 40,
      crowns: 0,
      claimed: claimedSet.has('gift-giver'),
    },
    {
      key: 'vibe-check',
      title: 'Vibe Check',
      description: 'Set a Profile Song & 2+ Moments',
      icon: 'music' as const,
      href: '/dashboard/profile',
      progress: vibeProgress,
      target: 2,
      coins: 15,
      xp: 20,
      crowns: 0,
      claimed: claimedSet.has('vibe-check'),
    },
  ]

  const completedCount = missions.filter((m) => m.progress >= m.target).length
  const bonusClaimed = claimedSet.has(COMPLETION_BONUS.key)

  return {
    istDay,
    xp: user.xp,
    level: user.level,
    streakDays: effectiveStreak,
    checkedInToday,
    activeStreakDay: nextCheckInDay,
    todayReward,
    streakCalendar: STREAK_REWARDS.map((r) => ({
      ...r,
      status: checkedInToday
        ? r.day <= nextCheckInDay
          ? ('claimed' as const)
          : ('locked' as const)
        : r.day < nextCheckInDay
          ? ('claimed' as const)
          : r.day === nextCheckInDay
            ? ('today' as const)
            : ('locked' as const),
    })),
    missions,
    completedCount,
    totalMissions: missions.length,
    completionBonus: {
      ...COMPLETION_BONUS,
      unlocked: completedCount === missions.length,
      claimed: bonusClaimed,
    },
  }
}

async function grantMissionReward(params: {
  userId: string
  coins: number
  crowns: number
  xp: number
  referenceId: string
}) {
  const { userId, coins, crowns, xp, referenceId } = params

  const currentUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { xp: true, level: true },
  })
  const prevLevel = currentUser?.level ?? 1
  const nextXp = (currentUser?.xp ?? 0) + xp
  const nextLevel = Math.max(prevLevel, Math.floor(nextXp / 100) + 1)

  const [updatedWallet, updatedUser] = await prisma.$transaction([
    prisma.wallet.upsert({
      where: { userId },
      create: {
        userId,
        purchasedGoldCoins: 50 + coins,
        earnedGoldCoins: 0,
        crowns,
      },
      update: {
        ...(coins > 0 ? { purchasedGoldCoins: { increment: coins } } : {}),
        ...(crowns > 0 ? { crowns: { increment: crowns } } : {}),
      },
    }),
    prisma.user.update({
      where: { id: userId },
      data: { xp: nextXp, level: nextLevel },
      select: { xp: true, level: true },
    }),
    ...(coins > 0
      ? [
          prisma.coinTransaction.create({
            data: {
              userId,
              kind: 'MISSION_REWARD',
              amount: coins,
              balanceType: 'PURCHASED',
              referenceId,
            },
          }),
        ]
      : []),
  ])

  return {
    wallet: updatedWallet,
    xp: updatedUser.xp,
    level: updatedUser.level,
    leveledUp: updatedUser.level > prevLevel,
  }
}

export async function missionsRoutes(app: FastifyInstance) {
  // 1. Get Daily Reward & 4 Auto-Verified Daily Missions
  app.get('/api/v1/missions/daily', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const state = await computeDailyState(decoded.sub)
    if (!state) return reply.code(404).send({ error: 'User not found' })
    return reply.send(state)
  })

  // 2. Claim Today's Daily Check-In Login Reward (IST midnight reset)
  app.post('/api/v1/missions/check-in', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const state = await computeDailyState(decoded.sub)
    if (!state) return reply.code(404).send({ error: 'User not found' })
    if (state.checkedInToday) {
      return reply.code(400).send({ error: 'Today’s login reward is already claimed!' })
    }

    try {
      await prisma.missionClaim.create({
        data: {
          userId: decoded.sub,
          istDay: state.istDay,
          missionKey: 'daily-checkin',
        },
      })
    } catch {
      return reply.code(400).send({ error: 'Today’s login reward is already claimed!' })
    }

    const newStreak = state.streakDays + 1
    await prisma.user.update({
      where: { id: decoded.sub },
      data: {
        checkInStreak: newStreak,
        lastCheckInIstDay: state.istDay,
      },
    })

    const granted = await grantMissionReward({
      userId: decoded.sub,
      coins: state.todayReward.coins,
      crowns: state.todayReward.crowns,
      xp: state.todayReward.xp,
      referenceId: `checkin:${state.istDay}:day-${state.activeStreakDay}`,
    })

    const nextState = await computeDailyState(decoded.sub)
    return reply.send({
      reward: state.todayReward,
      ...granted,
      daily: nextState,
    })
  })

  // 3. Claim any completed Daily Mission or the Completion Bonus chest
  app.post('/api/v1/missions/:key/claim', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const { key } = request.params as { key: string }
    const state = await computeDailyState(decoded.sub)
    if (!state) return reply.code(404).send({ error: 'User not found' })

    let reward: { coins: number; xp: number; crowns: number } | null = null

    if (key === COMPLETION_BONUS.key) {
      if (!state.completionBonus.unlocked) {
        return reply.code(400).send({ error: 'Complete all 4 daily missions first to unlock the bonus chest.' })
      }
      if (state.completionBonus.claimed) {
        return reply.code(400).send({ error: 'Completion bonus already claimed today.' })
      }
      reward = {
        coins: COMPLETION_BONUS.coins,
        xp: COMPLETION_BONUS.xp,
        crowns: COMPLETION_BONUS.crowns,
      }
    } else {
      const mission = state.missions.find((m) => m.key === key)
      if (!mission) return reply.code(404).send({ error: 'Mission not found.' })
      if (mission.progress < mission.target) {
        return reply.code(400).send({ error: `Complete "${mission.title}" first to claim this reward.` })
      }
      if (mission.claimed) {
        return reply.code(400).send({ error: 'Mission already claimed today.' })
      }
      reward = { coins: mission.coins, xp: mission.xp, crowns: mission.crowns }
    }

    try {
      await prisma.missionClaim.create({
        data: {
          userId: decoded.sub,
          istDay: state.istDay,
          missionKey: key,
        },
      })
    } catch {
      return reply.code(400).send({ error: 'Reward already claimed today.' })
    }

    const granted = await grantMissionReward({
      userId: decoded.sub,
      coins: reward.coins,
      crowns: reward.crowns,
      xp: reward.xp,
      referenceId: `mission:${state.istDay}:${key}`,
    })

    const nextState = await computeDailyState(decoded.sub)
    return reply.send({
      reward,
      ...granted,
      daily: nextState,
    })
  })
}
