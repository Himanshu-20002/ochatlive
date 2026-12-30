'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'
import type { Socket } from 'socket.io-client'

import {
  getRoomKickRemainingSeconds,
  saveRoomKickCooldown,
} from '@/lib/room-kick-cooldown'

type UseRoomSocketEventsOptions<TSeat, TViewer, TMsg> = {
  socket: Socket | null
  roomCode: string
  onState: (payload: {
    liveCount: number
    seats: TSeat[]
    lockedSeats?: number[]
    seatRequests?: Array<{
      userId: string
      name: string
      avatar: string
      gender: 'boy' | 'girl'
      seatNumber?: number
      requestedAt: number
    }>
    music?: {
      track: {
        trackId: string
        title: string
        artist: string
        coverUrl: string
        previewUrl: string
        duration: number
      } | null
      volume: number
      startedAt: number
      startedByUserId?: string
      updatedBy: string
    } | null
    viewers?: TViewer[]
    messages: TMsg[]
  }) => void
  onSeatsUpdated: (payload: { seats: TSeat[]; viewers?: TViewer[] }) => void
  onSeatLocksUpdated?: (lockedSeats: number[]) => void
  onSeatRequestReceived?: (req: {
    userId: string
    name: string
    avatar: string
    gender: 'boy' | 'girl'
    seatNumber?: number
    requestedAt: number
  }) => void
  onSeatRequestResolved?: (userId: string, approved: boolean) => void
  onSeatRequestSent?: () => void
  onMusicUpdated?: (
    music: {
      track: {
        trackId: string
        title: string
        artist: string
        coverUrl: string
        previewUrl: string
        duration: number
      } | null
      volume: number
      startedAt: number
      startedByUserId?: string
      updatedBy: string
    } | null,
  ) => void
  onPresence: (payload: { liveCount: number; viewers?: TViewer[] }) => void
  onChatMessage: (msg: TMsg) => void
  onChatCleared: () => void
  onThemeUpdated: (theme: string) => void
  onReactionBurst: () => void
  onSeatEmojiBurst: (userId: string, emoji: string) => void
  onMicForcedChange: (isMuted: boolean) => void
  onUnmuteRequest: (by: string) => void
  onForcedLeaveSeat: () => void
  onHostSeatLockUpdated?: (unlocked: boolean) => void
  onKicked: (reason: string | null, remainingSec: number) => void
  exitRoom: () => void
  showToast: (text: string) => void
}

/**
 * Shared Socket.IO room event binder for Official & Game Party rooms.
 * Uses a ref for callbacks so listeners stay bound without churn across renders.
 */
