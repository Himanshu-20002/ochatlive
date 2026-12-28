import {
  MomentAssetStatus,
  MomentMediaKind,
  MomentStorageProvider,
  MomentVisibility,
  NotificationKind,
} from '@prisma/client'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import crypto from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { z } from 'zod'

import {
  CloudinaryConfigError,
  buildOptimizedCloudinaryUrl,
  isCloudinaryConfigured,
  isCloudinaryImageUploadRequired,
  requireCloudinary,
} from '../../config/cloudinary.js'
import { env, sanitizePublicMediaUrl } from '../../config/env.js'
import { prisma } from '../../db/prisma.js'
import {
  buildNotificationPreview,
  createNotificationInTx,
  type CreatedNotificationRecord,
  dispatchNotificationsAfterCommit,
  MAX_MENTIONS_PER_ITEM,
  resolveEligibleMentionUserIds,
} from '../notifications/notification.service.js'
import {
  cleanupAssetImmediate,
  scheduleMomentMediaDeletion,
} from './moment-media-cleanup.js'
import {
  ALLOWED_MOMENT_IMAGE_MIMES,
  ALLOWED_MOMENT_VIDEO_MIMES,
  MOMENT_MEDIA_LIMITS,
} from './moment-media-config.js'
import { processMomentImage, processMomentVideoFile } from './moment-media-processor.js'
import { getMomentStorageProvider } from './moment-media-storage.js'

const OBJECT_ID_RE = /^[a-f\d]{24}$/i
const MAX_CAPTION_LEN = 500
const MAX_LOCATION_LEN = 60
const MAX_MEDIA_ITEMS = MOMENT_MEDIA_LIMITS.maxTotalMediaPerMoment
const MAX_HASHTAGS = 10
const DEFAULT_FEED_LIMIT = 15
const MAX_FEED_LIMIT = 30

function isValidObjectId(value: string): boolean {
  return OBJECT_ID_RE.test(value)
}

function isAllowedAppAssetUrl(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 600) return false
  if (trimmed.startsWith('data:')) return false
  if (trimmed.startsWith('/images/') || trimmed.startsWith('/uploads/') || trimmed.startsWith('/api/v1/moments/media/')) {
    return !trimmed.startsWith('//')
  }
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' && parsed.hostname === 'res.cloudinary.com'
  } catch {
    return false
  }
}

const legacyMediaItemSchema = z.object({
  mediaId: z.string().trim().refine(isValidObjectId).optional(),
  kind: z.nativeEnum(MomentMediaKind),
  url: z.string().trim().min(1).max(600).refine(isAllowedAppAssetUrl, {
    message: 'Media URL must be a verified Moment media URL, app asset path, or Cloudinary HTTPS URL.',
  }),
  thumbnailUrl: z
    .string()
    .trim()
    .max(600)
    .refine(isAllowedAppAssetUrl, { message: 'Invalid thumbnail URL.' })
    .optional(),
  publicId: z.string().trim().max(240).optional(),
  width: z.number().int().positive().max(10000).optional(),
  height: z.number().int().positive().max(10000).optional(),
  durationSec: z.number().positive().max(600).optional(),
  position: z.number().int().min(0).max(MAX_MEDIA_ITEMS - 1).optional(),
})

const createMomentSchema = z
  .object({
    caption: z.string().trim().max(MAX_CAPTION_LEN).optional(),
    mediaIds: z
      .array(z.string().trim().refine(isValidObjectId, { message: 'Invalid mediaId.' }))
      .min(1)
      .max(MAX_MEDIA_ITEMS)
      .optional(),
    media: z.array(legacyMediaItemSchema).min(1).max(MAX_MEDIA_ITEMS).optional(),
    hashtags: z.array(z.string().trim().min(1).max(32)).max(MAX_HASHTAGS).optional(),
    mentionedUserIds: z
      .array(z.string().trim().refine(isValidObjectId, { message: 'Invalid mentioned user ID.' }))
      .max(10)
      .optional(),
    location: z.string().trim().max(MAX_LOCATION_LEN).optional(),
    visibility: z.nativeEnum(MomentVisibility).default(MomentVisibility.PUBLIC),
    mediaOrientation: z.enum(['AUTO', 'VERTICAL', 'SQUARE', 'HORIZONTAL']).default('AUTO'),
  })
  .refine((data) => (data.mediaIds && data.mediaIds.length > 0) || (data.media && data.media.length > 0), {
    message: 'At least one media item or mediaId is required.',
  })

const updateMomentSchema = z
  .object({
    caption: z.string().trim().max(MAX_CAPTION_LEN).nullable().optional(),
    mediaIds: z
      .array(z.string().trim().refine(isValidObjectId, { message: 'Invalid mediaId.' }))
      .min(1)
      .max(MAX_MEDIA_ITEMS)
      .optional(),
    media: z.array(legacyMediaItemSchema).min(1).max(MAX_MEDIA_ITEMS).optional(),
    hashtags: z.array(z.string().trim().min(1).max(32)).max(MAX_HASHTAGS).optional(),
    mentionedUserIds: z
      .array(z.string().trim().refine(isValidObjectId, { message: 'Invalid mentioned user ID.' }))
      .max(MAX_MENTIONS_PER_ITEM)
      .optional(),
    location: z.string().trim().max(MAX_LOCATION_LEN).nullable().optional(),
    visibility: z.nativeEnum(MomentVisibility).optional(),
    mediaOrientation: z.enum(['AUTO', 'VERTICAL', 'SQUARE', 'HORIZONTAL']).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update.',
  })

