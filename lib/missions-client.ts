import { API_BASE_URL, getStoredAuthToken, type OChatWallet } from './auth-client'

export type StreakDayItem = {
  day: number
  coins: number
  xp: number
  crowns: number
  status: 'claimed' | 'today' | 'locked'
}

export type DailyMissionItem = {
  key: string
  title: string
  description: string
  icon: 'chat' | 'story' | 'gift' | 'music'
  href: string
  progress: number
  target: number
  coins: number
  xp: number
  crowns: number
  claimed: boolean
}

export type DailyMissionsState = {
  istDay: string
  xp: number
  level: number
  streakDays: number
  checkedInToday: boolean
  activeStreakDay: number
  todayReward: { day: number; coins: number; xp: number; crowns: number }
  streakCalendar: StreakDayItem[]
  missions: DailyMissionItem[]
  completedCount: number
  totalMissions: number
  completionBonus: {
    key: string
    coins: number
    xp: number
    crowns: number
    unlocked: boolean
    claimed: boolean
  }
}

export type ClaimRewardResponse = {
  reward: { coins: number; xp: number; crowns: number }
  wallet: OChatWallet
  xp: number
  level: number
  leveledUp: boolean
  daily: DailyMissionsState
}

function authHeaders(): HeadersInit {
  const token = getStoredAuthToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export async function fetchDailyMissions(): Promise<DailyMissionsState> {
  const res = await fetch(`${API_BASE_URL}/api/v1/missions/daily`, {
    headers: authHeaders(),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message ?? data.error ?? 'Could not load missions')
  return data as DailyMissionsState
}

export async function claimDailyCheckIn(): Promise<ClaimRewardResponse> {
  const res = await fetch(`${API_BASE_URL}/api/v1/missions/check-in`, {
    method: 'POST',
    headers: authHeaders(),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message ?? data.error ?? 'Could not claim daily check-in')
  return data as ClaimRewardResponse
}

export async function claimMissionReward(missionKey: string): Promise<ClaimRewardResponse> {
  const res = await fetch(`${API_BASE_URL}/api/v1/missions/${encodeURIComponent(missionKey)}/claim`, {
    method: 'POST',
    headers: authHeaders(),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message ?? data.error ?? 'Could not claim mission reward')
  return data as ClaimRewardResponse
}
