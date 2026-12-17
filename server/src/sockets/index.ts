import type { Server as HttpServer } from 'node:http'
import { type Namespace, Server as SocketIOServer } from 'socket.io'

import { corsOrigins } from '../config/env'

const onlineSockets = new Map<string, Set<string>>()
let dmNamespaceRef: Namespace | null = null

export function isUserOnline(userId: string): boolean {
  const set = onlineSockets.get(userId)
  return Boolean(set && set.size > 0)
}

export function getOnlineUserIds(): string[] {
  return Array.from(onlineSockets.keys())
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
      origin: corsOrigins,
      credentials: true,
    },
  })

  // Global Chat & 30s/4s Super Chat Namespace
  const globalNs = io.of('/global-chat')
  globalNs.on('connection', (socket) => {
    socket.on('chat:send', (payload: { author: string; text: string }) => {
      globalNs.emit('chat:message', {
        id: `gc-${Date.now()}`,
        author: payload.author,
        text: payload.text,
        createdAt: new Date().toISOString(),
      })
    })

    socket.on('superchat:send', (payload: { name: string; message: string }) => {
      globalNs.emit('superchat:pinned', {
        id: `sc-${Date.now()}`,
        name: payload.name,
        message: payload.message,
        dockDurationSeconds: 30,
        globalPinSeconds: 4,
      })
    })
  })

  // 20-Seat Game Party & Live Rooms Namespace
  const roomNs = io.of('/rooms')
  roomNs.on('connection', (socket) => {
    socket.on('room:join', (roomCode: string) => {
      socket.join(`room:${roomCode}`)
    })

    socket.on(
      'seat:update',
      (payload: { roomCode: string; seatNumber: number; userId: string | null; gender?: 'boy' | 'girl' }) => {
        roomNs.to(`room:${payload.roomCode}`).emit('seat:changed', payload)
      },
    )

    socket.on('room:gift', (payload: { roomCode: string; sender: string; giftName: string; coins: number }) => {
      roomNs.to(`room:${payload.roomCode}`).emit('room:gift_received', payload)
    })

    socket.on('room:reaction', (payload: { roomCode: string; emoji: string }) => {
      roomNs.to(`room:${payload.roomCode}`).emit('room:reaction_burst', payload)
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

  dmNs.on('connection', (socket) => {
    const userId = String(socket.data.userId)
    socket.join(`user:${userId}`)

    let sockets = onlineSockets.get(userId)
    const wasOffline = !sockets || sockets.size === 0
    if (!sockets) {
      sockets = new Set()
      onlineSockets.set(userId, sockets)
    }
    sockets.add(socket.id)

    if (wasOffline) {
      dmNs.emit('presence:update', { userId, online: true })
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
        dmNs.emit('presence:update', { userId, online: false })
      }
    })
  })

  return io
}
