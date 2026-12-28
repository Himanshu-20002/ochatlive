import crypto from 'node:crypto'
import path from 'node:path'

import { ensureCloudinary, isCloudinaryConfigured } from '../../config/cloudinary.js'

export const LOCAL_MUSIC_UPLOADS_DIR = path.resolve(process.cwd(), 'uploads', 'music')

const MAX_INLINE_AUDIO_BYTES = 2.5 * 1024 * 1024 // 2.5 MB (~3.3 MB base64, safe for MongoDB document)

export async function uploadAudioToStorage(params: {
  buffer: Buffer
  mimetype: string
  userId: string
  fallbackOrigin?: string
}): Promise<{ url: string; publicId: string }> {
  const { buffer, mimetype, userId } = params

  if (isCloudinaryConfigured()) {
    const cloudinary = ensureCloudinary()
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
