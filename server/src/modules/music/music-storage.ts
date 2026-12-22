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

const MAX_INLINE_AUDIO_BYTES = 2.5 * 1024 * 1024 // 2.5 MB (~3.3 MB base64, safe for MongoDB document)

export async function uploadAudioToStorage(params: {
  buffer: Buffer
  mimetype: string
  userId: string
  fallbackOrigin?: string
}): Promise<{ url: string; publicId: string }> {
  const { buffer, mimetype, userId } = params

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

  // Persist directly in MongoDB as a base64 data URL so it plays reliably on all devices
  // and survives ephemeral container restarts/redeploys (Render/Railway/Vercel).
  if (buffer.length > MAX_INLINE_AUDIO_BYTES) {
    throw new Error('Audio clip is too large after trimming. Please pick a shorter clip (max 20s).')
  }

  const normalizedMime = mimetype.startsWith('audio/') ? mimetype : 'audio/mpeg'
  const dataUrl = `data:${normalizedMime};base64,${buffer.toString('base64')}`

  return {
    url: dataUrl,
    publicId: `inline:${userId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
  }
}
