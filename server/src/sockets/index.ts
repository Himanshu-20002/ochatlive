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
let broadcastTimer: ReturnType<typeof setTimeout> | null = null

export function clearRoomChatMessages(roomCode: string, clearedBy: string): boolean {
  if (!clearRoomChatHandler) return false
  clearRoomChatHandler(roomCode, clearedBy)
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
  const globalChatCooldowns = new Map<string, number>()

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
  type LiveRoomState = {
    members: Map<string, LiveRoomMember>
    seats: (LiveSeatOccupant | null)[]
    recentMessages: LiveRoomMessage[]
  }

  const liveRooms = new Map<string, LiveRoomState>()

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
        recentMessages: [],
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
    }
    return viewers
  }

  const pushRoomMessage = (roomCode: string, state: LiveRoomState, msg: LiveRoomMessage) => {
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

  const handleLeaveRoom = (socket: { id: string; leave: (room: string) => void; data: Record<string, unknown> }) => {
    const roomCode = typeof socket.data.roomCode === 'string' ? socket.data.roomCode : null
    if (!roomCode) return
    const state = liveRooms.get(roomCode)
    socket.data.roomCode = null
    socket.leave(`room:${roomCode}`)
    if (!state) return

    const member = state.members.get(socket.id)
    state.members.delete(socket.id)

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
          const dbOfficial = await prisma.user
            .findUnique({ where: { id: verifiedUserId }, select: { officialTier: true } })
            .catch(() => null)
          officialTier = dbOfficial?.officialTier ?? 'NONE'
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
        socket.data.roomCode = roomCode
        socket.data.member = member
        socket.join(`room:${roomCode}`)
        state.members.set(socket.id, member)

        // Send full snapshot to the joiner
        socket.emit('room:state', {
          roomCode,
          liveCount: state.members.size,
          seats: serializeSeats(state.seats),
          viewers: serializeViewers(state),
          messages: state.recentMessages,
        })

        // Broadcast updated live count + viewers + join notification to everyone
        roomNs.to(`room:${roomCode}`).emit('room:presence', {
          roomCode,
          liveCount: state.members.size,
          viewers: serializeViewers(state),
        })
        schedulePresenceSummaryBroadcast()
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

      // Official Room (2000) seats 1 & 2 are reserved for Officials (INTERNAL/EXTERNAL) and Hosts
      if (roomCode === '2000' && seatNumber <= 2) {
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
        const canSitOnHostThrone = Boolean(
          dbUser?.isHost ||
            dbUser?.officialTier === 'INTERNAL' ||
            dbUser?.officialTier === 'EXTERNAL',
        )
        if (!canSitOnHostThrone) {
          socket.emit('room:error', {
            message: 'Only Officials and Hosts can sit on the Host throne.',
          })
          return
        }
      }

      const state = getOrCreateRoom(roomCode)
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
