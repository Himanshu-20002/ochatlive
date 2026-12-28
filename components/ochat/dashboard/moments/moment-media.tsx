'use client'

import { AlertCircle, ImageOff, Loader2, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import type { MomentOrientation } from '@/lib/moments-client'
import { resolveAuthorizedMediaUrl } from '@/lib/moments-client'
import { isDirectImageUrl } from '@/lib/cloudinary-url'

/**
 * Computes CSS aspectRatio from MomentOrientation + natural dimensions,
 * clamping AUTO between 9/16 (0.5625) and 16/9 (1.78) so vertical & horizontal
 * photos fit edge-to-edge without black bars.
 */
export function getMomentAspectStyle(
  orientation: MomentOrientation | undefined,
  width?: number | null,
  height?: number | null,
): { aspectRatio: string } {
  if (orientation === 'VERTICAL') return { aspectRatio: '4 / 5' }
  if (orientation === 'SQUARE') return { aspectRatio: '1 / 1' }
  if (orientation === 'HORIZONTAL') return { aspectRatio: '16 / 10' }
  if (width && height && height > 0) {
    const ratio = Math.min(1.78, Math.max(0.5625, width / height))
    return { aspectRatio: String(ratio) }
  }
  return { aspectRatio: '4 / 5' }
}

// Global coordinator so only one Moment video plays at a time
let activeVideoEl: HTMLVideoElement | null = null
let sharedVideoObserver: IntersectionObserver | null = null

function getSharedVideoObserver(): IntersectionObserver | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return null
  if (!sharedVideoObserver) {
    sharedVideoObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            const vid = entry.target as HTMLVideoElement
            if (!vid.paused) vid.pause()
          }
        }
      },
      { threshold: 0.25 },
    )
  }
  return sharedVideoObserver
}

export function MomentMediaImage({
  src,
  alt,
  fit = 'contain',
  priority = false,
  className = '',
}: {
  src: string
  alt: string
  fit?: 'contain' | 'cover'
  priority?: boolean
  className?: string
}) {
  const direct = isDirectImageUrl(src)
  const [resolvedSrc, setResolvedSrc] = useState<string>(() => (direct ? src : ''))
  const [loading, setLoading] = useState(() => !direct)
  const [failed, setFailed] = useState(false)
  const retriedRef = useRef(false)

  useEffect(() => {
    if (isDirectImageUrl(src)) {
      retriedRef.current = false
      setResolvedSrc(src)
      setLoading(false)
      setFailed(false)
      return
    }

    let cancelled = false
    retriedRef.current = false
    setLoading(true)
    setFailed(false)

    void resolveAuthorizedMediaUrl(src).then((url) => {
      if (!cancelled) {
        setResolvedSrc(url)
        if (!url) {
          setLoading(false)
          setFailed(true)
        }
      }
    })

    return () => {
      cancelled = true
    }
  }, [src])

  const handleError = async () => {
    if (!isDirectImageUrl(src) && !retriedRef.current) {
      retriedRef.current = true
      const refreshed = await resolveAuthorizedMediaUrl(src, true)
      if (refreshed && refreshed !== resolvedSrc) {
        setResolvedSrc(refreshed)
        return
      }
    }
    setLoading(false)
    setFailed(true)
  }

  return (
    <div className={`relative h-full w-full overflow-hidden bg-ink/5 ${className}`}>
      {loading && !failed && (
        <div className="absolute inset-0 flex items-center justify-center bg-lavender-light/15">
          <Loader2 className="size-5 animate-spin text-lavender" aria-hidden="true" />
        </div>
      )}

      {failed ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-canvas px-4 text-center text-ink-soft">
          <ImageOff className="size-6 opacity-70" aria-hidden="true" />
          <span className="text-[11px] font-semibold">Image unavailable</span>
        </div>
      ) : resolvedSrc ? (
        <img
          src={resolvedSrc}
          alt={alt}
          loading="eager"
          decoding={priority ? 'sync' : 'async'}
          fetchPriority={priority ? 'high' : 'auto'}
          onLoad={() => setLoading(false)}
          onError={() => void handleError()}
          className={`h-full w-full ${fit === 'cover' ? 'object-cover' : 'object-contain'} ${
            loading ? 'opacity-0' : 'opacity-100'
          }`}
        />
      ) : null}
    </div>
  )
}

