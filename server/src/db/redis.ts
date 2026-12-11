import Redis from 'ioredis'

import { env } from '../config/env'

export const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 2,
})

redis.on('error', (err) => {
  if (env.NODE_ENV !== 'test') {
    console.warn('[redis] connection warning:', err.message)
  }
})
