import type { FastifyInstance } from 'fastify'
import { z } from 'zod'

import { prisma } from '../../db/prisma.js'
import { isValidObjectId, requireActiveUser } from '../moments/moment-auth.js'
import {
  emitReadSyncEvents,
  getAuthoritativeUnreadCount,
  listUserNotifications,
} from './notification.service.js'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50
const MAX_BATCH_READ = 50

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
  cursor: z.string().trim().optional(),
  unreadOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
})

const batchReadSchema = z.object({
  notificationIds: z
    .array(z.string().trim().refine(isValidObjectId, { message: 'Invalid notification ID.' }))
    .min(1)
    .max(MAX_BATCH_READ),
})

const readAllSchema = z
  .object({
    before: z.string().datetime().optional(),
  })
  .optional()

function decodeCursor(raw?: string): { createdAt: Date; id: string } | null {
  if (!raw) return null
  try {
    const decoded = Buffer.from(raw.trim(), 'base64url').toString('utf8')
    const sep = decoded.indexOf('|')
    if (sep <= 0) return null
    const createdAt = new Date(decoded.slice(0, sep))
    const id = decoded.slice(sep + 1)
    if (Number.isNaN(createdAt.getTime()) || !isValidObjectId(id)) return null
    return { createdAt, id }
  } catch {
    return null
  }
}

export async function notificationsRoutes(app: FastifyInstance) {
  // 1. List notifications (newest-first, cursor-paginated, privacy-filtered)
  app.get('/api/v1/notifications', async (request, reply) => {
    const user = await requireActiveUser(request)
    if (!user) return reply.code(401).send({ error: 'Authentication required.' })

    const parsed = listQuerySchema.safeParse(request.query)
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message ?? 'Invalid query parameters.',
      })
    }

    const cursor = parsed.data.cursor ? decodeCursor(parsed.data.cursor) : null
    if (parsed.data.cursor && !cursor) {
      return reply.code(400).send({ error: 'Invalid pagination cursor.' })
    }

    const result = await listUserNotifications({
      viewerId: user.id,
      limit: parsed.data.limit,
      cursor,
      unreadOnly: parsed.data.unreadOnly,
    })

    return reply.send(result)
  })

  // 2. Authoritative unread notification count
  app.get('/api/v1/notifications/unread-count', async (request, reply) => {
    const user = await requireActiveUser(request)
    if (!user) return reply.code(401).send({ error: 'Authentication required.' })

    const summary = await getAuthoritativeUnreadCount(user.id)
    return reply.send(summary)
  })

  // 3. Mark a single notification as read
  app.patch<{ Params: { id: string } }>(
    '/api/v1/notifications/:id/read',
    { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const user = await requireActiveUser(request)
      if (!user) return reply.code(401).send({ error: 'Authentication required.' })

      const notificationId = request.params.id.trim()
      if (!isValidObjectId(notificationId)) {
        return reply.code(400).send({ error: 'Invalid notification ID.' })
      }

      const existing = await prisma.notification.findUnique({
        where: { id: notificationId },
        select: { id: true, recipientId: true, isRead: true },
      })

      if (!existing || existing.recipientId !== user.id) {
        return reply.code(404).send({ error: 'Notification not found.' })
      }

      if (!existing.isRead) {
        await prisma.notification.updateMany({
          where: { id: notificationId, recipientId: user.id, isRead: false },
          data: { isRead: true },
        })
      }

      const summary = await getAuthoritativeUnreadCount(user.id)
      await emitReadSyncEvents(user.id, { notificationIds: [notificationId], ...summary })

      return reply.send({ updated: true, ...summary })
    },
  )

  // 4. Mark a bounded batch of notifications as read
  app.post(
    '/api/v1/notifications/read',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const user = await requireActiveUser(request)
      if (!user) return reply.code(401).send({ error: 'Authentication required.' })

      const parsed = batchReadSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.code(400).send({
          error: parsed.error.issues[0]?.message ?? 'Invalid notificationIds payload.',
        })
      }

      const uniqueIds = Array.from(new Set(parsed.data.notificationIds))
      const updated = await prisma.notification.updateMany({
        where: {
          id: { in: uniqueIds },
          recipientId: user.id,
          isRead: false,
        },
        data: { isRead: true },
      })

      const summary = await getAuthoritativeUnreadCount(user.id)
      await emitReadSyncEvents(user.id, { notificationIds: uniqueIds, ...summary })

      return reply.send({ updatedCount: updated.count, ...summary })
    },
  )

  // 5. Mark all notifications created up to cutoff as read
  app.post(
    '/api/v1/notifications/read-all',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const user = await requireActiveUser(request)
      if (!user) return reply.code(401).send({ error: 'Authentication required.' })

      const parsed = readAllSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.code(400).send({ error: 'Invalid cutoff timestamp.' })
      }

      const cutoff = parsed.data?.before ? new Date(parsed.data.before) : new Date()
      const updated = await prisma.notification.updateMany({
        where: {
          recipientId: user.id,
          isRead: false,
          createdAt: { lte: cutoff },
        },
        data: { isRead: true },
      })

      const summary = await getAuthoritativeUnreadCount(user.id)
      await emitReadSyncEvents(user.id, {
        allReadBefore: cutoff.toISOString(),
        ...summary,
      })

      return reply.send({
        updatedCount: updated.count,
        ...summary,
        cutoff: cutoff.toISOString(),
      })
    },
  )
}
