import { MomentAssetStatus, MomentMediaKind } from '@prisma/client'

import { prisma } from '../../db/prisma.js'
import { MOMENT_MEDIA_LIMITS } from './moment-media-config.js'
import { getMomentStorageProvider } from './moment-media-storage.js'

const MAX_CLEANUP_ATTEMPTS = 5
let cleanupTimer: ReturnType<typeof setInterval> | null = null

export async function scheduleMomentMediaDeletion(
  momentId: string,
  assetIds?: string[],
  retentionMs: number = MOMENT_MEDIA_LIMITS.softDeletedRetentionMs,
): Promise<void> {
  const deleteAfter = new Date(Date.now() + Math.max(0, retentionMs))
  await prisma.momentMediaAsset.updateMany({
    where: {
      momentId,
      status: MomentAssetStatus.ATTACHED,
      ...(assetIds && assetIds.length > 0 ? { id: { in: assetIds } } : {}),
    },
    data: {
      status: MomentAssetStatus.DELETED,
      deleteAfter,
    },
  })
}

export async function cleanupAssetImmediate(assetId: string): Promise<void> {
  const asset = await prisma.momentMediaAsset.findUnique({ where: { id: assetId } })
  if (!asset || asset.status === MomentAssetStatus.ATTACHED) return

  const provider = getMomentStorageProvider(asset.provider)
  const resourceType = asset.kind === MomentMediaKind.VIDEO ? 'video' : 'image'
  try {
    await provider.delete(asset.storageRef, { resourceType })
    if (asset.thumbnailRef) {
      await provider.delete(asset.thumbnailRef, { resourceType: 'image' })
    }
    await prisma.momentMediaAsset.delete({ where: { id: asset.id } }).catch(() => {})
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown cleanup error'
    await prisma.momentMediaAsset
      .update({
        where: { id: asset.id },
        data: {
          status: MomentAssetStatus.FAILED,
          cleanupAttempts: { increment: 1 },
          lastCleanupError: message.slice(0, 300),
        },
      })
      .catch(() => {})
  }
}

export async function runMomentMediaCleanupBatch(limit = 25): Promise<number> {
  const now = new Date()
  const candidates = await prisma.momentMediaAsset.findMany({
    where: {
      cleanupAttempts: { lt: MAX_CLEANUP_ATTEMPTS },
      OR: [
        {
          status: MomentAssetStatus.PENDING,
          expiresAt: { lte: now },
        },
        {
          status: MomentAssetStatus.DELETED,
          deleteAfter: { lte: now },
        },
        {
          status: MomentAssetStatus.FAILED,
          momentId: null,
        },
      ],
    },
    orderBy: { updatedAt: 'asc' },
    take: limit,
  })

  let cleanedCount = 0
  for (const asset of candidates) {
    // Re-check atomically that asset was not concurrently attached to a Moment
    if (asset.status === MomentAssetStatus.PENDING) {
      const claimed = await prisma.momentMediaAsset.updateMany({
        where: {
          id: asset.id,
          status: MomentAssetStatus.PENDING,
        },
        data: {
          status: MomentAssetStatus.DELETED,
          deleteAfter: now,
        },
      })
      if (claimed.count === 0) continue
    }

    const provider = getMomentStorageProvider(asset.provider)
    const resourceType = asset.kind === MomentMediaKind.VIDEO ? 'video' : 'image'
    try {
      await provider.delete(asset.storageRef, { resourceType })
      if (asset.thumbnailRef) {
        await provider.delete(asset.thumbnailRef, { resourceType: 'image' })
      }
      await prisma.momentMediaAsset.delete({ where: { id: asset.id } }).catch(() => {})
      cleanedCount++
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Cleanup failed'
      await prisma.momentMediaAsset
        .update({
          where: { id: asset.id },
          data: {
            cleanupAttempts: { increment: 1 },
            lastCleanupError: message.slice(0, 300),
          },
        })
        .catch(() => {})
    }
  }

  return cleanedCount
}

export function startMomentMediaCleanupScheduler(): void {
  if (cleanupTimer) return
  // Resume any interrupted cleanup shortly after server boot
  const bootTimer = setTimeout(() => {
    void runMomentMediaCleanupBatch().catch((err) => {
      console.error('[moment-media-cleanup] startup resume failed:', err)
    })
  }, 5_000)
  bootTimer.unref()

  cleanupTimer = setInterval(() => {
    void runMomentMediaCleanupBatch().catch((err) => {
      console.error('[moment-media-cleanup] batch failed:', err)
    })
  }, 10 * 60 * 1000)
  cleanupTimer.unref()
}

export function stopMomentMediaCleanupScheduler(): void {
  if (!cleanupTimer) return
  clearInterval(cleanupTimer)
  cleanupTimer = null
}
