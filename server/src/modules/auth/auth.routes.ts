import type { FastifyInstance } from 'fastify'
import { OAuth2Client } from 'google-auth-library'
import { z } from 'zod'

import { BRAND } from '../../config/brand.js'
import { googleClientIds, sanitizePublicMediaUrl } from '../../config/env.js'
import { prisma } from '../../db/prisma.js'
import { deleteStoredPhoto } from '../photos/photo-storage.js'
import { serializePhoto } from '../photos/photos.routes.js'

const googleClient = new OAuth2Client()

const googleAuthSchema = z.object({
  idToken: z.string().min(20, 'Valid Google ID token is required'),
})

const avatarUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(1_000_000)
  .refine(
    (val) =>
      val.startsWith('/') ||
      val.startsWith('http://') ||
      val.startsWith('https://') ||
      val.startsWith('data:image/'),
    'Invalid avatar image format',
  )

const onboardingSchema = z.object({
  age: z.number().int().min(18, `${BRAND.name} is strictly for users 18 and above`).max(100),
  gender: z.enum(['BOY', 'GIRL', 'OTHER']).default('OTHER'),
  name: z.string().trim().min(2).max(40).optional(),
  avatarUrl: avatarUrlSchema.optional(),
  zone: z.string().trim().min(2).max(24).optional(),
  interests: z.array(z.string().trim().min(1).max(32)).max(8).optional(),
})

const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(40).optional(),
  bio: z.string().trim().max(160).optional(),
  avatarUrl: avatarUrlSchema.optional(),
  zone: z.string().trim().min(2).max(24).optional(),
  interests: z.array(z.string().trim().min(1).max(32)).max(8).optional(),
})

const NEW_USER_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

export function serializeUser(user: {
  id: string
  numericId: number
  name: string
  email: string | null
  avatarUrl: string | null
  age: number | null
  gender: string
  bio: string | null
  zone?: string | null
  interests?: string[]
  subscriptionTier: string
  officialTier?: string | null
  isHost?: boolean
  isAdultVerified: boolean
  level: number
  xp: number
  followingCount?: number
  followersCount?: number
  visitorsCount?: number
  lastVisitorsSeenAt?: Date | null
  createdAt: Date
  profileMusic?: {
    trackId: string
    title: string
    artist: string
    coverUrl: string
    previewUrl: string
    duration: number
  } | null
  photos?: {
    id: string
    url: string
    position: number
    likesCount: number
    likedByIds: string[]
    createdAt: Date
  }[]
}) {
  const isNewUser = Date.now() - user.createdAt.getTime() < NEW_USER_WINDOW_MS

  return {
    id: user.id,
    numericId: user.numericId,
    name: user.name,
    email: user.email,
    avatarUrl: sanitizePublicMediaUrl(user.avatarUrl),
    age: user.age,
    gender: user.gender,
    bio: user.bio,
    zone: user.zone?.trim() || 'Love Zone',
    interests: user.interests ?? [],
    subscriptionTier: user.subscriptionTier,
    officialTier: user.officialTier ?? 'NONE',
    isHost: Boolean(user.isHost),
    isAdultVerified: user.isAdultVerified,
    level: user.level,
    xp: user.xp,
    followingCount: user.followingCount ?? 0,
    followersCount: user.followersCount ?? 0,
    visitorsCount: user.visitorsCount ?? 0,
    lastVisitorsSeenAt: user.lastVisitorsSeenAt ? user.lastVisitorsSeenAt.toISOString() : null,
    profileMusic: user.profileMusic
      ? {
          ...user.profileMusic,
          coverUrl: sanitizePublicMediaUrl(user.profileMusic.coverUrl) || '/images/ochat-logo.png',
          previewUrl: sanitizePublicMediaUrl(user.profileMusic.previewUrl) || '',
        }
      : null,
    photos: (user.photos ?? [])
      .map((p) => serializePhoto(p, user.id))
      .filter((p) => sanitizePublicMediaUrl(p.url) !== null),
    createdAt: user.createdAt.toISOString(),
    isNewUser,
  }
}

const registerSchema = z.object({
  name: z.string().min(2).max(40),
  age: z.number().int().min(18, `${BRAND.name} is strictly for users 18 and above`),
  email: z.string().email().optional(),
  phone: z.string().min(8).optional(),
  gender: z.enum(['BOY', 'GIRL', 'OTHER']).default('OTHER'),
})

