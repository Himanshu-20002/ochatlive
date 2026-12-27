'use client'

import { usePathname, useRouter } from 'next/navigation'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { io, type Socket } from 'socket.io-client'

import { API_BASE_URL, getStoredAuthToken } from '@/lib/auth-client'
import { useRoomVoice } from '@/lib/use-room-voice'

export type ActiveRoomJoinUser = {
  id: string
  name: string
  avatar: string
  gender: 'boy' | 'girl' | 'male' | 'female' | 'other'
}

export type ActiveRoomSession = {
  roomCode: string
  title: string
  avatarUrl: string
  href: string
  isMinimized: boolean
  user: ActiveRoomJoinUser
}

export type ActiveRoomVoiceState = {
  isSeated: boolean
  seatLabel: string | null
  isMicOn: boolean
  isSpeakerOn: boolean
  isMutedByAdmin: boolean
}

type ActiveRoomContextValue = {
  activeRoom: ActiveRoomSession | null
  socket: Socket | null
  voiceState: ActiveRoomVoiceState
  enterRoom: (params: {
    roomCode: string
    title: string
    avatarUrl: string
    href: string
    user: ActiveRoomJoinUser
  }) => Socket | null
  minimizeRoom: () => void
  expandRoom: () => void
  exitRoom: () => void
  syncVoiceState: (patch: Partial<ActiveRoomVoiceState>) => void
  toggleMicFromBar: () => void
  toggleSpeakerFromBar: () => void
}

type ActiveRoomSpeakersContextValue = {
  audioBlocked: boolean
  activeSpeakerIds: string[]
  unlockAudio: () => void
}

const DEFAULT_VOICE_STATE: ActiveRoomVoiceState = {
  isSeated: false,
  seatLabel: null,
  isMicOn: false,
  isSpeakerOn: true,
  isMutedByAdmin: false,
}

const ActiveRoomContext = createContext<ActiveRoomContextValue | null>(null)
const ActiveRoomSpeakersContext = createContext<ActiveRoomSpeakersContextValue | null>(null)

