'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  Eye,
  Gamepad2,
  Gift,
  Heart,
  Mic,
  MicOff,
  Smile,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type Socket } from 'socket.io-client'

import {
  gamePartyRoomMeta,
  roomGifts,
  roomMiniGames,
  type PartySeat,
  type RoomChatMessage,
  type RoomGiftItem,
  type SeatGender,
} from '@/Data/game-party-dummy-data'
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
import { ThroneSeat } from './throne-seat'

function createEmptySeats(): PartySeat[] {
  return Array.from({ length: 20 }, (_, i) => ({
    id: `seat-${i + 1}`,
    seatNumber: i + 1,
  }))
}

type ServerSeatSnapshot = {
  seatNumber: number
  occupant: {
    userId: string
    socketId?: string
    name: string
    avatar: string
    gender: SeatGender
    officialTier?: string
    isMuted: boolean
  } | null
}

type RoomViewer = {
  userId: string
  name: string
  avatar: string
  gender: SeatGender
}

export function GamePartyRoom() {
  const router = useRouter()
  const { user } = useDashboardSession()
  const { openUserProfile } = useUserProfileSheet()

  const currentUserId = user?.id ?? 'guest'
  const currentUserName = user?.name ?? 'Guest'
  const currentUserAvatar = resolveAvatarUrl(user?.avatarUrl) || PRESET_AVATARS[0].src
  const currentUserSeatGender: SeatGender = user?.gender === 'GIRL' ? 'girl' : 'boy'

  const [partySeats, setPartySeats] = useState<PartySeat[]>(createEmptySeats)
  const [lockedSeats, setLockedSeats] = useState<number[]>([])
  const [seatRequests, setSeatRequests] = useState<SeatRequestItem[]>([])
  const [hasRequestedMic, setHasRequestedMic] = useState(false)
  const [emptySeatAction, setEmptySeatAction] = useState<number | null>(null)
  const [roomMusic, setRoomMusic] = useState<RoomMusicState | null>(null)
  const [showMusicPicker, setShowMusicPicker] = useState(false)
  const [viewers, setViewers] = useState<RoomViewer[]>([])
  const [liveCount, setLiveCount] = useState(1)
  const [isMicOn, setIsMicOn] = useState(false)
  const [isSpeakerOn, setIsSpeakerOn] = useState(true)
  const [messages, setMessages] = useState<RoomChatMessage[]>([])
  const [activeSheet, setActiveSheet] = useState<'none' | 'games' | 'gifts' | 'viewers'>('none')
  const [showExitModal, setShowExitModal] = useState(false)
  const [unmuteRequestBy, setUnmuteRequestBy] = useState<string | null>(null)
  const [kickCooldownSec, setKickCooldownSec] = useState(() =>
    getRoomKickRemainingSeconds(gamePartyRoomMeta.roomId),
  )
  const [kickReason, setKickReason] = useState<string | null>(null)
  const [activeGameId, setActiveGameId] = useState(roomMiniGames[0].id)
  const [toastText, setToastText] = useState<string | null>(null)
  const [reactionBursts, setReactionBursts] = useState<number[]>([])

  const socketRef = useRef<Socket | null>(null)
  const chatListRef = useRef<HTMLUListElement>(null)
  const toastTimerRef = useRef<number | null>(null)

  const mySeat = useMemo(() => partySeats.find((s) => s.occupant?.isCurrentUser) ?? null, [partySeats])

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
      setKickCooldownSec(getRoomKickRemainingSeconds(gamePartyRoomMeta.roomId))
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
    roomCode: gamePartyRoomMeta.roomId,
    fallbackTitle: gamePartyRoomMeta.title,
    showToast,
    onChatCleared: clearMessages,
  })

  const isRoomAdmin =
    user?.officialTier === 'INTERNAL' ||
    user?.officialTier === 'EXTERNAL' ||
    Boolean(roomProfile?.canEdit)

  const lockedSeatSet = useMemo(() => new Set(lockedSeats), [lockedSeats])
  const allSeatsLocked = useMemo(
    () => partySeats.every((s) => Boolean(s.occupant) || lockedSeatSet.has(s.seatNumber)),
    [partySeats, lockedSeatSet],
  )
  const handleToggleLockAllSeats = useCallback(() => {
    socketRef.current?.emit('seat:lock_toggle', {
      roomCode: gamePartyRoomMeta.roomId,
      all: true,
      locked: !allSeatsLocked,
    })
  }, [allSeatsLocked])
  const handleToggleSingleSeatLock = useCallback((seatNumber: number, nextLocked: boolean) => {
    socketRef.current?.emit('seat:lock_toggle', {
      roomCode: gamePartyRoomMeta.roomId,
      seatNumber,
      locked: nextLocked,
    })
    setEmptySeatAction(null)
    showToast(nextLocked ? `Seat #${seatNumber} locked` : `Seat #${seatNumber} unlocked`)
  }, [showToast])
  const handleAdminSitOnSeat = useCallback((seatNumber: number) => {
    setEmptySeatAction(null)
    socketRef.current?.emit('seat:take', {
      roomCode: gamePartyRoomMeta.roomId,
      seatNumber,
      isMuted: !isMicOnRef.current,
    })
    showToast(`Seated on Seat ${seatNumber}!`)
  }, [showToast])
  const handleTakeMicClick = useCallback(() => {
    if (hasRequestedMic) {
      socketRef.current?.emit('seat:request_cancel', { roomCode: gamePartyRoomMeta.roomId })
      setHasRequestedMic(false)
      showToast('Mic request cancelled')
      return
    }
    socketRef.current?.emit('seat:request_mic', { roomCode: gamePartyRoomMeta.roomId })
  }, [hasRequestedMic, showToast])
  const handleRespondSeatRequest = useCallback((userId: string, approve: boolean) => {
    socketRef.current?.emit('seat:request_respond', {
      roomCode: gamePartyRoomMeta.roomId,
      targetUserId: userId,
      approve,
    })
  }, [])

  const handlePruneExpiredMessages = useCallback((expiredIds: string[]) => {
    const expiredSet = new Set(expiredIds)
    setMessages((prev) => prev.filter((m) => !expiredSet.has(m.id)))
  }, [])

  const partyFeedMessages = useMemo(
    () =>
      messages.map((m) => ({
        id: m.id,
        sender: m.author,
        text: m.text,
        gender: m.gender,
        isSystem: m.isSystem,
        createdAt: (m as { createdAt?: string }).createdAt,
      })),
    [messages],
  )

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
    isAudioOn: isSpeakerOn,
    activeSpeakerIds,
  })

  const canControlMusic =
    user?.officialTier === 'INTERNAL' || user?.officialTier === 'EXTERNAL'
  const handleSelectRoomMusic = useCallback((track: OChatProfileMusic | null) => {
    socketRef.current?.emit('room:music_set', {
      roomCode: gamePartyRoomMeta.roomId,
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
          roomCode: gamePartyRoomMeta.roomId,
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
      roomCode: gamePartyRoomMeta.roomId,
      track: null,
    })
    showToast('Room music stopped')
  }, [showToast])

  useEffect(() => {
    syncVoiceState({
      isSeated: Boolean(mySeat),
      seatLabel: mySeat ? `Seat ${mySeat.seatNumber}` : null,
      isMicOn,
      isSpeakerOn,
    })
  }, [mySeat, isMicOn, isSpeakerOn, syncVoiceState])

  // Reference-stable sync of LiveKit active speakers onto throne wave rings (skips untouched seats)
  useEffect(() => {
    const activeSet = new Set(activeSpeakerIds)
    setPartySeats((prev) => {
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

  const applyServerSeats = (serverSeats: ServerSeatSnapshot[]) => {
    setPartySeats(
      serverSeats.map((s) => ({
        id: `seat-${s.seatNumber}`,
        seatNumber: s.seatNumber,
        occupant: s.occupant
          ? {
            userId: s.occupant.userId,
            name: s.occupant.name,
            avatar: s.occupant.avatar,
            gender: s.occupant.gender,
            officialTier: s.occupant.officialTier,
            isMuted: s.occupant.isMuted,
            isSpeaking: false,
            isCurrentUser: s.occupant.userId === currentUserId,
          }
          : undefined,
      })),
    )
  }

  const spawnLocalReaction = () => {
    const id = Date.now() + Math.random()
    setReactionBursts((prev) => [...prev.slice(-6), id])
    window.setTimeout(() => {
      setReactionBursts((prev) => prev.filter((item) => item !== id))
    }, 1500)
  }

  // Connect to live Socket.IO /rooms namespace via persistent ActiveRoomProvider
  useEffect(() => {
    const socket = enterRoom({
      roomCode: gamePartyRoomMeta.roomId,
      title: roomProfile?.title ?? gamePartyRoomMeta.title,
      avatarUrl: roomProfile?.avatarUrl ?? gamePartyRoomMeta.avatar,
      href: '/dashboard/rooms/game-party',
      user: {
        id: currentUserId,
        name: currentUserName,
        avatar: currentUserAvatar,
        gender: currentUserSeatGender,
      },
    })
    socketRef.current = socket
  }, [currentUserId, currentUserName, currentUserAvatar, currentUserSeatGender, enterRoom])

  useRoomSocketEvents<ServerSeatSnapshot, RoomViewer, RoomChatMessage>({
    socket: activeSocket,
    roomCode: gamePartyRoomMeta.roomId,
    onState: (payload) => {
      setLiveCount(Math.max(1, payload.liveCount))
      applyServerSeats(payload.seats)
      if (Array.isArray(payload.lockedSeats)) setLockedSeats(payload.lockedSeats)
      if (Array.isArray(payload.seatRequests)) setSeatRequests(payload.seatRequests)
      if (payload.music !== undefined) setRoomMusic(payload.music ?? null)
      if (payload.viewers) setViewers(payload.viewers)
      const cutoff = Date.now() - 30_000
      setMessages(
        (payload.messages ?? []).filter((m) => {
          const ts = (m as { createdAt?: string }).createdAt
            ? Date.parse((m as { createdAt?: string }).createdAt!)
            : Number.NaN
          return Number.isNaN(ts) || ts >= cutoff
        }),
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
    onChatMessage: (msg) => {
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev
        return [...prev.slice(-39), msg]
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
    exitRoom,
    showToast,
  })

  useEffect(() => {
    const list = chatListRef.current
    if (!list) return
    const rafId = window.requestAnimationFrame(() => {
      list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' })
    })
    return () => window.cancelAnimationFrame(rafId)
  }, [messages.length])

  const isMicOnRef = useRef(isMicOn)
  isMicOnRef.current = isMicOn
  const isRoomAdminRef = useRef(isRoomAdmin)
  isRoomAdminRef.current = isRoomAdmin

  const handleSeatClick = useCallback(
    (seat: PartySeat) => {
      const socket = socketRef.current
      if (seat.occupant?.isCurrentUser) {
        socket?.emit('seat:leave', { roomCode: gamePartyRoomMeta.roomId })
        showToast('Stepped down to audience')
        return
      }

      if (!seat.occupant) {
        if (isRoomAdminRef.current) {
          setEmptySeatAction(seat.seatNumber)
          return
        }
        socket?.emit('seat:take', {
          roomCode: gamePartyRoomMeta.roomId,
          seatNumber: seat.seatNumber,
          isMuted: !isMicOnRef.current,
        })
        showToast(`Seated on Seat ${seat.seatNumber}!`)
      } else if (seat.occupant.userId) {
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
      roomCode: gamePartyRoomMeta.roomId,
      isMuted: false,
    })
    showToast('Mic is live')
  }, [showToast])

  const handleModerateTarget = useCallback(
    (target: ModerationTarget, action: ModerationAction) => {
      handleCloseModeration()
      socketRef.current?.emit('room:moderate', {
        roomCode: gamePartyRoomMeta.roomId,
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
      roomCode: gamePartyRoomMeta.roomId,
      isMuted: !nextMic,
    })
  }

  const handleSendChatText = useCallback((trimmed: string) => {
    socketRef.current?.emit('room:chat', {
      roomCode: gamePartyRoomMeta.roomId,
      text: trimmed,
    })
  }, [])

  const handleQuickChip = useCallback((chip: string) => {
    socketRef.current?.emit('room:chat', {
      roomCode: gamePartyRoomMeta.roomId,
      text: chip,
    })
  }, [])

  const handleSendGift = (gift: RoomGiftItem) => {
    setActiveSheet('none')
    socketRef.current?.emit('room:gift', {
      roomCode: gamePartyRoomMeta.roomId,
      giftName: gift.name,
      emoji: gift.emoji,
      coins: gift.coins,
    })
    showToast(`${gift.emoji} Sent ${gift.name}!`)
  }

  const handleConfirmExit = () => {
    setShowExitModal(false)
    exitRoom()
    router.push('/dashboard/rooms')
  }

  const handleMinimizeRoom = () => {
    setShowExitModal(false)
    minimizeRoom()
  }

  return (
    <div
      style={
        selectedThemeId === 'royal-twilight'
          ? undefined
          : { background: activeTheme.gradient }
      }
      className={cn(
        'fixed inset-0 z-50 flex flex-col overflow-hidden text-surface md:mx-auto md:max-w-md md:shadow-lavender',
        selectedThemeId === 'royal-twilight' && 'bg-game-party-velvet',
      )}
    >
      {selectedThemeId !== 'royal-twilight' && (
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(circle at 50% 28%, ${activeTheme.glowColor}, transparent 68%)`,
          }}
          className="pointer-events-none absolute inset-0"
        />
      )}
      {/* Top Room Header — shared RoomTopNavbar */}
      <RoomTopNavbar
        title={roomProfile?.title ?? gamePartyRoomMeta.title}
        roomId={gamePartyRoomMeta.roomId}
        avatarUrl={roomProfile?.avatarUrl ?? gamePartyRoomMeta.avatar}
        liveCount={liveCount}
        canManageRoom={isRoomAdmin}
        allSeatsLocked={allSeatsLocked}
        onToggleLockAllSeats={isRoomAdmin ? handleToggleLockAllSeats : undefined}
        isFollowed={isRoomFollowed}
        onProfileClick={handleOpenRoomProfile}
        onToggleFollow={handleToggleRoomFollow}
        onChangeTheme={handleOpenThemeSheet}
        onClearChat={handleOpenClearChat}
        onShare={handleShareRoom}
        onLeave={handleOpenExitModal}
      />

      {activeOrNextEvent && (
        <div className="relative z-30 flex justify-center px-4 pb-1">
          <RoomEventTopBadge event={activeOrNextEvent} onClick={handleOpenRoomProfile} />
        </div>
      )}

      {/* Floating Status Toast */}
      {toastText && (
        <div
          role="status"
          aria-live="polite"
          className="animate-combo-pop pointer-events-none absolute top-16 left-1/2 z-[90] -translate-x-1/2 rounded-full border border-amber-200/50 bg-night-deep/85 px-3.5 py-1 text-[11px] font-bold whitespace-nowrap text-amber-200 shadow-card backdrop-blur-md"
        >
          {toastText}
        </div>
      )}

      {/* Minimal Top-Right Audience Avatars (only shown when unseated viewers are present) */}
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
      <div className="relative z-20 mt-1 mb-1 flex h-9 shrink-0 items-center justify-end px-3.5">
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
                      isMe
                        ? 'ring-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.5)]'
                        : 'ring-[#25153D]',
                    )}
                  />
                )
              })}
            </AnimatePresence>
            {viewers.length > 5 && (
              <span className="grid size-7 place-items-center rounded-full bg-white/15 text-[10px] font-extrabold text-surface ring-2 ring-[#25153D] backdrop-blur-md">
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

      {/* 20-Seat Royal Throne Grid (Always 20 Royal Thrones, + button when empty) */}
      <section aria-label="20 party seats" className="relative z-10 px-2 pt-2.5 [contain:layout_style]">
        <div className="grid grid-cols-5 gap-x-1 gap-y-0">
          {partySeats.map((seat) => (
            <ThroneSeat
              key={seat.id}
              seat={seat}
              isLocked={lockedSeatSet.has(seat.seatNumber)}
              onSelect={handleSeatClick}
              activeEmoji={seat.occupant?.userId ? seatEmojis[seat.occupant.userId] : null}
            />
          ))}
        </div>
      </section>

      {/* Compact Translucent Glass Room Chat */}
      <section aria-label="Room chat" className="relative z-10 mt-2 flex min-h-0 flex-1 flex-col px-3.5 pb-2">
        {/* Admin-only Mic Request Approval Popup */}
        {isRoomAdmin && seatRequests.length > 0 && (
          <div className="mb-1.5 z-30">
            <SeatRequestPopup requests={seatRequests} onRespond={handleRespondSeatRequest} />
          </div>
        )}

        {/* Right-Bottom Floating Widgets & Reaction Bursts */}
        <div className="pointer-events-none absolute right-3 bottom-3 z-30 flex flex-col items-center gap-2">
          <div aria-hidden="true" className="relative h-16 w-9">
            {reactionBursts.map((id) => (
              <Heart
                key={id}
                className="animate-heart-launch absolute right-1 bottom-0 size-6 fill-rose-500 text-rose-400 drop-shadow-sm"
              />
            ))}
          </div>

          {!mySeat && !isRoomAdmin && allSeatsLocked && (
            <TakeMicButton requested={hasRequestedMic} onClick={handleTakeMicClick} />
          )}

          <button
            type="button"
            onClick={() => setActiveSheet((prev) => (prev === 'gifts' ? 'none' : 'gifts'))}
            aria-label="Send a room gift"
            className="pointer-events-auto grid size-9 place-items-center rounded-full border border-amber-300/45 bg-gradient-to-b from-amber-300 to-amber-500 text-[#261844] shadow-lg transition-transform hover:scale-105 active:scale-95"
          >
            <Gift className="size-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet((prev) => (prev === 'games' ? 'none' : 'games'))}
            aria-label="Open party games"
            className="pointer-events-auto grid size-9 place-items-center rounded-full border border-amber-300/40 bg-night-deep/85 shadow-lg backdrop-blur-md transition-transform hover:scale-105 active:scale-95"
          >
            <RoomHubGridIcon className="size-5" />
          </button>
        </div>

        <RoomChatFeed
          messages={partyFeedMessages}
          onPruneExpired={handlePruneExpiredMessages}
          listRef={chatListRef}
          variant="party"
          className="pr-14"
        />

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
      </section>

      {/* Streamlined Right-Handed Bottom Control Dock */}
      <footer className="relative z-20 border-t border-white/10 bg-night-deep/90 px-2.5 pt-2 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
        <RoomControlDock
          onSendChat={handleSendChatText}
          composerPlaceholder="Say something..."
          isMicOn={isMicOn}
          onToggleMic={handleToggleMic}
          isAudioOn={isSpeakerOn}
          onToggleAudio={() => {
            const next = !isSpeakerOn
            setIsSpeakerOn(next)
            showToast(next ? 'Room speaker on' : 'Room speaker muted')
          }}
          showEmojiPicker={showEmojiPicker}
          onToggleEmojiPicker={handleOpenEmojiPicker}
        />
      </footer>

      {/* Bottom Sheet: Party Games (opened from 2x2 Grid Hub icon) */}
      {activeSheet === 'games' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Party mini games"
          className="absolute inset-0 z-40 flex items-end bg-night-deep/65 backdrop-blur-xs"
          onClick={() => setActiveSheet('none')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-[26px] border-t border-white/20 bg-[#25153D] p-5 pb-8 text-surface shadow-phone"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gamepad2 className="size-4 text-amber-300" aria-hidden="true" />
                <h2 className="text-base font-extrabold">Party Games</h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Close"
                className="grid size-8 place-items-center rounded-full bg-white/10 text-surface/80"
              >
                <X className="size-4" />
              </button>
            </div>

            {canControlMusic && (
              <div className="mt-4">
                <RoomMusicHubCard
                  music={roomMusic}
                  onOpenPicker={handleOpenMusicFromHub}
                  onAdjustVolume={handleAdjustMusicVolume}
                  onStopMusic={handleStopRoomMusic}
                />
              </div>
            )}

            <ul className="mt-3 flex flex-col gap-2.5">
              {roomMiniGames.map((game) => {
                const isSelected = game.id === activeGameId
                return (
                  <li key={game.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveGameId(game.id)
                        setActiveSheet('none')
                        showToast(`Switched table to ${game.emoji} ${game.title}`)
                      }}
                      className={cn(
                        'flex w-full items-center justify-between rounded-2xl border p-3.5 text-left transition-all active:scale-[0.98]',
                        isSelected
                          ? 'border-amber-300/70 bg-amber-400/15'
                          : 'border-white/15 bg-white/8 hover:bg-white/12',
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <span className="text-2xl">{game.emoji}</span>
                        <span>
                          <span className="block text-sm font-bold text-surface">{game.title}</span>
                          <span className="block text-[11px] text-surface/70">
                            {game.players} · {game.status}
                          </span>
                        </span>
                      </span>
                      <span className="rounded-full bg-amber-400 px-3 py-1 text-[11px] font-black text-ink">
                        {isSelected ? 'Active' : 'Play'}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      )}

      {/* Bottom Sheet: Gift Tray (opened from amber Gift button) */}
      {activeSheet === 'gifts' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Send a gift"
          className="absolute inset-0 z-40 flex items-end bg-night-deep/65 backdrop-blur-xs"
          onClick={() => setActiveSheet('none')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-[26px] border-t border-white/20 bg-[#25153D] p-5 pb-8 text-surface shadow-phone"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gift className="size-4 text-amber-300" aria-hidden="true" />
                <h2 className="text-base font-extrabold">Send a Gift</h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Close"
                className="grid size-8 place-items-center rounded-full bg-white/10 text-surface/80"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2.5">
              {roomGifts.map((gift) => (
                <button
                  key={gift.id}
                  type="button"
                  onClick={() => handleSendGift(gift)}
                  className="flex flex-col items-center gap-1 rounded-2xl border border-white/15 bg-white/10 p-3 text-center transition-transform active:scale-95"
                >
                  <span className="text-2xl">{gift.emoji}</span>
                  <span className="text-[10px] font-bold text-surface">{gift.name}</span>
                  <span className="text-[10px] font-extrabold text-amber-300">{gift.coins} 🪙</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Sheet: Viewers (Audience) List */}
      {activeSheet === 'viewers' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Viewers in room"
          className="absolute inset-0 z-40 flex items-end bg-night-deep/65 backdrop-blur-xs"
          onClick={() => setActiveSheet('none')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[65dvh] w-full overflow-y-auto rounded-t-[26px] border-t border-white/20 bg-[#25153D] p-5 pb-8 text-surface shadow-phone"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Eye className="size-4 text-amber-300" aria-hidden="true" />
                <h2 className="text-base font-extrabold">Viewers ({viewers.length})</h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Close"
                className="grid size-8 place-items-center rounded-full bg-white/10 text-surface/80"
              >
                <X className="size-4" />
              </button>
            </div>

            {viewers.length === 0 ? (
              <p className="mt-5 py-6 text-center text-xs text-purple-100/75">
                Everyone in the room is currently seated on a throne!
              </p>
            ) : (
              <ul className="mt-4 flex flex-col gap-2">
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
                        className="flex w-full items-center gap-3 rounded-2xl border border-white/12 bg-white/8 px-3 py-2.5 text-left transition-colors hover:bg-white/12"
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
                        <span className="rounded-full bg-white/12 px-2.5 py-0.5 text-[10px] font-bold text-purple-100">
                          Viewer
                        </span>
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
        roomTitle={roomProfile?.title ?? gamePartyRoomMeta.title}
        seatNote={
          mySeat
            ? `You're currently on Seat ${mySeat.seatNumber}. Leaving will free your throne for other players.`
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
            id: gamePartyRoomMeta.roomId,
            roomCode: gamePartyRoomMeta.roomId,
            title: gamePartyRoomMeta.title,
            type: 'GAME_PARTY',
            avatarUrl: gamePartyRoomMeta.avatar,
            coverUrl: gamePartyRoomMeta.avatar,
            announcement: 'Welcome to Game Party — take a seat and play live with friends!',
            tags: ['Game Party', 'Voice Chat', 'Fun'],
            country: 'India',
            language: 'English / Hindi',
            isOfficial: false,
            badges: ['party-hub', 'active'],
            theme: selectedThemeId,
            level: 10,
            xp: 0,
            nextLevelXp: 1000,
            followersCount: 0,
            liveCount,
            maxSeats: 20,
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
            roomCode: gamePartyRoomMeta.roomId,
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
