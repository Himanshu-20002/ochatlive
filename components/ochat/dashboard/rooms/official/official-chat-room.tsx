'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  Crown,
  Eye,
  Gamepad2,
  Gift,
  Heart,
  Mic,
  MicOff,
  Smile,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type Socket } from 'socket.io-client'

import {
  officialChatRoomMeta,
  officialRoomGifts,
  type OfficialChatMessage,
  type OfficialGiftItem,
  type OfficialSeat,
} from '@/Data/official-chat-dummy-data'
import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { resolveAvatarUrl } from '@/lib/auth-client'
import { getRoomKickRemainingSeconds } from '@/lib/room-kick-cooldown'
import { cn } from '@/lib/utils'
import type { OChatProfileMusic } from '@/lib/auth-client'
import { useDashboardSession } from '../../dashboard-session-provider'
import { ProfileMusicPlayer } from '../../profile-music-player'
import { useUserProfileSheet } from '../../user-profile-sheet'
import { useActiveRoom, useActiveRoomSpeakers } from '../shared/active-room-provider'
import {
  AdminEmptySeatSheet,
  RoomClearChatModal,
  RoomKickCooldownOverlay,
  RoomSeatEmojiSheet,
  RoomUnmuteRequestModal,
} from '../shared/room-action-sheets'
import { RoomControlDock } from '../shared/room-control-dock'
import { RoomChatFeed } from '../shared/room-chat-feed'
import { RoomExitModal } from '../shared/room-exit-modal'
import { useRoomSocketEvents } from '../shared/use-room-socket-events'
import {
  type ModerationAction,
  type ModerationTarget,
  RoomModerationSheet,
} from '../shared/room-moderation-sheet'
import { RoomProfileSheet } from '../shared/room-profile-sheet'
import { RoomThemeSheet } from '../shared/room-theme-sheet'
import { RoomTopNavbar } from '../shared/room-top-navbar'
import {
  pickActiveOrUpcomingRoomEvent,
  RoomEventTopBadge,
} from '../shared/room-event-top-badge'
import { QUICK_CHAT_CHIPS, RoomHubGridIcon } from '../shared/room-hub-grid-icon'
import { RoomMusicHubCard } from '../shared/room-music-card'
import {
  SeatRequestPopup,
  TakeMicButton,
  type SeatRequestItem,
} from '../shared/seat-request-popup'
import { useRoomControls } from '../shared/use-room-controls'
import { type RoomMusicState, useRoomBackgroundMusic } from '../shared/use-room-music'
import { PalaceSeat } from './palace-seat'

function createEmptyOfficialSeats(): OfficialSeat[] {
  return [
    { id: 'host-1', seatNumber: 1, tier: 'vip', label: 'Host' },
    { id: 'host-2', seatNumber: 2, tier: 'vip', label: 'Co-Host' },
    { id: 'guest-1', seatNumber: 3, tier: 'guest', label: '#1' },
    { id: 'guest-2', seatNumber: 4, tier: 'guest', label: '#2' },
    { id: 'guest-3', seatNumber: 5, tier: 'guest', label: '#3' },
    { id: 'guest-4', seatNumber: 6, tier: 'guest', label: '#4' },
    { id: 'guest-5', seatNumber: 7, tier: 'guest', label: '#5' },
    { id: 'guest-6', seatNumber: 8, tier: 'guest', label: '#6' },
  ]
}

type ServerSeatSnapshot = {
  seatNumber: number
  occupant: {
    userId: string
    socketId?: string
    name: string
    avatar: string
    gender: 'boy' | 'girl'
    officialTier?: string
    isMuted: boolean
  } | null
}

type RoomViewer = {
  userId: string
  name: string
  avatar: string
  gender: 'boy' | 'girl'
}

const TWINKLE_STARS = [
  { pos: 'top-[9%] left-[14%]', delay: '0s', duration: '3.8s' },
  { pos: 'top-[14%] left-[29%]', delay: '1.2s', duration: '4.6s' },
  { pos: 'top-[7%] left-[47%]', delay: '0.5s', duration: '4.1s' },
  { pos: 'top-[17%] left-[63%]', delay: '1.9s', duration: '5.2s' },
  { pos: 'top-[11%] left-[79%]', delay: '0.8s', duration: '3.9s' },
  { pos: 'top-[22%] left-[21%]', delay: '2.1s', duration: '4.8s' },
  { pos: 'top-[25%] left-[53%]', delay: '1.4s', duration: '4.3s' },
  { pos: 'top-[20%] left-[86%]', delay: '0.3s', duration: '5s' },
  { pos: 'top-[29%] left-[38%]', delay: '2.5s', duration: '4.4s' },
] as const

const SKY_CLOUDS = [
  { pos: 'top-[22%] left-[12%] w-16', delay: '0s', duration: '14s', mode: 'rise' },
  { pos: 'top-[14%] left-[26%] w-14', delay: '-3s', duration: '18s', mode: 'side' },
  { pos: 'top-[28%] left-[44%] w-14', delay: '-5s', duration: '17s', mode: 'rise' },
  { pos: 'top-[18%] right-[14%] w-16', delay: '-10s', duration: '20s', mode: 'side' },
] as const

const LOUNGE_ACTIVITIES = [
  { id: 'act-td', title: 'Truth or Dare', emoji: '⚡', desc: 'Royal stage challenge' },
  { id: 'act-spin', title: 'Lucky Wheel', emoji: '🎡', desc: 'Win bonus coins' },
  { id: 'act-trivia', title: 'Music Trivia', emoji: '🎵', desc: 'Guess the track' },
] as const

