import ffmpegPath from 'ffmpeg-static'
import ffprobeStatic from 'ffprobe-static'
import { execFile } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'

import {
  ALLOWED_MOMENT_IMAGE_MIMES,
  ALLOWED_MOMENT_VIDEO_MIMES,
  MOMENT_MEDIA_LIMITS,
} from './moment-media-config.js'

const execFileAsync = promisify(execFile)

export type ProcessedImageResult = {
  buffer: Buffer
  mimeType: string
  sizeBytes: number
  width: number
  height: number
  thumbnailBuffer: Buffer | null
}

export type ProcessedVideoResult = {
  tempVideoPath: string
  mimeType: string
  sizeBytes: number
  width: number
  height: number
  durationSec: number
  thumbnailBuffer: Buffer | null
  cleanup: () => Promise<void>
}

export function detectImageSignature(buffer: Buffer): string | null {
  if (buffer.length < 12) return null
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg'
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png'
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp'
  }
  // AVIF: ....ftypavif / ....ftypavis / ....ftypmif1
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii')
    if (brand === 'avif' || brand === 'avis' || brand === 'mif1') {
      return 'image/avif'
    }
  }
  return null
}

export function detectVideoSignature(buffer: Buffer, declaredMime: string): string | null {
  if (buffer.length < 12) return null
  // WebM: 1A 45 DF A3
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return 'video/webm'
  }
  // MP4 / MOV: ....ftyp
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii')
    if (brand === 'qt  ' || declaredMime === 'video/quicktime') {
      return 'video/quicktime'
    }
    return 'video/mp4'
  }
  return null
}

export async function processMomentImage(
  rawBuffer: Buffer,
  declaredMime: string,
): Promise<ProcessedImageResult> {
  if (rawBuffer.length === 0 || rawBuffer.length > MOMENT_MEDIA_LIMITS.maxImageBytes) {
    throw new Error('Image must be between 1 byte and 5 MB.')
  }
  if (!ALLOWED_MOMENT_IMAGE_MIMES.has(declaredMime)) {
    throw new Error('Unsupported image format. Use JPEG, PNG, WebP, or AVIF.')
  }

  const detectedMime = detectImageSignature(rawBuffer)
  if (!detectedMime || !ALLOWED_MOMENT_IMAGE_MIMES.has(detectedMime)) {
    throw new Error('Invalid image file signature.')
  }

  const pipeline = sharp(rawBuffer, {
    limitInputPixels: MOMENT_MEDIA_LIMITS.maxImageInputPixels,
    failOn: 'error',
  })

  const meta = await pipeline.metadata()
  if (!meta.width || !meta.height) {
    throw new Error('Unable to read image dimensions.')
  }

  // EXIF orientation correction (.rotate()) strips EXIF/GPS metadata by default when re-encoding
  const optimized = await pipeline
    .rotate()
    .resize({
      width: MOMENT_MEDIA_LIMITS.maxImageDimensionPx,
      height: MOMENT_MEDIA_LIMITS.maxImageDimensionPx,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true })

  let thumbnailBuffer: Buffer | null = null
  if (optimized.info.width > MOMENT_MEDIA_LIMITS.thumbnailWidthPx) {
    thumbnailBuffer = await sharp(optimized.data, {
      limitInputPixels: MOMENT_MEDIA_LIMITS.maxImageInputPixels,
    })
      .resize({
        width: MOMENT_MEDIA_LIMITS.thumbnailWidthPx,
        withoutEnlargement: true,
      })
      .webp({ quality: 74 })
      .toBuffer()
  }

  return {
    buffer: optimized.data,
    mimeType: 'image/webp',
    sizeBytes: optimized.data.length,
    width: optimized.info.width,
    height: optimized.info.height,
    thumbnailBuffer,
  }
}

