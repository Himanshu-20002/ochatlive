import assert from 'node:assert/strict'
import { Writable } from 'node:stream'
import { afterEach, describe, it } from 'node:test'
import { v2 as cloudinary } from 'cloudinary'
import sharp from 'sharp'

import {
  CloudinaryConfigError,
  buildOptimizedCloudinaryUrl,
  extractCloudinaryPublicId,
  getMissingCloudinaryEnvVars,
  isCloudinaryConfigured,
  optimizeCloudinaryImageUrl,
  requireCloudinary,
  resetCloudinaryClientCacheForTests,
} from './cloudinary.js'
import { env } from './env.js'
import {
  CloudinaryMomentMediaStorage,
  GridFsMomentMediaStorage,
  getMomentStorageProvider,
} from '../modules/moments/moment-media-storage.js'
import { deleteStoredPhoto, uploadPhotoToStorage } from '../modules/photos/photo-storage.js'

const originalEnv = {
  IMAGES_STORAGE_PROVIDER: env.IMAGES_STORAGE_PROVIDER,
  MOMENTS_STORAGE_PROVIDER: env.MOMENTS_STORAGE_PROVIDER,
  CLOUDINARY_CLOUD_NAME: env.CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY: env.CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET: env.CLOUDINARY_API_SECRET,
}

const originalUploadStream = cloudinary.uploader.upload_stream
const originalDestroy = cloudinary.uploader.destroy
const originalUrl = cloudinary.url

function setMockCloudinaryEnv() {
  env.IMAGES_STORAGE_PROVIDER = 'cloudinary'
  env.CLOUDINARY_CLOUD_NAME = 'demo-cloud'
  env.CLOUDINARY_API_KEY = '1234567890'
  env.CLOUDINARY_API_SECRET = 'mock-secret-not-real'
  resetCloudinaryClientCacheForTests()
}

function clearMockCloudinaryEnv() {
  env.IMAGES_STORAGE_PROVIDER = 'cloudinary'
  env.CLOUDINARY_CLOUD_NAME = ''
  env.CLOUDINARY_API_KEY = ''
  env.CLOUDINARY_API_SECRET = ''
  resetCloudinaryClientCacheForTests()
}

async function createTinyPngBuffer(): Promise<Buffer> {
  return sharp({
    create: { width: 8, height: 8, channels: 4, background: { r: 120, g: 80, b: 200, alpha: 1 } },
  })
    .png()
    .toBuffer()
}

afterEach(() => {
  Object.assign(env, originalEnv)
  cloudinary.uploader.upload_stream = originalUploadStream
  cloudinary.uploader.destroy = originalDestroy
  cloudinary.url = originalUrl
  resetCloudinaryClientCacheForTests()
})

describe('Cloudinary config & URL optimization', () => {
  it('reports missing env vars and throws CloudinaryConfigError when unconfigured', () => {
    clearMockCloudinaryEnv()
    assert.equal(isCloudinaryConfigured(), false)
    assert.deepEqual(getMissingCloudinaryEnvVars(), [
      'CLOUDINARY_CLOUD_NAME',
      'CLOUDINARY_API_KEY',
      'CLOUDINARY_API_SECRET',
    ])
    assert.throws(
      () => requireCloudinary(),
      (err: unknown) =>
        err instanceof CloudinaryConfigError &&
        err.statusCode === 503 &&
        err.message.includes('CLOUDINARY_CLOUD_NAME') &&
        err.message.includes('CLOUDINARY_API_KEY') &&
        err.message.includes('CLOUDINARY_API_SECRET'),
    )
  })

  it('injects f_auto,q_auto:good and optional sizing into unsigned Cloudinary image URLs only', () => {
    const raw = 'https://res.cloudinary.com/demo/image/upload/v123/ochat/users/u1/photo.webp'
    const optimized = optimizeCloudinaryImageUrl(raw)
    assert.equal(
      optimized,
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:good/v123/ochat/users/u1/photo.webp',
    )
    assert.equal(
      optimizeCloudinaryImageUrl(raw, { width: 480, crop: 'limit' }),
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:good,w_480,c_limit/v123/ochat/users/u1/photo.webp',
    )
    // Idempotent
    assert.equal(optimizeCloudinaryImageUrl(optimized), optimized)
    // Leaves signed authenticated URLs untouched
    const signed =
      'https://res.cloudinary.com/demo/image/authenticated/s--abc123--/v123/ochat/moments/u1/pic.webp'
    assert.equal(optimizeCloudinaryImageUrl(signed), signed)
    // Leaves legacy local and data URLs untouched
    assert.equal(optimizeCloudinaryImageUrl('/api/v1/users/avatar/507f1f77bcf86cd799439011'), '/api/v1/users/avatar/507f1f77bcf86cd799439011')
    assert.equal(optimizeCloudinaryImageUrl('data:image/webp;base64,AAAA'), 'data:image/webp;base64,AAAA')
  })

  it('extracts publicId with folder prefix check', () => {
    const url =
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/v170000/ochat/avatars/user123/abc.webp'
    assert.equal(extractCloudinaryPublicId(url, 'ochat/avatars/user123/'), 'ochat/avatars/user123/abc')
    assert.equal(extractCloudinaryPublicId(url, 'ochat/events/'), null)
    assert.equal(extractCloudinaryPublicId('/images/avatars/boy-1.webp', 'ochat/avatars/'), null)
  })
})

