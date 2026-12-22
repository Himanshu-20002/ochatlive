import type { FastifyInstance } from 'fastify'

import { BRAND } from '../../config/brand.js'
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
}
