'use client'

import { ExternalLink, Lock, Sparkles } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'

import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { resolveAvatarUrl } from '@/lib/auth-client'
import { type ApiMoment, fetchMomentById } from '@/lib/moments-client'
import { cn } from '@/lib/utils'
import { MomentMediaImage } from './moment-media'

const SHARED_MOMENT_RE = /\/dashboard\/moments\/([a-f\d]{24})/i
const SHARED_CARD_CACHE_TTL_MS = 30_000
const sharedCardCache = new Map<string, { moment: ApiMoment | null; expiresAt: number }>()

export function extractSharedMomentId(text?: string | null): string | null {
  if (!text) return null
  const match = text.match(SHARED_MOMENT_RE)
  return match ? match[1] : null
}

export function SharedMomentChatCard({
  momentId,
  isMine,
}: {
  momentId: string
  isMine: boolean
}) {
  const cached = sharedCardCache.get(momentId)
  const isCacheValid = Boolean(cached && cached.expiresAt > Date.now())

  const [moment, setMoment] = useState<ApiMoment | null>(isCacheValid ? cached!.moment : null)
  const [unavailable, setUnavailable] = useState(isCacheValid && cached!.moment === null)
  const [loading, setLoading] = useState(!isCacheValid)

  useEffect(() => {
    const entry = sharedCardCache.get(momentId)
    if (entry && entry.expiresAt > Date.now()) {
      setMoment(entry.moment)
      setUnavailable(entry.moment === null)
      setLoading(false)
      return
    }

    const controller = new AbortController()
    setLoading(true)
    setUnavailable(false)

    void fetchMomentById(momentId, { signal: controller.signal })
      .then((m) => {
        sharedCardCache.set(momentId, { moment: m, expiresAt: Date.now() + SHARED_CARD_CACHE_TTL_MS })
        setMoment(m)
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          sharedCardCache.set(momentId, { moment: null, expiresAt: Date.now() + SHARED_CARD_CACHE_TTL_MS })
          setUnavailable(true)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [momentId])

  if (loading) {
    return (
      <div
        className={cn(
          'mb-1 w-56 animate-pulse rounded-2xl border p-2.5',
          isMine ? 'border-white/20 bg-white/10' : 'border-line bg-canvas',
        )}
      >
        <div className="h-24 w-full rounded-xl bg-lavender-light/25" />
        <div className="mt-2 h-3 w-32 rounded bg-lavender-light/25" />
      </div>
    )
  }

  if (unavailable || !moment) {
    return (
      <div
        className={cn(
          'mb-1 flex w-56 items-center gap-2 rounded-2xl border px-3 py-2.5 text-xs',
          isMine
            ? 'border-white/25 bg-white/10 text-purple-100'
            : 'border-line bg-canvas text-ink-soft',
        )}
      >
        <Lock className="size-4 shrink-0 opacity-75" aria-hidden="true" />
        <span className="font-semibold">Post unavailable</span>
      </div>
    )
  }

  const firstMedia = moment.media[0]
  const thumbSrc = firstMedia?.thumbnailUrl || firstMedia?.url || null

  return (
    <Link
      href={`/dashboard/moments/${moment.id}`}
      className={cn(
        'mb-1 block w-56 overflow-hidden rounded-2xl border transition hover:opacity-95',
        isMine ? 'border-white/25 bg-white/12 text-white' : 'border-line bg-canvas text-ink',
      )}
    >
      <div className="flex items-center justify-between gap-2 px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <img
            src={resolveAvatarUrl(moment.author.avatarUrl) || PRESET_AVATARS[0].src}
            alt={moment.author.name}
            className="size-5 shrink-0 rounded-full object-cover"
          />
          <span className="truncate text-[11px] font-bold">{moment.author.name}</span>
        </div>
        <span className="inline-flex items-center gap-0.5 text-[9px] font-extrabold uppercase tracking-wide opacity-80">
          <Sparkles className="size-2.5" aria-hidden="true" />
          Post
        </span>
      </div>

      {thumbSrc && (
        <div className="h-28 w-full overflow-hidden bg-night-deep">
          <MomentMediaImage src={thumbSrc} alt={moment.caption || 'Shared Moment'} />
        </div>
      )}

      <div className="flex items-center justify-between gap-2 px-2.5 py-2">
        <p className="line-clamp-2 min-w-0 flex-1 text-[11px] leading-snug opacity-90">
          {moment.caption || 'View Post'}
        </p>
        <ExternalLink className="size-3.5 shrink-0 opacity-80" aria-hidden="true" />
      </div>
    </Link>
  )
}
