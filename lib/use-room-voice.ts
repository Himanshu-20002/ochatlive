'use client'

import {
  AudioPresets,
  type Participant,
  type RemoteTrack,
  type RemoteTrackPublication,
  Room,
  RoomEvent,
  Track,
} from 'livekit-client'
import { useCallback, useEffect, useRef, useState } from 'react'

import { API_BASE_URL, getStoredAuthToken } from './auth-client'

type UseRoomVoiceParams = {
  roomCode: string
  isSeated: boolean
  isMicOn: boolean
  isSpeakerOn: boolean
  onMicError?: (message: string) => void
}

/**
 * Production LiveKit SFU Room Voice engine.
 * - Connects through LiveKit Cloud / self-hosted SFU with built-in global TURN relays
 *   (works reliably across 4G/5G carrier NATs, Wi-Fi, iOS Safari, and Android Chrome).
 * - Audience viewers subscribe receive-only without any microphone permission prompt.
 * - Seated users publish crisp mono Opus speech (`AudioPresets.speech`, DTX enabled).
 * - Drives live speaking waves from LiveKit's server-side `ActiveSpeakersChanged` event.
 */
export function useRoomVoice({
  roomCode,
  isSeated,
  isMicOn,
  isSpeakerOn,
  onMicError,
}: UseRoomVoiceParams) {
  const [audioBlocked, setAudioBlocked] = useState(false)
  const [connected, setConnected] = useState(false)
  const [activeSpeakerIds, setActiveSpeakerIds] = useState<string[]>([])

  const roomRef = useRef<Room | null>(null)
  const attachedAudiosRef = useRef<Map<string, HTMLAudioElement>>(new Map())
  const isSpeakerOnRef = useRef(isSpeakerOn)
  const onMicErrorRef = useRef(onMicError)

  useEffect(() => {
    isSpeakerOnRef.current = isSpeakerOn
    for (const audio of attachedAudiosRef.current.values()) {
      audio.muted = !isSpeakerOn
    }
  }, [isSpeakerOn])

  useEffect(() => {
    onMicErrorRef.current = onMicError
  }, [onMicError])

  // Connect to LiveKit SFU room on mount and disconnect cleanly on unmount
  useEffect(() => {
    let cancelled = false
    const token = getStoredAuthToken()
    if (!token || !roomCode) return

    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
      publishDefaults: {
        audioPreset: AudioPresets.speech,
        dtx: true,
        red: true,
      },
      audioCaptureDefaults: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    })
    roomRef.current = room

    const attachAudioTrack = (track: RemoteTrack, trackSid: string) => {
      if (track.kind !== Track.Kind.Audio || typeof document === 'undefined') return
      const existing = attachedAudiosRef.current.get(trackSid)
      if (existing) {
        existing.muted = !isSpeakerOnRef.current
        return
      }
      const el = track.attach() as HTMLAudioElement
      el.autoplay = true
      el.setAttribute('playsinline', 'true')
      el.muted = !isSpeakerOnRef.current
      el.volume = 1
      el.style.display = 'none'
      document.body.appendChild(el)
      attachedAudiosRef.current.set(trackSid, el)
    }

    const detachAudioTrack = (track: RemoteTrack, trackSid: string) => {
      if (track.kind !== Track.Kind.Audio) return
      track.detach().forEach((el) => el.remove())
      const existing = attachedAudiosRef.current.get(trackSid)
      if (existing) {
        existing.remove()
        attachedAudiosRef.current.delete(trackSid)
      }
    }

    room.on(
      RoomEvent.TrackSubscribed,
      (track: RemoteTrack, pub: RemoteTrackPublication) => {
        attachAudioTrack(track, pub.trackSid)
      },
    )

    room.on(
      RoomEvent.TrackUnsubscribed,
      (track: RemoteTrack, pub: RemoteTrackPublication) => {
        detachAudioTrack(track, pub.trackSid)
      },
    )

    room.on(RoomEvent.ActiveSpeakersChanged, (speakers: Participant[]) => {
      if (cancelled) return
      setActiveSpeakerIds(speakers.map((p) => p.identity))
    })

    room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
      if (cancelled) return
      setAudioBlocked(!room.canPlaybackAudio)
    })

    room.on(RoomEvent.Disconnected, () => {
      if (!cancelled) {
        setConnected(false)
        setActiveSpeakerIds([])
      }
    })

    ;(async () => {
      try {
        const res = await fetch(
          `${API_BASE_URL}/api/v1/rooms/${encodeURIComponent(roomCode)}/voice-token`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
          },
        )
        const data = await res.json().catch(() => ({}))
        if (cancelled) return
        if (!res.ok || !data.token || !data.url) {
          console.warn('[voice] LiveKit token unavailable:', data.error ?? res.status)
          return
        }

        await room.connect(data.url as string, data.token as string, {
          autoSubscribe: true,
        })
        if (cancelled) {
          await room.disconnect()
          return
        }

        // Attach any already-published audio tracks in the room
        for (const participant of room.remoteParticipants.values()) {
          for (const pub of participant.audioTrackPublications.values()) {
            if (pub.track && pub.track.kind === Track.Kind.Audio) {
              attachAudioTrack(pub.track as RemoteTrack, pub.trackSid)
            }
          }
        }

        setConnected(true)
        setAudioBlocked(!room.canPlaybackAudio)
      } catch (err) {
        if (!cancelled) {
          console.warn('[voice] LiveKit connect failed:', err)
        }
      }
    })()

    return () => {
      cancelled = true
      roomRef.current = null
      setConnected(false)
      setActiveSpeakerIds([])
      for (const el of attachedAudiosRef.current.values()) {
        el.pause()
        el.srcObject = null
        el.remove()
      }
      attachedAudiosRef.current.clear()
      void room.disconnect()
    }
  }, [roomCode])

  // Publish / mute / unpublish local microphone based on (connected, isSeated, isMicOn)
  useEffect(() => {
    const room = roomRef.current
    if (!room || !connected) return

    const shouldPublishMic = isSeated && isMicOn
    let active = true

    room.localParticipant
      .setMicrophoneEnabled(
        shouldPublishMic,
        shouldPublishMic
          ? {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
              channelCount: 1,
            }
          : undefined,
      )
      .catch(() => {
        if (active && shouldPublishMic) {
          onMicErrorRef.current?.('Microphone permission denied. Allow mic access to speak.')
        }
      })

    return () => {
      active = false
    }
  }, [connected, isMicOn, isSeated])

  const unlockAudio = useCallback(() => {
    const room = roomRef.current
    if (!room) return
    room
      .startAudio()
      .then(() => {
        setAudioBlocked(!room.canPlaybackAudio)
        for (const audio of attachedAudiosRef.current.values()) {
          audio.muted = !isSpeakerOnRef.current
          audio.play().catch(() => {})
        }
      })
      .catch(() => {})
  }, [])

  // Auto-unlock mobile browser audio on the very next tap anywhere in the room
  useEffect(() => {
    if (!audioBlocked) return
    const handleGesture = () => unlockAudio()
    window.addEventListener('pointerdown', handleGesture, { once: true })
    return () => window.removeEventListener('pointerdown', handleGesture)
  }, [audioBlocked, unlockAudio])

  return {
    audioBlocked,
    connected,
    activeSpeakerIds,
    unlockAudio,
  }
}