function normalizeHashtags(hashtags?: string[], caption?: string | null): string[] {
  const fromField = (hashtags ?? [])
    .map((t) => t.replace(/^#/, '').trim())
    .filter((t) => t.length >= 2 && t.length <= 30)
  const fromCaption = caption
    ? Array.from(caption.matchAll(/#([a-zA-Z0-9_]{2,30})/g)).map((m) => m[1])
    : []
  return Array.from(new Set([...fromField, ...fromCaption])).slice(0, MAX_HASHTAGS)
}

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(`${createdAt.toISOString()}|${id}`, 'utf8').toString('base64url')
}

function decodeCursor(raw?: string): { createdAt: Date; id: string } | null {
  if (!raw) return null
  try {
    const decoded = Buffer.from(raw.trim(), 'base64url').toString('utf8')
    const sep = decoded.indexOf('|')
    if (sep <= 0) return null
    const datePart = decoded.slice(0, sep)
    const idPart = decoded.slice(sep + 1)
    const createdAt = new Date(datePart)
    if (Number.isNaN(createdAt.getTime()) || !isValidObjectId(idPart)) return null
    return { createdAt, id: idPart }
  } catch {
    return null
  }
}

async function getOptionalViewerId(request: FastifyRequest): Promise<string | null> {
  const auth = request.headers.authorization
  if (auth && auth.startsWith('Bearer ')) {
    try {
      const decoded = await request.jwtVerify<{ sub: string }>()
      return decoded?.sub && isValidObjectId(decoded.sub) ? decoded.sub : null
    } catch {
      return null
    }
  }
  return null
}

async function requireActiveUser(request: FastifyRequest) {
  let decoded: { sub: string }
  try {
    decoded = await request.jwtVerify<{ sub: string }>()
  } catch {
    return null
  }
  if (!decoded?.sub || !isValidObjectId(decoded.sub)) return null
  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
    select: { id: true, name: true, avatarUrl: true, officialTier: true, isBanned: true },
  })
  if (!user || user.isBanned) return null
  return user
}

async function getViewerFilterContext(viewerId: string | null) {
  if (!viewerId) {
    return {
      blockedUserIds: [] as string[],
      hiddenMomentIds: [] as string[],
      followingIds: [] as string[],
    }
  }

  const [blocks, hidden, follows] = await Promise.all([
    prisma.userBlock.findMany({
      where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
      select: { blockerId: true, blockedId: true },
    }),
    prisma.hiddenMoment.findMany({
      where: { userId: viewerId },
      select: { momentId: true },
    }),
    prisma.userFollow.findMany({
      where: { followerId: viewerId },
      select: { followingId: true },
    }),
  ])

  const blockedSet = new Set<string>()
  for (const b of blocks) {
    if (b.blockerId !== viewerId) blockedSet.add(b.blockerId)
    if (b.blockedId !== viewerId) blockedSet.add(b.blockedId)
  }

  return {
    blockedUserIds: Array.from(blockedSet),
    hiddenMomentIds: hidden.map((h) => h.momentId),
    followingIds: follows.map((f) => f.followingId),
  }
}

type MomentRowWithAuthor = {
  id: string
  authorId: string
  caption: string | null
  media: Array<{
    mediaId: string | null
    kind: MomentMediaKind
    url: string
    thumbnailUrl: string | null
    publicId: string | null
    width: number | null
    height: number | null
    durationSec: number | null
    position: number
  }>
  hashtags: string[]
  mentionedUserIds: string[]
  location: string | null
  visibility: MomentVisibility
  mediaOrientation?: string | null
  likesCount: number
  commentsCount: number
  sharesCount: number
  createdAt: Date
  updatedAt: Date
  author: {
    id: string
    numericId: number
    name: string
    avatarUrl: string | null
    officialTier: string
    isHost?: boolean
  }
}

function resolveMomentMediaUrlsForViewer(m: MomentRowWithAuthor['media'][number]): {
  url: string
  thumbnailUrl: string | null
} {
  const isCloudinaryMomentAsset =
    Boolean(m.publicId && m.publicId.startsWith('ochat/moments/')) &&
    isCloudinaryConfigured()

  if (isCloudinaryMomentAsset && m.publicId) {
    const resourceType = m.kind === MomentMediaKind.VIDEO ? 'video' : 'image'
    const signedUrl = buildOptimizedCloudinaryUrl(m.publicId, {
      resourceType,
      deliveryType: 'authenticated',
      signed: true,
      ...(resourceType === 'image' ? { width: 1080, crop: 'limit' as const } : {}),
    })
    const signedThumb =
      resourceType === 'image'
        ? buildOptimizedCloudinaryUrl(m.publicId, {
            resourceType: 'image',
            deliveryType: 'authenticated',
            signed: true,
            width: 480,
            crop: 'limit',
          })
        : sanitizePublicMediaUrl(m.thumbnailUrl) ?? m.thumbnailUrl
    return { url: signedUrl, thumbnailUrl: signedThumb }
  }

  return {
    url: sanitizePublicMediaUrl(m.url) ?? m.url,
    thumbnailUrl: sanitizePublicMediaUrl(m.thumbnailUrl) ?? m.thumbnailUrl,
  }
}

function serializeMoment(row: MomentRowWithAuthor, likedSet: Set<string>) {
  return {
    id: row.id,
    authorId: row.authorId,
    author: {
      id: row.author.id,
      numericId: row.author.numericId,
      name: row.author.name,
      avatarUrl: sanitizePublicMediaUrl(row.author.avatarUrl),
      officialTier: row.author.officialTier,
      isVerified: row.author.officialTier !== 'NONE' || Boolean(row.author.isHost),
    },
    caption: row.caption ?? '',
    media: [...row.media]
      .sort((a, b) => a.position - b.position)
      .map((m) => {
        const resolved = resolveMomentMediaUrlsForViewer(m)
        return {
          mediaId: m.mediaId,
          kind: m.kind,
          url: resolved.url,
          thumbnailUrl: resolved.thumbnailUrl,
          width: m.width,
          height: m.height,
          durationSec: m.durationSec,
          position: m.position,
        }
      }),
    hashtags: row.hashtags,
    mentionedUserIds: row.mentionedUserIds,
    location: row.location,
    visibility: row.visibility,
    mediaOrientation: (row.mediaOrientation as 'AUTO' | 'VERTICAL' | 'SQUARE' | 'HORIZONTAL') ?? 'AUTO',
    likesCount: Math.max(0, row.likesCount),
    commentsCount: Math.max(0, row.commentsCount),
    sharesCount: Math.max(0, row.sharesCount),
    isLiked: likedSet.has(row.id),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

async function getLikedMomentSet(viewerId: string | null, momentIds: string[]): Promise<Set<string>> {
  if (!viewerId || momentIds.length === 0) return new Set()
  const rows = await prisma.momentLike.findMany({
    where: { userId: viewerId, momentId: { in: momentIds } },
    select: { momentId: true },
  })
  return new Set(rows.map((r) => r.momentId))
}

const momentIncludeAuthor = {
  author: {
    select: {
      id: true,
      numericId: true,
      name: true,
      avatarUrl: true,
      officialTier: true,
      isHost: true,
    },
  },
} as const

function validateMediaCounts(items: Array<{ kind: MomentMediaKind }>): string | null {
  let images = 0
  let videos = 0
  for (const item of items) {
    if (item.kind === MomentMediaKind.VIDEO) videos++
    else images++
  }
  if (images > MOMENT_MEDIA_LIMITS.maxImagesPerMoment) {
    return `Maximum ${MOMENT_MEDIA_LIMITS.maxImagesPerMoment} images per Moment.`
  }
  if (videos > MOMENT_MEDIA_LIMITS.maxVideosPerMoment) {
    return `Maximum ${MOMENT_MEDIA_LIMITS.maxVideosPerMoment} video per Moment.`
  }
  if (items.length > MOMENT_MEDIA_LIMITS.maxTotalMediaPerMoment) {
    return `Maximum ${MOMENT_MEDIA_LIMITS.maxTotalMediaPerMoment} total media items per Moment.`
  }
  return null
}

function buildAssetUrls(mediaId: string, hasThumbnail: boolean) {
  return {
    url: `/api/v1/moments/media/${mediaId}`,
    thumbnailUrl: hasThumbnail ? `/api/v1/moments/media/${mediaId}/thumbnail` : null,
  }
}

async function resolveAssetsForAttach(userId: string, mediaIds: string[], allowMomentId?: string) {
  const uniqueIds = Array.from(new Set(mediaIds))
  if (uniqueIds.length !== mediaIds.length) {
    throw new Error('Duplicate mediaId in request.')
  }

  const assets = await prisma.momentMediaAsset.findMany({
    where: { id: { in: uniqueIds } },
  })
  if (assets.length !== uniqueIds.length) {
    throw new Error('One or more uploaded media assets were not found.')
  }

  const now = new Date()
  const byId = new Map(assets.map((a) => [a.id, a]))
  const orderedAssets = uniqueIds.map((id) => byId.get(id)!)

  for (const asset of orderedAssets) {
    if (asset.uploaderId !== userId) {
      throw new Error('FORBIDDEN_MEDIA_OWNERSHIP')
    }
    const isPendingValid =
      asset.status === MomentAssetStatus.PENDING &&
      (!asset.expiresAt || asset.expiresAt > now)
    const isAlreadyOnSameMoment =
      allowMomentId &&
      asset.status === MomentAssetStatus.ATTACHED &&
      asset.momentId === allowMomentId

    if (!isPendingValid && !isAlreadyOnSameMoment) {
      throw new Error('One or more media assets are expired or already attached.')
    }
  }

  const countErr = validateMediaCounts(orderedAssets)
  if (countErr) throw new Error(countErr)

  return orderedAssets.map((asset, idx) => {
    const urls = buildAssetUrls(asset.id, Boolean(asset.thumbnailRef))
    return {
      mediaId: asset.id,
      kind: asset.kind,
      url: urls.url,
      thumbnailUrl: urls.thumbnailUrl,
      publicId: asset.storageRef,
      width: asset.width,
      height: asset.height,
      durationSec: asset.durationSec,
      position: idx,
    }
  })
}

async function canViewerAccessMediaAsset(
  asset: {
    id: string
    uploaderId: string
    momentId: string | null
    status: MomentAssetStatus
  },
  viewerId: string | null,
): Promise<{ allowed: boolean; isPublic: boolean }> {
  if (asset.status === MomentAssetStatus.DELETED || asset.status === MomentAssetStatus.FAILED) {
    return { allowed: false, isPublic: false }
  }

  // Unpublished PENDING media is accessible only by its uploader
  if (asset.status === MomentAssetStatus.PENDING || !asset.momentId) {
    return {
      allowed: Boolean(viewerId && viewerId === asset.uploaderId),
      isPublic: false,
    }
  }

  const moment = await prisma.moment.findUnique({
    where: { id: asset.momentId },
    select: {
      id: true,
      authorId: true,
      visibility: true,
      isDeleted: true,
      author: { select: { isBanned: true } },
    },
  })

  if (!moment || moment.isDeleted || moment.author.isBanned) {
    return { allowed: false, isPublic: false }
  }

  if (viewerId) {
    const [block, hidden] = await Promise.all([
      prisma.userBlock.findFirst({
        where: {
          OR: [
            { blockerId: viewerId, blockedId: moment.authorId },
            { blockerId: moment.authorId, blockedId: viewerId },
          ],
        },
        select: { id: true },
      }),
      prisma.hiddenMoment.findUnique({
        where: { userId_momentId: { userId: viewerId, momentId: moment.id } },
        select: { id: true },
      }),
    ])
    if (block || hidden) {
      return { allowed: false, isPublic: false }
    }
  }

  if (moment.visibility === MomentVisibility.PUBLIC) {
    return { allowed: true, isPublic: true }
  }

  // FOLLOWERS visibility
  if (!viewerId) return { allowed: false, isPublic: false }
  if (viewerId === moment.authorId) return { allowed: true, isPublic: false }

  const follow = await prisma.userFollow.findUnique({
    where: {
      followerId_followingId: { followerId: viewerId, followingId: moment.authorId },
    },
    select: { id: true },
  })
  return { allowed: Boolean(follow), isPublic: false }
}

function parseByteRange(
  rangeHeader: string | undefined,
  totalSize: number,
): { start: number; end: number } | 'invalid' | null {
  if (!rangeHeader) return null
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim())
  if (!match) return 'invalid'

  const [, startStr, endStr] = match
  let start: number
  let end: number

  if (!startStr && !endStr) return 'invalid'
  if (!startStr) {
    const suffix = Number.parseInt(endStr, 10)
    if (!Number.isFinite(suffix) || suffix <= 0) return 'invalid'
    start = Math.max(0, totalSize - suffix)
    end = totalSize - 1
  } else {
    start = Number.parseInt(startStr, 10)
    end = endStr ? Number.parseInt(endStr, 10) : totalSize - 1
  }

  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= totalSize) {
    return 'invalid'
  }
  return { start, end: Math.min(end, totalSize - 1) }
}

const MEDIA_ACCESS_TOKEN_TTL_SEC = 5 * 60

async function getMediaViewerId(
  request: FastifyRequest,
  mediaId: string,
): Promise<{ viewerId: string | null; tokenError?: string }> {
  const headerViewer = await getOptionalViewerId(request)
  if (headerViewer) return { viewerId: headerViewer }

  const rawToken =
    request.query && typeof request.query === 'object' && 'mt' in request.query
      ? String((request.query as { mt?: unknown }).mt ?? '').trim()
      : ''
  if (!rawToken) return { viewerId: null }

  try {
    const decoded = request.server.jwt.verify<{
      sub?: string
      mediaId?: string
      purpose?: string
    }>(rawToken)
    if (
      decoded?.purpose === 'moment-media' &&
      decoded.mediaId === mediaId &&
      decoded.sub &&
      isValidObjectId(decoded.sub)
    ) {
      return { viewerId: decoded.sub }
    }
    return { viewerId: null, tokenError: 'Invalid media access token scope.' }
  } catch {
    return { viewerId: null, tokenError: 'Expired or invalid media access token.' }
  }
}

export async function momentsRoutes(app: FastifyInstance) {
  // 0A. Upload Moments Media (GridFS via provider abstraction)
  app.post(
    '/api/v1/moments/media',
    {
      config: {
        rateLimit: {
          max: MOMENT_MEDIA_LIMITS.uploadRateLimitMax,
          timeWindow: MOMENT_MEDIA_LIMITS.uploadRateLimitWindow,
        },
      },
    },
    async (request, reply) => {
      const user = await requireActiveUser(request)
      if (!user) {
        return reply.code(401).send({ error: 'Unauthorized' })
      }

      const imageStorage = getMomentStorageProvider(
        isCloudinaryImageUploadRequired() ? 'cloudinary' : env.MOMENTS_STORAGE_PROVIDER,
      )
      const videoStorage = getMomentStorageProvider(env.MOMENTS_STORAGE_PROVIDER)
      const createdAssetIds: string[] = []
      const tempFilesToClean: string[] = []

      type QueuedPart =
        | { kind: 'IMAGE'; mimeType: string; buffer: Buffer; filename: string }
        | { kind: 'VIDEO'; mimeType: string; tempPath: string; sizeBytes: number; filename: string }

      const queued: QueuedPart[] = []
      let imageCount = 0
      let videoCount = 0

      try {
        const parts = request.parts({
          limits: {
            files: MOMENT_MEDIA_LIMITS.maxTotalMediaPerMoment,
            fileSize: MOMENT_MEDIA_LIMITS.maxVideoBytes,
          },
        })

        for await (const part of parts) {
          if (part.type !== 'file') continue

          if (ALLOWED_MOMENT_IMAGE_MIMES.has(part.mimetype)) {
            imageCount++
            if (imageCount > MOMENT_MEDIA_LIMITS.maxImagesPerMoment) {
              return reply.code(400).send({
                error: `Maximum ${MOMENT_MEDIA_LIMITS.maxImagesPerMoment} images per upload.`,
              })
            }
            const buf = await part.toBuffer()
            if (buf.length > MOMENT_MEDIA_LIMITS.maxImageBytes) {
              return reply.code(400).send({ error: 'Each image must be 5 MB or smaller.' })
            }
            queued.push({
              kind: 'IMAGE',
              mimeType: part.mimetype,
              buffer: buf,
              filename: part.filename || `image-${imageCount}`,
            })
          } else if (ALLOWED_MOMENT_VIDEO_MIMES.has(part.mimetype)) {
            videoCount++
            if (videoCount > MOMENT_MEDIA_LIMITS.maxVideosPerMoment) {
              return reply.code(400).send({
                error: `Maximum ${MOMENT_MEDIA_LIMITS.maxVideosPerMoment} video per upload.`,
              })
            }
            const tempPath = path.join(os.tmpdir(), `ochat-vid-${crypto.randomUUID()}`)
            tempFilesToClean.push(tempPath)

            let sizeBytes = 0
            await new Promise<void>((resolve, reject) => {
              const ws = fs.createWriteStream(tempPath)
              part.file.on('data', (chunk: Buffer) => {
                sizeBytes += chunk.length
                if (sizeBytes > MOMENT_MEDIA_LIMITS.maxVideoBytes) {
                  part.file.destroy(new Error('Video exceeds 20 MB limit.'))
                  ws.destroy()
                }
              })
              part.file.on('error', reject)
              ws.on('error', reject)
              ws.on('finish', resolve)
              part.file.pipe(ws)
            })

            if (part.file.truncated || sizeBytes > MOMENT_MEDIA_LIMITS.maxVideoBytes) {
              return reply.code(400).send({ error: 'Video must be 20 MB or smaller.' })
            }

            queued.push({
              kind: 'VIDEO',
              mimeType: part.mimetype,
              tempPath,
              sizeBytes,
              filename: part.filename || 'video.mp4',
            })
          } else {
            // Drain unsupported stream before failing
            await part.toBuffer().catch(() => {})
            return reply.code(400).send({
              error: `Unsupported media format (${part.mimetype}).`,
            })
          }
        }

        if (queued.length === 0) {
          return reply.code(400).send({ error: 'At least one image or video file is required.' })
        }

        // Fail clearly before processing/uploading when Cloudinary is required for images
        if (queued.some((q) => q.kind === 'IMAGE') && imageStorage.provider === MomentStorageProvider.CLOUDINARY) {
          requireCloudinary()
        }
        if (queued.some((q) => q.kind === 'VIDEO') && videoStorage.provider === MomentStorageProvider.CLOUDINARY) {
          requireCloudinary()
        }

        const expiresAt = new Date(Date.now() + MOMENT_MEDIA_LIMITS.pendingMediaTtlMs)
        const results: Array<{
          mediaId: string
          kind: MomentMediaKind
          url: string
          thumbnailUrl: string | null
          mimeType: string
          sizeBytes: number
          width: number
          height: number
          durationSec: number | null
          position: number
        }> = new Array(queued.length)

        // Process and upload with bounded concurrency
        let cursorIdx = 0
        const workerCount = Math.min(MOMENT_MEDIA_LIMITS.maxUploadConcurrency, queued.length)

        await Promise.all(
          Array.from({ length: workerCount }, async () => {
            while (cursorIdx < queued.length) {
              const idx = cursorIdx++
              const item = queued[idx]

              if (item.kind === 'IMAGE') {
                const processed = await processMomentImage(item.buffer, item.mimeType)
                const shouldStoreSeparateThumb =
                  imageStorage.provider !== MomentStorageProvider.CLOUDINARY &&
                  Boolean(processed.thumbnailBuffer)

                const [stored, thumbStored] = await Promise.all([
                  imageStorage.uploadBuffer(processed.buffer, {
                    filename: `moment-${user.id}-${idx}.webp`,
                    contentType: processed.mimeType,
                    metadata: { uploaderId: user.id, kind: 'IMAGE' },
                  }),
                  shouldStoreSeparateThumb && processed.thumbnailBuffer
                    ? imageStorage.uploadBuffer(processed.thumbnailBuffer, {
                        filename: `moment-thumb-${user.id}-${idx}.webp`,
                        contentType: 'image/webp',
                        metadata: { uploaderId: user.id, kind: 'IMAGE_THUMB' },
                      })
                    : Promise.resolve(null),
                ])

                const thumbnailRef: string | null = thumbStored?.storageRef ?? null

                const asset = await prisma.momentMediaAsset.create({
                  data: {
                    provider: imageStorage.provider,
                    storageRef: stored.storageRef,
                    thumbnailRef,
                    uploaderId: user.id,
                    kind: MomentMediaKind.IMAGE,
                    mimeType: processed.mimeType,
                    sizeBytes: processed.sizeBytes,
                    width: processed.width,
                    height: processed.height,
                    status: MomentAssetStatus.PENDING,
                    expiresAt,
                  },
                })
                createdAssetIds.push(asset.id)
                const urls = buildAssetUrls(asset.id, Boolean(thumbnailRef))
                results[idx] = {
                  mediaId: asset.id,
                  kind: MomentMediaKind.IMAGE,
                  url: urls.url,
                  thumbnailUrl: urls.thumbnailUrl,
                  mimeType: asset.mimeType,
                  sizeBytes: asset.sizeBytes,
                  width: processed.width,
                  height: processed.height,
                  durationSec: null,
                  position: idx,
                }
              } else {
                const processed = await processMomentVideoFile(
                  item.tempPath,
                  item.sizeBytes,
                  item.mimeType,
                )
                try {
                  const stored = await videoStorage.uploadStream(
                    fs.createReadStream(processed.tempVideoPath),
                    {
                      filename: `moment-vid-${user.id}-${idx}`,
                      contentType: processed.mimeType,
                      metadata: { uploaderId: user.id, kind: 'VIDEO' },
                    },
                  )

                  let thumbnailRef: string | null = null
                  if (processed.thumbnailBuffer) {
                    const thumbStored = await videoStorage.uploadBuffer(processed.thumbnailBuffer, {
                      filename: `moment-vthumb-${user.id}-${idx}.webp`,
                      contentType: 'image/webp',
                      metadata: { uploaderId: user.id, kind: 'VIDEO_THUMB' },
                    })
                    thumbnailRef = thumbStored.storageRef
                  }

                  const asset = await prisma.momentMediaAsset.create({
                    data: {
                      provider: videoStorage.provider,
                      storageRef: stored.storageRef,
                      thumbnailRef,
                      uploaderId: user.id,
                      kind: MomentMediaKind.VIDEO,
                      mimeType: processed.mimeType,
                      sizeBytes: processed.sizeBytes,
                      width: processed.width,
                      height: processed.height,
                      durationSec: processed.durationSec,
                      status: MomentAssetStatus.PENDING,
                      expiresAt,
                    },
                  })
                  createdAssetIds.push(asset.id)
                  const urls = buildAssetUrls(asset.id, Boolean(thumbnailRef))
                  results[idx] = {
                    mediaId: asset.id,
                    kind: MomentMediaKind.VIDEO,
                    url: urls.url,
                    thumbnailUrl: urls.thumbnailUrl,
                    mimeType: asset.mimeType,
                    sizeBytes: asset.sizeBytes,
                    width: processed.width,
                    height: processed.height,
                    durationSec: processed.durationSec,
                    position: idx,
                  }
                } finally {
                  await processed.cleanup()
                }
              }
            }
          }),
        )

        return reply.code(201).send({ media: results })
      } catch (err) {
        // Atomic batch rollback for any partial uploads
        for (const assetId of createdAssetIds) {
          await cleanupAssetImmediate(assetId).catch(() => {})
        }
        if (err instanceof CloudinaryConfigError) {
          return reply.code(err.statusCode).send({ error: err.message })
        }
        const message = err instanceof Error ? err.message : 'Media upload failed.'
        return reply.code(400).send({ error: message })
      } finally {
        for (const p of tempFilesToClean) {
          await fsp.unlink(p).catch(() => {})
        }
      }
    },
  )

  // 0B. Deliver Moment Media (Range requests + privacy + block enforcement)
  app.get<{ Params: { mediaId: string } }>(
    '/api/v1/moments/media/:mediaId',
    async (request, reply) => {
      const mediaId = request.params.mediaId.trim()
      if (!isValidObjectId(mediaId)) {
        return reply.code(400).send({ error: 'Invalid media ID.' })
      }

      const asset = await prisma.momentMediaAsset.findUnique({ where: { id: mediaId } })
      if (!asset) {
        return reply.code(404).send({ error: 'Media not found.' })
      }

      const { viewerId, tokenError } = await getMediaViewerId(request, mediaId)
      if (tokenError) {
        return reply.code(403).send({ error: tokenError })
      }
      const access = await canViewerAccessMediaAsset(asset, viewerId)
      if (!access.allowed) {
        return reply.code(viewerId ? 403 : 404).send({ error: 'Media unavailable.' })
      }

      const storage = getMomentStorageProvider(asset.provider)
      if (asset.provider === MomentStorageProvider.CLOUDINARY && storage.getSignedDeliveryUrl) {
        const resourceType = asset.kind === MomentMediaKind.VIDEO ? 'video' : 'image'
        const signedUrl = storage.getSignedDeliveryUrl(asset.storageRef, { resourceType })
        reply.header('Cache-Control', 'private, no-store')
        reply.header('Referrer-Policy', 'no-referrer')
        return reply.code(302).redirect(signedUrl)
      }

      const meta = await storage.getMetadata(asset.storageRef)
      if (!meta) {
        return reply.code(404).send({ error: 'Media file not found in storage.' })
      }

      // Immediate reauthorization on every media request so block/visibility changes take effect at once
      const cacheControl = 'private, no-store'

      const rangeHeader = request.headers.range
      const parsedRange = parseByteRange(rangeHeader, meta.sizeBytes)
      if (parsedRange === 'invalid') {
        return reply
          .code(416)
          .header('Content-Range', `bytes */${meta.sizeBytes}`)
          .send()
      }

      reply.header('Accept-Ranges', 'bytes')
      reply.header('Content-Type', asset.mimeType || meta.contentType)
      reply.header('Cache-Control', cacheControl)
      reply.header('Referrer-Policy', 'no-referrer')
      reply.header('X-Content-Type-Options', 'nosniff')

      if (parsedRange) {
        const chunkLen = parsedRange.end - parsedRange.start + 1
        reply
          .code(206)
          .header('Content-Range', `bytes ${parsedRange.start}-${parsedRange.end}/${meta.sizeBytes}`)
          .header('Content-Length', String(chunkLen))
        return reply.send(storage.openDownloadStream(asset.storageRef, parsedRange))
      }

      reply.header('Content-Length', String(meta.sizeBytes))
      return reply.send(storage.openDownloadStream(asset.storageRef))
    },
  )

  // 0C. Deliver Moment Media Thumbnail
  app.get<{ Params: { mediaId: string } }>(
    '/api/v1/moments/media/:mediaId/thumbnail',
    async (request, reply) => {
      const mediaId = request.params.mediaId.trim()
      if (!isValidObjectId(mediaId)) {
        return reply.code(400).send({ error: 'Invalid media ID.' })
      }

      const asset = await prisma.momentMediaAsset.findUnique({ where: { id: mediaId } })
      if (!asset) {
        return reply.code(404).send({ error: 'Thumbnail not found.' })
      }

      const { viewerId, tokenError } = await getMediaViewerId(request, mediaId)
      if (tokenError) {
        return reply.code(403).send({ error: tokenError })
      }
      const access = await canViewerAccessMediaAsset(asset, viewerId)
      if (!access.allowed) {
        return reply.code(viewerId ? 403 : 404).send({ error: 'Thumbnail unavailable.' })
      }

      const ref = asset.thumbnailRef ?? asset.storageRef
      const storage = getMomentStorageProvider(asset.provider)
      if (asset.provider === MomentStorageProvider.CLOUDINARY && storage.getSignedDeliveryUrl) {
        const resourceType = asset.thumbnailRef
          ? 'image'
          : asset.kind === MomentMediaKind.VIDEO
            ? 'video'
            : 'image'
        const signedUrl = storage.getSignedDeliveryUrl(ref, {
          resourceType,
          width: asset.thumbnailRef ? 480 : undefined,
          crop: asset.thumbnailRef ? 'limit' : undefined,
        })
        reply.header('Cache-Control', 'private, no-store')
        reply.header('Referrer-Policy', 'no-referrer')
        return reply.code(302).redirect(signedUrl)
      }

      const meta = await storage.getMetadata(ref)
      if (!meta) {
        return reply.code(404).send({ error: 'Thumbnail not found in storage.' })
      }

      reply.header('Content-Type', asset.thumbnailRef ? 'image/webp' : asset.mimeType)
      reply.header('Content-Length', String(meta.sizeBytes))
      reply.header('Cache-Control', 'private, no-store')
      reply.header('Referrer-Policy', 'no-referrer')
      reply.header('X-Content-Type-Options', 'nosniff')
      return reply.send(storage.openDownloadStream(ref))
    },
  )

  // 0D. Issue short-lived, media-scoped signed access tokens for browser <img>/<video>
  app.post('/api/v1/moments/media/access-tokens', async (request, reply) => {
    const user = await requireActiveUser(request)
    if (!user) return reply.code(401).send({ error: 'Unauthorized' })

    const parsed = z
      .object({
        mediaIds: z
          .array(z.string().trim().refine(isValidObjectId, { message: 'Invalid mediaId.' }))
          .min(1)
          .max(30),
      })
      .safeParse(request.body)

    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message ?? 'Invalid mediaIds payload.',
      })
    }

    const uniqueIds = Array.from(new Set(parsed.data.mediaIds))
    const tokens: Record<string, string> = {}
    for (const mediaId of uniqueIds) {
      tokens[mediaId] = app.jwt.sign(
        { sub: user.id, mediaId, purpose: 'moment-media' },
        { expiresIn: MEDIA_ACCESS_TOKEN_TTL_SEC },
      )
    }

    return reply.send({
      tokens,
      expiresAt: new Date(Date.now() + MEDIA_ACCESS_TOKEN_TTL_SEC * 1000).toISOString(),
    })
  })

  // 1. Create Moment (unlimited posts per user, atomically attaches mediaIds)
  app.post('/api/v1/moments', async (request, reply) => {
    const user = await requireActiveUser(request)
    if (!user) {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const parsed = createMomentSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message || 'Invalid Moment payload.',
      })
    }

    const { caption, mediaIds, media, hashtags, mentionedUserIds, location, visibility, mediaOrientation } = parsed.data

    let resolvedMedia: Array<{
      mediaId: string | null
      kind: MomentMediaKind
      url: string
      thumbnailUrl: string | null
      publicId: string | null
      width: number | null
      height: number | null
      durationSec: number | null
      position: number
    }> = []

    if (mediaIds && mediaIds.length > 0) {
      try {
        resolvedMedia = await resolveAssetsForAttach(user.id, mediaIds)
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Invalid media references.'
        if (msg === 'FORBIDDEN_MEDIA_OWNERSHIP') {
          return reply.code(403).send({ error: 'You cannot attach media uploaded by another user.' })
        }
        return reply.code(400).send({ error: msg })
      }
    } else if (media && media.length > 0) {
      const countErr = validateMediaCounts(media)
      if (countErr) return reply.code(400).send({ error: countErr })
      resolvedMedia = media.map((item, idx) => ({
        mediaId: item.mediaId ?? null,
        kind: item.kind,
        url: item.url,
        thumbnailUrl: item.thumbnailUrl ?? null,
        publicId: item.publicId ?? null,
        width: item.width ?? null,
        height: item.height ?? null,
        durationSec: item.durationSec ?? null,
        position: item.position ?? idx,
      }))
    }

    const resolvedMentionIds = await resolveEligibleMentionUserIds({
      actorId: user.id,
      momentAuthorId: user.id,
      visibility,
      explicitUserIds: mentionedUserIds,
      text: caption,
    })

    const createdNotifs: CreatedNotificationRecord[] = []
    const created = await prisma.$transaction(async (tx) => {
      const doc = await tx.moment.create({
        data: {
          authorId: user.id,
          caption: caption?.trim() || null,
          media: resolvedMedia,
          hashtags: normalizeHashtags(hashtags, caption),
          mentionedUserIds: resolvedMentionIds,
          location: location?.trim() || null,
          visibility,
          mediaOrientation,
        },
        include: momentIncludeAuthor,
      })

      if (mediaIds && mediaIds.length > 0) {
        const attached = await tx.momentMediaAsset.updateMany({
          where: {
            id: { in: mediaIds },
            uploaderId: user.id,
            status: MomentAssetStatus.PENDING,
          },
          data: {
            status: MomentAssetStatus.ATTACHED,
            momentId: doc.id,
            expiresAt: null,
          },
        })
        if (attached.count !== mediaIds.length) {
          throw new Error('MEDIA_ATTACH_CONFLICT')
        }
      }

      const preview = buildNotificationPreview(doc.caption)
      for (const uid of resolvedMentionIds) {
        const n = await createNotificationInTx(tx, {
          recipientId: uid,
          actorId: user.id,
          kind: NotificationKind.MOMENT_MENTION,
          momentId: doc.id,
          preview,
          dedupeKey: `mention:moment:${doc.id}:${uid}`,
        })
        if (n) createdNotifs.push(n)
      }

      return doc
    }).catch((err) => {
      if (err instanceof Error && err.message === 'MEDIA_ATTACH_CONFLICT') {
        return null
      }
      throw err
    })

    if (!created) {
      return reply.code(409).send({ error: 'Media attachment conflict. Please retry.' })
    }

    if (createdNotifs.length > 0) {
      void dispatchNotificationsAfterCommit(createdNotifs)
    }

    return reply.code(201).send({ moment: serializeMoment(created, new Set()) })
  })

  // 2. Global Chronological Feed (newest-first, stable (createdAt, id) cursor, tab=for_you|following)
  app.get<{ Querystring: { cursor?: string; limit?: string; tab?: string } }>(
    '/api/v1/moments/feed',
    async (request, reply) => {
      const viewerId = await getOptionalViewerId(request)
      const cursor = decodeCursor(request.query.cursor)
      if (request.query.cursor && !cursor) {
        return reply.code(400).send({ error: 'Invalid cursor.' })
      }

      const tab = request.query.tab === 'following' ? 'following' : 'for_you'
      const rawLimit = Number.parseInt(request.query.limit ?? String(DEFAULT_FEED_LIMIT), 10)
      const limit = Number.isFinite(rawLimit)
        ? Math.min(Math.max(rawLimit, 1), MAX_FEED_LIMIT)
        : DEFAULT_FEED_LIMIT

      const { blockedUserIds, hiddenMomentIds, followingIds } = await getViewerFilterContext(viewerId)

      if (tab === 'following' && (!viewerId || followingIds.length === 0)) {
        return reply.send({ moments: [], nextCursor: null })
      }

      const visibilityFilter = viewerId
        ? {
            OR: [
              { visibility: MomentVisibility.PUBLIC },
              { visibility: MomentVisibility.FOLLOWERS, authorId: { in: [viewerId, ...followingIds] } },
            ],
          }
        : { visibility: MomentVisibility.PUBLIC }

      const andConditions: Record<string, unknown>[] = [
        { isDeleted: false },
        { author: { isBanned: false } },
        visibilityFilter,
        ...(tab === 'following' ? [{ authorId: { in: followingIds } }] : []),
      ]

      if (blockedUserIds.length > 0) {
        andConditions.push({ authorId: { notIn: blockedUserIds } })
      }
      if (hiddenMomentIds.length > 0) {
        andConditions.push({ id: { notIn: hiddenMomentIds } })
      }
      if (cursor) {
        andConditions.push({
          OR: [
            { createdAt: { lt: cursor.createdAt } },
            { createdAt: cursor.createdAt, id: { lt: cursor.id } },
          ],
        })
      }

      const rows = await prisma.moment.findMany({
        where: { AND: andConditions },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        include: momentIncludeAuthor,
      })

      const hasMore = rows.length > limit
      const pageRows = hasMore ? rows.slice(0, limit) : rows
      const last = pageRows[pageRows.length - 1]
      const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null
      const likedSet = await getLikedMomentSet(
        viewerId,
        pageRows.map((r) => r.id),
      )

      return reply.send({
        moments: pageRows.map((r) => serializeMoment(r, likedSet)),
        nextCursor,
      })
    },
  )

  // 3. Profile Owner's Published Moments
  app.get<{
    Params: { userId: string }
    Querystring: { cursor?: string; limit?: string }
  }>('/api/v1/moments/user/:userId', async (request, reply) => {
    const targetUserId = request.params.userId.trim()
    if (!isValidObjectId(targetUserId)) {
      return reply.code(400).send({ error: 'Invalid user ID.' })
    }

    const viewerId = await getOptionalViewerId(request)
    const cursor = decodeCursor(request.query.cursor)
    if (request.query.cursor && !cursor) {
      return reply.code(400).send({ error: 'Invalid cursor.' })
    }

    const rawLimit = Number.parseInt(request.query.limit ?? String(DEFAULT_FEED_LIMIT), 10)
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(rawLimit, 1), MAX_FEED_LIMIT)
      : DEFAULT_FEED_LIMIT

    const targetUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, isBanned: true },
    })
    if (!targetUser || targetUser.isBanned) {
      return reply.code(404).send({ error: 'User not found.' })
    }

    const { blockedUserIds, hiddenMomentIds, followingIds } = await getViewerFilterContext(viewerId)
    if (blockedUserIds.includes(targetUserId)) {
      return reply.send({ moments: [], nextCursor: null })
    }

    const isSelf = viewerId === targetUserId
    const isFollower = isSelf || followingIds.includes(targetUserId)

    const andConditions: Record<string, unknown>[] = [
      { authorId: targetUserId },
      { isDeleted: false },
    ]
    if (!isFollower) {
      andConditions.push({ visibility: MomentVisibility.PUBLIC })
    }
    if (hiddenMomentIds.length > 0) {
      andConditions.push({ id: { notIn: hiddenMomentIds } })
    }
    if (cursor) {
      andConditions.push({
        OR: [
          { createdAt: { lt: cursor.createdAt } },
          { createdAt: cursor.createdAt, id: { lt: cursor.id } },
        ],
      })
    }

    const rows = await prisma.moment.findMany({
      where: { AND: andConditions },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: momentIncludeAuthor,
    })

    const hasMore = rows.length > limit
    const pageRows = hasMore ? rows.slice(0, limit) : rows
    const last = pageRows[pageRows.length - 1]
    const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null
    const likedSet = await getLikedMomentSet(
      viewerId,
      pageRows.map((r) => r.id),
    )

    return reply.send({
      moments: pageRows.map((r) => serializeMoment(r, likedSet)),
      nextCursor,
    })
  })

  // 4. Single Moment Detail
  app.get<{ Params: { id: string } }>('/api/v1/moments/:id', async (request, reply) => {
    const momentId = request.params.id.trim()
    if (!isValidObjectId(momentId)) {
      return reply.code(400).send({ error: 'Invalid Moment ID.' })
    }

    const viewerId = await getOptionalViewerId(request)
    const moment = await prisma.moment.findUnique({
      where: { id: momentId },
      include: {
        ...momentIncludeAuthor,
        author: {
          select: {
            id: true,
            numericId: true,
            name: true,
            avatarUrl: true,
            officialTier: true,
            isBanned: true,
          },
        },
      },
    })

    if (!moment || moment.isDeleted || moment.author.isBanned) {
      return reply.code(404).send({ error: 'Moment not found.' })
    }

    const { blockedUserIds, hiddenMomentIds, followingIds } = await getViewerFilterContext(viewerId)
    if (blockedUserIds.includes(moment.authorId) || hiddenMomentIds.includes(moment.id)) {
      return reply.code(404).send({ error: 'Moment not found.' })
    }

    if (moment.visibility === MomentVisibility.FOLLOWERS) {
      const canView =
        viewerId === moment.authorId || (viewerId ? followingIds.includes(moment.authorId) : false)
      if (!canView) {
        return reply.code(403).send({ error: 'This Moment is visible to followers only.' })
      }
    }

    const likedSet = await getLikedMomentSet(viewerId, [moment.id])
    return reply.send({ moment: serializeMoment(moment, likedSet) })
  })

  // 5. Update Moment (author-only; supports adding, removing & reordering mediaIds)
  app.patch<{ Params: { id: string } }>('/api/v1/moments/:id', async (request, reply) => {
    const user = await requireActiveUser(request)
    if (!user) {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const momentId = request.params.id.trim()
    if (!isValidObjectId(momentId)) {
      return reply.code(400).send({ error: 'Invalid Moment ID.' })
    }

    const parsed = updateMomentSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message || 'Invalid Moment update payload.',
      })
    }

    const existing = await prisma.moment.findUnique({ where: { id: momentId } })
    if (!existing || existing.isDeleted) {
      return reply.code(404).send({ error: 'Moment not found.' })
    }
    if (existing.authorId !== user.id) {
      return reply.code(403).send({ error: 'Only the author can edit this Moment.' })
    }

    const body = parsed.data
    const nextCaption = body.caption !== undefined ? body.caption : existing.caption

    let nextMedia:
      | Array<{
          mediaId: string | null
          kind: MomentMediaKind
          url: string
          thumbnailUrl: string | null
          publicId: string | null
          width: number | null
          height: number | null
          durationSec: number | null
          position: number
        }>
      | undefined
    let removedAssetIds: string[] = []
    let newlyAttachedIds: string[] = []

    if (body.mediaIds !== undefined) {
      try {
        nextMedia = await resolveAssetsForAttach(user.id, body.mediaIds, existing.id)
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Invalid media references.'
        if (msg === 'FORBIDDEN_MEDIA_OWNERSHIP') {
          return reply.code(403).send({ error: 'You cannot attach media uploaded by another user.' })
        }
        return reply.code(400).send({ error: msg })
      }
      const prevIds = existing.media.map((m) => m.mediaId).filter((id): id is string => Boolean(id))
      const nextSet = new Set(body.mediaIds)
      const prevSet = new Set(prevIds)
      removedAssetIds = prevIds.filter((id) => !nextSet.has(id))
      newlyAttachedIds = body.mediaIds.filter((id) => !prevSet.has(id))
    } else if (body.media !== undefined) {
      const countErr = validateMediaCounts(body.media)
      if (countErr) return reply.code(400).send({ error: countErr })
      nextMedia = body.media.map((item, idx) => ({
        mediaId: item.mediaId ?? null,
        kind: item.kind,
        url: item.url,
        thumbnailUrl: item.thumbnailUrl ?? null,
        publicId: item.publicId ?? null,
        width: item.width ?? null,
        height: item.height ?? null,
        durationSec: item.durationSec ?? null,
        position: item.position ?? idx,
      }))
    }

    const nextVisibility = body.visibility ?? existing.visibility
    const shouldRecomputeMentions =
      body.mentionedUserIds !== undefined || body.caption !== undefined
    const nextMentionIds = shouldRecomputeMentions
      ? await resolveEligibleMentionUserIds({
          actorId: user.id,
          momentAuthorId: existing.authorId,
          visibility: nextVisibility,
          explicitUserIds: body.mentionedUserIds ?? existing.mentionedUserIds,
          text: nextCaption,
        })
      : existing.mentionedUserIds

    const prevMentionSet = new Set(existing.mentionedUserIds)
    const newlyAddedMentions = nextMentionIds.filter((uid) => !prevMentionSet.has(uid))

    const createdEditNotifs: CreatedNotificationRecord[] = []
    const updated = await prisma.$transaction(async (tx) => {
      const doc = await tx.moment.update({
        where: { id: momentId },
        data: {
          ...(body.caption !== undefined ? { caption: body.caption?.trim() || null } : {}),
          ...(body.location !== undefined ? { location: body.location?.trim() || null } : {}),
          ...(body.visibility !== undefined ? { visibility: body.visibility } : {}),
          ...(body.mediaOrientation !== undefined ? { mediaOrientation: body.mediaOrientation } : {}),
          ...(body.hashtags !== undefined || body.caption !== undefined
            ? { hashtags: normalizeHashtags(body.hashtags ?? existing.hashtags, nextCaption) }
            : {}),
          ...(shouldRecomputeMentions ? { mentionedUserIds: nextMentionIds } : {}),
          ...(nextMedia !== undefined ? { media: nextMedia } : {}),
        },
        include: momentIncludeAuthor,
      })

      if (newlyAttachedIds.length > 0) {
        await tx.momentMediaAsset.updateMany({
          where: {
            id: { in: newlyAttachedIds },
            uploaderId: user.id,
            status: MomentAssetStatus.PENDING,
          },
          data: {
            status: MomentAssetStatus.ATTACHED,
            momentId: doc.id,
            expiresAt: null,
          },
        })
      }

      const preview = buildNotificationPreview(doc.caption)
      for (const uid of newlyAddedMentions) {
        const n = await createNotificationInTx(tx, {
          recipientId: uid,
          actorId: user.id,
          kind: NotificationKind.MOMENT_MENTION,
          momentId: doc.id,
          preview,
          dedupeKey: `mention:moment:${doc.id}:${uid}`,
        })
        if (n) createdEditNotifs.push(n)
      }

      return doc
    })

    if (createdEditNotifs.length > 0) {
      void dispatchNotificationsAfterCommit(createdEditNotifs)
    }

    // Schedule removed assets for cleanup ONLY after DB update succeeds
    if (removedAssetIds.length > 0) {
      await scheduleMomentMediaDeletion(existing.id, removedAssetIds, 0).catch(() => {})
    }

    const likedSet = await getLikedMomentSet(user.id, [updated.id])
    return reply.send({ moment: serializeMoment(updated, likedSet) })
  })

  // 6. Soft-Delete Moment (author or INTERNAL official moderator)
  app.delete<{ Params: { id: string } }>('/api/v1/moments/:id', async (request, reply) => {
    const user = await requireActiveUser(request)
    if (!user) {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const momentId = request.params.id.trim()
    if (!isValidObjectId(momentId)) {
      return reply.code(400).send({ error: 'Invalid Moment ID.' })
    }

    const existing = await prisma.moment.findUnique({ where: { id: momentId } })
    if (!existing || existing.isDeleted) {
      return reply.code(404).send({ error: 'Moment not found.' })
    }

    const isOwner = existing.authorId === user.id
    const isInternalModerator = user.officialTier === 'INTERNAL'
    if (!isOwner && !isInternalModerator) {
      return reply.code(403).send({ error: 'You do not have permission to delete this Moment.' })
    }

    await prisma.moment.update({
      where: { id: momentId },
      data: { isDeleted: true },
    })

    await scheduleMomentMediaDeletion(
      existing.id,
      undefined,
      MOMENT_MEDIA_LIMITS.softDeletedRetentionMs,
    ).catch(() => {})

    return reply.send({ deleted: true, id: momentId })
  })
}
