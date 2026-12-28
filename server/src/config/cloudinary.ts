import { v2 as cloudinary } from 'cloudinary'

import { env } from './env.js'

export class CloudinaryConfigError extends Error {
  readonly statusCode = 503

  constructor(message: string) {
    super(message)
    this.name = 'CloudinaryConfigError'
  }
}

export type CloudinaryResourceType = 'image' | 'video' | 'raw'
export type CloudinaryDeliveryType = 'upload' | 'authenticated' | 'private'

export type CloudinaryUploadResult = {
  publicId: string
  secureUrl: string
  optimizedUrl: string
  bytes: number
  width: number | null
  height: number | null
  format: string | null
  resourceType: CloudinaryResourceType
  deliveryType: CloudinaryDeliveryType
}

let initializedWith: string | null = null

export function getMissingCloudinaryEnvVars(): string[] {
  const missing: string[] = []
  if (!env.CLOUDINARY_CLOUD_NAME.trim()) missing.push('CLOUDINARY_CLOUD_NAME')
  if (!env.CLOUDINARY_API_KEY.trim()) missing.push('CLOUDINARY_API_KEY')
  if (!env.CLOUDINARY_API_SECRET.trim()) missing.push('CLOUDINARY_API_SECRET')
  return missing
}

export function isCloudinaryConfigured(): boolean {
  return getMissingCloudinaryEnvVars().length === 0
}

export function ensureCloudinary(): typeof cloudinary {
  const cloudName = env.CLOUDINARY_CLOUD_NAME.trim()
  const apiKey = env.CLOUDINARY_API_KEY.trim()
  const apiSecret = env.CLOUDINARY_API_SECRET.trim()
  const fingerprint = `${cloudName}:${apiKey}`

  if (initializedWith !== fingerprint) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    })
    initializedWith = fingerprint
  }
  return cloudinary
}

export function requireCloudinary(): typeof cloudinary {
  const missing = getMissingCloudinaryEnvVars()
  if (missing.length > 0) {
    throw new CloudinaryConfigError(
      `Cloudinary image storage is required but not configured. Missing environment variables: ${missing.join(', ')}.`,
    )
  }
  return ensureCloudinary()
}

export function isCloudinaryImageUploadRequired(): boolean {
  return env.IMAGES_STORAGE_PROVIDER === 'cloudinary'
}

export function buildOptimizedCloudinaryUrl(
  publicId: string,
  options: {
    resourceType?: CloudinaryResourceType
    deliveryType?: CloudinaryDeliveryType
    signed?: boolean
    width?: number
    height?: number
    crop?: 'limit' | 'fill' | 'fit' | 'scale'
    format?: string
  } = {},
): string {
  const client = requireCloudinary()
  const resourceType = options.resourceType ?? 'image'
  const deliveryType = options.deliveryType ?? 'upload'
  const transformations: Record<string, string | number>[] = []

  if (resourceType === 'image') {
    const transform: Record<string, string | number> = {
      fetch_format: 'auto',
      quality: 'auto:good',
      dpr: 'auto',
    }
    if (options.width) transform.width = options.width
    if (options.height) transform.height = options.height
    if (options.crop) transform.crop = options.crop
    transformations.push(transform)
  }

  return client.url(publicId, {
    resource_type: resourceType,
    type: deliveryType,
    secure: true,
    sign_url: Boolean(options.signed),
    ...(options.format ? { format: options.format } : {}),
    ...(transformations.length > 0 ? { transformation: transformations } : {}),
  })
}

/**
 * Injects `f_auto,q_auto:good` (and optional width/height/crop) into unsigned public
 * `res.cloudinary.com/.../image/upload/...` URLs without touching signed `/authenticated/` URLs,
 * legacy local paths, or data URLs.
 */
export function optimizeCloudinaryImageUrl(
  url: string | null | undefined,
  options?: { width?: number; height?: number; crop?: 'limit' | 'fill' | 'fit' | 'scale' },
): string | null {
  if (!url) return null
  if (!url.startsWith('https://res.cloudinary.com/')) return url
  if (!url.includes('/image/upload/')) return url
  if (/\/image\/upload\/(?:[^/]*,)?(?:f_auto|q_auto)(?:,|\/|:)/.test(url)) return url
  const parts = ['f_auto', 'q_auto:good']
  if (options?.width) parts.push(`w_${Math.round(options.width)}`)
  if (options?.height) parts.push(`h_${Math.round(options.height)}`)
  if (options?.crop) parts.push(`c_${options.crop}`)
  return url.replace('/image/upload/', `/image/upload/${parts.join(',')}/`)
}

export function extractCloudinaryPublicId(
  url: string | null | undefined,
  expectedFolderPrefix?: string,
): string | null {
  if (!url || !url.startsWith('https://res.cloudinary.com/')) return null
  try {
    const parsed = new URL(url)
    const match = parsed.pathname.match(/\/(?:image|video)\/(?:upload|authenticated|private)\/(?:s--[^/]+--\/)?(?:[^/]+\/)*?v\d+\/(.+)$/)
    const rawId = match?.[1]
    if (!rawId) return null
    const withoutExt = rawId.replace(/\.[a-zA-Z0-9]+$/, '')
    if (expectedFolderPrefix && !withoutExt.startsWith(expectedFolderPrefix)) {
      return null
    }
    return withoutExt
  } catch {
    return null
  }
}

export async function uploadImageBufferToCloudinary(params: {
  buffer: Buffer
  folder: string
  publicId?: string
  deliveryType?: CloudinaryDeliveryType
  overwrite?: boolean
}): Promise<CloudinaryUploadResult> {
  const client = requireCloudinary()
  const deliveryType = params.deliveryType ?? 'upload'

  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        folder: params.folder,
        ...(params.publicId ? { public_id: params.publicId } : {}),
        resource_type: 'image',
        type: deliveryType,
        overwrite: params.overwrite ?? false,
        invalidate: true,
      },
      (error, result) => {
        if (error || !result) {
          reject(error ?? new Error('Cloudinary image upload failed'))
          return
        }
        const optimizedUrl =
          deliveryType === 'authenticated'
            ? buildOptimizedCloudinaryUrl(result.public_id, {
                resourceType: 'image',
                deliveryType: 'authenticated',
                signed: true,
              })
            : optimizeCloudinaryImageUrl(result.secure_url) ?? result.secure_url

        resolve({
          publicId: result.public_id,
          secureUrl: result.secure_url,
          optimizedUrl,
          bytes: result.bytes ?? params.buffer.length,
          width: result.width ?? null,
          height: result.height ?? null,
          format: result.format ?? null,
          resourceType: 'image',
          deliveryType,
        })
      },
    )
    stream.end(params.buffer)
  })
}

export async function deleteFromCloudinary(
  publicId: string,
  options: {
    resourceType?: CloudinaryResourceType
    deliveryType?: CloudinaryDeliveryType
  } = {},
): Promise<void> {
  if (!publicId || !isCloudinaryConfigured()) return
  const client = ensureCloudinary()
  await client.uploader
    .destroy(publicId, {
      resource_type: options.resourceType ?? 'image',
      type: options.deliveryType ?? 'upload',
      invalidate: true,
    })
    .catch(() => {})
}

/**
 * Resets internal cached Cloudinary client fingerprint (for unit tests).
 */
export function resetCloudinaryClientCacheForTests(): void {
  initializedWith = null
}
