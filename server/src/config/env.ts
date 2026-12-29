import { z } from 'zod'

const envSchema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CORS_ORIGINS: z.string().default('http://localhost:3000,https://ochatlive.vercel.app'),
  DATABASE_URL: z.string().default('mongodb://localhost:27017/ochat'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_SECRET: z.string().min(8).default('ochat-super-secret-dev-key-change-me'),
  JWT_REFRESH_SECRET: z.string().min(8).default('ochat-refresh-secret-dev-key-change-me'),
  GOOGLE_CLIENT_ID: z.string().default(''),
  PUBLIC_SERVER_URL: z.string().default(''),
  IMAGES_STORAGE_PROVIDER: z.enum(['cloudinary', 'gridfs']).default('cloudinary'),
  MOMENTS_STORAGE_PROVIDER: z.enum(['gridfs', 'cloudinary']).default('gridfs'),
  CLOUDINARY_CLOUD_NAME: z.string().default(''),
  CLOUDINARY_API_KEY: z.string().default(''),
  CLOUDINARY_API_SECRET: z.string().default(''),
  LIVEKIT_URL: z.string().default(''),
  LIVEKIT_API_KEY: z.string().default(''),
  LIVEKIT_API_SECRET: z.string().default(''),
})

export const env = envSchema.parse(process.env)

export const corsOrigins = env.CORS_ORIGINS.split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean)

export function isAllowedCorsOrigin(origin?: string): boolean {
  if (!origin) return true
  const normalized = origin.trim().replace(/\/+$/, '')
  if (corsOrigins.includes('*') || corsOrigins.includes(normalized)) return true
  if (/^https:\/\/[a-z0-9-]+(?:-[a-z0-9-]+)*\.vercel\.app$/i.test(normalized)) return true
  if (/^https:\/\/(?:www\.)?ochatlive\.(?:com|in)$/i.test(normalized)) return true
  return false
}

const LOCAL_NETWORK_URL_RE = /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)/i

/**
 * Prevents legacy localhost / LAN URLs stored in MongoDB from leaking into production
 * responses, which triggers Chrome's "wants to access other apps and services on this device" prompt.
 */
export function sanitizePublicMediaUrl(url?: string | null): string | null {
  if (!url) return null
  if (env.NODE_ENV === 'production' && LOCAL_NETWORK_URL_RE.test(url)) {
    return null
  }
  // Ensure unsigned public Cloudinary image URLs always serve with f_auto,q_auto:good optimization.
  if (
    url.startsWith('https://res.cloudinary.com/') &&
    url.includes('/image/upload/') &&
    !/\/image\/upload\/(?:[^/]*,)?(?:f_auto|q_auto)(?:,|\/|:)/.test(url)
  ) {
    return url.replace('/image/upload/', '/image/upload/f_auto,q_auto:good/')
  }
  return url
}

export const googleClientIds = env.GOOGLE_CLIENT_ID.split(',')
  .map((id) => id.trim())
  .filter(Boolean)
