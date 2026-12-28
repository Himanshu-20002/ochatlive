import { MomentStorageProvider } from '@prisma/client'
import { GridFSBucket, MongoClient, ObjectId } from 'mongodb'
import { Readable } from 'node:stream'

import {
  buildOptimizedCloudinaryUrl,
  deleteFromCloudinary,
  requireCloudinary,
} from '../../config/cloudinary.js'
import { env } from '../../config/env.js'

export type StoredMediaObject = {
  storageRef: string
  sizeBytes: number
}

export type StoredMediaMetadata = {
  storageRef: string
  sizeBytes: number
  contentType: string
  filename: string
}

export interface MomentMediaStorageProvider {
  readonly provider: MomentStorageProvider
  uploadBuffer(
    buffer: Buffer,
    options: { filename: string; contentType: string; metadata?: Record<string, unknown> },
  ): Promise<StoredMediaObject>
  uploadStream(
    stream: Readable,
    options: { filename: string; contentType: string; metadata?: Record<string, unknown> },
  ): Promise<StoredMediaObject>
  openDownloadStream(storageRef: string, range?: { start?: number; end?: number }): Readable
  getMetadata(storageRef: string): Promise<StoredMediaMetadata | null>
  delete(storageRef: string, options?: { resourceType?: 'image' | 'video' }): Promise<void>
  getSignedDeliveryUrl?(
    storageRef: string,
    options?: { resourceType?: 'image' | 'video'; width?: number; crop?: 'limit' | 'fill' | 'fit' | 'scale' },
  ): string
}

export const MOMENT_MEDIA_BUCKET_NAME = 'momentMedia'

let mongoClientPromise: Promise<MongoClient> | null = null
let cachedBucket: GridFSBucket | null = null

async function getMongoClient(): Promise<MongoClient> {
  if (!mongoClientPromise) {
    const client = new MongoClient(env.DATABASE_URL, {
      maxPoolSize: 10,
      minPoolSize: 1,
    })
    mongoClientPromise = client.connect().catch((err) => {
      mongoClientPromise = null
      throw err
    })
  }
  return mongoClientPromise
}

export async function getMomentMediaBucket(): Promise<GridFSBucket> {
  if (cachedBucket) return cachedBucket
  const client = await getMongoClient()
  const db = client.db()
  cachedBucket = new GridFSBucket(db, { bucketName: MOMENT_MEDIA_BUCKET_NAME })
  return cachedBucket
}

export async function closeMomentMediaClient(): Promise<void> {
  if (!mongoClientPromise) return
  try {
    const client = await mongoClientPromise
    await client.close()
  } finally {
    mongoClientPromise = null
    cachedBucket = null
  }
}

export class GridFsMomentMediaStorage implements MomentMediaStorageProvider {
  readonly provider = MomentStorageProvider.GRIDFS

  async uploadBuffer(
    buffer: Buffer,
    options: { filename: string; contentType: string; metadata?: Record<string, unknown> },
  ): Promise<StoredMediaObject> {
    return this.uploadStream(Readable.from(buffer), options)
  }

  async uploadStream(
    stream: Readable,
    options: { filename: string; contentType: string; metadata?: Record<string, unknown> },
  ): Promise<StoredMediaObject> {
    const bucket = await getMomentMediaBucket()
    return new Promise((resolve, reject) => {
      const uploadStream = bucket.openUploadStream(options.filename, {
        metadata: {
          ...(options.metadata ?? {}),
          contentType: options.contentType,
        },
      })

      let settled = false
      const fail = (err: unknown) => {
        if (settled) return
        settled = true
        uploadStream.destroy()
        reject(err)
      }

      stream.on('error', fail)
      uploadStream.on('error', fail)
      uploadStream.on('finish', () => {
        if (settled) return
        settled = true
        resolve({
          storageRef: uploadStream.id.toHexString(),
          sizeBytes: uploadStream.length,
        })
      })

      stream.pipe(uploadStream)
    })
  }

  openDownloadStream(storageRef: string, range?: { start?: number; end?: number }): Readable {
    if (!ObjectId.isValid(storageRef)) {
      throw new Error('Invalid GridFS storageRef')
    }
    const id = new ObjectId(storageRef)
    // GridFSBucket.openDownloadStream end option is exclusive
    const downloadOpts: { start?: number; end?: number } = {}
    if (typeof range?.start === 'number') downloadOpts.start = range.start
    if (typeof range?.end === 'number') downloadOpts.end = range.end + 1

    const pass = new Readable({
      read() {},
    })

    getMomentMediaBucket()
      .then((bucket) => {
        const gs = bucket.openDownloadStream(id, downloadOpts)
        gs.on('data', (chunk) => {
          if (!pass.push(chunk)) gs.pause()
        })
        pass.on('resume', () => gs.resume())
        gs.on('end', () => pass.push(null))
        gs.on('error', (err) => pass.destroy(err))
      })
      .catch((err) => pass.destroy(err))

    return pass
  }

