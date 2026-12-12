import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import jwt from '@fastify/jwt'
import rateLimit from '@fastify/rate-limit'
import Fastify from 'fastify'

import { corsOrigins, env } from './config/env'
import { prisma } from './db/prisma'
import { authRoutes } from './modules/auth/auth.routes'
import { economyRoutes } from './modules/economy/economy.routes'
import { healthRoutes } from './modules/health/health.routes'
import { roomsRoutes } from './modules/rooms/rooms.routes'
import { attachSockets } from './sockets'

async function bootstrap() {
  const app = Fastify({
    logger: true,
    ignoreTrailingSlash: true,
  })

  try {
    await prisma.$connect()
    console.log('[mongodb] connected successfully')
  } catch (err) {
    console.error('[mongodb] connection failed:', err)
    throw err
  }

  await app.register(helmet, {
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
  await app.register(cors, {
    origin: corsOrigins,
    credentials: true,
  })
  await app.register(rateLimit, {
    max: 120,
    timeWindow: '1 minute',
  })
  await app.register(jwt, {
    secret: env.JWT_SECRET,
  })

  app.setNotFoundHandler((request, reply) => {
    request.log.warn({ method: request.method, url: request.url }, '[server] route not found')
    return reply.code(404).send({
      error: 'Not Found',
      message: `Route ${request.method} ${request.url} not found`,
    })
  })

  await app.register(healthRoutes)
  await app.register(authRoutes)
  await app.register(roomsRoutes)
  await app.register(economyRoutes)

  attachSockets(app.server)

  const shutdown = async () => {
    await prisma.$disconnect()
    await app.close()
    process.exit(0)
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)

  await app.listen({ port: env.PORT, host: '0.0.0.0' })
  console.log(`[ochat-server] listening on http://0.0.0.0:${env.PORT}`)
}

bootstrap().catch((err) => {
  console.error('[ochat-server] failed to start:', err)
  process.exit(1)
})
