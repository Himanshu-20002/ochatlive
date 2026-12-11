import { z } from 'zod'

const envSchema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CORS_ORIGINS: z.string().default('http://localhost:3000,https://ochatlive.vercel.app'),
  DATABASE_URL: z.string().default('mongodb://localhost:27017/ochat'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_SECRET: z.string().min(8).default('ochat-super-secret-dev-key-change-me'),
  JWT_REFRESH_SECRET: z.string().min(8).default('ochat-refresh-secret-dev-key-change-me'),
})

export const env = envSchema.parse(process.env)

export const corsOrigins = env.CORS_ORIGINS.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)