async function generateUniqueNumericId(): Promise<number> {
  for (let i = 0; i < 5; i++) {
    const candidate = Math.floor(100000 + Math.random() * 900000)
    const exists = await prisma.user.findUnique({ where: { numericId: candidate }, select: { id: true } })
    if (!exists) return candidate
  }
  return Number(String(Date.now()).slice(-7))
}

export async function authRoutes(app: FastifyInstance) {
  // Google Sign-Up / Sign-In (creates account + 50 Gold Coins Welcome Bonus)
  app.post('/api/v1/auth/google', async (request, reply) => {
    const parsed = googleAuthSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Validation failed',
        details: parsed.error.flatten().fieldErrors,
      })
    }

    if (googleClientIds.length === 0) {
      return reply.code(503).send({
        error: 'Google Sign-In is not configured on the server (missing GOOGLE_CLIENT_ID)',
      })
    }

    let payload
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken: parsed.data.idToken,
        audience: googleClientIds,
      })
      payload = ticket.getPayload()
    } catch (err) {
      request.log.warn({ err }, '[auth/google] token verification failed')
      return reply.code(401).send({ error: 'Invalid or expired Google token' })
    }

    if (!payload?.sub) {
      return reply.code(401).send({ error: 'Google token missing subject identifier' })
    }

    const googleId = payload.sub
    const email = payload.email
    const displayName = payload.name?.trim() || `${BRAND.name} Explorer`

    let user = await prisma.user.findFirst({
      where: {
        OR: [{ googleId }, ...(email ? [{ email }] : [])],
      },
      include: { wallet: true, photos: { orderBy: { position: 'asc' } } },
    })

    if (!user) {
      const numericId = await generateUniqueNumericId()
      user = await prisma.user.create({
        data: {
          numericId,
          googleId,
          email,
          name: displayName,
          avatarUrl: null,
          isAdultVerified: false,
          wallet: {
            create: {
              purchasedGoldCoins: 50,
              earnedGoldCoins: 0,
              crowns: 0,
            },
          },
          transactions: {
            create: {
              kind: 'WELCOME_BONUS',
              amount: 50,
              balanceType: 'PURCHASED',
              referenceId: 'google-signup',
            },
          },
        },
        include: { wallet: true, photos: { orderBy: { position: 'asc' } } },
      })
      console.log(`[mongodb] created Google user numericId=${user.numericId} email=${email ?? 'none'}`)
    } else if (!user.googleId) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          googleId,
        },
        include: { wallet: true, photos: { orderBy: { position: 'asc' } } },
      })
      console.log(`[mongodb] linked Google account to existing user numericId=${user.numericId}`)
    } else {
      console.log(`[mongodb] signed in existing Google user numericId=${user.numericId}`)
    }

    const accessToken = app.jwt.sign({ sub: user.id, role: 'USER' }, { expiresIn: '365d' })

    return reply.code(200).send({
      user: serializeUser(user),
      wallet: user.wallet,
      needsOnboarding: !user.isAdultVerified,
      accessToken,
    })
  })

  // Complete 18+ Age & Gender Onboarding after first Google Sign-Up
  app.post('/api/v1/auth/onboarding', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const parsed = onboardingSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Validation failed',
        details: parsed.error.flatten().fieldErrors,
      })
    }

    const existingUser = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: { isAdultVerified: true },
    })
    if (!existingUser) {
      return reply.code(404).send({ error: 'User not found' })
    }

    const photoCount = await prisma.userPhoto.count({
      where: { userId: decoded.sub },
    })
    if (photoCount < 1) {
      return reply.code(400).send({
        error: 'Please upload at least one photo to complete onboarding.',
      })
    }

    const updated = await prisma.user.update({
      where: { id: decoded.sub },
      data: {
        age: parsed.data.age,
        ...(!existingUser.isAdultVerified ? { gender: parsed.data.gender } : {}),
        isAdultVerified: true,
        ...(parsed.data.name ? { name: parsed.data.name } : {}),
        ...(parsed.data.avatarUrl ? { avatarUrl: parsed.data.avatarUrl } : {}),
        ...(parsed.data.zone ? { zone: parsed.data.zone } : {}),
        ...(parsed.data.interests ? { interests: parsed.data.interests } : {}),
      },
      include: { wallet: true, photos: { orderBy: { position: 'asc' } } },
    })

    return reply.send({
      user: serializeUser(updated),
      wallet: updated.wallet,
      needsOnboarding: false,
    })
  })

  // Current Authenticated User Profile + Wallet (with silent 365d sliding refresh)
  app.get('/api/v1/auth/me', async (request, reply) => {
    let decoded: { sub: string; iat?: number }
    try {
      decoded = await request.jwtVerify<{ sub: string; iat?: number }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      include: { wallet: true, photos: { orderBy: { position: 'asc' } } },
    })

    if (!user) {
      return reply.code(404).send({ error: 'User not found' })
    }

    const thirtyDaysSec = 30 * 24 * 60 * 60
    const tokenAgeSec = decoded.iat ? Math.floor(Date.now() / 1000) - decoded.iat : 0
    const refreshedToken =
      tokenAgeSec >= thirtyDaysSec
        ? app.jwt.sign({ sub: user.id, role: 'USER' }, { expiresIn: '365d' })
        : undefined

    return reply.send({
      user: serializeUser(user),
      wallet: user.wallet,
      ...(refreshedToken ? { refreshedToken } : {}),
    })
  })

  // Update Authenticated User Profile
  app.patch('/api/v1/auth/profile', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const parsed = profileUpdateSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Validation failed',
        details: parsed.error.flatten().fieldErrors,
      })
    }

    const existingUser = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        avatarUrl: true,
        isBanned: true,
      },
    })
    if (!existingUser || existingUser.isBanned) {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    if (
      parsed.data.avatarUrl !== undefined &&
      parsed.data.avatarUrl !== existingUser.avatarUrl &&
      parsed.data.avatarUrl.startsWith('/api/v1/users/avatar/')
    ) {
      return reply.code(400).send({
        error: 'Please use the avatar upload endpoint to set a custom profile picture.',
      })
    }

    const updated = await prisma.user.update({
      where: { id: decoded.sub },
      data: {
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.bio !== undefined ? { bio: parsed.data.bio } : {}),
        ...(parsed.data.avatarUrl !== undefined ? { avatarUrl: parsed.data.avatarUrl } : {}),
        ...(parsed.data.zone !== undefined ? { zone: parsed.data.zone } : {}),
        ...(parsed.data.interests !== undefined ? { interests: parsed.data.interests } : {}),
      },
      include: { wallet: true, photos: { orderBy: { position: 'asc' } } },
    })

    console.log(`[mongodb] updated profile numericId=${updated.numericId}`)
    return reply.send({ user: serializeUser(updated), wallet: updated.wallet })
  })

  // Permanently Delete Authenticated User Account & Associated Data
  app.delete('/api/v1/auth/account', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const userId = decoded.sub
    const existing = await prisma.user.findUnique({
      where: { id: userId },
      include: { photos: { select: { publicId: true } } },
    })

    if (!existing) {
      return reply.code(404).send({ error: 'Account not found.' })
    }

    // Best-effort cleanup of uploaded photo files
    await Promise.all(existing.photos.map((p) => deleteStoredPhoto(p.publicId).catch(() => {})))

    // Clean up conversations, follows, gifts & relationship tags referencing this user, then delete User
    await prisma.userFollow.deleteMany({
      where: { OR: [{ followerId: userId }, { followingId: userId }] },
    })
    await prisma.giftRecord.deleteMany({
      where: { OR: [{ senderId: userId }, { receiverId: userId }] },
    })
    await prisma.relationshipTag.deleteMany({
      where: { OR: [{ senderId: userId }, { receiverId: userId }] },
    })
    await prisma.conversation.deleteMany({
      where: { participantIds: { has: userId } },
    })
    await prisma.user.delete({ where: { id: userId } })

    console.log(`[mongodb] permanently deleted user numericId=${existing.numericId}`)
    return reply.send({ ok: true, message: `Your ${BRAND.name} account has been permanently deleted.` })
  })

  // 18+ Registration + 50 Free Gold Coins Welcome Bonus
  app.post('/api/v1/auth/register', async (request, reply) => {
    const parsed = registerSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Validation failed',
        details: parsed.error.flatten().fieldErrors,
      })
    }

    const { name, age, gender } = parsed.data
    const userId = `usr_${Date.now()}`
    const accessToken = app.jwt.sign({ sub: userId, role: 'USER' }, { expiresIn: '365d' })

    return reply.code(201).send({
      user: {
        id: userId,
        name,
        age,
        gender,
        welcomeBonusCoins: 50,
      },
      accessToken,
    })
  })
}
