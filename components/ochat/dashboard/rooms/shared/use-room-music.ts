'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import type { OChatProfileMusic } from '@/lib/auth-client'
import { resolveApiMediaUrl } from '@/lib/moments-client'

export type RoomMusicState = {
  track: OChatProfileMusic | null
  volume: number
  startedAt: number
  startedByUserId?: string
  updatedBy: string
}

const DUCK_DOWN_MS = 180
const DUCK_RELEASE_HOLD_MS = 550
const DUCK_UP_MS = 450
const RAMP_TICK_MS = 20

/**
 * Universal looping background music player for rooms.
 * - Every listener (audience viewers, seated users, and late joiners) hears the synced song.
 * - Late joiners automatically seek to the live playback position based on `startedAt`.
 * - Smoothly ducks volume when the DJ/admin playing the song (or any speaker) talks,
 *   then holds 550ms and gently fades back up so speech stays crystal clear with no pumping.
 * - Recovers cleanly from browser autoplay restrictions via one-shot gesture unlock.
 */
export function useRoomBackgroundMusic({
  music,
  isAudioOn,
  activeSpeakerIds,
}: {
  music: RoomMusicState | null
  isAudioOn: boolean
  activeSpeakerIds: string[]
}): { musicBlocked: boolean; unlockMusic: () => void } {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const currentUrlRef = useRef<string | null>(null)
  const startedAtRef = useRef(0)
  const targetVolumeRef = useRef(0.35)
  const rampTimerRef = useRef<number | null>(null)
  const holdTimerRef = useRef<number | null>(null)
  const [musicBlocked, setMusicBlocked] = useState(false)

  const rawUrl = music?.track?.previewUrl ?? null
  const trackUrl = rawUrl ? resolveApiMediaUrl(rawUrl) : null
  const startedAt = music?.startedAt ?? 0
  const baseVolume = Math.min(1, Math.max(0, music?.volume ?? 0.35))

  const djSpeaking = Boolean(
    music?.startedByUserId && activeSpeakerIds.includes(music.startedByUserId),
  )
  const shouldDuck = djSpeaking || activeSpeakerIds.length > 0
  const targetVolume = shouldDuck
    ? Math.min(0.22, Number((baseVolume * 0.25).toFixed(3)))
    : baseVolume

  startedAtRef.current = startedAt
  targetVolumeRef.current = targetVolume

  const clearFadeTimers = useCallback(() => {
    if (rampTimerRef.current !== null) {
      window.clearInterval(rampTimerRef.current)
      rampTimerRef.current = null
    }
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
  }, [])

  const rampVolumeTo = useCallback(
    (target: number, durationMs: number) => {
      if (rampTimerRef.current !== null) {
        window.clearInterval(rampTimerRef.current)
        rampTimerRef.current = null
      }
      const audio = audioRef.current
      if (!audio) return

      const clampedTarget = Math.min(1, Math.max(0, target))
      const startVol = audio.volume
      const delta = clampedTarget - startVol
      if (Math.abs(delta) < 0.01 || durationMs <= 0) {
        audio.volume = clampedTarget
        return
      }

      const steps = Math.max(1, Math.round(durationMs / RAMP_TICK_MS))
      let step = 0
      rampTimerRef.current = window.setInterval(() => {
        step += 1
        const el = audioRef.current
        if (!el) {
          if (rampTimerRef.current !== null) {
            window.clearInterval(rampTimerRef.current)
            rampTimerRef.current = null
          }
          return
        }
        if (step >= steps) {
          el.volume = clampedTarget
          if (rampTimerRef.current !== null) {
            window.clearInterval(rampTimerRef.current)
            rampTimerRef.current = null
          }
          return
        }
        el.volume = Math.min(1, Math.max(0, startVol + (delta * step) / steps))
      }, RAMP_TICK_MS)
    },
    [],
  )

  const tryPlay = useCallback(() => {
    const audio = audioRef.current
    if (!audio || !audio.src || !isAudioOn) return
    audio
      .play()
      .then(() => {
        setMusicBlocked(false)
      })
      .catch(() => {
        setMusicBlocked(true)
      })
  }, [isAudioOn])

  const unlockMusic = useCallback(() => {
    tryPlay()
  }, [tryPlay])

  // Manage track source, late-joiner sync & playback lifecycle
  useEffect(() => {
    if (!trackUrl || !isAudioOn) {
      audioRef.current?.pause()
      setMusicBlocked(false)
      return
    }

    if (!audioRef.current) {
      const audio = new Audio()
      audio.loop = true
      audio.preload = 'auto'
      audio.setAttribute('playsinline', 'true')
      audioRef.current = audio
    }

    const audio = audioRef.current
    const syncToLivePosition = () => {
      const liveStartedAt = startedAtRef.current
      if (liveStartedAt > 0 && Number.isFinite(audio.duration) && audio.duration > 0) {
        const elapsed = Math.max(0, (Date.now() - liveStartedAt) / 1000)
        const targetPos = elapsed % audio.duration
        if (Math.abs(audio.currentTime - targetPos) > 1.5) {
          try {
            audio.currentTime = targetPos
          } catch {
            // Ignore seek errors on unbuffered streams
          }
        }
      }
    }

    const isNewTrack = currentUrlRef.current !== trackUrl
    if (isNewTrack) {
      audio.src = trackUrl
      currentUrlRef.current = trackUrl
      audio.volume = targetVolumeRef.current
      const onLoaded = () => {
        syncToLivePosition()
        audio.removeEventListener('loadedmetadata', onLoaded)
      }
      audio.addEventListener('loadedmetadata', onLoaded)
      if (audio.readyState >= 1) syncToLivePosition()
    }

    if (isNewTrack || audio.paused) {
      tryPlay()
    }
  }, [trackUrl, isAudioOn, tryPlay])

  // Auto-unlock on the user's next tap/key if the browser blocked autoplay
  useEffect(() => {
    if (!musicBlocked || !trackUrl || !isAudioOn) return
    const handleGesture = () => {
      tryPlay()
    }
    window.addEventListener('pointerdown', handleGesture, { once: true })
    window.addEventListener('keydown', handleGesture, { once: true })
    return () => {
      window.removeEventListener('pointerdown', handleGesture)
      window.removeEventListener('keydown', handleGesture)
    }
  }, [musicBlocked, trackUrl, isAudioOn, tryPlay])

  // Smooth radio-style ducking down (fast) and hold + fade back up
  useEffect(() => {
    if (!audioRef.current || !trackUrl || !isAudioOn) return

    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }

    if (shouldDuck) {
      rampVolumeTo(targetVolume, DUCK_DOWN_MS)
      return
    }

    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null
      rampVolumeTo(targetVolume, DUCK_UP_MS)
    }, DUCK_RELEASE_HOLD_MS)
  }, [shouldDuck, targetVolume, trackUrl, isAudioOn, rampVolumeTo])

  // Pause & clean up timers/element on unmount
  useEffect(() => {
    return () => {
      clearFadeTimers()
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current.src = ''
        audioRef.current = null
      }
      currentUrlRef.current = null
    }
  }, [clearFadeTimers])

  return { musicBlocked, unlockMusic }
}
