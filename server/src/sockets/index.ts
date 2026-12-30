import type { Server as HttpServer } from 'node:http'
import { type Namespace, Server as SocketIOServer } from 'socket.io'

import { isAllowedCorsOrigin, sanitizePublicMediaUrl } from '../config/env'
import { prisma } from '../db/prisma'

type ActiveUserSummary = {
  id: string
  name: string
  avatar: string
}

export type LivePresenceSnapshot = {
  activeNowCount: number
  activeUsers: ActiveUserSummary[]
  rooms: Record<string, { liveCount: number; avatars: string[] }>
}

export type SuperChatEffect = 'fire' | 'love' | 'royal' | 'spark'

export type LiveSuperChatPin = {
  id: string
  userId: string
  name: string
  avatar: string
  message: string
  durationSeconds: number
  effect: SuperChatEffect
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

const MAX_GLOBAL_HISTORY = 25
const recentGlobalMessages: LiveGlobalChatMessage[] = []

const onlineSockets = new Map<string, Set<string>>()
const onlineProfiles = new Map<string, ActiveUserSummary>()
let dmNamespaceRef: Namespace | null = null
let globalNamespaceRef: Namespace | null = null
let activeSuperChats: LiveSuperChatPin[] = []
let liveRoomsSnapshotProvider: (() => Record<string, { liveCount: number; avatars: string[]; users: ActiveUserSummary[] }>) | null = null
let clearRoomChatHandler: ((roomCode: string, clearedBy: string) => void) | null = null
let updateRoomThemeHandler: ((roomCode: string, theme: string, updatedBy?: string) => void) | null = null
let broadcastTimer: ReturnType<typeof setTimeout> | null = null

const activeRoomEventCache = new Map<string, { eventId: string | null; expiresAt: number }>()
const checkedInEventUsers = new Map<string, Set<string>>()

async function getActiveRoomEventId(roomCode: string): Promise<string | null> {
  const now = Date.now()
  const cached = activeRoomEventCache.get(roomCode)
  if (cached && cached.expiresAt > now) {
    return cached.eventId
  }

  const room = await prisma.room.findUnique({
    where: { roomCode },
    select: { id: true },
  })
  if (!room) {
    activeRoomEventCache.set(roomCode, { eventId: null, expiresAt: now + 15_000 })
    return null
  }

  const nowDate = new Date(now)
  const activeEvent = await prisma.roomEvent.findFirst({
    where: {
      roomId: room.id,
      isCancelled: false,
      startsAt: { lte: nowDate },
      endsAt: { gte: nowDate },
    },
    orderBy: { startsAt: 'asc' },
    select: { id: true },
  })

  const eventId = activeEvent?.id ?? null
  activeRoomEventCache.set(roomCode, { eventId, expiresAt: now + 15_000 })
  return eventId
}

async function recordLiveEventAttendance(roomCode: string, userId: string): Promise<void> {
  try {
    const eventId = await getActiveRoomEventId(roomCode)
    if (!eventId) return

    let userSet = checkedInEventUsers.get(eventId)
    if (!userSet) {
      if (checkedInEventUsers.size > 200) checkedInEventUsers.clear()
      userSet = new Set()
      checkedInEventUsers.set(eventId, userSet)
    }
    if (userSet.has(userId)) return
    userSet.add(userId)

    await prisma.roomEventAttendee
      .create({ data: { eventId, userId } })
      .then(() =>
        prisma.roomEvent.update({
          where: { id: eventId },
          data: { attendeesCount: { increment: 1 } },
        }),
      )
      .catch(() => {
        // Ignore duplicate P2002
      })
  } catch {
    // Non-blocking
  }
}

async function creditActiveEventGift(roomCode: string, coins: number): Promise<void> {
  if (!Number.isFinite(coins) || coins <= 0) return
  try {
    const eventId = await getActiveRoomEventId(roomCode)
    if (!eventId) return
    await prisma.roomEvent.update({
      where: { id: eventId },
      data: {
        giftsCoinsTotal: { increment: Math.floor(coins) },
        giftsCount: { increment: 1 },
      },
    })
  } catch {
    // Non-blocking
  }
}

export function clearRoomChatMessages(roomCode: string, clearedBy: string): boolean {
  if (!clearRoomChatHandler) return false
  clearRoomChatHandler(roomCode, clearedBy)
  return true
}

export function broadcastRoomThemeUpdated(roomCode: string, theme: string, updatedBy?: string): boolean {
  if (!updateRoomThemeHandler) return false
  updateRoomThemeHandler(roomCode, theme, updatedBy)
  return true
}

export function getActiveSuperChats(): LiveSuperChatPin[] {
  const now = Date.now()
  activeSuperChats = activeSuperChats.filter((item) => new Date(item.expiresAt).getTime() > now)
  return activeSuperChats
}

export function broadcastSuperChatPin(pin: LiveSuperChatPin): void {
  const now = Date.now()
  activeSuperChats = [
    pin,
    ...activeSuperChats.filter((item) => new Date(item.expiresAt).getTime() > now && item.id !== pin.id),
  ].slice(0, 6)
  globalNamespaceRef?.emit('superchat:pinned', pin)

  // Persist the Super Chat inside the live Global Chat stream so it never disappears
  const chatMsg: LiveGlobalChatMessage = {
    id: `gc-${pin.id}`,
    userId: pin.userId,
    author: pin.name,
    avatar: pin.avatar,
    zone: 'Super Chat',
    text: pin.message,
    isSuperChat: true,
    effect: pin.effect,
    createdAt: new Date(now).toISOString(),
  }
  recentGlobalMessages.push(chatMsg)
  if (recentGlobalMessages.length > MAX_GLOBAL_HISTORY) {
    recentGlobalMessages.shift()
  }
  globalNamespaceRef?.emit('chat:message', chatMsg)
}

export function isUserOnline(userId: string): boolean {
  const set = onlineSockets.get(userId)
  return Boolean(set && set.size > 0)
}

export function getOnlineUserIds(): string[] {
  return Array.from(onlineSockets.keys())
}

export function getLivePresenceSnapshot(): LivePresenceSnapshot {
  const userMap = new Map<string, ActiveUserSummary>()

  for (const userId of onlineSockets.keys()) {
    const profile = onlineProfiles.get(userId)
    if (profile) userMap.set(userId, profile)
  }

  const roomsRaw = liveRoomsSnapshotProvider ? liveRoomsSnapshotProvider() : {}
  const rooms: Record<string, { liveCount: number; avatars: string[] }> = {}
  for (const [roomCode, info] of Object.entries(roomsRaw)) {
    rooms[roomCode] = { liveCount: info.liveCount, avatars: info.avatars }
    for (const u of info.users) {
      if (!userMap.has(u.id)) userMap.set(u.id, u)
    }
  }

  const activeUsers = Array.from(userMap.values()).slice(0, 12)
  return {
    activeNowCount: Math.max(userMap.size, onlineSockets.size),
    activeUsers,
    rooms,
  }
}

function schedulePresenceSummaryBroadcast() {
  if (!dmNamespaceRef || broadcastTimer) return
  broadcastTimer = setTimeout(() => {
    broadcastTimer = null
    dmNamespaceRef?.emit('presence:summary', getLivePresenceSnapshot())
  }, 450)
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  dmNamespaceRef?.to(`user:${userId}`).emit(event, payload)
}

export function emitToAll(event: string, payload: unknown): void {
  dmNamespaceRef?.emit(event, payload)
}

export function attachSockets(
  httpServer: HttpServer,
  verifyToken?: (token: string) => Promise<{ sub: string } | null>,
) {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, cb) => {
        cb(null, isAllowedCorsOrigin(origin))
      },
      credentials: true,
    },
  })

  // Global Chat & 30s/60s Super Chat Namespace (zero DB writes: 25-msg ring buffer + JWT sender auth)
  const GLOBAL_CHAT_COOLDOWN_MS = 1200
  const GLOBAL_HEART_COOLDOWN_MS = 150
  const globalChatCooldowns = new Map<string, number>()
  const globalHeartCooldowns = new Map<string, number>()

  const globalNs = io.of('/global-chat')
  globalNamespaceRef = globalNs

  globalNs.on('connection', async (socket) => {
    // Send recent real live messages immediately on connect
    if (recentGlobalMessages.length > 0) {
      socket.emit('chat:history', recentGlobalMessages)
    }

    // Resolve authenticated sender once per connection (zero DB query per chat message)
    let senderProfile: { userId: string; name: string; avatar: string; zone: string } | null = null
    const rawToken =
      typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : null
    if (rawToken && verifyToken) {
      const decoded = await verifyToken(rawToken)
      if (decoded?.sub) {
        const dbUser = await prisma.user.findUnique({
          where: { id: decoded.sub },
          select: { id: true, name: true, avatarUrl: true, zone: true, isBanned: true },
        })
        if (dbUser && !dbUser.isBanned) {
          senderProfile = {
            userId: dbUser.id,
            name: dbUser.name,
            avatar: sanitizePublicMediaUrl(dbUser.avatarUrl) || '/images/avatars/boy-1.webp',
            zone: dbUser.zone?.trim() || 'Love Zone',
          }
        }
      }
    }

    socket.on('chat:send', (payload: { text?: string }) => {
      if (!senderProfile) return
      const text = typeof payload?.text === 'string' ? payload.text.trim().slice(0, 120) : ''
      if (!text) return

      const now = Date.now()
      const lastSent = globalChatCooldowns.get(senderProfile.userId) ?? 0
      if (now - lastSent < GLOBAL_CHAT_COOLDOWN_MS) return
      if (globalChatCooldowns.size > 3000) globalChatCooldowns.clear()
      globalChatCooldowns.set(senderProfile.userId, now)

      const msg: LiveGlobalChatMessage = {
        id: `gc-${now}-${Math.random().toString(36).slice(2, 7)}`,
        userId: senderProfile.userId,
        author: senderProfile.name,
        avatar: senderProfile.avatar,
        zone: senderProfile.zone,
        text,
        createdAt: new Date(now).toISOString(),
      }

      recentGlobalMessages.push(msg)
      if (recentGlobalMessages.length > MAX_GLOBAL_HISTORY) {
        recentGlobalMessages.shift()
      }

      globalNs.emit('chat:message', msg)
    })

    socket.on('heart:send', (payload: { combo?: number; count?: number; chargeScale?: number }) => {
      if (!senderProfile) return
      const now = Date.now()
      const lastHeart = globalHeartCooldowns.get(senderProfile.userId) ?? 0
      if (now - lastHeart < GLOBAL_HEART_COOLDOWN_MS) return
      if (globalHeartCooldowns.size > 3000) globalHeartCooldowns.clear()
      globalHeartCooldowns.set(senderProfile.userId, now)

      const combo = Math.min(99, Math.max(1, Math.round(Number(payload?.combo) || 1)))
      const chargeScale =
        typeof payload?.chargeScale === 'number' && Number.isFinite(payload.chargeScale)
          ? Math.min(5.6, Math.max(1, Number(payload.chargeScale.toFixed(2))))
          : undefined
      const count = chargeScale ? 1 : Math.min(4, Math.max(1, Math.round(Number(payload?.count) || 1)))
      const tier: 1 | 2 | 3 | 4 =
        chargeScale && chargeScale >= 2.2
          ? 4
          : chargeScale && chargeScale >= 1.6
            ? 3
            : combo >= 15
              ? 4
              : combo >= 9
                ? 3
                : combo >= 4
                  ? 2
                  : 1

      // Broadcast to everyone else on /global-chat (sender already renders an instant local burst)
      socket.broadcast.emit('heart:burst', {
        id: `hb-${now}-${Math.random().toString(36).slice(2, 7)}`,
        userId: senderProfile.userId,
        name: senderProfile.name,
        avatar: senderProfile.avatar,
        combo,
        tier,
        count,
        ...(chargeScale ? { chargeScale } : {}),
        ts: now,
      })
    })
  })

  // 20-Seat Game Party & Live Rooms Namespace (real-time in-memory seats, presence & chat)
  type LiveSeatOccupant = {
    userId: string
    socketId: string
    name: string
    avatar: string
    gender: 'boy' | 'girl'
    officialTier?: string
    isMuted: boolean
  }
  type LiveRoomMember = {
    userId: string
    name: string
    avatar: string
    gender: 'boy' | 'girl'
    officialTier?: string
  }
  type LiveRoomMessage = {
    id: string
    author: string
    text: string
    gender?: 'boy' | 'girl'
    isSystem?: boolean
    createdAt: string
  }
  type SeatRequestRecord = {
    userId: string
    name: string
    avatar: string
    gender: 'boy' | 'girl'
    seatNumber?: number
    requestedAt: number
  }
  type LiveRoomMusicState = {
    track: {
      trackId: string
      title: string
      artist: string
      coverUrl: string
      previewUrl: string
      duration: number
    } | null
    volume: number
    startedAt: number
    startedByUserId: string
    updatedBy: string
  }
  type LiveRoomState = {
    members: Map<string, LiveRoomMember>
    seats: (LiveSeatOccupant | null)[]
    lockedSeats: Set<number>
    seatRequests: Map<string, SeatRequestRecord>
    recentMessages: LiveRoomMessage[]
    kickedUsers: Map<string, number>
    hostSeatsUnlocked: boolean
    music: LiveRoomMusicState | null
  }

  const liveRooms = new Map<string, LiveRoomState>()

  const isUserRoomAdmin = async (
    roomCode: string,
    userId: string | undefined,
    sock?: { data: Record<string, unknown> },
  ): Promise<{ isAdmin: boolean; name: string }> => {
    if (!userId) return { isAdmin: false, name: 'Admin' }

    const cached = sock?.data.cachedRoomAdmin as
      | { roomCode: string; isAdmin: boolean; name: string; expiresAt: number }
      | undefined
    if (cached && cached.roomCode === roomCode && cached.expiresAt > Date.now()) {
      return { isAdmin: cached.isAdmin, name: cached.name }
    }

    const dbUser = await prisma.user
      .findUnique({
        where: { id: userId },
        select: { id: true, name: true, isHost: true, officialTier: true, isBanned: true },
      })
      .catch(() => null)
    if (!dbUser || dbUser.isBanned) return { isAdmin: false, name: 'Admin' }

    let isAdmin =
      dbUser.officialTier === 'INTERNAL' ||
      dbUser.officialTier === 'EXTERNAL' ||
      Boolean(dbUser.isHost)

    if (!isAdmin) {
      const room = await prisma.room
        .findUnique({ where: { roomCode }, select: { id: true } })
        .catch(() => null)
      if (room) {
        const adminRow = await prisma.roomAdmin
          .findUnique({
            where: { roomId_userId: { roomId: room.id, userId } },
            select: { id: true },
          })
          .catch(() => null)
        isAdmin = Boolean(adminRow)
      }
    }

    if (sock) {
      sock.data.cachedRoomAdmin = {
        roomCode,
        isAdmin,
        name: dbUser.name,
        expiresAt: Date.now() + 15_000,
      }
    }
    return { isAdmin, name: dbUser.name }
  }

  liveRoomsSnapshotProvider = () => {
    const summary: Record<string, { liveCount: number; avatars: string[]; users: ActiveUserSummary[] }> = {}
    for (const [roomCode, state] of liveRooms.entries()) {
      const seen = new Set<string>()
      const users: ActiveUserSummary[] = []
      for (const m of state.members.values()) {
        if (seen.has(m.userId)) continue
        seen.add(m.userId)
        users.push({ id: m.userId, name: m.name, avatar: m.avatar })
      }
      summary[roomCode] = {
        liveCount: users.length,
        avatars: users.slice(0, 4).map((u) => u.avatar),
        users,
      }
    }
    return summary
  }

  const getOrCreateRoom = (roomCode: string): LiveRoomState => {
    let state = liveRooms.get(roomCode)
    if (!state) {
      state = {
        members: new Map(),
        seats: Array.from({ length: 20 }, () => null),
        lockedSeats: new Set(),
        seatRequests: new Map(),
        recentMessages: [],
        kickedUsers: new Map(),
        hostSeatsUnlocked: false,
        music: null,
      }
      liveRooms.set(roomCode, state)
    }
    return state
  }

  const serializeSeats = (seats: (LiveSeatOccupant | null)[]) =>
    seats.map((occ, idx) => ({
      seatNumber: idx + 1,
      occupant: occ
        ? {
          userId: occ.userId,
          socketId: occ.socketId,
          name: occ.name,
          avatar: occ.avatar,
          gender: occ.gender,
          officialTier: occ.officialTier ?? 'NONE',
          isMuted: occ.isMuted,
        }
        : null,
    }))

  const MAX_VIEWERS_BROADCAST = 50
  const serializeViewers = (state: LiveRoomState) => {
    const seatedIds = new Set(
      state.seats.map((s) => s?.userId).filter((id): id is string => Boolean(id)),
    )
    const seen = new Set<string>()
    const viewers: LiveRoomMember[] = []
    for (const member of state.members.values()) {
      if (seatedIds.has(member.userId) || seen.has(member.userId)) continue
      seen.add(member.userId)
      viewers.push(member)
      if (viewers.length >= MAX_VIEWERS_BROADCAST) break
    }
    return viewers
  }

  const ROOM_CHAT_TTL_MS = 30_000

  const pruneRecentMessages = (state: LiveRoomState, nowMs = Date.now()) => {
    state.recentMessages = state.recentMessages.filter((m) => {
      const ts = Date.parse(m.createdAt)
      return Number.isNaN(ts) || nowMs - ts < ROOM_CHAT_TTL_MS
    })
    for (const [uid, until] of state.kickedUsers.entries()) {
      if (until <= nowMs) state.kickedUsers.delete(uid)
    }
  }

  const pushRoomMessage = (roomCode: string, state: LiveRoomState, msg: LiveRoomMessage) => {
    pruneRecentMessages(state)
    state.recentMessages = [...state.recentMessages.slice(-29), msg]
    roomNs.to(`room:${roomCode}`).emit('room:chat_message', msg)
  }

  const roomNs = io.of('/rooms')

  clearRoomChatHandler = (roomCode: string, clearedBy: string) => {
    const state = liveRooms.get(roomCode)
    if (state) {
      state.recentMessages = []
    }
    roomNs.to(`room:${roomCode}`).emit('room:chat_cleared', {
      roomCode,
      clearedBy,
      clearedAt: new Date().toISOString(),
    })
  }

  updateRoomThemeHandler = (roomCode: string, theme: string, updatedBy?: string) => {
    roomNs.to(`room:${roomCode}`).emit('room:theme_updated', {
      roomCode,
      theme,
      updatedBy,
      updatedAt: new Date().toISOString(),
    })
  }

  const handleLeaveRoom = (socket: { id: string; leave: (room: string) => void; data: Record<string, unknown> }) => {
    const roomCode = typeof socket.data.roomCode === 'string' ? socket.data.roomCode : null
    if (!roomCode) return
    const state = liveRooms.get(roomCode)
    socket.data.roomCode = null
    socket.leave(`room:${roomCode}`)
    if (!state) return

    const member = state.members.get(socket.id)
    state.members.delete(socket.id)

    // Clear any pending mic request if this user left or disconnected
    if (member && state.seatRequests.delete(member.userId)) {
      roomNs.to(`room:${roomCode}`).emit('seat:request_resolved', {
        roomCode,
        userId: member.userId,
        approved: false,
      })
    }

    // Stop room music automatically if the official/host playing it left the room
    if (member && state.music?.startedByUserId === member.userId) {
      let stillInRoom = false
      for (const other of state.members.values()) {
        if (other.userId === member.userId) {
          stillInRoom = true
          break
        }
      }
      if (!stillInRoom) {
        state.music = null
        roomNs.to(`room:${roomCode}`).emit('room:music_updated', {
          roomCode,
          music: null,
        })
      }
    }

    let seatChanged = false
    for (let i = 0; i < state.seats.length; i++) {
      if (state.seats[i]?.socketId === socket.id) {
        state.seats[i] = null
        seatChanged = true
      }
    }

    if (seatChanged) {
      roomNs.to(`room:${roomCode}`).emit('room:seats_updated', {
        roomCode,
        seats: serializeSeats(state.seats),
        viewers: serializeViewers(state),
      })
    }

    roomNs.to(`room:${roomCode}`).emit('room:presence', {
      roomCode,
      liveCount: state.members.size,
      viewers: serializeViewers(state),
    })
    schedulePresenceSummaryBroadcast()

    if (member) {
      pushRoomMessage(roomCode, state, {
        id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        author: member.name,
        text: `👋 ${member.name} left the room`,
        isSystem: true,
        createdAt: new Date().toISOString(),
      })
    }
  }

  roomNs.on('connection', (socket) => {
    const rawRoomToken =
      typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : null
    const authUserPromise: Promise<string | null> =
      rawRoomToken && verifyToken
        ? verifyToken(rawRoomToken)
          .then((decoded) => decoded?.sub ?? null)
          .catch(() => null)
        : Promise.resolve(null)

    socket.on(
      'room:join',
      async (payload: {
        roomCode?: string
        user?: { id?: string; name?: string; avatar?: string; gender?: 'boy' | 'girl' }
      }) => {
        const verifiedUserId = await authUserPromise
        const roomCode = payload?.roomCode?.trim() || '2001'
        let officialTier = 'NONE'
        if (verifiedUserId) {
          const cached = socket.data.cachedRole as
            | { isHost: boolean; officialTier: string; expiresAt: number }
            | undefined
          if (cached && cached.expiresAt > Date.now()) {
            officialTier = cached.officialTier
          } else {
            const dbOfficial = await prisma.user
              .findUnique({ where: { id: verifiedUserId }, select: { isHost: true, officialTier: true } })
              .catch(() => null)
            officialTier = dbOfficial?.officialTier ?? 'NONE'
            if (dbOfficial) {
              socket.data.cachedRole = {
                isHost: Boolean(dbOfficial.isHost),
                officialTier,
                expiresAt: Date.now() + 30_000,
              }
            }
          }
        }
        const member: LiveRoomMember = {
          userId: verifiedUserId || payload?.user?.id || socket.id,
          name: (payload?.user?.name || 'Guest').trim().slice(0, 32),
          avatar: payload?.user?.avatar || '/images/avatars/boy-1.webp',
          gender: payload?.user?.gender === 'girl' ? 'girl' : 'boy',
          officialTier,
        }
        socket.data.verifiedUserId = verifiedUserId

        // Leave previous room if any
        if (socket.data.roomCode && socket.data.roomCode !== roomCode) {
          handleLeaveRoom(socket)
        }

        const state = getOrCreateRoom(roomCode)
        const kickedUntil = state.kickedUsers.get(member.userId)
        if (kickedUntil && kickedUntil > Date.now()) {
          const remainingSeconds = Math.max(1, Math.ceil((kickedUntil - Date.now()) / 1000))
          socket.emit('room:kicked', {
            roomCode,
            kickedUntil,
            remainingSeconds,
            reason: `You were removed from this room. Try again in ${remainingSeconds}s.`,
          })
          return
        }
        if (kickedUntil) {
          state.kickedUsers.delete(member.userId)
        }

        socket.data.roomCode = roomCode
        socket.data.member = member
        socket.join(`room:${roomCode}`)
        state.members.set(socket.id, member)

        // Send full snapshot to the joiner (include pending seatRequests for admins only)
        pruneRecentMessages(state)
        const joinerAdmin =
          state.seatRequests.size > 0 && verifiedUserId
            ? (await isUserRoomAdmin(roomCode, verifiedUserId, socket)).isAdmin
            : false
        socket.emit('room:state', {
          roomCode,
          liveCount: state.members.size,
          seats: serializeSeats(state.seats),
          lockedSeats: Array.from(state.lockedSeats),
          ...(joinerAdmin ? { seatRequests: Array.from(state.seatRequests.values()) } : {}),
          viewers: serializeViewers(state),
          messages: state.recentMessages,
          hostSeatsUnlocked: state.hostSeatsUnlocked,
          music: state.music,
        })

        // Broadcast updated live count + viewers + join notification to everyone
        roomNs.to(`room:${roomCode}`).emit('room:presence', {
          roomCode,
          liveCount: state.members.size,
          viewers: serializeViewers(state),
        })
        schedulePresenceSummaryBroadcast()
        if (verifiedUserId) {
          void recordLiveEventAttendance(roomCode, verifiedUserId)
        }
        pushRoomMessage(roomCode, state, {
          id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          author: member.name,
          text: `✨ ${member.name} joined the room`,
          isSystem: true,
          createdAt: new Date().toISOString(),
        })
      },
    )

    socket.on('seat:take', async (payload: { roomCode?: string; seatNumber?: number; isMuted?: boolean }) => {
      const roomCode = payload?.roomCode || (socket.data.roomCode as string | undefined)
      const seatNumber = Number(payload?.seatNumber)
      const member = socket.data.member as LiveRoomMember | undefined
      if (!roomCode || !member || !Number.isInteger(seatNumber) || seatNumber < 1 || seatNumber > 20) return

      const state = getOrCreateRoom(roomCode)

      // Per-seat lock check: only room admins can sit directly on locked seats
      if (state.lockedSeats.has(seatNumber)) {
        const verifiedId =
          typeof socket.data.verifiedUserId === 'string'
            ? socket.data.verifiedUserId
            : await authUserPromise
        const { isAdmin } = await isUserRoomAdmin(roomCode, verifiedId, socket)
        if (!isAdmin) {
          socket.emit('room:toast', {
            message: 'Seat is locked. Tap Take Mic to request a seat.',
          })
          return
        }
      }

      // Clear any pending mic request once user sits
      if (state.seatRequests.delete(member.userId)) {
        roomNs.to(`room:${roomCode}`).emit('seat:request_resolved', {
          roomCode,
          userId: member.userId,
          approved: true,
        })
      }

      // Official Room (2000) seats 1 & 2 are reserved for Officials (INTERNAL/EXTERNAL) and Hosts unless unlocked
      if (roomCode === '2000' && seatNumber <= 2 && !state.hostSeatsUnlocked) {
        const cached = socket.data.cachedRole as
          | { isHost: boolean; officialTier: string; expiresAt: number }
          | undefined
        let canSitOnHostThrone = false
        if (cached && cached.expiresAt > Date.now()) {
          canSitOnHostThrone = Boolean(
            cached.isHost ||
            cached.officialTier === 'INTERNAL' ||
            cached.officialTier === 'EXTERNAL',
          )
        } else {
          const verifiedId =
            typeof socket.data.verifiedUserId === 'string'
              ? socket.data.verifiedUserId
              : await authUserPromise
          const dbUser = verifiedId
            ? await prisma.user
              .findUnique({
                where: { id: verifiedId },
                select: { isHost: true, officialTier: true },
              })
              .catch(() => null)
            : null
          if (dbUser) {
            socket.data.cachedRole = {
              isHost: Boolean(dbUser.isHost),
              officialTier: dbUser.officialTier,
              expiresAt: Date.now() + 30_000,
            }
          }
          canSitOnHostThrone = Boolean(
            dbUser?.isHost ||
            dbUser?.officialTier === 'INTERNAL' ||
            dbUser?.officialTier === 'EXTERNAL',
          )
        }
        if (!canSitOnHostThrone) {
          socket.emit('room:error', {
            message: 'Only Officials and Hosts can sit on the Host throne.',
          })
          return
        }
      }

      const targetIdx = seatNumber - 1
      const existing = state.seats[targetIdx]
      if (existing && existing.userId !== member.userId) return

      // Clear any previous seat held by this user
      for (let i = 0; i < state.seats.length; i++) {
        if (state.seats[i]?.userId === member.userId) {
          state.seats[i] = null
        }
      }

      state.seats[targetIdx] = {
        userId: member.userId,
        socketId: socket.id,
        name: member.name,
        avatar: member.avatar,
        gender: member.gender,
        officialTier: member.officialTier ?? 'NONE',
        isMuted: payload?.isMuted ?? true,
      }

      roomNs.to(`room:${roomCode}`).emit('room:seats_updated', {
        roomCode,
        seats: serializeSeats(state.seats),
        viewers: serializeViewers(state),
      })
      const seatLabel =
        roomCode === '2000' && seatNumber === 1
          ? 'the Host throne'
          : roomCode === '2000' && seatNumber === 2
            ? 'the Co-Host throne'
            : `Seat ${seatNumber}`

      pushRoomMessage(roomCode, state, {
        id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        author: member.name,
        text: `👑 ${member.name} took ${seatLabel}`,
        isSystem: true,
        createdAt: new Date().toISOString(),
      })
    })

    socket.on('seat:leave', (payload?: { roomCode?: string }) => {
      const roomCode = payload?.roomCode || (socket.data.roomCode as string | undefined)
      const member = socket.data.member as LiveRoomMember | undefined
      if (!roomCode || !member) return
      const state = liveRooms.get(roomCode)
      if (!state) return

      let changed = false
      for (let i = 0; i < state.seats.length; i++) {
        if (state.seats[i]?.userId === member.userId) {
          state.seats[i] = null
          changed = true
        }
      }
      if (changed) {
        roomNs.to(`room:${roomCode}`).emit('room:seats_updated', {
          roomCode,
          seats: serializeSeats(state.seats),
          viewers: serializeViewers(state),
        })
      }
    })

    socket.on('seat:mute', (payload: { roomCode?: string; isMuted: boolean }) => {
      const roomCode = payload?.roomCode || (socket.data.roomCode as string | undefined)
      const member = socket.data.member as LiveRoomMember | undefined
      if (!roomCode || !member) return
      const state = liveRooms.get(roomCode)
      if (!state) return

      let changed = false
      for (let i = 0; i < state.seats.length; i++) {
        if (state.seats[i]?.userId === member.userId) {
          state.seats[i]!.isMuted = Boolean(payload.isMuted)
          changed = true
        }
      }
      if (changed) {
        roomNs.to(`room:${roomCode}`).emit('room:seats_updated', {
          roomCode,
          seats: serializeSeats(state.seats),
        })
      }
    })

    // Real-time Voice Activity Detection (Speaking indicator)
    socket.on('seat:speaking', (payload: { roomCode?: string; isSpeaking?: boolean }) => {
      const roomCode = payload?.roomCode || (socket.data.roomCode as string | undefined)
      const member = socket.data.member as LiveRoomMember | undefined
      if (!roomCode || !member) return
      roomNs.to(`room:${roomCode}`).emit('seat:speaking', {
        roomCode,
        userId: member.userId,
        isSpeaking: Boolean(payload?.isSpeaking),
      })
    })

    socket.on('room:chat', (payload: { roomCode?: string; text?: string }) => {
      const roomCode = payload?.roomCode || (socket.data.roomCode as string | undefined)
      const member = socket.data.member as LiveRoomMember | undefined
      const text = payload?.text?.trim().slice(0, 300)
      if (!roomCode || !member || !text) return
      const state = getOrCreateRoom(roomCode)

      pushRoomMessage(roomCode, state, {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        author: member.name,
        text,
        gender: member.gender,
        createdAt: new Date().toISOString(),
      })
    })

    socket.on('room:gift', (payload: { roomCode?: string; giftName: string; emoji?: string; coins: number }) => {
      const roomCode = payload?.roomCode || (socket.data.roomCode as string | undefined)
      const member = socket.data.member as LiveRoomMember | undefined
      if (!roomCode || !member) return
      const state = getOrCreateRoom(roomCode)

      const coins = Number(payload.coins)
      if (typeof socket.data.verifiedUserId === 'string' && Number.isFinite(coins) && coins > 0 && coins <= 100_000) {
        void creditActiveEventGift(roomCode, coins)
      }

      pushRoomMessage(roomCode, state, {
        id: `gift-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        author: member.name,
        text: `${member.name} sent ${payload.emoji ?? '🎁'} ${payload.giftName} to the stage!`,
        isSystem: true,
        createdAt: new Date().toISOString(),
      })
    })

    socket.on('room:reaction', (payload: { roomCode?: string; emoji?: string }) => {
      const roomCode = payload?.roomCode || (socket.data.roomCode as string | undefined)
      if (!roomCode) return
      roomNs.to(`room:${roomCode}`).emit('room:reaction_burst', { emoji: payload?.emoji ?? '❤️' })
    })

    socket.on('room:theme', async (payload: { roomCode?: string; theme?: string }) => {
      const roomCode = payload?.roomCode || (socket.data.roomCode as string | undefined)
      const member = socket.data.member as LiveRoomMember | undefined
      const theme = typeof payload?.theme === 'string' ? payload.theme.trim() : ''
      if (!roomCode || !member || !theme) return

      const dbUser = await prisma.user
        .findUnique({ where: { id: member.userId }, select: { officialTier: true, name: true, isBanned: true } })
        .catch(() => null)
      if (!dbUser || dbUser.isBanned) return
      if (dbUser.officialTier !== 'INTERNAL' && dbUser.officialTier !== 'EXTERNAL') return

      await prisma.room
        .updateMany({ where: { roomCode }, data: { theme } })
        .catch(() => { })

      broadcastRoomThemeUpdated(roomCode, theme, dbUser.name)
    })

    socket.on(
      'room:moderate',
      async (payload: {
        roomCode?: string
        targetUserId?: string
        action?: 'mute' | 'unmute' | 'remove_seat' | 'kick'
      }) => {
        const roomCode = payload?.roomCode || (socket.data.roomCode as string | undefined)
        const actor = socket.data.member as LiveRoomMember | undefined
        const verifiedActorId =
          typeof socket.data.verifiedUserId === 'string' ? socket.data.verifiedUserId : null
        const targetUserId = typeof payload?.targetUserId === 'string' ? payload.targetUserId.trim() : ''
        const action = payload?.action
        if (!roomCode || !actor || !verifiedActorId || !targetUserId || !action) return
        if (targetUserId === verifiedActorId || targetUserId === actor.userId) {
          socket.emit('room:error', { message: 'You cannot moderate yourself.' })
          return
        }

        const dbActor = await prisma.user
          .findUnique({
            where: { id: verifiedActorId },
            select: { officialTier: true, name: true, isBanned: true },
          })
          .catch(() => null)
        if (
          !dbActor ||
          dbActor.isBanned ||
          (dbActor.officialTier !== 'INTERNAL' && dbActor.officialTier !== 'EXTERNAL')
        ) {
          socket.emit('room:error', { message: 'Only official members can moderate rooms.' })
          return
        }

        const state = liveRooms.get(roomCode)
        if (!state) return

        // Collect all socketIds belonging to targetUserId in this room
        const targetSocketIds: string[] = []
        let targetName = 'User'
        for (const [sid, m] of state.members.entries()) {
          if (m.userId === targetUserId) {
            targetSocketIds.push(sid)
            targetName = m.name
          }
        }

        if (action === 'mute') {
          let changed = false
          for (const occ of state.seats) {
            if (occ?.userId === targetUserId) {
              occ.isMuted = true
              targetName = occ.name
              changed = true
            }
          }
          if (!changed) return

          roomNs.to(`room:${roomCode}`).emit('room:seats_updated', {
            roomCode,
            seats: serializeSeats(state.seats),
            viewers: serializeViewers(state),
          })
          for (const sid of targetSocketIds) {
            roomNs.to(sid).emit('room:forced_mute', { isMuted: true, by: dbActor.name })
          }
          socket.emit('room:toast', {
            message: `Muted ${targetName}`,
          })
          return
        }

        if (action === 'unmute') {
          const seatedTarget = state.seats.find((occ) => occ?.userId === targetUserId)
          if (!seatedTarget) return
          targetName = seatedTarget.name

          for (const sid of targetSocketIds) {
            roomNs.to(sid).emit('room:unmute_request', { by: dbActor.name })
          }
          socket.emit('room:toast', {
            message: `Sent unmute request to ${targetName}`,
          })
          return
        }

        if (action === 'remove_seat') {
          let removed = false
          for (let i = 0; i < state.seats.length; i++) {
            if (state.seats[i]?.userId === targetUserId) {
              targetName = state.seats[i]!.name
              state.seats[i] = null
              removed = true
            }
          }
          if (!removed) return

          roomNs.to(`room:${roomCode}`).emit('room:seats_updated', {
            roomCode,
            seats: serializeSeats(state.seats),
            viewers: serializeViewers(state),
          })
          for (const sid of targetSocketIds) {
            roomNs.to(sid).emit('room:forced_leave_seat', { by: dbActor.name })
          }
          pushRoomMessage(roomCode, state, {
            id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            author: dbActor.name,
            text: `${targetName} was moved to the audience by ${dbActor.name}`,
            isSystem: true,
            createdAt: new Date().toISOString(),
          })
          return
        }

        if (action === 'kick') {
          const kickedUntil = Date.now() + 30_000
          state.kickedUsers.set(targetUserId, kickedUntil)

          let seatChanged = false
          for (let i = 0; i < state.seats.length; i++) {
            if (state.seats[i]?.userId === targetUserId) {
              targetName = state.seats[i]!.name
              state.seats[i] = null
              seatChanged = true
            }
          }

          for (const sid of targetSocketIds) {
            state.members.delete(sid)
            const targetSocket = roomNs.sockets.get(sid)
            if (targetSocket) {
              targetSocket.data.roomCode = null
              targetSocket.leave(`room:${roomCode}`)
              targetSocket.emit('room:kicked', {
                roomCode,
                kickedUntil,
                remainingSeconds: 30,
                by: dbActor.name,
                reason: `You were removed from the room by ${dbActor.name} for 30 seconds.`,
              })
            }
          }

          if (seatChanged) {
            roomNs.to(`room:${roomCode}`).emit('room:seats_updated', {
              roomCode,
              seats: serializeSeats(state.seats),
              viewers: serializeViewers(state),
            })
          }
          roomNs.to(`room:${roomCode}`).emit('room:presence', {
            roomCode,
            liveCount: state.members.size,
            viewers: serializeViewers(state),
          })
          schedulePresenceSummaryBroadcast()
          pushRoomMessage(roomCode, state, {
            id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            author: dbActor.name,
            text: `${targetName} was removed from the room by ${dbActor.name}`,
            isSystem: true,
            createdAt: new Date().toISOString(),
          })
        }
      },
    )

    socket.on(
      'room:toggle_host_seat_lock',
      async (payload: { roomCode?: string; unlocked?: boolean }) => {
        const roomCode = payload?.roomCode || (socket.data.roomCode as string | undefined)
        const actor = socket.data.member as LiveRoomMember | undefined
        if (!roomCode || !actor) return

        const verifiedActorId =
          typeof socket.data.verifiedUserId === 'string'
            ? socket.data.verifiedUserId
            : await authUserPromise
        if (!verifiedActorId) return

        const dbActor = await prisma.user
          .findUnique({
            where: { id: verifiedActorId },
            select: { id: true, name: true, isHost: true, officialTier: true, isBanned: true },
          })
          .catch(() => null)

        if (
          !dbActor ||
          dbActor.isBanned ||
          (!dbActor.isHost &&
            dbActor.officialTier !== 'INTERNAL' &&
            dbActor.officialTier !== 'EXTERNAL')
        ) {
          socket.emit('room:error', {
            message: 'Only Officials, Admins, or Hosts can unlock the Host seat.',
          })
          return
        }

        const state = getOrCreateRoom(roomCode)
        const unlocked = Boolean(payload?.unlocked)
        state.hostSeatsUnlocked = unlocked

        roomNs.to(`room:${roomCode}`).emit('room:host_seat_lock_updated', {
          roomCode,
          hostSeatsUnlocked: unlocked,
          updatedBy: dbActor.name,
        })

        pushRoomMessage(roomCode, state, {
          id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          author: dbActor.name,
          text: unlocked
            ? `🔓 Host thrones unlocked for all users by ${dbActor.name}`
            : `🔒 Host thrones locked to Officials & Hosts by ${dbActor.name}`,
          isSystem: true,
          createdAt: new Date().toISOString(),
        })
      },
    )

    socket.on(
      'seat:lock_toggle',
      async (payload: {
        roomCode?: string
        seatNumber?: number
        locked?: boolean
        all?: boolean
      }) => {
        const roomCode = payload?.roomCode || (socket.data.roomCode as string | undefined)
        const verifiedId =
          typeof socket.data.verifiedUserId === 'string'
            ? socket.data.verifiedUserId
            : await authUserPromise
        if (!roomCode || !verifiedId) return

        const { isAdmin, name } = await isUserRoomAdmin(roomCode, verifiedId, socket)
        if (!isAdmin) {
          socket.emit('room:error', { message: 'Only room admins can lock or unlock seats.' })
          return
        }

        const state = getOrCreateRoom(roomCode)
        const locked = Boolean(payload?.locked)
        if (payload?.all) {
          const totalSeats = roomCode === '2000' ? 10 : 20
          if (locked) {
            for (let i = 1; i <= totalSeats; i++) state.lockedSeats.add(i)
          } else {
            state.lockedSeats.clear()
          }
          roomNs.to(`room:${roomCode}`).emit('room:seat_locks_updated', {
            roomCode,
            lockedSeats: Array.from(state.lockedSeats),
            updatedBy: name,
          })
          pushRoomMessage(roomCode, state, {
            id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            author: name,
            text: locked
              ? `🔒 All seats locked by ${name}`
              : `🔓 All seats unlocked by ${name}`,
            isSystem: true,
            createdAt: new Date().toISOString(),
          })
          return
        }

        const seatNumber = Number(payload?.seatNumber)
        if (!Number.isInteger(seatNumber) || seatNumber < 1 || seatNumber > 20) return
        if (locked) state.lockedSeats.add(seatNumber)
        else state.lockedSeats.delete(seatNumber)

        roomNs.to(`room:${roomCode}`).emit('room:seat_locks_updated', {
          roomCode,
          lockedSeats: Array.from(state.lockedSeats),
          updatedBy: name,
        })
      },
    )

    socket.on('seat:request_mic', (payload: { roomCode?: string; seatNumber?: number }) => {
      const roomCode = payload?.roomCode || (socket.data.roomCode as string | undefined)
      const member = socket.data.member as LiveRoomMember | undefined
      if (!roomCode || !member) return

      const state = getOrCreateRoom(roomCode)
      if (state.seats.some((s) => s?.userId === member.userId)) return

      const existing = state.seatRequests.get(member.userId)
      if (existing && Date.now() - existing.requestedAt < 5_000) return

      const req: SeatRequestRecord = {
        userId: member.userId,
        name: member.name,
        avatar: member.avatar,
        gender: member.gender,
        seatNumber:
          Number.isInteger(Number(payload?.seatNumber)) ? Number(payload?.seatNumber) : undefined,
        requestedAt: Date.now(),
      }
      state.seatRequests.set(member.userId, req)

      socket.emit('seat:request_sent', { roomCode })
      roomNs.to(`room:${roomCode}`).emit('seat:request_received', {
        roomCode,
        request: req,
      })
    })

    socket.on('seat:request_cancel', (payload: { roomCode?: string }) => {
      const roomCode = payload?.roomCode || (socket.data.roomCode as string | undefined)
      const member = socket.data.member as LiveRoomMember | undefined
      if (!roomCode || !member) return
      const state = liveRooms.get(roomCode)
      if (state?.seatRequests.delete(member.userId)) {
        roomNs.to(`room:${roomCode}`).emit('seat:request_resolved', {
          roomCode,
          userId: member.userId,
          approved: false,
        })
      }
    })

    socket.on(
      'seat:request_respond',
      async (payload: { roomCode?: string; targetUserId?: string; approve?: boolean }) => {
        const roomCode = payload?.roomCode || (socket.data.roomCode as string | undefined)
        const targetUserId = payload?.targetUserId
        const verifiedId =
          typeof socket.data.verifiedUserId === 'string'
            ? socket.data.verifiedUserId
            : await authUserPromise
        if (!roomCode || !targetUserId || !verifiedId) return

        const { isAdmin, name } = await isUserRoomAdmin(roomCode, verifiedId, socket)
        if (!isAdmin) {
          socket.emit('room:error', { message: 'Only room admins can respond to mic requests.' })
          return
        }

        const state = getOrCreateRoom(roomCode)
        const req = state.seatRequests.get(targetUserId)
        if (!req) return

        if (!payload?.approve) {
          state.seatRequests.delete(targetUserId)
          roomNs.to(`room:${roomCode}`).emit('seat:request_resolved', {
            roomCode,
            userId: targetUserId,
            approved: false,
          })
          // Notify requester directly if connected
          for (const [sid, m] of state.members.entries()) {
            if (m.userId === targetUserId) {
              roomNs.to(sid).emit('room:toast', {
                message: `Mic request declined by ${name}`,
              })
            }
          }
          return
        }

        const totalSeats = roomCode === '2000' ? 10 : 20
        let targetIdx =
          req.seatNumber &&
          req.seatNumber >= 1 &&
          req.seatNumber <= totalSeats &&
          !state.seats[req.seatNumber - 1]
            ? req.seatNumber - 1
            : -1
        if (targetIdx === -1) {
          targetIdx = state.seats.slice(0, totalSeats).findIndex((s) => s === null)
        }
        if (targetIdx === -1) {
          socket.emit('room:toast', { message: 'All seats are currently occupied.' })
          return
        }

        // Remove requester from any previous seat
        for (let i = 0; i < state.seats.length; i++) {
          if (state.seats[i]?.userId === targetUserId) state.seats[i] = null
        }

        // Find requester's live socketId
        let targetSocketId = ''
        for (const [sid, m] of state.members.entries()) {
          if (m.userId === targetUserId) {
            targetSocketId = sid
            break
          }
        }

        state.seats[targetIdx] = {
          userId: req.userId,
          socketId: targetSocketId,
          name: req.name,
          avatar: req.avatar,
          gender: req.gender,
          isMuted: true, // Always muted initially on approval
        }
        state.seatRequests.delete(targetUserId)

        roomNs.to(`room:${roomCode}`).emit('room:seats_updated', {
          roomCode,
          seats: serializeSeats(state.seats),
          viewers: serializeViewers(state),
        })
        roomNs.to(`room:${roomCode}`).emit('seat:request_resolved', {
          roomCode,
          userId: targetUserId,
          approved: true,
        })
        if (targetSocketId) {
          roomNs.to(targetSocketId).emit('room:toast', {
            message: `Seat ${targetIdx + 1} approved by ${name}!`,
          })
        }
      },
    )

    socket.on(
      'room:music_set',
      async (payload: {
        roomCode?: string
        track?: {
          trackId?: string
          title?: string
          artist?: string
          coverUrl?: string
          previewUrl?: string
          duration?: number
        } | null
      }) => {
        const roomCode = payload?.roomCode || (socket.data.roomCode as string | undefined)
        const verifiedId =
          typeof socket.data.verifiedUserId === 'string'
            ? socket.data.verifiedUserId
            : await authUserPromise
        if (!roomCode || !verifiedId) return

        const { isAdmin, name } = await isUserRoomAdmin(roomCode, verifiedId, socket)
        if (!isAdmin) {
          socket.emit('room:error', { message: 'Only official members can control room music.' })
          return
        }

        const state = getOrCreateRoom(roomCode)
        const rawTrack = payload?.track
        if (!rawTrack || !rawTrack.previewUrl) {
          state.music = null
          roomNs.to(`room:${roomCode}`).emit('room:music_updated', { roomCode, music: null })
          return
        }

        const nextVolume = state.music?.volume ?? 0.35
        state.music = {
          track: {
            trackId: String(rawTrack.trackId ?? 'room-track').slice(0, 120),
            title: String(rawTrack.title ?? 'Room Track').slice(0, 120),
            artist: String(rawTrack.artist ?? '').slice(0, 120),
            coverUrl: String(rawTrack.coverUrl ?? '').slice(0, 500),
            previewUrl: String(rawTrack.previewUrl).slice(0, 1000),
            duration: Math.max(0, Number(rawTrack.duration) || 20),
          },
          volume: nextVolume,
          startedAt: Date.now(),
          startedByUserId: verifiedId,
          updatedBy: name,
        }
        roomNs.to(`room:${roomCode}`).emit('room:music_updated', {
          roomCode,
          music: state.music,
        })
      },
    )

    socket.on(
      'room:music_volume',
      async (payload: { roomCode?: string; volume?: number }) => {
        const roomCode = payload?.roomCode || (socket.data.roomCode as string | undefined)
        const verifiedId =
          typeof socket.data.verifiedUserId === 'string'
            ? socket.data.verifiedUserId
            : await authUserPromise
        if (!roomCode || !verifiedId) return

        const { isAdmin } = await isUserRoomAdmin(roomCode, verifiedId, socket)
        if (!isAdmin) {
          socket.emit('room:error', { message: 'Only official members can adjust room music volume.' })
          return
        }

        const state = getOrCreateRoom(roomCode)
        if (!state.music) return
        const vol = Number(payload?.volume)
        if (!Number.isFinite(vol)) return
        state.music = {
          ...state.music,
          volume: Math.min(1, Math.max(0, Number(vol.toFixed(2)))),
        }
        roomNs.to(`room:${roomCode}`).emit('room:music_updated', {
          roomCode,
          music: state.music,
        })
      },
    )

    socket.on('room:seat_emoji', (payload: { roomCode?: string; emoji?: string }) => {
      const roomCode = payload?.roomCode || (socket.data.roomCode as string | undefined)
      const member = socket.data.member as LiveRoomMember | undefined
      const emoji = typeof payload?.emoji === 'string' ? payload.emoji.trim().slice(0, 8) : ''
      if (!roomCode || !member || !emoji) return

      const state = liveRooms.get(roomCode)
      const isSeated = Boolean(state?.seats.some((s) => s?.userId === member.userId))
      if (!isSeated) return

      roomNs.to(`room:${roomCode}`).emit('room:seat_emoji_burst', {
        roomCode,
        userId: member.userId,
        emoji,
      })
    })

    socket.on('room:leave', () => {
      handleLeaveRoom(socket)
    })

    socket.on('disconnect', () => {
      handleLeaveRoom(socket)
    })
  })

  // Direct Messages & Live Presence Namespace
  const dmNs = io.of('/dm')
  dmNamespaceRef = dmNs

  dmNs.use(async (socket, next) => {
    const token = typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : ''
    if (!token || !verifyToken) {
      return next(new Error('Unauthorized'))
    }
    try {
      const decoded = await verifyToken(token)
      if (!decoded?.sub) {
        return next(new Error('Unauthorized'))
      }
      socket.data.userId = decoded.sub
      return next()
    } catch {
      return next(new Error('Unauthorized'))
    }
  })

  dmNs.on('connection', async (socket) => {
    const userId = String(socket.data.userId)
    socket.join(`user:${userId}`)

    let sockets = onlineSockets.get(userId)
    const wasOffline = !sockets || sockets.size === 0
    if (!sockets) {
      sockets = new Set()
      onlineSockets.set(userId, sockets)
    }
    sockets.add(socket.id)

    if (!onlineProfiles.has(userId)) {
      const dbUser = await prisma.user
        .findUnique({ where: { id: userId }, select: { id: true, name: true, avatarUrl: true } })
        .catch(() => null)
      if (dbUser) {
        onlineProfiles.set(userId, {
          id: dbUser.id,
          name: dbUser.name,
          avatar: dbUser.avatarUrl || '/images/avatars/boy-1.webp',
        })
      }
    }

    // Send immediate presence snapshot to newly connected client
    socket.emit('presence:summary', getLivePresenceSnapshot())

    if (wasOffline) {
      dmNs.emit('presence:update', { userId, online: true })
      schedulePresenceSummaryBroadcast()
    }

    socket.on('dm:typing', (payload: { conversationId?: string; targetUserId?: string }) => {
      if (payload?.conversationId && payload?.targetUserId) {
        emitToUser(payload.targetUserId, 'dm:typing', {
          conversationId: payload.conversationId,
          userId,
        })
      }
    })

    socket.on('dm:stop_typing', (payload: { conversationId?: string; targetUserId?: string }) => {
      if (payload?.conversationId && payload?.targetUserId) {
        emitToUser(payload.targetUserId, 'dm:stop_typing', {
          conversationId: payload.conversationId,
          userId,
        })
      }
    })

    socket.on('disconnect', () => {
      const set = onlineSockets.get(userId)
      if (!set) return
      set.delete(socket.id)
      if (set.size === 0) {
        onlineSockets.delete(userId)
        onlineProfiles.delete(userId)
        dmNs.emit('presence:update', { userId, online: false })
        schedulePresenceSummaryBroadcast()
      }
    })
  })

  return io
}
