import type { FastifyInstance } from 'fastify'
import { z } from 'zod'

import { sanitizePublicMediaUrl } from '../../config/env.js'
import { prisma } from '../../db/prisma.js'
import { emitToAll, isUserOnline } from '../../sockets/index.js'

const submitScoreSchema = z.object({
  score: z.number().int().min(0).max(1_000_000),
  coins: z.number().int().min(0).max(100_000),
})

export type DynoLeaderboardEntry = {
  rank: number
  userId: string
  numericId: number
  name: string
  avatarUrl: string | null
  officialTier: string
  level: number
  online: boolean
  bestScore: number
  bestCoins: number
  totalCoins: number
  gamesPlayed: number
  achievedAt: string
}

const LEADERBOARD_CACHE_TTL_MS = 10_000
let leaderboardCache: {
  limit: number
  expiresAt: number
  data: { entries: DynoLeaderboardEntry[]; totalPlayers: number }
} | null = null

async function buildLeaderboardSnapshot(
  limit = 20,
  forceRefresh = false,
): Promise<{
  entries: DynoLeaderboardEntry[]
  totalPlayers: number
}> {
  const safeLimit = Math.min(50, Math.max(1, Math.floor(limit)))
  const now = Date.now()
  if (
    !forceRefresh &&
    leaderboardCache &&
    leaderboardCache.limit === safeLimit &&
    leaderboardCache.expiresAt > now
  ) {
    return leaderboardCache.data
  }

  const [rows, totalPlayers] = await Promise.all([
    prisma.dynoScore.findMany({
      orderBy: [{ bestScore: 'desc' }, { achievedAt: 'asc' }, { id: 'asc' }],
      take: safeLimit,
    }),
    prisma.dynoScore.count(),
  ])

  const userIds = rows.map((r) => r.userId)
  const users =
    userIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: userIds }, isBanned: false },
          select: {
            id: true,
            numericId: true,
            name: true,
            avatarUrl: true,
            officialTier: true,
            level: true,
          },
        })
      : []

  const userMap = new Map(users.map((u) => [u.id, u]))
  const entries: DynoLeaderboardEntry[] = []

  let rank = 1
  for (const row of rows) {
    const u = userMap.get(row.userId)
    if (!u) continue
    entries.push({
      rank: rank++,
      userId: u.id,
      numericId: u.numericId,
      name: u.name,
      avatarUrl: sanitizePublicMediaUrl(u.avatarUrl),
      officialTier: u.officialTier ?? 'NONE',
      level: u.level,
      online: isUserOnline(u.id),
      bestScore: row.bestScore,
      bestCoins: row.bestCoins,
      totalCoins: row.totalCoins,
      gamesPlayed: row.gamesPlayed,
      achievedAt: row.achievedAt.toISOString(),
    })
  }

  const data = { entries, totalPlayers }
  leaderboardCache = {
    limit: safeLimit,
    expiresAt: Date.now() + LEADERBOARD_CACHE_TTL_MS,
    data,
  }
  return data
}

async function getMyLeaderboardStats(userId: string): Promise<{
  myRank: number | null
  myEntry: DynoLeaderboardEntry | null
}> {
  const [myRow, user] = await Promise.all([
    prisma.dynoScore.findUnique({ where: { userId } }),
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        numericId: true,
        name: true,
        avatarUrl: true,
        officialTier: true,
        level: true,
        isBanned: true,
      },
    }),
  ])

  if (!myRow || !user || user.isBanned) {
    return { myRank: null, myEntry: null }
  }

  const higherCount = await prisma.dynoScore.count({
    where: {
      OR: [
        { bestScore: { gt: myRow.bestScore } },
        { bestScore: myRow.bestScore, achievedAt: { lt: myRow.achievedAt } },
        { bestScore: myRow.bestScore, achievedAt: myRow.achievedAt, id: { lt: myRow.id } },
      ],
    },
  })

  const myRank = higherCount + 1
  return {
    myRank,
    myEntry: {
      rank: myRank,
      userId: user.id,
      numericId: user.numericId,
      name: user.name,
      avatarUrl: sanitizePublicMediaUrl(user.avatarUrl),
      officialTier: user.officialTier ?? 'NONE',
      level: user.level,
      online: isUserOnline(user.id),
      bestScore: myRow.bestScore,
      bestCoins: myRow.bestCoins,
      totalCoins: myRow.totalCoins,
      gamesPlayed: myRow.gamesPlayed,
      achievedAt: myRow.achievedAt.toISOString(),
    },
  }
}

export async function dynoRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { limit?: string } }>(
    '/api/v1/games/dyno/leaderboard',
    async (request, reply) => {
      let decoded: { sub: string }
      try {
        decoded = await request.jwtVerify<{ sub: string }>()
      } catch {
        return reply.code(401).send({ error: 'Unauthorized' })
      }

      const parsedLimit = Number(request.query.limit)
      const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 20

      const [snapshot, myStats] = await Promise.all([
        buildLeaderboardSnapshot(limit),
        getMyLeaderboardStats(decoded.sub),
      ])

      return reply.send({
        entries: snapshot.entries,
        totalPlayers: snapshot.totalPlayers,
        myRank: myStats.myRank,
        myEntry: myStats.myEntry,
      })
    },
  )

  app.post('/api/v1/games/dyno/score', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const parsed = submitScoreSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid score payload' })
    }

    const { score, coins } = parsed.data
    const userId = decoded.sub
    const existing = await prisma.dynoScore.findUnique({ where: { userId } })
    const isNewBest = !existing || score > existing.bestScore

    if (!existing) {
      await prisma.dynoScore.create({
        data: {
          userId,
          bestScore: score,
          bestCoins: coins,
          totalCoins: coins,
          gamesPlayed: 1,
          achievedAt: new Date(),
        },
      })
    } else {
      await prisma.dynoScore.update({
        where: { userId },
        data: {
          gamesPlayed: { increment: 1 },
          totalCoins: { increment: coins },
          ...(isNewBest
            ? {
                bestScore: score,
                bestCoins: coins,
                achievedAt: new Date(),
              }
            : {}),
        },
      })
    }

    const [snapshot, myStats] = await Promise.all([
      buildLeaderboardSnapshot(20, isNewBest && score > 0),
      getMyLeaderboardStats(userId),
    ])

    if (isNewBest && score > 0) {
      emitToAll('dyno:leaderboard_updated', {
        entries: snapshot.entries,
        totalPlayers: snapshot.totalPlayers,
      })
    }

    return reply.send({
      ok: true,
      isNewBest,
      bestScore: myStats.myEntry?.bestScore ?? score,
      myRank: myStats.myRank,
      myEntry: myStats.myEntry,
      entries: snapshot.entries,
      totalPlayers: snapshot.totalPlayers,
    })
  })
}