describe('uploadPhotoToStorage (Cloudinary required)', () => {
  it('fails clearly with CloudinaryConfigError instead of falling back to inline data URL', async () => {
    clearMockCloudinaryEnv()
    const png = await createTinyPngBuffer()
    await assert.rejects(
      () =>
        uploadPhotoToStorage({
          buffer: png,
          mimetype: 'image/png',
          userId: 'user-1',
        }),
      (err: unknown) => err instanceof CloudinaryConfigError && err.statusCode === 503,
    )
  })

  it('optimizes and uploads to mocked Cloudinary upload_stream', async () => {
    setMockCloudinaryEnv()
    const png = await createTinyPngBuffer()
    const captured: { options?: Record<string, unknown> } = {}
    let receivedBytes = 0

    cloudinary.uploader.upload_stream = ((
      options: Record<string, unknown>,
      callback: (err: unknown, result: unknown) => void,
    ) => {
      captured.options = options
      return new Writable({
        write(chunk, _enc, cb) {
          receivedBytes += chunk.length
          cb()
        },
        final(cb) {
          callback(null, {
            public_id: 'ochat/users/user-1/mock-photo',
            secure_url:
              'https://res.cloudinary.com/demo-cloud/image/upload/v1/ochat/users/user-1/mock-photo.webp',
            bytes: receivedBytes,
            width: 8,
            height: 8,
            format: 'webp',
          })
          cb()
        },
      })
    }) as typeof cloudinary.uploader.upload_stream

    const result = await uploadPhotoToStorage({
      buffer: png,
      mimetype: 'image/png',
      userId: 'user-1',
      folder: 'ochat/rooms/2000',
    })

    assert.equal(captured.options?.folder, 'ochat/rooms/2000')
    assert.equal(captured.options?.resource_type, 'image')
    assert.equal(captured.options?.type, 'upload')
    assert.ok(receivedBytes > 0)
    assert.equal(result.publicId, 'ochat/users/user-1/mock-photo')
    assert.ok(result.url.includes('/image/upload/f_auto,q_auto:good/'))
  })

  it('deleteStoredPhoto skips inline refs and destroys Cloudinary refs', async () => {
    setMockCloudinaryEnv()
    const destroyed: Array<{ publicId: string; options: Record<string, unknown> }> = []
    cloudinary.uploader.destroy = (async (publicId: string, options: Record<string, unknown>) => {
      destroyed.push({ publicId, options })
      return { result: 'ok' }
    }) as unknown as typeof cloudinary.uploader.destroy

    await deleteStoredPhoto('inline')
    assert.equal(destroyed.length, 0)

    await deleteStoredPhoto('ochat/users/user-1/mock-photo')
    assert.equal(destroyed.length, 1)
    assert.equal(destroyed[0].publicId, 'ochat/users/user-1/mock-photo')
    assert.equal(destroyed[0].options.resource_type, 'image')
    assert.equal(destroyed[0].options.type, 'upload')
  })
})

describe('Moment storage providers', () => {
  it('returns GridFsMomentMediaStorage for legacy gridfs provider', () => {
    assert.ok(getMomentStorageProvider('gridfs') instanceof GridFsMomentMediaStorage)
    assert.ok(getMomentStorageProvider('cloudinary') instanceof CloudinaryMomentMediaStorage)
  })

  it('uploads Moments assets as authenticated (not public) and builds signed delivery URLs', async () => {
    setMockCloudinaryEnv()
    const provider = new CloudinaryMomentMediaStorage()
    const captured: { options?: Record<string, unknown> } = {}

    cloudinary.uploader.upload_stream = ((
      options: Record<string, unknown>,
      callback: (err: unknown, result: unknown) => void,
    ) => {
      captured.options = options
      return new Writable({
        write(_chunk, _enc, cb) {
          cb()
        },
        final(cb) {
          callback(null, { public_id: 'ochat/moments/u1/m1', bytes: 42 })
          cb()
        },
      })
    }) as typeof cloudinary.uploader.upload_stream

    const stored = await provider.uploadBuffer(Buffer.from('fake-webp'), {
      filename: 'moment-u1-0.webp',
      contentType: 'image/webp',
      metadata: { uploaderId: 'u1', kind: 'IMAGE' },
    })

    assert.equal(stored.storageRef, 'ochat/moments/u1/m1')
    assert.equal(captured.options?.type, 'authenticated')
    assert.equal(captured.options?.resource_type, 'image')
    assert.equal(captured.options?.folder, 'ochat/moments/u1')

    const signedUrl = buildOptimizedCloudinaryUrl('ochat/moments/u1/m1', {
      resourceType: 'image',
      deliveryType: 'authenticated',
      signed: true,
      width: 480,
      crop: 'limit',
    })
    assert.ok(signedUrl.startsWith('https://res.cloudinary.com/demo-cloud/image/authenticated/s--'))
    assert.ok(signedUrl.includes('f_auto'))
    assert.ok(signedUrl.includes('q_auto'))

    assert.throws(() => provider.openDownloadStream('ochat/moments/u1/m1'))
  })

  it('deletes authenticated Moments assets with matching resource_type', async () => {
    setMockCloudinaryEnv()
    const provider = new CloudinaryMomentMediaStorage()
    const calls: Array<{ publicId: string; options: Record<string, unknown> }> = []
    cloudinary.uploader.destroy = (async (publicId: string, options: Record<string, unknown>) => {
      calls.push({ publicId, options })
      return { result: 'ok' }
    }) as unknown as typeof cloudinary.uploader.destroy

    await provider.delete('ochat/moments/u1/img1', { resourceType: 'image' })
    await provider.delete('ochat/moments/u1/vid1', { resourceType: 'video' })

    assert.deepEqual(
      calls.map((c) => ({ id: c.publicId, rt: c.options.resource_type, type: c.options.type })),
      [
        { id: 'ochat/moments/u1/img1', rt: 'image', type: 'authenticated' },
        { id: 'ochat/moments/u1/vid1', rt: 'video', type: 'authenticated' },
      ],
    )
  })
})
