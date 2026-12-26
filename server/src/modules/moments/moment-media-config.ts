export const MOMENT_MEDIA_LIMITS = {
  maxImagesPerMoment: 10,
  maxVideosPerMoment: 1,
  maxTotalMediaPerMoment: 11,
  maxImageBytes: 5 * 1024 * 1024, // 5 MB
  maxVideoBytes: 20 * 1024 * 1024, // 20 MB
  maxVideoDurationSec: 60,
  maxImageDimensionPx: 1920,
  thumbnailWidthPx: 480,
  maxImageInputPixels: 40_000_000, // 40 MP decompression bomb guard
  maxUploadConcurrency: 3,
  pendingMediaTtlMs: 2 * 60 * 60 * 1000, // 2 hours
  softDeletedRetentionMs: 24 * 60 * 60 * 1000, // 24 hours
  uploadRateLimitMax: 20,
  uploadRateLimitWindow: '1 minute',
} as const

export const ALLOWED_MOMENT_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
])

export const ALLOWED_MOMENT_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
])
