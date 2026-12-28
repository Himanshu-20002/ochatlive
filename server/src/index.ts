import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import jwt from '@fastify/jwt'
import multipart from '@fastify/multipart'
import rateLimit from '@fastify/rate-limit'
import fastifyStatic from '@fastify/static'
import Fastify from 'fastify'
import fs from 'node:fs/promises'

import { env, isAllowedCorsOrigin } from './config/env'
import { prisma } from './db/prisma'
import { authRoutes } from './modules/auth/auth.routes'
import { chatRoutes } from './modules/chat/chat.routes'
import { economyRoutes } from './modules/economy/economy.routes'
import { dynoRoutes } from './modules/games/dyno.routes'
import { healthRoutes } from './modules/health/health.routes'
import { homeRoutes } from './modules/home/home.routes'
import { missionsRoutes } from './modules/missions/missions.routes'
import {
  startMomentMediaCleanupScheduler,
  stopMomentMediaCleanupScheduler,
} from './modules/moments/moment-media-cleanup'
import { closeMomentMediaClient } from './modules/moments/moment-media-storage'
import { momentsInteractionsRoutes } from './modules/moments/moments-interactions.routes'
import { momentsRoutes } from './modules/moments/moments.routes'
import { notificationsRoutes } from './modules/notifications/notifications.routes'
import { LOCAL_MUSIC_UPLOADS_DIR } from './modules/music/music-storage'
import { MAX_AUDIO_BYTES, musicRoutes } from './modules/music/music.routes'
import { LOCAL_UPLOADS_DIR } from './modules/photos/photo-storage'
import { photosRoutes } from './modules/photos/photos.routes'
import { roomsRoutes } from './modules/rooms/rooms.routes'
import { usersRoutes } from './modules/users/users.routes'
import { attachSockets } from './sockets'

async function bootstrap() {
  const app = Fastify({
    logger: { level: 'warn' },
    disableRequestLogging: true,
    ignoreTrailingSlash: true,
    trustProxy: true,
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
    origin: (origin, cb) => {
      cb(null, isAllowedCorsOrigin(origin))
    },
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  })
  await app.register(rateLimit, {
    max: 120,
    timeWindow: '1 minute',
  })
  await app.register(jwt, {
    secret: env.JWT_SECRET,
  })
  await app.register(multipart, {
    limits: {
      fileSize: MAX_AUDIO_BYTES,
      files: 1,
    },
  })

  await fs.mkdir(LOCAL_UPLOADS_DIR, { recursive: true })
  await fs.mkdir(LOCAL_MUSIC_UPLOADS_DIR, { recursive: true })
  await app.register(fastifyStatic, {
    root: LOCAL_UPLOADS_DIR,
    prefix: '/uploads/photos/',
    decorateReply: false,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  })
  await app.register(fastifyStatic, {
    root: LOCAL_MUSIC_UPLOADS_DIR,
    prefix: '/uploads/music/',
    decorateReply: false,
    maxAge: 7 * 24 * 60 * 60 * 1000,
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
  await app.register(photosRoutes)
  await app.register(musicRoutes)
  await app.register(chatRoutes)
  await app.register(homeRoutes)
  await app.register(missionsRoutes)
  await app.register(momentsRoutes)
  await app.register(momentsInteractionsRoutes)
  await app.register(notificationsRoutes)
  await app.register(roomsRoutes)
  await app.register(usersRoutes)
  await app.register(economyRoutes)
  await app.register(dynoRoutes)

  attachSockets(app.server, async (token: string) => {
    try {
      return app.jwt.verify<{ sub: string }>(token)
    } catch {
      return null
    }
  })

  startMomentMediaCleanupScheduler()

  const shutdown = async () => {
    stopMomentMediaCleanupScheduler()
    await closeMomentMediaClient()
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
