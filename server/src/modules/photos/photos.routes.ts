import type { FastifyInstance } from 'fastify'
import { z } from 'zod'

import { prisma } from '../../db/prisma.js'
import { deleteStoredPhoto, uploadPhotoToStorage } from './photo-storage.js'

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024 // 5 MB
export const MAX_PHOTOS_PER_USER = 6

const reorderSchema = z.object({
  photoIds: z.array(z.string().min(1)).min(1).max(MAX_PHOTOS_PER_USER),
})

export function serializePhoto(
  photo: {
    id: string
    url: string
    position: number
    likesCount: number
    likedByIds: string[]
    createdAt: Date
  },
  viewerUserId?: string,
) {
  return {
    id: photo.id,
    url: photo.url,
    position: photo.position,
    likesCount: photo.likesCount,
    likedByMe: viewerUserId ? photo.likedByIds.includes(viewerUserId) : false,
    createdAt: photo.createdAt.toISOString(),
  }
}

export async function photosRoutes(app: FastifyInstance) {
  // Upload a new profile photo (min 1 required in onboarding, max 6 per user)
  app.post('/api/v1/photos/upload', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const existingCount = await prisma.userPhoto.count({
      where: { userId: decoded.sub },
    })
    if (existingCount >= MAX_PHOTOS_PER_USER) {
      return reply.code(400).send({
        error: `You can upload up to ${MAX_PHOTOS_PER_USER} photos.`,
      })
    }

    let file
    try {
      file = await request.file()
    } catch {
      return reply.code(400).send({ error: 'Invalid multipart upload or file exceeds 5 MB limit.' })
    }

    if (!file) {
      return reply.code(400).send({ error: 'Photo file is required.' })
    }

    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return reply.code(400).send({
        error: 'Unsupported image format. Please upload a JPEG, PNG, WebP, or AVIF image.',
      })
    }

    const buffer = await file.toBuffer()
    if (buffer.length === 0) {
      return reply.code(400).send({ error: 'Uploaded file is empty.' })
    }
    if (buffer.length > MAX_PHOTO_BYTES) {
      return reply.code(400).send({ error: 'Photo must be 5 MB or smaller.' })
    }

    const host = request.headers.host
    const fallbackOrigin = host ? `${request.protocol}://${host}` : undefined

    const stored = await uploadPhotoToStorage({
      buffer,
      mimetype: file.mimetype,
      userId: decoded.sub,
      fallbackOrigin,
    })

    const created = await prisma.userPhoto.create({
      data: {
        userId: decoded.sub,
        url: stored.url,
        publicId: stored.publicId,
        position: existingCount,
      },
    })

    return reply.code(201).send({
      photo: serializePhoto(created, decoded.sub),
    })
  })

  // List current user's photos ordered by position
  app.get('/api/v1/photos/me', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const photos = await prisma.userPhoto.findMany({
      where: { userId: decoded.sub },
      orderBy: { position: 'asc' },
    })

    return reply.send({
      photos: photos.map((p) => serializePhoto(p, decoded.sub)),
    })
  })

  // Reorder user's photos (slot 0 = main hero left photo)
  app.patch('/api/v1/photos/reorder', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const parsed = reorderSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Validation failed',
        details: parsed.error.flatten().fieldErrors,
      })
    }

    const current = await prisma.userPhoto.findMany({
      where: { userId: decoded.sub },
      orderBy: { position: 'asc' },
    })

    const ownedMap = new Map(current.map((p) => [p.id, p]))
    const uniqueOrdered = Array.from(new Set(parsed.data.photoIds)).filter((id) => ownedMap.has(id))

    if (uniqueOrdered.length === 0) {
      return reply.code(400).send({ error: 'No valid photo IDs provided.' })
    }

    // Append any owned photos omitted from payload so none are lost
    for (const p of current) {
      if (!uniqueOrdered.includes(p.id)) {
        uniqueOrdered.push(p.id)
      }
    }

    await prisma.$transaction(
      uniqueOrdered.map((id, idx) =>
        prisma.userPhoto.update({
          where: { id },
          data: { position: idx },
        }),
      ),
    )

    const updated = await prisma.userPhoto.findMany({
      where: { userId: decoded.sub },
      orderBy: { position: 'asc' },
    })

    return reply.send({
      photos: updated.map((p) => serializePhoto(p, decoded.sub)),
    })
  })

  // Delete a photo (blocks deleting the last remaining photo)
  app.delete('/api/v1/photos/:photoId', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const { photoId } = request.params as { photoId: string }

    const current = await prisma.userPhoto.findMany({
      where: { userId: decoded.sub },
      orderBy: { position: 'asc' },
    })

    const target = current.find((p) => p.id === photoId)
    if (!target) {
      return reply.code(404).send({ error: 'Photo not found.' })
    }

    if (current.length <= 1) {
      return reply.code(400).send({
        error: 'At least one profile photo is required. Upload another photo before deleting this one.',
      })
    }

    await prisma.userPhoto.delete({ where: { id: target.id } })
    await deleteStoredPhoto(target.publicId)

    const remaining = current.filter((p) => p.id !== target.id)
    if (remaining.length > 0) {
      await prisma.$transaction(
        remaining.map((p, idx) =>
          prisma.userPhoto.update({
            where: { id: p.id },
            data: { position: idx },
          }),
        ),
      )
    }

    const refreshed = await prisma.userPhoto.findMany({
      where: { userId: decoded.sub },
      orderBy: { position: 'asc' },
    })

    return reply.send({
      photos: refreshed.map((p) => serializePhoto(p, decoded.sub)),
    })
  })

  // Toggle like on a profile photo (powers the floating heart button)
  app.post('/api/v1/photos/:photoId/like', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const { photoId } = request.params as { photoId: string }
    const photo = await prisma.userPhoto.findUnique({ where: { id: photoId } })
    if (!photo) {
      return reply.code(404).send({ error: 'Photo not found.' })
    }

    const alreadyLiked = photo.likedByIds.includes(decoded.sub)
    const nextLikedByIds = alreadyLiked
      ? photo.likedByIds.filter((id) => id !== decoded.sub)
      : [...photo.likedByIds, decoded.sub]

    const updated = await prisma.userPhoto.update({
      where: { id: photo.id },
      data: {
        likedByIds: nextLikedByIds,
        likesCount: nextLikedByIds.length,
      },
    })

    return reply.send({
      photo: serializePhoto(updated, decoded.sub),
    })
  })
}
