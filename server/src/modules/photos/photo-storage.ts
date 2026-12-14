import { v2 as cloudinary } from 'cloudinary'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

import { env } from '../../config/env.js'

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
}

export const LOCAL_UPLOADS_DIR = path.resolve(process.cwd(), 'uploads', 'photos')

function isCloudinaryConfigured(): boolean {
  return Boolean(
    env.CLOUDINARY_CLOUD_NAME.trim() &&
      env.CLOUDINARY_API_KEY.trim() &&
      env.CLOUDINARY_API_SECRET.trim(),
  )
}

let cloudinaryInitialized = false

function ensureCloudinary() {
  if (!cloudinaryInitialized) {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME.trim(),
      api_key: env.CLOUDINARY_API_KEY.trim(),
      api_secret: env.CLOUDINARY_API_SECRET.trim(),
      secure: true,
    })
    cloudinaryInitialized = true
  }
}

export async function uploadPhotoToStorage(params: {
  buffer: Buffer
  mimetype: string
  userId: string
  fallbackOrigin?: string
}): Promise<{ url: string; publicId: string }> {
  const { buffer, mimetype, userId, fallbackOrigin } = params

  if (isCloudinaryConfigured()) {
    ensureCloudinary()
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `ochat/users/${userId}`,
          resource_type: 'image',
          transformation: [{ quality: 'auto', fetch_format: 'auto' }],
        },
        (error, result) => {
          if (error || !result) {
            reject(error ?? new Error('Cloudinary upload failed'))
            return
          }
          resolve({
            url: result.secure_url,
            publicId: result.public_id,
          })
        },
      )
      stream.end(buffer)
    })
  }

  // Local disk fallback for zero-config development
  await fs.mkdir(LOCAL_UPLOADS_DIR, { recursive: true })
  const ext = MIME_TO_EXT[mimetype] ?? 'jpg'
  const filename = `${userId}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`
  const filePath = path.join(LOCAL_UPLOADS_DIR, filename)
  await fs.writeFile(filePath, buffer)

  const configuredBase = env.PUBLIC_SERVER_URL.trim().replace(/\/+$/, '')
  const base = configuredBase || (fallbackOrigin ?? `http://localhost:${env.PORT}`).replace(/\/+$/, '')

  return {
    url: `${base}/uploads/photos/${filename}`,
    publicId: `local:${filename}`,
  }
}

export async function deleteStoredPhoto(publicId: string | null | undefined): Promise<void> {
  if (!publicId) return

  if (publicId.startsWith('local:')) {
    const filename = path.basename(publicId.slice('local:'.length))
    const filePath = path.join(LOCAL_UPLOADS_DIR, filename)
    try {
      await fs.unlink(filePath)
    } catch {
      // Ignore already-deleted files
    }
    return
  }

  if (isCloudinaryConfigured()) {
    ensureCloudinary()
    await cloudinary.uploader.destroy(publicId).catch(() => {})
  }
}
