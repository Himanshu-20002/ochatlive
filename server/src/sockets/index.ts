import type { Server as HttpServer } from 'node:http'
import { Server as SocketIOServer } from 'socket.io'

import { corsOrigins } from '../config/env'

export function attachSockets(httpServer: HttpServer) {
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

    socket.on('seat:update', (payload: { roomCode: string; seatNumber: number; userId: string | null; gender?: 'boy' | 'girl' }) => {
      roomNs.to(`room:${payload.roomCode}`).emit('seat:changed', payload)
    })

    socket.on('room:gift', (payload: { roomCode: string; sender: string; giftName: string; coins: number }) => {
      roomNs.to(`room:${payload.roomCode}`).emit('room:gift_received', payload)
    })

    socket.on('room:reaction', (payload: { roomCode: string; emoji: string }) => {
      roomNs.to(`room:${payload.roomCode}`).emit('room:reaction_burst', payload)
    })
  })

  return io
}