export function MomentMediaVideo({
  src,
  poster,
  fit = 'contain',
  className = '',
}: {
  src: string
  poster?: string | null
  fit?: 'contain' | 'cover'
  className?: string
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [resolvedSrc, setResolvedSrc] = useState<string>('')
  const [resolvedPoster, setResolvedPoster] = useState<string | undefined>(undefined)
  const [muted, setMuted] = useState(true)
  const [failed, setFailed] = useState(false)
  const [errorReason, setErrorReason] = useState('Video unavailable or unsupported format.')
  const retriedRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    retriedRef.current = false
    setFailed(false)

    void Promise.all([
      resolveAuthorizedMediaUrl(src),
      poster ? resolveAuthorizedMediaUrl(poster) : Promise.resolve(''),
    ]).then(([vUrl, pUrl]) => {
      if (cancelled) return
      setResolvedSrc(vUrl)
      setResolvedPoster(pUrl || undefined)
      if (!vUrl) setFailed(true)
    })

    return () => {
      cancelled = true
    }
  }, [src, poster])

  // Pause video automatically when it leaves the viewport (shared observer)
  useEffect(() => {
    const el = videoRef.current
    if (!el) return
    const observer = getSharedVideoObserver()
    observer?.observe(el)
    return () => {
      observer?.unobserve(el)
      if (activeVideoEl === el) activeVideoEl = null
    }
  }, [resolvedSrc])

  const handlePlay = () => {
    const el = videoRef.current
    if (!el) return
    if (activeVideoEl && activeVideoEl !== el && !activeVideoEl.paused) {
      activeVideoEl.pause()
    }
    activeVideoEl = el
  }

  const handleVideoError = async () => {
    const el = videoRef.current
    const resumeTime = el?.currentTime ?? 0

    if (!retriedRef.current) {
      retriedRef.current = true
      const refreshed = await resolveAuthorizedMediaUrl(src, true)
      if (refreshed && refreshed !== resolvedSrc) {
        setResolvedSrc(refreshed)
        if (el && resumeTime > 0) {
          el.addEventListener(
            'loadedmetadata',
            () => {
              el.currentTime = resumeTime
            },
            { once: true },
          )
        }
        return
      }
    }

    setErrorReason('This video could not be played (unsupported codec or restricted access).')
    setFailed(true)
  }

  if (failed) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-night-deep/90 px-4 text-center text-white/85 ${className}`}
      >
        <AlertCircle className="size-6 text-blush" aria-hidden="true" />
        <p className="text-xs font-semibold">{errorReason}</p>
      </div>
    )
  }

  return (
    <div className={`relative h-full w-full bg-night-deep ${className}`}>
      {resolvedSrc ? (
        <video
          ref={videoRef}
          src={resolvedSrc}
          poster={resolvedPoster}
          controls
          playsInline
          muted={muted}
          preload="metadata"
          onPlay={handlePlay}
          onError={() => void handleVideoError()}
          className={`h-full w-full ${fit === 'cover' ? 'object-cover' : 'object-contain'}`}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <Loader2 className="size-6 animate-spin text-lavender" aria-hidden="true" />
        </div>
      )}

      <button
        type="button"
        onClick={() => setMuted((prev) => !prev)}
        aria-label={muted ? 'Unmute video' : 'Mute video'}
        className="absolute top-3 right-3 z-10 grid size-8 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/75"
      >
        {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
      </button>
    </div>
  )
}
