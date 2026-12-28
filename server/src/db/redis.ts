import Redis from 'ioredis'

import { env } from '../config/env'

export const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 2,
})

let lastRedisWarnAt = 0

redis.on('error', (err) => {
  if (env.NODE_ENV !== 'test') {
    const now = Date.now()
    if (now - lastRedisWarnAt >= 60_000) {
      lastRedisWarnAt = now
      console.warn('[redis] connection warning:', err.message)
    }
  }
})