  async getMetadata(storageRef: string): Promise<StoredMediaMetadata | null> {
    if (!ObjectId.isValid(storageRef)) return null
    const bucket = await getMomentMediaBucket()
    const files = await bucket.find({ _id: new ObjectId(storageRef) }).limit(1).toArray()
    const doc = files[0]
    if (!doc) return null
    const metaContentType =
      typeof doc.metadata?.contentType === 'string'
        ? doc.metadata.contentType
        : 'application/octet-stream'
    return {
      storageRef,
      sizeBytes: doc.length,
      contentType: metaContentType,
      filename: doc.filename,
    }
  }

  async delete(storageRef: string): Promise<void> {
    if (!ObjectId.isValid(storageRef)) return
    const bucket = await getMomentMediaBucket()
    try {
      await bucket.delete(new ObjectId(storageRef))
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (!msg.toLowerCase().includes('file not found')) {
        throw err
      }
    }
  }
}

export class CloudinaryMomentMediaStorage implements MomentMediaStorageProvider {
  readonly provider = MomentStorageProvider.CLOUDINARY

  async uploadBuffer(
    buffer: Buffer,
    options: { filename: string; contentType: string; metadata?: Record<string, unknown> },
  ): Promise<StoredMediaObject> {
    return this.uploadStream(Readable.from(buffer), options)
  }

  async uploadStream(
    stream: Readable,
    options: { filename: string; contentType: string; metadata?: Record<string, unknown> },
  ): Promise<StoredMediaObject> {
    const client = requireCloudinary()
    const isVideo = options.contentType.startsWith('video/')
    const uploaderId =
      typeof options.metadata?.uploaderId === 'string' ? options.metadata.uploaderId : 'shared'
    const folder = `ochat/moments/${uploaderId}`

    return new Promise((resolve, reject) => {
      const uploadStream = client.uploader.upload_stream(
        {
          folder,
          resource_type: isVideo ? 'video' : 'image',
          // Authenticated delivery preserves Moment visibility/block/hidden access checks
          type: 'authenticated',
          overwrite: false,
          invalidate: true,
        },
        (error, result) => {
          if (error || !result) {
            reject(error ?? new Error('Cloudinary Moment media upload failed'))
            return
          }
          resolve({
            storageRef: result.public_id,
            sizeBytes: result.bytes ?? 0,
          })
        },
      )

      stream.on('error', (err) => {
        uploadStream.destroy()
        reject(err)
      })
      stream.pipe(uploadStream)
    })
  }

  openDownloadStream(_storageRef: string, _range?: { start?: number; end?: number }): Readable {
    throw new Error(
      'Cloudinary Moment assets are delivered via signed authenticated URLs, not direct GridFS streaming.',
    )
  }

  async getMetadata(_storageRef: string): Promise<StoredMediaMetadata | null> {
    return null
  }

  async delete(
    storageRef: string,
    options?: { resourceType?: 'image' | 'video' },
  ): Promise<void> {
    if (!storageRef) return
    await deleteFromCloudinary(storageRef, {
      resourceType: options?.resourceType ?? 'image',
      deliveryType: 'authenticated',
    })
  }

  getSignedDeliveryUrl(
    storageRef: string,
    options?: { resourceType?: 'image' | 'video'; width?: number; crop?: 'limit' | 'fill' | 'fit' | 'scale' },
  ): string {
    return buildOptimizedCloudinaryUrl(storageRef, {
      resourceType: options?.resourceType ?? 'image',
      deliveryType: 'authenticated',
      signed: true,
      width: options?.width,
      crop: options?.crop,
    })
  }
}

const gridFsProvider = new GridFsMomentMediaStorage()
const cloudinaryProvider = new CloudinaryMomentMediaStorage()

export function getMomentStorageProvider(
  provider?: MomentStorageProvider | string,
): MomentMediaStorageProvider {
  if (!provider || provider === MomentStorageProvider.GRIDFS || provider === 'gridfs') {
    return gridFsProvider
  }
  if (provider === MomentStorageProvider.CLOUDINARY || provider === 'cloudinary') {
    return cloudinaryProvider
  }
  return gridFsProvider
}
