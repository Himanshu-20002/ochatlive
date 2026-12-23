'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Socket } from 'socket.io-client'

type UseRoomVoiceParams = {
  socket: Socket | null
  roomCode: string
  isSeated: boolean
  isMicOn: boolean
  isSpeakerOn: boolean
  seatedSocketIds: string[]
  onMicError?: (message: string) => void
}

function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ]
  const turnUrl = (process.env.NEXT_PUBLIC_TURN_URL ?? '').trim()
  if (turnUrl) {
    servers.push({
      urls: turnUrl,
      username: (process.env.NEXT_PUBLIC_TURN_USER ?? '').trim() || undefined,
      credential: (process.env.NEXT_PUBLIC_TURN_PASS ?? '').trim() || undefined,
    })
  }
  return servers
}

const ICE_SERVERS = buildIceServers()

/**
 * Reusable, transport-isolated WebRTC Room Voice engine.
 * - Seated users publish mono Opus voice with echoCancellation + noiseSuppression.
 * - Audience viewers connect receive-only (no mic permission prompt!).
 * - Supports instant Mic Mute/Unmute, Speaker Mute/Unmute, live VAD speaking detection,
 *   mobile autoplay recovery, and strict track/peer cleanup on seat leave or room exit.
 */
export function useRoomVoice({
  socket,
  roomCode,
  isSeated,
  isMicOn,
  isSpeakerOn,
  seatedSocketIds,
  onMicError,
}: UseRoomVoiceParams) {
  const [audioBlocked, setAudioBlocked] = useState(false)
  const [micActive, setMicActive] = useState(false)

  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map())
  const remoteAudiosRef = useRef<Map<string, HTMLAudioElement>>(new Map())
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map())
  const localStreamRef = useRef<MediaStream | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const vadTimerRef = useRef<number | null>(null)
  const lastSpeakingRef = useRef<boolean>(false)

  const isSpeakerOnRef = useRef(isSpeakerOn)
  const isSeatedRef = useRef(isSeated)
  const isMicOnRef = useRef(isMicOn)
  const onMicErrorRef = useRef(onMicError)

  useEffect(() => {
    isSpeakerOnRef.current = isSpeakerOn
    for (const audio of remoteAudiosRef.current.values()) {
      audio.muted = !isSpeakerOn
    }
  }, [isSpeakerOn])

  useEffect(() => {
    isSeatedRef.current = isSeated
    isMicOnRef.current = isMicOn
    onMicErrorRef.current = onMicError
  }, [isSeated, isMicOn, onMicError])

  const emitSpeaking = useCallback(
    (speaking: boolean) => {
      if (lastSpeakingRef.current === speaking) return
      lastSpeakingRef.current = speaking
      socket?.emit('seat:speaking', { roomCode, isSpeaking: speaking })
    },
    [roomCode, socket],
  )

  const stopVad = useCallback(() => {
    if (vadTimerRef.current !== null) {
      window.clearInterval(vadTimerRef.current)
      vadTimerRef.current = null
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
    emitSpeaking(false)
  }, [emitSpeaking])

  const startVad = useCallback(
    (stream: MediaStream) => {
      stopVad()
      if (typeof window === 'undefined') return
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return

      try {
        const ctx = new AudioCtx()
        const source = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 256
        source.connect(analyser)
        audioCtxRef.current = ctx

        const data = new Uint8Array(analyser.frequencyBinCount)
        vadTimerRef.current = window.setInterval(() => {
          if (!isSeatedRef.current || !isMicOnRef.current) {
            emitSpeaking(false)
            return
          }
          if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {})
          }
          analyser.getByteFrequencyData(data)
          let sum = 0
          for (let i = 0; i < data.length; i++) sum += data[i]
          const avg = sum / data.length
          emitSpeaking(avg > 14)
        }, 160)
      } catch {
        // Ignore if AudioContext cannot be created
      }
    },
    [emitSpeaking, stopVad],
  )

  const closePeer = useCallback((peerSocketId: string) => {
    const pc = peersRef.current.get(peerSocketId)
    if (pc) {
      pc.onicecandidate = null
      pc.ontrack = null
      pc.onconnectionstatechange = null
      try {
        pc.close()
      } catch {
        // Ignore
      }
      peersRef.current.delete(peerSocketId)
    }
    pendingIceRef.current.delete(peerSocketId)

    const audio = remoteAudiosRef.current.get(peerSocketId)
    if (audio) {
      audio.pause()
      audio.srcObject = null
      remoteAudiosRef.current.delete(peerSocketId)
    }
  }, [])

  const attachLocalTracksToPeer = useCallback((pc: RTCPeerConnection) => {
    const stream = localStreamRef.current
    if (!stream) return false
    const existingTrackIds = new Set(
      pc
        .getSenders()
        .map((s) => s.track?.id)
        .filter((id): id is string => Boolean(id)),
    )
    let added = false
    for (const track of stream.getAudioTracks()) {
      if (!existingTrackIds.has(track.id)) {
        pc.addTrack(track, stream)
        added = true
      }
    }
    return added
  }, [])

  const getOrCreatePeer = useCallback(
    (peerSocketId: string): RTCPeerConnection => {
      const existing = peersRef.current.get(peerSocketId)
      if (existing) return existing

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS })
      peersRef.current.set(peerSocketId, pc)

      pc.onicecandidate = (event) => {
        if (event.candidate && socket?.connected) {
          socket.emit('rtc:ice', {
            roomCode,
            targetSocketId: peerSocketId,
            candidate: event.candidate.toJSON(),
          })
        }
      }

      pc.ontrack = (event) => {
        const remoteStream = event.streams[0] ?? new MediaStream([event.track])
        let audio = remoteAudiosRef.current.get(peerSocketId)
        if (!audio) {
          audio = new Audio()
          audio.autoplay = true
          ;(audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true
          remoteAudiosRef.current.set(peerSocketId, audio)
        }
        audio.muted = !isSpeakerOnRef.current
        audio.srcObject = remoteStream
        audio
          .play()
          .then(() => setAudioBlocked(false))
          .catch(() => setAudioBlocked(true))
      }

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          closePeer(peerSocketId)
        }
      }

      attachLocalTracksToPeer(pc)
      return pc
    },
    [attachLocalTracksToPeer, closePeer, roomCode, socket],
  )

  const sendOfferToPeer = useCallback(
    async (peerSocketId: string) => {
      if (!socket?.connected) return
      const pc = getOrCreatePeer(peerSocketId)

      // Ensure at least one audio transceiver exists so receive-only viewers can hear speakers
      if (pc.getTransceivers().length === 0) {
        pc.addTransceiver('audio', { direction: 'recvonly' })
      }

      try {
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        socket.emit('rtc:offer', {
          roomCode,
          targetSocketId: peerSocketId,
          sdp: pc.localDescription,
        })
      } catch {
        // Ignore transient signaling race
      }
    },
    [getOrCreatePeer, roomCode, socket],
  )

  const stopLocalMic = useCallback(() => {
    stopVad()
    const stream = localStreamRef.current
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop()
      }
      localStreamRef.current = null
    }
    setMicActive(false)
    // Detach senders from existing peers (keep remote audio playing!)
    for (const pc of peersRef.current.values()) {
      for (const sender of pc.getSenders()) {
        if (sender.track?.kind === 'audio') {
          try {
            pc.removeTrack(sender)
          } catch {
            // Ignore
          }
        }
      }
    }
  }, [stopVad])

  const ensureLocalMic = useCallback(async () => {
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getAudioTracks()) {
        track.enabled = true
      }
      setMicActive(true)
      startVad(localStreamRef.current)
      return localStreamRef.current
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      onMicErrorRef.current?.('Microphone is not supported on this browser.')
      return null
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
        video: false,
      })
      localStreamRef.current = stream
      setMicActive(true)
      startVad(stream)

      // Attach newly acquired mic track to all connected peers and renegotiate cleanly
      for (const [peerId, pc] of peersRef.current.entries()) {
        const added = attachLocalTracksToPeer(pc)
        if (added) {
          void sendOfferToPeer(peerId)
        }
      }
      return stream
    } catch {
      onMicErrorRef.current?.('Microphone permission denied. Allow mic access to speak.')
      return null
    }
  }, [attachLocalTracksToPeer, sendOfferToPeer, startVad])

  // Manage local mic lifecycle based on (isSeated, isMicOn)
  useEffect(() => {
    if (!isSeated) {
      stopLocalMic()
      return
    }

    if (isMicOn) {
      void ensureLocalMic()
    } else if (localStreamRef.current) {
      for (const track of localStreamRef.current.getAudioTracks()) {
        track.enabled = false
      }
      emitSpeaking(false)
    }
  }, [emitSpeaking, ensureLocalMic, isMicOn, isSeated, stopLocalMic])

  // Wire Socket.IO WebRTC signaling listeners
  useEffect(() => {
    if (!socket) return

    const flushPendingIce = async (peerId: string, pc: RTCPeerConnection) => {
      const queued = pendingIceRef.current.get(peerId)
      if (!queued || queued.length === 0) return
      pendingIceRef.current.delete(peerId)
      for (const candidate of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate))
        } catch {
          // Ignore stale ICE candidate
        }
      }
    }

    const onOffer = async (payload: {
      roomCode: string
      fromSocketId: string
      sdp: RTCSessionDescriptionInit
    }) => {
      if (payload.roomCode !== roomCode || !payload.fromSocketId) return
      const pc = getOrCreatePeer(payload.fromSocketId)
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
        attachLocalTracksToPeer(pc)
        const answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        socket.emit('rtc:answer', {
          roomCode,
          targetSocketId: payload.fromSocketId,
          sdp: pc.localDescription,
        })
        await flushPendingIce(payload.fromSocketId, pc)
      } catch {
        // Ignore signaling race
      }
    }

    const onAnswer = async (payload: {
      roomCode: string
      fromSocketId: string
      sdp: RTCSessionDescriptionInit
    }) => {
      if (payload.roomCode !== roomCode || !payload.fromSocketId) return
      const pc = peersRef.current.get(payload.fromSocketId)
      if (!pc) return
      try {
        if (pc.signalingState !== 'stable') {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
          await flushPendingIce(payload.fromSocketId, pc)
        }
      } catch {
        // Ignore stale answer
      }
    }

    const onIce = async (payload: {
      roomCode: string
      fromSocketId: string
      candidate: RTCIceCandidateInit
    }) => {
      if (payload.roomCode !== roomCode || !payload.fromSocketId || !payload.candidate) return
      const pc = peersRef.current.get(payload.fromSocketId)
      if (!pc || !pc.remoteDescription) {
        const list = pendingIceRef.current.get(payload.fromSocketId) ?? []
        list.push(payload.candidate)
        pendingIceRef.current.set(payload.fromSocketId, list)
        return
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(payload.candidate))
      } catch {
        // Ignore stale ICE
      }
    }

    socket.on('rtc:offer', onOffer)
    socket.on('rtc:answer', onAnswer)
    socket.on('rtc:ice', onIce)

    return () => {
      socket.off('rtc:offer', onOffer)
      socket.off('rtc:answer', onAnswer)
      socket.off('rtc:ice', onIce)
    }
  }, [attachLocalTracksToPeer, getOrCreatePeer, roomCode, socket])

  // Reconcile peer connections whenever the list of seated speakers changes
  const seatedKey = seatedSocketIds.slice().sort().join(',')
  useEffect(() => {
    const myId = socket?.id
    if (!socket?.connected || !myId) return

    const targetPeers = new Set(seatedSocketIds.filter((id) => id && id !== myId))

    // Close connections to speakers who stepped down or left
    for (const existingPeerId of Array.from(peersRef.current.keys())) {
      if (!targetPeers.has(existingPeerId)) {
        closePeer(existingPeerId)
      }
    }

    // Open connections to new seated speakers using deterministic polite-peer tie-breaker
    for (const peerId of targetPeers) {
      if (peersRef.current.has(peerId)) continue
      const shouldInitiate = !isSeated || myId < peerId
      if (shouldInitiate) {
        void sendOfferToPeer(peerId)
      }
    }
  }, [closePeer, isSeated, seatedKey, seatedSocketIds, sendOfferToPeer, socket])

  // Full cleanup when leaving room / unmounting
  useEffect(() => {
    return () => {
      stopLocalMic()
      for (const peerId of Array.from(peersRef.current.keys())) {
        closePeer(peerId)
      }
    }
  }, [closePeer, stopLocalMic])

  const unlockAudio = useCallback(() => {
    for (const audio of remoteAudiosRef.current.values()) {
      audio.muted = !isSpeakerOnRef.current
      audio
        .play()
        .then(() => setAudioBlocked(false))
        .catch(() => {})
    }
  }, [])

  return {
    audioBlocked,
    micActive,
    unlockAudio,
  }
}