export function useRoomSocketEvents<TSeat, TViewer, TMsg>(
  options: UseRoomSocketEventsOptions<TSeat, TViewer, TMsg>,
) {
  const router = useRouter()
  const optsRef = useRef(options)
  optsRef.current = options

  const { socket, roomCode } = options

  useEffect(() => {
    if (!socket) return

    const onState = (payload: {
      liveCount: number
      seats: TSeat[]
      lockedSeats?: number[]
      seatRequests?: Array<{
        userId: string
        name: string
        avatar: string
        gender: 'boy' | 'girl'
        seatNumber?: number
        requestedAt: number
      }>
      viewers?: TViewer[]
      messages: TMsg[]
    }) => {
      optsRef.current.onState(payload)
    }

    const onSeatLocksUpdated = (payload: { lockedSeats?: number[] }) => {
      if (Array.isArray(payload?.lockedSeats)) {
        optsRef.current.onSeatLocksUpdated?.(payload.lockedSeats)
      }
    }

    const onSeatRequestReceived = (payload: {
      request?: {
        userId: string
        name: string
        avatar: string
        gender: 'boy' | 'girl'
        seatNumber?: number
        requestedAt: number
      }
    }) => {
      if (payload?.request?.userId) {
        optsRef.current.onSeatRequestReceived?.(payload.request)
      }
    }

    const onSeatRequestResolved = (payload: { userId?: string; approved?: boolean }) => {
      if (payload?.userId) {
        optsRef.current.onSeatRequestResolved?.(payload.userId, Boolean(payload.approved))
      }
    }

    const onSeatRequestSent = () => {
      optsRef.current.onSeatRequestSent?.()
    }

    const onMusicUpdated = (payload: {
      music?: {
        track: {
          trackId: string
          title: string
          artist: string
          coverUrl: string
          previewUrl: string
          duration: number
        } | null
        volume: number
        startedAt: number
        startedByUserId?: string
        updatedBy: string
      } | null
    }) => {
      optsRef.current.onMusicUpdated?.(payload?.music ?? null)
    }

    const onSeatsUpdated = (payload: { seats: TSeat[]; viewers?: TViewer[] }) => {
      optsRef.current.onSeatsUpdated(payload)
    }

    const onPresence = (payload: { liveCount: number; viewers?: TViewer[] }) => {
      optsRef.current.onPresence(payload)
    }

    const onChatMessage = (msg: TMsg) => {
      optsRef.current.onChatMessage(msg)
    }

    const onChatCleared = (payload: { clearedBy?: string }) => {
      optsRef.current.onChatCleared()
      optsRef.current.showToast(
        payload?.clearedBy ? `Chat cleared by ${payload.clearedBy}` : 'Chat cleared by admin',
      )
    }

    const onThemeUpdated = (payload: { theme?: string; updatedBy?: string }) => {
      if (!payload?.theme) return
      optsRef.current.onThemeUpdated(payload.theme)
      optsRef.current.showToast(
        payload.updatedBy ? `Theme updated by ${payload.updatedBy}` : 'Room theme updated',
      )
    }

    const onReactionBurst = () => {
      optsRef.current.onReactionBurst()
    }

    const onSeatEmojiBurst = (payload: { userId?: string; emoji?: string }) => {
      if (payload?.userId && payload?.emoji) {
        optsRef.current.onSeatEmojiBurst(payload.userId, payload.emoji)
      }
    }

    const onForcedMute = (payload: { isMuted?: boolean; by?: string }) => {
      const nextMuted = Boolean(payload?.isMuted)
      optsRef.current.onMicForcedChange(nextMuted)
      optsRef.current.showToast(
        payload?.by
          ? `${nextMuted ? 'Muted' : 'Unmuted'} by ${payload.by}`
          : nextMuted
            ? 'Your mic was muted'
            : 'Your mic was unmuted',
      )
    }

    const onUnmuteRequest = (payload: { by?: string }) => {
      optsRef.current.onUnmuteRequest(payload?.by || 'An official member')
    }

    const onForcedLeaveSeat = (payload: { by?: string }) => {
      optsRef.current.onForcedLeaveSeat()
      optsRef.current.showToast(
        payload?.by ? `Moved to audience by ${payload.by}` : 'Moved to audience',
      )
    }

    const onKicked = (payload: {
      kickedUntil?: number
      remainingSeconds?: number
      reason?: string
    }) => {
      saveRoomKickCooldown(
        roomCode,
        payload?.kickedUntil,
        payload?.remainingSeconds,
        payload?.reason,
      )
      const remaining = getRoomKickRemainingSeconds(roomCode)
      optsRef.current.onKicked(payload?.reason || null, remaining)
      optsRef.current.exitRoom()
      router.replace('/dashboard/rooms')
    }

    const onToast = (payload: { message?: string }) => {
      if (payload?.message) optsRef.current.showToast(payload.message)
    }

    const onError = (payload: { message?: string }) => {
      if (payload?.message) optsRef.current.showToast(payload.message)
    }

    const onHostSeatLockUpdated = (payload: {
      hostSeatsUnlocked?: boolean
      updatedBy?: string
    }) => {
      const unlocked = Boolean(payload?.hostSeatsUnlocked)
      optsRef.current.onHostSeatLockUpdated?.(unlocked)
      optsRef.current.showToast(
        unlocked
          ? `Host seat unlocked for all users${payload?.updatedBy ? ` by ${payload.updatedBy}` : ''}`
          : `Host seat locked to Officials & Hosts${payload?.updatedBy ? ` by ${payload.updatedBy}` : ''}`,
      )
    }

    socket.on('room:state', onState)
    socket.on('room:seats_updated', onSeatsUpdated)
    socket.on('room:presence', onPresence)
    socket.on('room:chat_message', onChatMessage)
    socket.on('room:chat_cleared', onChatCleared)
    socket.on('room:theme_updated', onThemeUpdated)
    socket.on('room:reaction_burst', onReactionBurst)
    socket.on('room:seat_emoji_burst', onSeatEmojiBurst)
    socket.on('room:forced_mute', onForcedMute)
    socket.on('room:unmute_request', onUnmuteRequest)
    socket.on('room:forced_leave_seat', onForcedLeaveSeat)
    socket.on('room:kicked', onKicked)
    socket.on('room:host_seat_lock_updated', onHostSeatLockUpdated)
    socket.on('room:seat_locks_updated', onSeatLocksUpdated)
    socket.on('seat:request_received', onSeatRequestReceived)
    socket.on('seat:request_resolved', onSeatRequestResolved)
    socket.on('seat:request_sent', onSeatRequestSent)
    socket.on('room:music_updated', onMusicUpdated)
    socket.on('room:toast', onToast)
    socket.on('room:error', onError)

    return () => {
      socket.off('room:state', onState)
      socket.off('room:seats_updated', onSeatsUpdated)
      socket.off('room:presence', onPresence)
      socket.off('room:chat_message', onChatMessage)
      socket.off('room:chat_cleared', onChatCleared)
      socket.off('room:theme_updated', onThemeUpdated)
      socket.off('room:reaction_burst', onReactionBurst)
      socket.off('room:seat_emoji_burst', onSeatEmojiBurst)
      socket.off('room:forced_mute', onForcedMute)
      socket.off('room:unmute_request', onUnmuteRequest)
      socket.off('room:forced_leave_seat', onForcedLeaveSeat)
      socket.off('room:kicked', onKicked)
      socket.off('room:host_seat_lock_updated', onHostSeatLockUpdated)
      socket.off('room:seat_locks_updated', onSeatLocksUpdated)
      socket.off('seat:request_received', onSeatRequestReceived)
      socket.off('seat:request_resolved', onSeatRequestResolved)
      socket.off('seat:request_sent', onSeatRequestSent)
      socket.off('room:music_updated', onMusicUpdated)
      socket.off('room:toast', onToast)
      socket.off('room:error', onError)
    }
  }, [socket, roomCode, router])
}
