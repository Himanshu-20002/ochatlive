import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

import {
  deleteFromCloudinary,
  isCloudinaryImageUploadRequired,
  uploadImageBufferToCloudinary,
} from '../../config/cloudinary.js'

export const LOCAL_UPLOADS_DIR = path.resolve(process.cwd(), 'uploads', 'photos')

const MAX_OPTIMIZED_DIMENSION_PX = 1600

export async function uploadPhotoToStorage(params: {
  buffer: Buffer
  mimetype: string
  userId: string
  folder?: string
  maxDimensionPx?: number
  quality?: number
  fallbackOrigin?: string
}): Promise<{ url: string; publicId: string }> {
  const {
    buffer,
    mimetype,
    userId,
    folder,
    maxDimensionPx = MAX_OPTIMIZED_DIMENSION_PX,
    quality = 82,
  } = params

  const optimizedBuffer = await sharp(buffer, { limitInputPixels: 40_000_000, failOn: 'error' })
    .rotate()
    .resize({
      width: maxDimensionPx,
      height: maxDimensionPx,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality })
    .toBuffer()

  const targetFolder = folder ?? `ochat/users/${userId}`

  if (isCloudinaryImageUploadRequired()) {
    const uploaded = await uploadImageBufferToCloudinary({
      buffer: optimizedBuffer,
      folder: targetFolder,
      deliveryType: 'upload',
    })
    return {
      url: uploaded.optimizedUrl,
      publicId: uploaded.publicId,
    }
  }

  // Non-Cloudinary explicit override fallback (only when IMAGES_STORAGE_PROVIDER != 'cloudinary')
  const base64 = optimizedBuffer.toString('base64')
  return {
    url: `data:image/webp;base64,${base64}`,
    publicId: 'inline',
  }
}

export async function deleteStoredPhoto(publicId: string | null | undefined): Promise<void> {
  if (!publicId || publicId === 'inline') return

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

  await deleteFromCloudinary(publicId, { resourceType: 'image', deliveryType: 'upload' })
}