export function ActiveRoomProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [activeRoom, setActiveRoom] = useState<ActiveRoomSession | null>(null)
  const [socket, setSocket] = useState<Socket | null>(null)
  const [voiceState, setVoiceState] = useState<ActiveRoomVoiceState>(DEFAULT_VOICE_STATE)

  const socketRef = useRef<Socket | null>(null)
  const activeRoomRef = useRef<ActiveRoomSession | null>(null)
  activeRoomRef.current = activeRoom
  const voiceStateRef = useRef<ActiveRoomVoiceState>(voiceState)
  voiceStateRef.current = voiceState

  // Keep isMinimized synced with current route so browser Back or profile links never leave invisible ghost audio
  useEffect(() => {
    setActiveRoom((prev) => {
      if (!prev) return prev
      const shouldBeMinimized = pathname !== prev.href
      if (prev.isMinimized === shouldBeMinimized) return prev
      return { ...prev, isMinimized: shouldBeMinimized }
    })
  }, [pathname])

  const disconnectSocket = useCallback(() => {
    const s = socketRef.current
    if (s) {
      s.emit('room:leave')
      s.disconnect()
      socketRef.current = null
      setSocket(null)
    }
  }, [])

  const exitRoom = useCallback(() => {
    disconnectSocket()
    setActiveRoom(null)
    setVoiceState(DEFAULT_VOICE_STATE)
  }, [disconnectSocket])

  const enterRoom = useCallback(
    ({
      roomCode,
      title,
      avatarUrl,
      href,
      user,
    }: {
      roomCode: string
      title: string
      avatarUrl: string
      href: string
      user: ActiveRoomJoinUser
    }): Socket | null => {
      const current = activeRoomRef.current
      const existingSocket = socketRef.current

      // Re-attaching to the same active/minimized room: keep LiveKit & Socket alive
      if (current && current.roomCode === roomCode && existingSocket) {
        setActiveRoom((prev) =>
          prev ? { ...prev, title, avatarUrl, href, user, isMinimized: false } : prev,
        )
        if (existingSocket.connected) {
          existingSocket.emit('room:join', { roomCode, user })
        }
        return existingSocket
      }

      // Switching from a different minimized room: cleanly leave old room first
      if (existingSocket) {
        existingSocket.emit('room:leave')
        existingSocket.disconnect()
        socketRef.current = null
      }

      const token = getStoredAuthToken()
      const nextSocket = io(`${API_BASE_URL}/rooms`, {
        auth: { token: token ?? '' },
        transports: ['websocket', 'polling'],
      })

      nextSocket.on('connect', () => {
        const latest = activeRoomRef.current
        nextSocket.emit('room:join', {
          roomCode: latest?.roomCode ?? roomCode,
          user: latest?.user ?? user,
        })
      })

      // Keep voice & seat state synced even while room UI is minimized
      nextSocket.on('room:forced_mute', (payload: { isMuted?: boolean }) => {
        const muted = Boolean(payload?.isMuted)
        setVoiceState((prev) => ({
          ...prev,
          isMicOn: !muted,
          isMutedByAdmin: muted,
        }))
      })
      nextSocket.on('room:forced_leave_seat', () => {
        setVoiceState((prev) => ({
          ...prev,
          isSeated: false,
          seatLabel: null,
          isMicOn: false,
          isMutedByAdmin: false,
        }))
      })
      nextSocket.on('room:kicked', () => {
        if (activeRoomRef.current?.isMinimized) {
          disconnectSocket()
          setActiveRoom(null)
          setVoiceState(DEFAULT_VOICE_STATE)
        }
      })

      socketRef.current = nextSocket
      setSocket(nextSocket)
      setVoiceState(DEFAULT_VOICE_STATE)
      setActiveRoom({
        roomCode,
        title,
        avatarUrl,
        href,
        isMinimized: false,
        user,
      })

      return nextSocket
    },
    [disconnectSocket],
  )

  const minimizeRoom = useCallback(() => {
    setActiveRoom((prev) => (prev ? { ...prev, isMinimized: true } : prev))
    router.push('/dashboard/rooms')
  }, [router])

  const expandRoom = useCallback(() => {
    const current = activeRoomRef.current
    if (!current) return
    setActiveRoom((prev) => (prev ? { ...prev, isMinimized: false } : prev))
    router.push(current.href)
  }, [router])

  const syncVoiceState = useCallback((patch: Partial<ActiveRoomVoiceState>) => {
    setVoiceState((prev) => {
      const next = { ...prev, ...patch }
      if (
        next.isSeated === prev.isSeated &&
        next.seatLabel === prev.seatLabel &&
        next.isMicOn === prev.isMicOn &&
        next.isSpeakerOn === prev.isSpeakerOn &&
        next.isMutedByAdmin === prev.isMutedByAdmin
      ) {
        return prev
      }
      return next
    })
  }, [])

  const toggleMicFromBar = useCallback(() => {
    const currentRoom = activeRoomRef.current
    const v = voiceStateRef.current
    if (!currentRoom || !v.isSeated || v.isMutedByAdmin) return
    const nextMic = !v.isMicOn
    setVoiceState((prev) => ({ ...prev, isMicOn: nextMic }))
    socketRef.current?.emit('seat:mute', {
      roomCode: currentRoom.roomCode,
      isMuted: !nextMic,
    })
  }, [])

  const toggleSpeakerFromBar = useCallback(() => {
    setVoiceState((prev) => ({ ...prev, isSpeakerOn: !prev.isSpeakerOn }))
  }, [])

  const { audioBlocked, activeSpeakerIds, unlockAudio } = useRoomVoice({
    roomCode: activeRoom?.roomCode ?? '',
    isSeated: Boolean(activeRoom && voiceState.isSeated),
    isMicOn: Boolean(activeRoom && voiceState.isMicOn),
    isSpeakerOn: voiceState.isSpeakerOn,
    onMicError: () => {
      const currentRoom = activeRoomRef.current
      setVoiceState((prev) => ({ ...prev, isMicOn: false }))
      if (currentRoom) {
        socketRef.current?.emit('seat:mute', {
          roomCode: currentRoom.roomCode,
          isMuted: true,
        })
      }
    },
  })

  useEffect(() => {
    return () => {
      disconnectSocket()
    }
  }, [disconnectSocket])

  const value = useMemo<ActiveRoomContextValue>(
    () => ({
      activeRoom,
      socket,
      voiceState,
      enterRoom,
      minimizeRoom,
      expandRoom,
      exitRoom,
      syncVoiceState,
      toggleMicFromBar,
      toggleSpeakerFromBar,
    }),
    [
      activeRoom,
      socket,
      voiceState,
      enterRoom,
      minimizeRoom,
      expandRoom,
      exitRoom,
      syncVoiceState,
      toggleMicFromBar,
      toggleSpeakerFromBar,
    ],
  )

  const speakersValue = useMemo<ActiveRoomSpeakersContextValue>(
    () => ({
      audioBlocked,
      activeSpeakerIds,
      unlockAudio,
    }),
    [audioBlocked, activeSpeakerIds, unlockAudio],
  )

  return (
    <ActiveRoomContext.Provider value={value}>
      <ActiveRoomSpeakersContext.Provider value={speakersValue}>
        {children}
      </ActiveRoomSpeakersContext.Provider>
    </ActiveRoomContext.Provider>
  )
}

export function useActiveRoom() {
  const ctx = useContext(ActiveRoomContext)
  if (!ctx) {
    throw new Error('useActiveRoom must be used within ActiveRoomProvider')
  }
  return ctx
}

export function useActiveRoomSpeakers() {
  const ctx = useContext(ActiveRoomSpeakersContext)
  if (!ctx) {
    throw new Error('useActiveRoomSpeakers must be used within ActiveRoomProvider')
  }
  return ctx
}
