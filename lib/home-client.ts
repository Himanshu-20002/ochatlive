import { io, type Socket } from 'socket.io-client'

import { API_BASE_URL, getStoredAuthToken, type OChatWallet } from './auth-client'

export type StageUser = {
  id: string
  name: string
  avatarUrl: string
  zone: string
}

export type SuperChatEffect = 'fire' | 'love' | 'royal' | 'spark'
export type SuperChatDuration = 30 | 60

export type LiveSuperChat = {
  id: string
  userId: string
  name: string
  avatar: string
  message: string
  durationSeconds: number
  effect?: SuperChatEffect
  expiresAt: string
}

export type LiveGlobalChatMessage = {
  id: string
  userId: string
  author: string
  avatar: string
  zone: string
  text: string
  isSuperChat?: boolean
  effect?: SuperChatEffect
  createdAt: string
}

export type HomeStageResponse = {
  stageUsers: StageUser[]
  superChats: LiveSuperChat[]
  superChatCostCoins: number
  superChatXpReward: number
  superChatDurationSeconds: number
}

const CLIENT_STAGE_CACHE_MS = 30 * 1000
let cachedStage: { expiresAt: number; data: HomeStageResponse } | null = null
let globalChatSocket: Socket | null = null
let globalChatToken: string | null = null

export function getGlobalChatSocket(): Socket | null {
  if (typeof window === 'undefined') return null
  const token = getStoredAuthToken()

  if (globalChatSocket && globalChatToken !== token) {
    globalChatSocket.disconnect()
    globalChatSocket = null
  }

  if (!globalChatSocket) {
    globalChatToken = token
    globalChatSocket = io(`${API_BASE_URL}/global-chat`, {
      auth: token ? { token } : undefined,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 8,
    })
  } else if (!globalChatSocket.connected) {
    globalChatSocket.connect()
  }
  return globalChatSocket
}

export async function fetchHomeStage(force = false): Promise<HomeStageResponse> {
  if (!force && cachedStage && cachedStage.expiresAt > Date.now()) {
    // Filter out any expired Super Chats before returning cached snapshot
    const now = Date.now()
    return {
      ...cachedStage.data,
      superChats: cachedStage.data.superChats.filter((s) => new Date(s.expiresAt).getTime() > now),
    }
  }

  const res = await fetch(`${API_BASE_URL}/api/v1/home/stage`)
  const data = await res.json().catch(() => ({}))
  const parsed: HomeStageResponse = res.ok
    ? {
        stageUsers: (data.stageUsers ?? []) as StageUser[],
        superChats: (data.superChats ?? []) as LiveSuperChat[],
        superChatCostCoins: Number(data.superChatCostCoins ?? 20),
        superChatXpReward: Number(data.superChatXpReward ?? 15),
        superChatDurationSeconds: Number(data.superChatDurationSeconds ?? 30),
      }
    : {
        stageUsers: [],
        superChats: [],
        superChatCostCoins: 20,
        superChatXpReward: 15,
        superChatDurationSeconds: 30,
      }

  cachedStage = { expiresAt: Date.now() + CLIENT_STAGE_CACHE_MS, data: parsed }
  return parsed
}

export async function sendSuperChat(
  message: string,
  options?: { durationSeconds?: SuperChatDuration; effect?: SuperChatEffect },
): Promise<{
  superChat: LiveSuperChat
  wallet: OChatWallet
  xp: number
  level: number
  leveledUp: boolean
}> {
  const token = getStoredAuthToken()
  if (!token) throw new Error('Please sign in to send a Super Chat')

  const res = await fetch(`${API_BASE_URL}/api/v1/home/superchat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      message,
      durationSeconds: options?.durationSeconds ?? 30,
      effect: options?.effect ?? 'fire',
    }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? 'Could not send Super Chat')
  }
  return data
}
