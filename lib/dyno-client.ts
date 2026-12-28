import { API_BASE_URL, getStoredAuthToken, type OfficialTier } from './auth-client'

export type DynoLeaderboardEntry = {
  rank: number
  userId: string
  numericId: number
  name: string
  avatarUrl: string | null
  officialTier: OfficialTier | string
  level: number
  online: boolean
  bestScore: number
  bestCoins: number
  totalCoins: number
  gamesPlayed: number
  achievedAt: string
}

export type DynoLeaderboardResponse = {
  entries: DynoLeaderboardEntry[]
  totalPlayers: number
  myRank: number | null
  myEntry: DynoLeaderboardEntry | null
}

export async function fetchDynoLeaderboard(
  limit = 20,
  signal?: AbortSignal,
): Promise<DynoLeaderboardResponse> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to view leaderboard')

  const res = await fetch(`${API_BASE_URL}/api/v1/games/dyno/leaderboard?limit=${limit}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? 'Could not load leaderboard')
  }

  return {
    entries: Array.isArray(data.entries) ? (data.entries as DynoLeaderboardEntry[]) : [],
    totalPlayers: typeof data.totalPlayers === 'number' ? data.totalPlayers : 0,
    myRank: typeof data.myRank === 'number' ? data.myRank : null,
    myEntry: (data.myEntry as DynoLeaderboardEntry | null) ?? null,
  }
}

export async function submitDynoScore(
  score: number,
  coins: number,
): Promise<
  DynoLeaderboardResponse & {
    ok: boolean
    isNewBest: boolean
    bestScore: number
  }
> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to save score')

  const res = await fetch(`${API_BASE_URL}/api/v1/games/dyno/score`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ score: Math.max(0, Math.floor(score)), coins: Math.max(0, Math.floor(coins)) }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? 'Could not submit score')
  }

  return {
    ok: Boolean(data.ok),
    isNewBest: Boolean(data.isNewBest),
    bestScore: typeof data.bestScore === 'number' ? data.bestScore : score,
    entries: Array.isArray(data.entries) ? (data.entries as DynoLeaderboardEntry[]) : [],
    totalPlayers: typeof data.totalPlayers === 'number' ? data.totalPlayers : 0,
    myRank: typeof data.myRank === 'number' ? data.myRank : null,
    myEntry: (data.myEntry as DynoLeaderboardEntry | null) ?? null,
  }
}
