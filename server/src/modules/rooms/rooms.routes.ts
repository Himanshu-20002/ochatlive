import type { FastifyInstance } from 'fastify'
import { AccessToken } from 'livekit-server-sdk'

import { BRAND } from '../../config/brand.js'
import { env } from '../../config/env.js'
import { prisma } from '../../db/prisma.js'
import { getLivePresenceSnapshot } from '../../sockets/index.js'

const OFFICIAL_ROOMS = [
  { roomCode: '2000', title: `${BRAND.officialRoomName} room`, type: 'OFFICIAL', isOfficial: true, maxSeats: 10 },
  { roomCode: '2001', title: 'Game party room', type: 'GAME_PARTY', isOfficial: true, maxSeats: 20 },
  { roomCode: '2004', title: 'Truth dare - Talent room', type: 'TALENT', isOfficial: true, maxSeats: 12 },
  { roomCode: '2006', title: 'Blind date room', type: 'BLIND_DATE', isOfficial: true, maxSeats: 8 },
]

export async function roomsRoutes(app: FastifyInstance) {
  app.get('/api/v1/rooms/live', async () => {
    return getLivePresenceSnapshot()
  })

  app.get('/api/v1/rooms', async () => {
    return { rooms: OFFICIAL_ROOMS }
  })

  app.get<{ Params: { roomCode: string } }>('/api/v1/rooms/:roomCode', async (request, reply) => {
    const room = OFFICIAL_ROOMS.find((item) => item.roomCode === request.params.roomCode)
    if (!room) {
      return reply.code(404).send({ error: 'Room not found' })
    }
    return { room }
  })

  // Mint short-lived LiveKit SFU voice token for an authenticated user entering a room
  app.post<{ Params: { roomCode: string } }>(
    '/api/v1/rooms/:roomCode/voice-token',
    async (request, reply) => {
      let decoded: { sub: string }
      try {
        decoded = await request.jwtVerify<{ sub: string }>()
      } catch {
        return reply.code(401).send({ error: 'Unauthorized' })
      }

      const livekitUrl = env.LIVEKIT_URL.trim()
      const apiKey = env.LIVEKIT_API_KEY.trim()
      const apiSecret = env.LIVEKIT_API_SECRET.trim()

      if (!livekitUrl || !apiKey || !apiSecret) {
        return reply.code(503).send({
          error: 'Voice server is not configured yet (missing LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET).',
        })
      }

      const roomCode = request.params.roomCode?.trim().replace(/[^a-zA-Z0-9_-]/g, '')
      if (!roomCode) {
        return reply.code(400).send({ error: 'Invalid room code' })
      }

      const user = await prisma.user.findUnique({
        where: { id: decoded.sub },
        select: { id: true, name: true, isBanned: true },
      })
      if (!user || user.isBanned) {
        return reply.code(404).send({ error: 'User not found' })
      }

      const at = new AccessToken(apiKey, apiSecret, {
        identity: user.id,
        name: user.name,
        ttl: '2h',
      })
      at.addGrant({
        room: `ochat-room-${roomCode}`,
        roomJoin: true,
        canPublish: true,
        canSubscribe: true,
        canPublishData: false,
      })

      const token = await at.toJwt()
      return reply.send({
        token,
        url: livekitUrl,
        roomName: `ochat-room-${roomCode}`,
      })
    },
  )
}