export async function processMomentVideoFile(
  tempVideoPath: string,
  sizeBytes: number,
  declaredMime: string,
): Promise<ProcessedVideoResult> {
  const cleanup = async () => {
    await fs.unlink(tempVideoPath).catch(() => {})
  }

  try {
    if (sizeBytes === 0 || sizeBytes > MOMENT_MEDIA_LIMITS.maxVideoBytes) {
      throw new Error('Video must be between 1 byte and 20 MB.')
    }
    if (!ALLOWED_MOMENT_VIDEO_MIMES.has(declaredMime)) {
      throw new Error('Unsupported video format. Use MP4, WebM, or MOV.')
    }

    const fh = await fs.open(tempVideoPath, 'r')
    const header = Buffer.alloc(16)
    await fh.read(header, 0, 16, 0)
    await fh.close()

    const detectedMime = detectVideoSignature(header, declaredMime)
    if (!detectedMime || !ALLOWED_MOMENT_VIDEO_MIMES.has(detectedMime)) {
      throw new Error('Invalid video file signature.')
    }

    const ffprobeBin = ffprobeStatic?.path
    if (!ffprobeBin) {
      throw new Error('Video validation unavailable (ffprobe binary missing).')
    }

    const { stdout } = await execFileAsync(ffprobeBin, [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=width,height,codec_name:format=duration',
      '-of',
      'json',
      tempVideoPath,
    ])

    const parsed = JSON.parse(stdout) as {
      streams?: Array<{ width?: number; height?: number; codec_name?: string }>
      format?: { duration?: string }
    }
const BROWSER_COMPATIBLE_VIDEO_CODECS = new Set(['h264', 'vp8', 'vp9', 'av1', 'hevc'])

    const videoStream = parsed.streams?.[0]
    const durationSec = Number.parseFloat(parsed.format?.duration ?? '0')

    if (!videoStream?.width || !videoStream?.height) {
      throw new Error('Uploaded file does not contain a valid video stream.')
    }
    const codec = (videoStream.codec_name ?? '').toLowerCase()
    if (!codec || !BROWSER_COMPATIBLE_VIDEO_CODECS.has(codec)) {
      throw new Error(
        `Unsupported video codec (${codec || 'unknown'}). Please upload H.264, VP8, VP9, or AV1 video.`,
      )
    }
    if (!Number.isFinite(durationSec) || durationSec <= 0) {
      throw new Error('Unable to determine video duration.')
    }
    if (durationSec > MOMENT_MEDIA_LIMITS.maxVideoDurationSec) {
      throw new Error(
        `Video duration (${Math.ceil(durationSec)}s) exceeds ${MOMENT_MEDIA_LIMITS.maxVideoDurationSec}s limit.`,
      )
    }

    let thumbnailBuffer: Buffer | null = null
    if (ffmpegPath) {
      const thumbTemp = path.join(os.tmpdir(), `ochat-thumb-${crypto.randomUUID()}.jpg`)
      try {
        const seekSec = durationSec > 1 ? '0.5' : '0'
        await execFileAsync(ffmpegPath, [
          '-y',
          '-ss',
          seekSec,
          '-i',
          tempVideoPath,
          '-frames:v',
          '1',
          '-q:v',
          '3',
          thumbTemp,
        ])
        const rawThumb = await fs.readFile(thumbTemp)
        thumbnailBuffer = await sharp(rawThumb)
          .resize({ width: MOMENT_MEDIA_LIMITS.thumbnailWidthPx, withoutEnlargement: true })
          .webp({ quality: 76 })
          .toBuffer()
      } catch {
        // Non-fatal: continue without poster thumbnail if frame extraction fails
        thumbnailBuffer = null
      } finally {
        await fs.unlink(thumbTemp).catch(() => {})
      }
    }

    return {
      tempVideoPath,
      mimeType: detectedMime,
      sizeBytes,
      width: videoStream.width,
      height: videoStream.height,
      durationSec: Number(durationSec.toFixed(2)),
      thumbnailBuffer,
      cleanup,
    }
  } catch (err) {
    await cleanup()
    throw err
  }
}
