import type { FastifyInstance } from 'fastify'
import { z } from 'zod'

import { prisma } from '../../db/prisma.js'
import { uploadAudioToStorage } from './music-storage.js'

export const MAX_AUDIO_BYTES = 8 * 1024 * 1024 // 8 MB

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aac',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/ogg',
  'audio/webm',
])

const urlOrRelativePath = z
  .string()
  .trim()
  .min(1)
  .max(4_000_000)
  .refine((val) => val.startsWith('/') || /^https?:\/\//i.test(val) || val.startsWith('data:audio/'), {
    message: 'Must be a valid URL, audio data URL, or relative asset path',
  })

const profileMusicSchema = z.object({
  trackId: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(120),
  artist: z.string().trim().min(1).max(120),
  coverUrl: urlOrRelativePath,
  previewUrl: urlOrRelativePath,
  duration: z.number().int().min(5).max(300).default(30),
})

type ITunesTrackResult = {
  trackId?: number
  trackName?: string
  artistName?: string
  artworkUrl100?: string
  artworkUrl60?: string
  previewUrl?: string
}

// Lightweight in-memory cache for search queries (10 min TTL)
const searchCache = new Map<string, { expiresAt: number; tracks: z.infer<typeof profileMusicSchema>[] }>()
const CACHE_TTL_MS = 10 * 60 * 1000

export async function musicRoutes(app: FastifyInstance) {
  // Search online songs via iTunes Search API (30s previews + album artwork)
  app.get('/api/v1/music/search', async (request, reply) => {
    try {
      await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const query = ((request.query as { q?: string })?.q ?? '').trim()
    if (!query) {
      return reply.send({ tracks: [] })
    }

    const cacheKey = query.toLowerCase()
    const cached = searchCache.get(cacheKey)
    if (cached && cached.expiresAt > Date.now()) {
      return reply.send({ tracks: cached.tracks })
    }

    const url = new URL('https://itunes.apple.com/search')
    url.searchParams.set('term', query)
    url.searchParams.set('media', 'music')
    url.searchParams.set('entity', 'song')
    url.searchParams.set('limit', '15')

    try {
      const response = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      })

      if (!response.ok) {
        return reply.code(502).send({ error: 'Online music search is temporarily unavailable.' })
      }

      const payload = (await response.json()) as { results?: ITunesTrackResult[] }
      const tracks = (payload.results ?? [])
        .filter((item) => item.trackId && item.trackName && item.artistName && item.previewUrl)
        .map((item) => ({
          trackId: String(item.trackId),
          title: item.trackName!.trim(),
          artist: item.artistName!.trim(),
          coverUrl: (item.artworkUrl100 ?? item.artworkUrl60 ?? '/images/ochat-logo.png').replace(
            '100x100bb',
            '300x300bb',
          ),
          previewUrl: item.previewUrl!,
          duration: 30,
        }))

      if (searchCache.size > 150) {
        searchCache.clear()
      }
      searchCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, tracks })

      return reply.send({ tracks })
    } catch (err) {
      request.log.warn({ err, query }, '[music/search] iTunes lookup failed')
      return reply.code(502).send({ error: 'Could not reach online music search. Try Platform Tracks or Upload.' })
    }
  })

  // Upload custom audio track (MP3, M4A, WAV, OGG, WebM up to 8 MB) and set as profile song
  app.post('/api/v1/music/upload', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    let fileBuffer: Buffer | null = null
    let fileMime = ''
    let originalFilename = 'My Track'
    let customTitle = ''
    let customArtist = ''

    try {
      for await (const part of request.parts()) {
        if (part.type === 'file') {
          fileMime = part.mimetype
          originalFilename = part.filename || 'My Track'
          fileBuffer = await part.toBuffer()
        } else if (part.fieldname === 'title' && typeof part.value === 'string') {
          customTitle = part.value.trim().slice(0, 80)
        } else if (part.fieldname === 'artist' && typeof part.value === 'string') {
          customArtist = part.value.trim().slice(0, 80)
        }
      }
    } catch {
      return reply.code(400).send({ error: 'Invalid upload or audio file exceeds 8 MB limit.' })
    }

    if (!fileBuffer || fileBuffer.length === 0) {
      return reply.code(400).send({ error: 'Please select an audio file to upload.' })
    }
    if (fileBuffer.length > MAX_AUDIO_BYTES) {
      return reply.code(400).send({ error: 'Audio file must be 8 MB or smaller.' })
    }
    if (!ALLOWED_AUDIO_MIMES.has(fileMime)) {
      return reply.code(400).send({
        error: 'Unsupported audio format. Please upload MP3, M4A, WAV, OGG, or WebM.',
      })
    }

    const cleanBaseName = originalFilename.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim()
    const title = customTitle || cleanBaseName || 'Custom Track'
    const artist = customArtist || 'Uploaded Audio'

    const host = request.headers.host
    const fallbackOrigin = host ? `${request.protocol}://${host}` : undefined

    const stored = await uploadAudioToStorage({
      buffer: fileBuffer,
      mimetype: fileMime,
      userId: decoded.sub,
      fallbackOrigin,
    })

    const profileMusic = {
      trackId: `upload-${Date.now()}`,
      title,
      artist,
      coverUrl: '/images/live-room.png',
      previewUrl: stored.url,
      duration: 30,
    }

    const updated = await prisma.user.update({
      where: { id: decoded.sub },
      data: { profileMusic },
      select: { profileMusic: true },
    })

    return reply.code(201).send({ profileMusic: updated.profileMusic })
  })

  // Set or update current user's profile song (Platform Track or Online Search result)
  app.put('/api/v1/music/me', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    const parsed = profileMusicSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Validation failed',
        details: parsed.error.flatten().fieldErrors,
      })
    }

    const updated = await prisma.user.update({
      where: { id: decoded.sub },
      data: {
        profileMusic: parsed.data,
      },
      select: { profileMusic: true },
    })

    return reply.send({ profileMusic: updated.profileMusic })
  })

  // Remove current user's profile song
  app.delete('/api/v1/music/me', async (request, reply) => {
    let decoded: { sub: string }
    try {
      decoded = await request.jwtVerify<{ sub: string }>()
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' })
    }

    await prisma.user.update({
      where: { id: decoded.sub },
      data: {
        profileMusic: null,
      },
    })

    return reply.send({ profileMusic: null })
  })
}