export function OfficialChatRoom() {
  const router = useRouter()
  const { user } = useDashboardSession()
  const { openUserProfile } = useUserProfileSheet()
  const currentUserId = user?.id ?? 'guest'
  const currentUserName = user?.name ?? 'Guest'
  const currentUserAvatar = resolveAvatarUrl(user?.avatarUrl) || PRESET_AVATARS[0].src
  const currentUserGender: 'boy' | 'girl' = user?.gender === 'GIRL' ? 'girl' : 'boy'
  const canTakeHostSeat = Boolean(
    user?.isHost ||
    user?.officialTier === 'INTERNAL' ||
    user?.officialTier === 'EXTERNAL',
  )

  const [seats, setSeats] = useState<OfficialSeat[]>(createEmptyOfficialSeats)
  const [viewers, setViewers] = useState<RoomViewer[]>([])
  const [liveCount, setLiveCount] = useState(1)
  const [isMicOn, setIsMicOn] = useState(false)
  const [isAudioOn, setIsAudioOn] = useState(true)
  const [messages, setMessages] = useState<OfficialChatMessage[]>([])
  const [activeSheet, setActiveSheet] = useState<'none' | 'gifts' | 'games' | 'viewers'>('none')
  const [isTabHidden, setIsTabHidden] = useState(false)
  const [showExitModal, setShowExitModal] = useState(false)
  const [unmuteRequestBy, setUnmuteRequestBy] = useState<string | null>(null)
  const [hostSeatsUnlocked, setHostSeatsUnlocked] = useState(false)
  const [lockedSeats, setLockedSeats] = useState<number[]>([])
  const [seatRequests, setSeatRequests] = useState<SeatRequestItem[]>([])
  const [hasRequestedMic, setHasRequestedMic] = useState(false)
  const [emptySeatAction, setEmptySeatAction] = useState<number | null>(null)
  const [roomMusic, setRoomMusic] = useState<RoomMusicState | null>(null)
  const [showMusicPicker, setShowMusicPicker] = useState(false)
  const [kickCooldownSec, setKickCooldownSec] = useState(() =>
    getRoomKickRemainingSeconds(officialChatRoomMeta.roomId),
  )
  const [kickReason, setKickReason] = useState<string | null>(null)
  const [toastText, setToastText] = useState<string | null>(null)
  const [reactionBursts, setReactionBursts] = useState<number[]>([])
  const [isExiting, setIsExiting] = useState(false)

  const socketRef = useRef<Socket | null>(null)
  const chatListRef = useRef<HTMLUListElement>(null)
  const toastTimerRef = useRef<number | null>(null)
  const exitTimerRef = useRef<number | null>(null)

  const showToast = useCallback((text: string) => {
    setToastText(text)
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToastText(null), 2200)
  }, [])

  const clearMessages = useCallback(() => setMessages([]), [])
  const handleOpenExitModal = useCallback(() => setShowExitModal(true), [])
  const handleBackToRooms = useCallback(() => router.replace('/dashboard/rooms'), [router])

  useEffect(() => {
    if (kickCooldownSec <= 0) return
    const timer = window.setInterval(() => {
      setKickCooldownSec(getRoomKickRemainingSeconds(officialChatRoomMeta.roomId))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [kickCooldownSec])

  const {
    roomProfile,
    isRoomProfileOpen,
    isRoomFollowed,
    isFollowPending,
    showThemeSheet,
    isSavingTheme,
    selectedThemeId,
    activeTheme,
    showClearChatModal,
    isClearingChat,
    showEmojiPicker,
    moderationTarget,
    seatEmojis,
    triggerSeatEmoji,
    applyRemoteTheme,
    handleOpenRoomProfile,
    handleCloseRoomProfile,
    handleOpenThemeSheet,
    handleCloseThemeSheet,
    handleOpenClearChat,
    handleCloseClearChat,
    handleOpenEmojiPicker,
    handleCloseEmojiPicker,
    handleOpenModeration,
    handleCloseModeration,
    handleToggleRoomFollow,
    handleSelectTheme,
    handleConfirmClearChat,
    handleShareRoom,
    handleRoomUpdated,
  } = useRoomControls({
    roomCode: officialChatRoomMeta.roomId,
    fallbackTitle: officialChatRoomMeta.title,
    showToast,
    onChatCleared: clearMessages,
  })

  const isRoomAdmin =
    user?.officialTier === 'INTERNAL' ||
    user?.officialTier === 'EXTERNAL' ||
    Boolean(roomProfile?.canEdit)

  const applyServerSeats = (serverSeats: ServerSeatSnapshot[]) => {
    const base = createEmptyOfficialSeats()
    const map = new Map(serverSeats.map((s) => [s.seatNumber, s.occupant]))
    setSeats(
      base.map((seat) => {
        const occ = map.get(seat.seatNumber)
        if (!occ) return seat
        return {
          ...seat,
          occupant: {
            userId: occ.userId,
            name: occ.name,
            avatar: occ.avatar,
            officialTier: occ.officialTier,
            isMuted: occ.isMuted,
            isSpeaking: false,
            isCurrentUser: occ.userId === currentUserId,
          },
        }
      }),
    )
  }

  const spawnLocalReaction = () => {
    const id = Date.now() + Math.random()
    setReactionBursts((prev) => [...prev.slice(-6), id])
    window.setTimeout(() => {
      setReactionBursts((prev) => prev.filter((item) => item !== id))
    }, 1500)
  }

  const handlePruneExpiredMessages = useCallback((expiredIds: string[]) => {
    const expiredSet = new Set(expiredIds)
    setMessages((prev) => prev.filter((m) => !expiredSet.has(m.id)))
  }, [])

  const {
    socket: activeSocket,
    enterRoom,
    minimizeRoom,
    exitRoom,
    syncVoiceState,
  } = useActiveRoom()
  const { audioBlocked, activeSpeakerIds, unlockAudio } = useActiveRoomSpeakers()

  const { musicBlocked, unlockMusic } = useRoomBackgroundMusic({
    music: roomMusic,
    isAudioOn,
    activeSpeakerIds,
  })

  const canControlMusic =
    user?.officialTier === 'INTERNAL' || user?.officialTier === 'EXTERNAL'
  const handleSelectRoomMusic = useCallback((track: OChatProfileMusic | null) => {
    socketRef.current?.emit('room:music_set', {
      roomCode: officialChatRoomMeta.roomId,
      track,
    })
    showToast(track ? `🎵 Playing ${track.title}` : 'Room music stopped')
  }, [showToast])
  const handleAdjustMusicVolume = useCallback(
    (delta: number) => {
      setRoomMusic((prev) => {
        const current = prev?.volume ?? 0.35
        const next = Math.min(1, Math.max(0, Number((current + delta).toFixed(2))))
        socketRef.current?.emit('room:music_volume', {
          roomCode: officialChatRoomMeta.roomId,
          volume: next,
        })
        return prev ? { ...prev, volume: next } : prev
      })
    },
    [],
  )
  const handleOpenMusicFromHub = useCallback(() => {
    setActiveSheet('none')
    setShowMusicPicker(true)
  }, [])
  const activeOrNextEvent = useMemo(
    () => pickActiveOrUpcomingRoomEvent(roomProfile?.events),
    [roomProfile?.events],
  )
  const handleStopRoomMusic = useCallback(() => {
    socketRef.current?.emit('room:music_set', {
      roomCode: officialChatRoomMeta.roomId,
      track: null,
    })
    showToast('Room music stopped')
  }, [showToast])

  useEffect(() => {
    const socket = enterRoom({
      roomCode: officialChatRoomMeta.roomId,
      title: roomProfile?.title ?? officialChatRoomMeta.title,
      avatarUrl: roomProfile?.avatarUrl ?? officialChatRoomMeta.avatar,
      href: '/dashboard/rooms/official',
      user: {
        id: currentUserId,
        name: currentUserName,
        avatar: currentUserAvatar,
        gender: currentUserGender,
      },
    })
    socketRef.current = socket

    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current)
    }
  }, [currentUserId, currentUserName, currentUserAvatar, currentUserGender, enterRoom])

  useRoomSocketEvents<
    ServerSeatSnapshot,
    RoomViewer,
    { id: string; author: string; text: string; isSystem?: boolean }
  >({
    socket: activeSocket,
    roomCode: officialChatRoomMeta.roomId,
    onState: (payload) => {
      setLiveCount(Math.max(1, payload.liveCount))
      applyServerSeats(payload.seats)
      if (Array.isArray(payload.lockedSeats)) setLockedSeats(payload.lockedSeats)
      if (Array.isArray(payload.seatRequests)) setSeatRequests(payload.seatRequests)
      if (payload.music !== undefined) setRoomMusic(payload.music ?? null)
      if (payload.viewers) setViewers(payload.viewers)
      if (typeof (payload as { hostSeatsUnlocked?: boolean }).hostSeatsUnlocked === 'boolean') {
        setHostSeatsUnlocked(Boolean((payload as { hostSeatsUnlocked?: boolean }).hostSeatsUnlocked))
      }
      const cutoff = Date.now() - 30_000
      setMessages(
        (payload.messages ?? [])
          .filter((m) => {
            const ts = (m as { createdAt?: string }).createdAt
              ? Date.parse((m as { createdAt?: string }).createdAt!)
              : Number.NaN
            return Number.isNaN(ts) || ts >= cutoff
          })
          .map((m) => ({
            id: m.id,
            sender: m.author,
            text: m.text,
            isSystem: m.isSystem,
            createdAt: (m as { createdAt?: string }).createdAt,
          })),
      )
    },
    onSeatsUpdated: (payload) => {
      applyServerSeats(payload.seats)
      if (payload.viewers) setViewers(payload.viewers)
    },
    onSeatLocksUpdated: setLockedSeats,
    onSeatRequestReceived: (req) => {
      setSeatRequests((prev) => [req, ...prev.filter((r) => r.userId !== req.userId)])
    },
    onSeatRequestResolved: (userId) => {
      setSeatRequests((prev) => prev.filter((r) => r.userId !== userId))
      if (userId === currentUserId) setHasRequestedMic(false)
    },
    onSeatRequestSent: () => {
      setHasRequestedMic(true)
      showToast('Mic request sent to room admins!')
    },
    onMusicUpdated: setRoomMusic,
    onPresence: (payload) => {
      setLiveCount(Math.max(1, payload.liveCount))
      if (payload.viewers) setViewers(payload.viewers)
    },
    onChatMessage: (m) => {
      setMessages((prev) => {
        if (prev.some((item) => item.id === m.id)) return prev
        return [
          ...prev.slice(-39),
          {
            id: m.id,
            sender: m.author,
            text: m.text,
            isSystem: m.isSystem,
            createdAt: (m as { createdAt?: string }).createdAt ?? new Date().toISOString(),
          },
        ]
      })
    },
    onChatCleared: () => setMessages([]),
    onThemeUpdated: applyRemoteTheme,
    onReactionBurst: spawnLocalReaction,
    onSeatEmojiBurst: triggerSeatEmoji,
    onMicForcedChange: (isMuted) => {
      setIsMicOn(!isMuted)
      if (isMuted) setUnmuteRequestBy(null)
    },
    onUnmuteRequest: setUnmuteRequestBy,
    onForcedLeaveSeat: () => setIsMicOn(false),
    onKicked: (reason, remaining) => {
      setKickReason(reason)
      setKickCooldownSec(remaining)
    },
    onHostSeatLockUpdated: setHostSeatsUnlocked,
    exitRoom,
    showToast,
  })

  const handleConfirmExit = () => {
    if (isExiting) return
    setShowExitModal(false)
    setIsExiting(true)
    exitRoom()
    exitTimerRef.current = window.setTimeout(() => {
      router.push('/dashboard/rooms')
    }, 150)
  }

  const handleMinimizeRoom = useCallback(() => {
    setShowExitModal(false)
    minimizeRoom()
  }, [minimizeRoom])

  const handleToggleHostSeats = useCallback(() => {
    socketRef.current?.emit('room:toggle_host_seat_lock', {
      roomCode: officialChatRoomMeta.roomId,
      unlocked: !hostSeatsUnlockedRef.current,
    })
  }, [])

  const vipSeats = useMemo(() => seats.filter((s) => s.tier === 'vip'), [seats])
  const guestSeats = useMemo(() => seats.filter((s) => s.tier === 'guest'), [seats])
  const mySeat = useMemo(() => seats.find((s) => s.occupant?.isCurrentUser) ?? null, [seats])
  const isUserSeated = Boolean(mySeat)

  useEffect(() => {
    syncVoiceState({
      isSeated: isUserSeated,
      seatLabel: mySeat ? (mySeat.tier === 'vip' ? mySeat.label : `Seat ${mySeat.seatNumber}`) : null,
      isMicOn,
      isSpeakerOn: isAudioOn,
    })
  }, [isUserSeated, mySeat, isMicOn, isAudioOn, syncVoiceState])

  // Pause infinite ambient sky animations when tab is hidden to prevent GPU thermal throttling
  useEffect(() => {
    const onVisibility = () => setIsTabHidden(document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  // Reference-stable sync of LiveKit active speakers onto seat wave rings (skips untouched seats)
  useEffect(() => {
    const activeSet = new Set(activeSpeakerIds)
    setSeats((prev) => {
      let anyChanged = false
      const next = prev.map((seat) => {
        if (!seat.occupant) return seat
        const nextSpeaking =
          !seat.occupant.isMuted &&
          Boolean(seat.occupant.userId && activeSet.has(seat.occupant.userId))
        if (seat.occupant.isSpeaking === nextSpeaking) return seat
        anyChanged = true
        return {
          ...seat,
          occupant: {
            ...seat.occupant,
            isSpeaking: nextSpeaking,
          },
        }
      })
      return anyChanged ? next : prev
    })
  }, [activeSpeakerIds])

  useEffect(() => {
    const list = chatListRef.current
    if (!list) return
    const rafId = window.requestAnimationFrame(() => {
      list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' })
    })
    return () => window.cancelAnimationFrame(rafId)
  }, [messages.length])

  const canTakeHostSeatRef = useRef(canTakeHostSeat)
  canTakeHostSeatRef.current = canTakeHostSeat
  const lockedSeatSet = useMemo(() => new Set(lockedSeats), [lockedSeats])
  const allSeatsLocked = useMemo(
    () =>
      seats.every(
        (s) =>
          Boolean(s.occupant) ||
          lockedSeatSet.has(s.seatNumber) ||
          (s.tier === 'vip' && !hostSeatsUnlocked),
      ),
    [seats, lockedSeatSet, hostSeatsUnlocked],
  )
  const handleToggleLockAllSeats = useCallback(() => {
    socketRef.current?.emit('seat:lock_toggle', {
      roomCode: officialChatRoomMeta.roomId,
      all: true,
      locked: !allSeatsLocked,
    })
  }, [allSeatsLocked])
  const handleToggleSingleSeatLock = useCallback((seatNumber: number, nextLocked: boolean) => {
    socketRef.current?.emit('seat:lock_toggle', {
      roomCode: officialChatRoomMeta.roomId,
      seatNumber,
      locked: nextLocked,
    })
    setEmptySeatAction(null)
    showToast(nextLocked ? `Seat #${seatNumber} locked` : `Seat #${seatNumber} unlocked`)
  }, [showToast])
  const handleAdminSitOnSeat = useCallback((seatNumber: number) => {
    setEmptySeatAction(null)
    socketRef.current?.emit('seat:take', {
      roomCode: officialChatRoomMeta.roomId,
      seatNumber,
      isMuted: !isMicOnRef.current,
    })
    showToast(`Seated on Seat ${seatNumber}!`)
  }, [showToast])
  const handleTakeMicClick = useCallback(() => {
    if (hasRequestedMic) {
      socketRef.current?.emit('seat:request_cancel', { roomCode: officialChatRoomMeta.roomId })
      setHasRequestedMic(false)
      showToast('Mic request cancelled')
      return
    }
    socketRef.current?.emit('seat:request_mic', { roomCode: officialChatRoomMeta.roomId })
  }, [hasRequestedMic, showToast])
  const handleRespondSeatRequest = useCallback((userId: string, approve: boolean) => {
    socketRef.current?.emit('seat:request_respond', {
      roomCode: officialChatRoomMeta.roomId,
      targetUserId: userId,
      approve,
    })
  }, [])

  const hostSeatsUnlockedRef = useRef(hostSeatsUnlocked)
  hostSeatsUnlockedRef.current = hostSeatsUnlocked
  const isMicOnRef = useRef(isMicOn)
  isMicOnRef.current = isMicOn
  const isRoomAdminRef = useRef(isRoomAdmin)
  isRoomAdminRef.current = isRoomAdmin

  const handleSeatClick = useCallback(
    (seat: OfficialSeat) => {
      if (seat.occupant?.isCurrentUser) {
        socketRef.current?.emit('seat:leave', { roomCode: officialChatRoomMeta.roomId })
        showToast('Stepped down to audience')
        return
      }

      if (seat.occupant) {
        if (seat.occupant.userId) {
          if (isRoomAdminRef.current) {
            handleOpenModeration({
              userId: seat.occupant.userId,
              name: seat.occupant.name,
              avatar: seat.occupant.avatar,
              seatNumber: seat.seatNumber,
              isMuted: seat.occupant.isMuted,
            })
          } else {
            openUserProfile(seat.occupant.userId, {
              name: seat.occupant.name,
              avatarUrl: seat.occupant.avatar,
            })
          }
        }
        return
      }

      if (seat.tier === 'vip' && !canTakeHostSeatRef.current && !hostSeatsUnlockedRef.current) {
        showToast('🔒 Only Officials & Hosts can sit on the Host throne')
        return
      }

      if (isRoomAdminRef.current) {
        setEmptySeatAction(seat.seatNumber)
        return
      }

      socketRef.current?.emit('seat:take', {
        roomCode: officialChatRoomMeta.roomId,
        seatNumber: seat.seatNumber,
        isMuted: !isMicOnRef.current,
      })
      showToast(`Took ${seat.tier === 'vip' ? seat.label : `Seat ${seat.seatNumber}`}`)
    },
    [handleOpenModeration, openUserProfile, showToast],
  )

  const handleViewModeratedProfile = useCallback(
    (target: ModerationTarget) => {
      handleCloseModeration()
      openUserProfile(target.userId, {
        name: target.name,
        avatarUrl: target.avatar,
      })
    },
    [handleCloseModeration, openUserProfile],
  )

  const handleStayMuted = useCallback(() => setUnmuteRequestBy(null), [])

  const handleAcceptUnmute = useCallback(() => {
    setUnmuteRequestBy(null)
    setIsMicOn(true)
    socketRef.current?.emit('seat:mute', {
      roomCode: officialChatRoomMeta.roomId,
      isMuted: false,
    })
    showToast('Mic is live')
  }, [showToast])

  const handleModerateTarget = useCallback(
    (target: ModerationTarget, action: ModerationAction) => {
      handleCloseModeration()
      socketRef.current?.emit('room:moderate', {
        roomCode: officialChatRoomMeta.roomId,
        targetUserId: target.userId,
        action,
      })
    },
    [handleCloseModeration],
  )

  const handleToggleMic = () => {
    const nextMic = !isMicOn
    setIsMicOn(nextMic)
    socketRef.current?.emit('seat:mute', {
      roomCode: officialChatRoomMeta.roomId,
      isMuted: !nextMic,
    })
    if (!isUserSeated) {
      showToast('Take a seat on stage to speak!')
    } else {
      showToast(nextMic ? 'Mic is live' : 'Mic muted')
    }
  }

  const handleSendChatText = useCallback((trimmed: string) => {
    socketRef.current?.emit('room:chat', {
      roomCode: officialChatRoomMeta.roomId,
      text: trimmed,
    })
  }, [])

  const handleQuickChip = (chip: string) => {
    socketRef.current?.emit('room:chat', {
      roomCode: officialChatRoomMeta.roomId,
      text: chip,
    })
  }

  const handleSendGift = (gift: OfficialGiftItem) => {
    setActiveSheet('none')
    socketRef.current?.emit('room:gift', {
      roomCode: officialChatRoomMeta.roomId,
      giftName: gift.name,
      emoji: gift.icon,
      coins: gift.coins,
    })
    showToast(`${gift.icon} Sent ${gift.name}!`)
  }

  const handleReactionBurst = () => {
    socketRef.current?.emit('room:reaction', {
      roomCode: officialChatRoomMeta.roomId,
      emoji: '❤️',
    })
  }

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#261844] text-surface transition-[opacity,transform] duration-250 ease-out will-change-transform md:mx-auto md:max-w-md md:shadow-lavender',
        isExiting && 'pointer-events-none scale-[0.97] opacity-0',
      )}
    >
      {/* Twilight Sky + Palace Backdrop Layer */}
      <div
        aria-hidden="true"
        style={{ background: activeTheme.gradient }}
        className="pointer-events-none absolute inset-0"
      />
      <div
        aria-hidden="true"
        style={{
          background: `radial-gradient(circle at 50% 28%, ${activeTheme.glowColor}, transparent 68%)`,
        }}
        className="pointer-events-none absolute inset-0"
      />

      {/* Clean Blinking & Moving Stars + Small Rising/Sideways Clouds (paused when hidden/modal open) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 overflow-hidden [contain:layout_style_paint]"
      >
        {TWINKLE_STARS.map((star, idx) => {
          const paused =
            isTabHidden ||
            activeSheet !== 'none' ||
            isRoomProfileOpen ||
            showExitModal ||
            showClearChatModal ||
            showThemeSheet ||
            showEmojiPicker
          return (
            <span
              key={idx}
              style={{
                animationDelay: star.delay,
                animationDuration: star.duration,
                animationPlayState: paused ? 'paused' : 'running',
              }}
              className={cn(
                'animate-palace-star absolute size-[3px] rounded-full bg-amber-100/85 will-change-transform',
                star.pos,
              )}
            />
          )
        })}

        {/* Small Soft Rising & Sideways Drifting Twilight Clouds (pure transform+opacity, zero SVG blur) */}
        {SKY_CLOUDS.map((cloud, idx) => {
          const paused =
            isTabHidden ||
            activeSheet !== 'none' ||
            isRoomProfileOpen ||
            showExitModal ||
            showClearChatModal ||
            showThemeSheet ||
            showEmojiPicker
          return (
            <svg
              key={idx}
              viewBox="0 0 120 46"
              style={{
                animationDelay: cloud.delay,
                animationDuration: cloud.duration,
                animationPlayState: paused ? 'paused' : 'running',
              }}
              className={cn(
                'absolute h-auto will-change-transform',
                cloud.mode === 'side' ? 'animate-palace-cloud-side' : 'animate-palace-cloud',
                cloud.pos,
              )}
              fill="rgba(243, 214, 252, 0.2)"
            >
              <path d="M20 38h80c10 0 17-6 17-14 0-8-6-14-14-15-4-5-10-7-16-6-5-7-16-8-24-3-6-4-14-4-20 1-8-1-16 3-19 11-7 1-13 7-13 14 0 7 6 12 19 12Z" />
            </svg>
          )
        })}
      </div>

      {/* Top Palace Header — shared RoomTopNavbar */}
      <RoomTopNavbar
        title={roomProfile?.title ?? officialChatRoomMeta.title}
        roomId={officialChatRoomMeta.roomId}
        avatarUrl={roomProfile?.avatarUrl ?? officialChatRoomMeta.avatar}
        liveCount={liveCount}
        isOfficial
        canManageRoom={isRoomAdmin}
        showHostSeatToggle
        hostSeatsUnlocked={hostSeatsUnlocked}
        allSeatsLocked={allSeatsLocked}
        onToggleLockAllSeats={canTakeHostSeat ? handleToggleLockAllSeats : undefined}
        onToggleHostSeats={handleToggleHostSeats}
        isFollowed={isRoomFollowed}
        onProfileClick={handleOpenRoomProfile}
        onToggleFollow={handleToggleRoomFollow}
        onChangeTheme={handleOpenThemeSheet}
        onClearChat={handleOpenClearChat}
        onShare={handleShareRoom}
        onLeave={handleOpenExitModal}
        style={{ animationDelay: '50ms' }}
        className={cn(
          'animate-palace-drop pb-1.5 transition-[opacity,transform] duration-200',
          isExiting && '-translate-y-3 opacity-0',
        )}
      />

      {activeOrNextEvent && (
        <div className="relative z-30 flex justify-center px-4 pb-1">
          <RoomEventTopBadge event={activeOrNextEvent} onClick={handleOpenRoomProfile} />
        </div>
      )}

      {/* Minimal Top-Right Audience Avatars */}
      {(audioBlocked || musicBlocked) && (
        <div className="relative z-30 flex justify-center px-4 pb-1">
          <button
            type="button"
            onClick={() => {
              unlockAudio()
              unlockMusic()
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/90 px-3.5 py-1 text-[11px] font-extrabold text-ink shadow-md transition active:scale-95"
          >
            <Volume2 className="size-3.5" aria-hidden="true" />
            Tap to enable room audio
          </button>
        </div>
      )}
      <div className="relative z-20 flex h-8 shrink-0 items-center justify-end px-3.5">
        {viewers.length > 0 ? (
          <button
            type="button"
            onClick={() => setActiveSheet((prev) => (prev === 'viewers' ? 'none' : 'viewers'))}
            aria-label={`${viewers.length} viewers in audience`}
            className="inline-flex items-center -space-x-1.5 rounded-full py-0.5 transition-transform active:scale-95"
          >
            <AnimatePresence initial={false}>
              {viewers.slice(0, 5).map((v) => {
                const isMe = v.userId === currentUserId
                return (
                  <motion.img
                    key={v.userId}
                    initial={{ opacity: 0, scale: 0.6 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.6 }}
                    transition={{ duration: 0.18 }}
                    src={v.avatar || PRESET_AVATARS[0].src}
                    alt={v.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                        e.currentTarget.src = PRESET_AVATARS[0].src
                      }
                    }}
                    className={cn(
                      'size-7 rounded-full object-cover ring-2',
                      isMe ? 'ring-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.5)]' : 'ring-[#261844]',
                    )}
                  />
                )
              })}
            </AnimatePresence>
            {viewers.length > 5 && (
              <span className="grid size-7 place-items-center rounded-full bg-white/15 text-[10px] font-extrabold text-surface ring-2 ring-[#261844] backdrop-blur-md">
                +{viewers.length - 5}
              </span>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setActiveSheet((prev) => (prev === 'viewers' ? 'none' : 'viewers'))}
            aria-label="0 viewers in audience"
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-semibold text-white/55 transition-colors hover:text-white/80"
          >
            Audience · 0
          </button>
        )}
      </div>

      {/* Floating Toast */}
      {toastText && (
        <div
          role="status"
          className="pointer-events-none absolute top-16 left-1/2 z-[90] -translate-x-1/2 rounded-full border border-amber-300/50 bg-[#24163e]/90 px-3.5 py-1 text-xs font-bold whitespace-nowrap text-amber-200 shadow-lg backdrop-blur-md"
        >
          {toastText}
        </div>
      )}

      {/* Layered Royal Palace Stage — seamless bottom fade into chat */}
      <section aria-label="Royal Palace Stage" className="relative z-10 mt-1 w-full shrink-0 [contain:layout_style_paint]">
        <div className="relative mx-auto aspect-square w-full max-w-md overflow-hidden">
          {/* Layer 1: Marble Arches, Columns & Purple-Gold Carpet with smooth bottom fade */}
          <img
            src="/images/rooms/official-chat/palace-arches.webp"
            alt=""
            decoding="async"
            className="animate-palace-arches pointer-events-none absolute inset-0 h-full w-full object-cover object-top [mask-image:linear-gradient(to_bottom,black_74%,transparent_100%)] select-none"
          />

          {/* Layer 2: Flanking Floral Urn Pedestals (left & mirrored right, tucked closer inside) */}
          <img
            src="/images/rooms/official-chat/urn-pedestal.webp"
            alt=""
            decoding="async"
            style={{ '--wing-x': '-20px', '--wing-sx': 1, animationDelay: '90ms' } as CSSProperties}
            className="animate-palace-wing pointer-events-none absolute bottom-[13%] left-[3.5%] z-[5] w-[14.5%] object-contain select-none"
          />
          <img
            src="/images/rooms/official-chat/urn-pedestal.webp"
            alt=""
            decoding="async"
            style={{ '--wing-x': '20px', '--wing-sx': -1, animationDelay: '90ms' } as CSSProperties}
            className="animate-palace-wing pointer-events-none absolute right-[3.5%] bottom-[13%] z-[5] w-[14.5%] object-contain select-none"
          />

          {/* Layer 3: Upper Royal Podium */}
          <img
            src="/images/rooms/official-chat/podium-upper.webp"
            alt=""
            decoding="async"
            style={{ animationDelay: '130ms' }}
            className="animate-palace-rise pointer-events-none absolute bottom-[16.5%] left-1/2 z-10 w-[72%] -translate-x-1/2 object-contain select-none"
          />

          {/* Layer 4A: Top Tier — 2 Host Thrones (Officials & Hosts) */}
          <div className="absolute bottom-[40.5%] left-1/2 z-15 flex -translate-x-1/2 items-end justify-center gap-3 sm:gap-5">
            {vipSeats.map((seat, idx) => (
              <PalaceSeat
                key={seat.id}
                seat={seat}
                locked={!hostSeatsUnlocked || lockedSeatSet.has(seat.seatNumber)}
                onClick={handleSeatClick}
                entranceDelay={`${200 + idx * 60}ms`}
                activeEmoji={seat.occupant?.userId ? seatEmojis[seat.occupant.userId] : null}
              />
            ))}
          </div>

          {/* Layer 5: Lower Royal Podium */}
          <img
            src="/images/rooms/official-chat/podium-lower.webp"
            alt=""
            decoding="async"
            style={{ animationDelay: '170ms' }}
            className="animate-palace-rise pointer-events-none absolute bottom-[9.5%] left-1/2 z-20 w-[84%] -translate-x-1/2 object-contain select-none"
          />

          {/* Layer 6: Bottom Tier — 6 Guest Mic Chairs */}
          <div className="absolute bottom-[16%] left-1/2 z-30 flex w-[82%] -translate-x-1/2 items-end justify-center gap-0.5 sm:gap-1">
            {guestSeats.map((seat, idx) => (
              <PalaceSeat
                key={seat.id}
                seat={seat}
                locked={lockedSeatSet.has(seat.seatNumber)}
                onClick={handleSeatClick}
                entranceDelay={`${260 + idx * 35}ms`}
                activeEmoji={seat.occupant?.userId ? seatEmojis[seat.occupant.userId] : null}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Room Honor & Daily Perks Strip */}
      <div
        style={{ animationDelay: '340ms' }}
        className="animate-palace-rise relative z-20 -mt-8 flex items-center justify-between px-3.5 pb-1.5"
      >
        <div className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/35 bg-[#1e1236]/80 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-200 backdrop-blur-md">
            <Trophy className="size-3 text-amber-300" aria-hidden="true" />
            12.4K
          </span>
          <span className="rounded-full border border-purple-300/30 bg-purple-500/25 px-2 py-0.5 text-[10px] font-bold text-purple-100 backdrop-blur-md">
            Lv.30 Royal
          </span>
        </div>

        <button
          type="button"
          onClick={() => showToast('🪙 Claimed +50 Daily Royal Bonus!')}
          className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-gradient-to-r from-amber-400/25 to-pink-500/25 px-2.5 py-0.5 text-[10px] font-bold text-amber-100 backdrop-blur-md transition-transform active:scale-95"
        >
          🎁 Daily Bonus
        </button>
      </div>

      {/* Live Chat Stream over Seamless Carpet Fade */}
      <div
        style={{ animationDelay: '370ms' }}
        className="animate-palace-rise relative z-10 flex min-h-0 flex-1 flex-col justify-end overflow-hidden px-3.5 pb-1.5"
      >
        {/* Admin-only Mic Request Approval Popup */}
        {canTakeHostSeat && seatRequests.length > 0 && (
          <div className="mb-1.5 z-30">
            <SeatRequestPopup requests={seatRequests} onRespond={handleRespondSeatRequest} />
          </div>
        )}

        {/* Right-Bottom Floating Widgets & Reaction Bursts */}
        <div className="pointer-events-none absolute right-2.5 bottom-3 z-20 flex flex-col items-center gap-2">
          {/* Floating Heart Bursts */}
          <div aria-hidden="true" className="relative h-20 w-9">
            {reactionBursts.map((id) => (
              <span
                key={id}
                className="animate-heart-float absolute right-1 bottom-0 flex items-center gap-0.5 text-lg text-pink-400 drop-shadow"
              >
                <Heart className="size-5 fill-pink-400 text-pink-300" />
              </span>
            ))}
          </div>

          {!mySeat && !canTakeHostSeat && allSeatsLocked && (
            <TakeMicButton requested={hasRequestedMic} onClick={handleTakeMicClick} />
          )}

          <button
            type="button"
            onClick={() => setActiveSheet((prev) => (prev === 'gifts' ? 'none' : 'gifts'))}
            aria-label="Open gifts"
            className="pointer-events-auto grid size-9 place-items-center rounded-full border border-amber-300/45 bg-gradient-to-b from-amber-300 to-amber-500 text-[#261844] shadow-lg transition-transform hover:scale-105 active:scale-95"
          >
            <Gift className="size-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet((prev) => (prev === 'games' ? 'none' : 'games'))}
            aria-label="Lounge activities"
            className="pointer-events-auto grid size-9 place-items-center rounded-full border border-amber-300/40 bg-night-deep/85 shadow-lg backdrop-blur-md transition-transform hover:scale-105 active:scale-95"
          >
            <RoomHubGridIcon className="size-5" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden">
          <RoomChatFeed
            messages={messages}
            onPruneExpired={handlePruneExpiredMessages}
            listRef={chatListRef}
            variant="official"
            className="relative z-10 max-h-full min-h-0 flex-none overscroll-contain pr-14"
          />
        </div>

        {/* Quick Reaction Chips */}
        <div className="relative z-10 mt-1.5 flex shrink-0 gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {QUICK_CHAT_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => handleQuickChip(chip)}
              className="shrink-0 rounded-full border border-white/15 bg-[#261646]/85 px-2.5 py-0.5 text-[10px] font-semibold text-white/90 transition-transform active:scale-95"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Tabs & Controls */}
      <footer
        style={{ animationDelay: '410ms' }}
        className={cn(
          'animate-palace-rise relative z-20 border-t border-white/10 bg-[#190e2e]/96 px-2.5 pt-2 pb-[max(env(safe-area-inset-bottom),0.75rem)] transition-[opacity,transform] duration-200',
          isExiting && 'translate-y-4 opacity-0',
        )}
      >
        <RoomControlDock
          onSendChat={handleSendChatText}
          isMicOn={isMicOn}
          onToggleMic={handleToggleMic}
          isAudioOn={isAudioOn}
          onToggleAudio={() => {
            const next = !isAudioOn
            setIsAudioOn(next)
            showToast(next ? 'Room audio unmuted' : 'Room audio muted')
          }}
          showEmojiPicker={showEmojiPicker}
          onToggleEmojiPicker={handleOpenEmojiPicker}
        />
      </footer>

      {/* 2x2 Grid Hub Sheet: Room Music (Officials) & Lounge Activities */}
      {activeSheet === 'games' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Room hub"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] md:mx-auto md:max-w-md"
          onClick={() => setActiveSheet('none')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-3xl border-t border-amber-300/30 bg-[#24163e] px-4 pt-4 pb-[max(env(safe-area-inset-bottom),1.25rem)] text-surface shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-black text-white">
                <Gamepad2 className="size-4 text-amber-300" aria-hidden="true" />
                Room Hub
              </h2>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Close"
                className="grid size-7 place-items-center rounded-full bg-white/10 text-white/80"
              >
                <X className="size-4" />
              </button>
            </div>

            {canControlMusic && (
              <div className="mt-3.5">
                <RoomMusicHubCard
                  music={roomMusic}
                  onOpenPicker={handleOpenMusicFromHub}
                  onAdjustVolume={handleAdjustMusicVolume}
                  onStopMusic={handleStopRoomMusic}
                />
              </div>
            )}

            <ul className="mt-2.5 flex flex-col gap-2">
              {LOUNGE_ACTIVITIES.map((act) => (
                <li key={act.id}>
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    className="flex w-full cursor-not-allowed items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-left opacity-60"
                  >
                    <span className="text-xl grayscale-[35%]">{act.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-extrabold text-white">{act.title}</span>
                      <span className="block text-[10.5px] text-white/60">{act.desc}</span>
                    </span>
                    <span className="shrink-0 rounded-full border border-amber-300/40 bg-amber-400/15 px-2 py-0.5 text-[9.5px] font-extrabold tracking-wide text-amber-200 uppercase">
                      Coming Soon
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Royal Gift Sheet */}
      {activeSheet === 'gifts' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Send a Royal Gift"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] md:mx-auto md:max-w-md"
          onClick={() => setActiveSheet('none')}
        >
          <div
            className="w-full rounded-t-3xl border-t border-amber-300/30 bg-[#24163e] px-4 pt-4 pb-[max(env(safe-area-inset-bottom),1.25rem)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="flex items-center gap-1.5 text-sm font-black text-amber-200">
                  <Crown className="size-4 text-amber-300" aria-hidden="true" />
                  Royal Palace Gifts
                </h2>
                <span className="rounded-full border border-amber-300/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-amber-200 uppercase">
                  Coming Soon
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Close gifts"
                className="grid size-7 place-items-center rounded-full bg-white/10 text-white/80"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-3.5 grid grid-cols-4 gap-2">
              {officialRoomGifts.map((gift) => (
                <button
                  key={gift.id}
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="flex cursor-not-allowed flex-col items-center gap-1 rounded-[16px] border border-white/10 bg-white/[0.04] p-2.5 text-center opacity-50 grayscale-[35%]"
                >
                  <span
                    className={cn(
                      'grid size-10 place-items-center rounded-full bg-gradient-to-br text-xl shadow-sm',
                      gift.accent,
                    )}
                  >
                    {gift.icon}
                  </span>
                  <span className="truncate text-[10px] font-bold text-white">{gift.name}</span>
                  <span className="text-[10px] font-extrabold text-amber-300">{gift.coins} 🪙</span>
                </button>
              ))}
            </div>

            <p className="mt-3 rounded-[14px] border border-white/10 bg-white/[0.05] px-3 py-2 text-center text-[11px] font-medium text-white/70">
              Live stage gifting is coming soon — tap any user&apos;s profile to send gifts directly!
            </p>
          </div>
        </div>
      )}

      {/* Viewers Sheet */}
      {activeSheet === 'viewers' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Viewers in room"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] md:mx-auto md:max-w-md"
          onClick={() => setActiveSheet('none')}
        >
          <div
            className="max-h-[65dvh] w-full overflow-y-auto rounded-t-3xl border-t border-purple-300/30 bg-[#24163e] px-4 pt-4 pb-[max(env(safe-area-inset-bottom),1.25rem)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-black text-purple-100">
                <Eye className="size-4 text-amber-300" aria-hidden="true" />
                Viewers ({viewers.length})
              </h2>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Close viewers"
                className="grid size-7 place-items-center rounded-full bg-white/10 text-white/80"
              >
                <X className="size-4" />
              </button>
            </div>

            {viewers.length === 0 ? (
              <p className="mt-5 py-6 text-center text-xs text-purple-100/75">
                Everyone in the room is currently seated!
              </p>
            ) : (
              <ul className="mt-3.5 flex flex-col gap-2">
                {viewers.map((v) => {
                  const isMe = v.userId === currentUserId
                  return (
                    <li key={v.userId}>
                      <button
                        type="button"
                        onClick={() => {
                          if (isMe) return
                          setActiveSheet('none')
                          if (isRoomAdmin) {
                            handleOpenModeration({
                              userId: v.userId,
                              name: v.name,
                              avatar: v.avatar,
                            })
                          } else {
                            openUserProfile(v.userId, {
                              name: v.name,
                              avatarUrl: v.avatar,
                            })
                          }
                        }}
                        className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5 text-left transition-colors hover:bg-white/10"
                      >
                        <img
                          src={v.avatar || PRESET_AVATARS[0].src}
                          alt={v.name}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            if (e.currentTarget.src !== window.location.origin + PRESET_AVATARS[0].src) {
                              e.currentTarget.src = PRESET_AVATARS[0].src
                            }
                          }}
                          className={cn(
                            'size-9 rounded-full object-cover ring-2',
                            isMe ? 'ring-amber-300' : 'ring-white/30',
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-extrabold text-white">
                            {v.name} {isMe && <span className="text-amber-300">(You)</span>}
                          </p>
                          <p className="text-[10px] text-purple-200/75">Watching in Audience</p>
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      <RoomExitModal
        open={showExitModal}
        roomTitle={roomProfile?.title ?? officialChatRoomMeta.title}
        seatNote={
          mySeat
            ? `You're currently on ${mySeat.tier === 'vip' ? mySeat.label : `Seat ${mySeat.seatNumber}`}. Leaving will free your seat.`
            : null
        }
        onStay={() => setShowExitModal(false)}
        onMinimize={handleMinimizeRoom}
        onExit={handleConfirmExit}
      />

      <RoomProfileSheet
        open={isRoomProfileOpen}
        room={
          roomProfile ?? {
            id: officialChatRoomMeta.roomId,
            roomCode: officialChatRoomMeta.roomId,
            title: officialChatRoomMeta.title,
            type: 'OFFICIAL',
            avatarUrl: officialChatRoomMeta.avatar,
            coverUrl: officialChatRoomMeta.avatar,
            announcement: 'Welcome to the Official Royal Lounge — join a seat and vibe live!',
            tags: ['Official', 'Voice Lounge', 'Music'],
            country: 'India',
            language: 'English / Hindi',
            isOfficial: true,
            badges: ['official', 'verified'],
            theme: selectedThemeId,
            level: 30,
            xp: 0,
            nextLevelXp: 1000,
            followersCount: 0,
            liveCount,
            maxSeats: 8,
            isLive: true,
            isFollowed: Boolean(isRoomFollowed),
            canEdit: isRoomAdmin,
            canEditDp: user?.officialTier === 'INTERNAL',
            canManageEvents: isRoomAdmin || Boolean(user?.isHost),
            host: null,
            events: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }
        }
        liveCountFallback={liveCount}
        isFollowed={Boolean(isRoomFollowed)}
        isFollowPending={isFollowPending}
        onClose={handleCloseRoomProfile}
        onToggleFollow={handleToggleRoomFollow}
        onShare={handleShareRoom}
        onRoomUpdated={handleRoomUpdated}
        onNotify={showToast}
      />

      <RoomSeatEmojiSheet
        open={showEmojiPicker}
        onClose={handleCloseEmojiPicker}
        onSelectEmoji={(emoji) => {
          handleCloseEmojiPicker()
          if (!mySeat) {
            showToast('Take a seat to send an emoji')
            return
          }
          socketRef.current?.emit('room:seat_emoji', {
            roomCode: officialChatRoomMeta.roomId,
            emoji,
          })
        }}
      />

      <RoomThemeSheet
        open={showThemeSheet}
        activeThemeId={selectedThemeId}
        isSaving={isSavingTheme}
        onClose={handleCloseThemeSheet}
        onSelectTheme={handleSelectTheme}
      />

      <RoomClearChatModal
        open={showClearChatModal}
        isClearing={isClearingChat}
        onClose={handleCloseClearChat}
        onConfirm={handleConfirmClearChat}
      />

      <RoomModerationSheet
        target={moderationTarget}
        isSeatLocked={
          moderationTarget?.seatNumber ? lockedSeatSet.has(moderationTarget.seatNumber) : false
        }
        onToggleSeatLock={isRoomAdmin ? handleToggleSingleSeatLock : undefined}
        onClose={handleCloseModeration}
        onViewProfile={handleViewModeratedProfile}
        onModerate={handleModerateTarget}
      />

      <AdminEmptySeatSheet
        seatNumber={emptySeatAction}
        isLocked={emptySeatAction !== null && lockedSeatSet.has(emptySeatAction)}
        onClose={() => setEmptySeatAction(null)}
        onSit={handleAdminSitOnSeat}
        onToggleLock={handleToggleSingleSeatLock}
      />

      {canControlMusic && (
        <ProfileMusicPlayer
          hideCard
          music={roomMusic?.track ?? null}
          onMusicChange={() => {}}
          open={showMusicPicker}
          onOpenChange={setShowMusicPicker}
          onSelectOnly={handleSelectRoomMusic}
        />
      )}

      <RoomUnmuteRequestModal
        requestedBy={unmuteRequestBy}
        onStayMuted={handleStayMuted}
        onAcceptUnmute={handleAcceptUnmute}
      />

      <RoomKickCooldownOverlay
        remainingSeconds={kickCooldownSec}
        reason={kickReason}
        onBackToRooms={handleBackToRooms}
      />
    </div>
  )
}
