import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import jwt from '@fastify/jwt'
import rateLimit from '@fastify/rate-limit'
import Fastify from 'fastify'

import { corsOrigins, env } from './config/env'
import { authRoutes } from './modules/auth/auth.routes'
import { economyRoutes } from './modules/economy/economy.routes'
import { healthRoutes } from './modules/health/health.routes'
import { roomsRoutes } from './modules/rooms/rooms.routes'
import { attachSockets } from './sockets'

async function bootstrap() {
  const app = Fastify({
    logger: env.NODE_ENV === 'development',
  })

  await app.register(helmet)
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

  await app.register(healthRoutes)
  await app.register(authRoutes)
  await app.register(roomsRoutes)
  await app.register(economyRoutes)

  attachSockets(app.server)

  const shutdown = async () => {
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
