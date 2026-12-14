import { v2 as cloudinary } from 'cloudinary'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

import { env } from '../../config/env.js'

const MIME_TO_EXT: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
}

export const LOCAL_MUSIC_UPLOADS_DIR = path.resolve(process.cwd(), 'uploads', 'music')

function isCloudinaryConfigured(): boolean {
  return Boolean(
    env.CLOUDINARY_CLOUD_NAME.trim() &&
      env.CLOUDINARY_API_KEY.trim() &&
      env.CLOUDINARY_API_SECRET.trim(),
  )
}

let cloudinaryReady = false

function ensureCloudinary() {
  if (!cloudinaryReady) {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME.trim(),
      api_key: env.CLOUDINARY_API_KEY.trim(),
      api_secret: env.CLOUDINARY_API_SECRET.trim(),
      secure: true,
    })
    cloudinaryReady = true
  }
}

export async function uploadAudioToStorage(params: {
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
          folder: `ochat/music/${userId}`,
          resource_type: 'video', // Cloudinary stores audio under video resource_type
        },
        (error, result) => {
          if (error || !result) {
            reject(error ?? new Error('Cloudinary audio upload failed'))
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

  await fs.mkdir(LOCAL_MUSIC_UPLOADS_DIR, { recursive: true })
  const ext = MIME_TO_EXT[mimetype] ?? 'mp3'
  const filename = `${userId}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`
  const filePath = path.join(LOCAL_MUSIC_UPLOADS_DIR, filename)
  await fs.writeFile(filePath, buffer)

  const configuredBase = env.PUBLIC_SERVER_URL.trim().replace(/\/+$/, '')
  const base = configuredBase || (fallbackOrigin ?? `http://localhost:${env.PORT}`).replace(/\/+$/, '')

  return {
    url: `${base}/uploads/music/${filename}`,
    publicId: `local:${filename}`,
  }
}
