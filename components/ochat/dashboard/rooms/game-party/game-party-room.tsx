'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  ChevronRight,
  Eye,
  Gamepad2,
  Gift,
  Heart,
  LogOut,
  Mic,
  MicOff,
  Smile,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'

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
import { API_BASE_URL, getStoredAuthToken } from '@/lib/auth-client'
import {
  clearRoomChat,
  fetchRoomProfile,
  followRoom,
  unfollowRoom,
  type RoomProfileDetail,
} from '@/lib/rooms-client'
import { useRoomVoice } from '@/lib/use-room-voice'
import { cn } from '@/lib/utils'
import { useDashboardSession } from '../../dashboard-session-provider'
import { useUserProfileSheet } from '../../user-profile-sheet'
import { RoomChatComposer } from '../shared/room-chat-composer'
import { RoomProfileSheet } from '../shared/room-profile-sheet'
import { RoomTopNavbar } from '../shared/room-top-navbar'
import { ThroneSeat } from './throne-seat'

function createEmptySeats(): PartySeat[] {
  return Array.from({ length: 20 }, (_, i) => ({
    id: `seat-${i + 1}`,
    seatNumber: i + 1,
  }))
}

const SEAT_EMOJI_OPTIONS = ['😂', '❤️', '🔥', '👏', '😍', '🥳', '👑', '😭', '🤯', '🙌', '✨', '💯'] as const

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
  const currentUserAvatar = user?.avatarUrl || PRESET_AVATARS[0].src
  const currentUserSeatGender: SeatGender = user?.gender === 'GIRL' ? 'girl' : 'boy'

  const [partySeats, setPartySeats] = useState<PartySeat[]>(createEmptySeats)
  const [viewers, setViewers] = useState<RoomViewer[]>([])
  const [liveCount, setLiveCount] = useState(1)
  const [isMicOn, setIsMicOn] = useState(false)
  const [isSpeakerOn, setIsSpeakerOn] = useState(true)
  const [messages, setMessages] = useState<RoomChatMessage[]>([])
  const [activeSheet, setActiveSheet] = useState<'none' | 'games' | 'gifts' | 'viewers'>('none')
  const [showExitModal, setShowExitModal] = useState(false)
  const [showClearChatModal, setShowClearChatModal] = useState(false)
  const [isClearingChat, setIsClearingChat] = useState(false)
  const [showEmojiPicker, setShowEmojiPicker] = useState(false)
  const [seatEmojis, setSeatEmojis] = useState<Record<string, string>>({})
  const seatEmojiTimersRef = useRef<Record<string, number>>({})
  const [roomProfile, setRoomProfile] = useState<RoomProfileDetail | null>(null)
  const isRoomAdmin =
    user?.officialTier === 'INTERNAL' ||
    user?.officialTier === 'EXTERNAL' ||
    Boolean(roomProfile?.canEdit)
  const [isRoomProfileOpen, setIsRoomProfileOpen] = useState(false)
  const [isRoomFollowed, setIsRoomFollowed] = useState<boolean | null>(null)
  const [isFollowPending, setIsFollowPending] = useState(false)
  const [activeGameId, setActiveGameId] = useState(roomMiniGames[0].id)
  const [toastText, setToastText] = useState<string | null>(null)
  const [reactionBursts, setReactionBursts] = useState<number[]>([])

  const socketRef = useRef<Socket | null>(null)
  const chatListRef = useRef<HTMLUListElement>(null)
  const toastTimerRef = useRef<number | null>(null)

  const activeGame = roomMiniGames.find((g) => g.id === activeGameId) ?? roomMiniGames[0]
  const mySeat = partySeats.find((s) => s.occupant?.isCurrentUser) ?? null

  const showToast = useCallback((text: string) => {
    setToastText(text)
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToastText(null), 2200)
  }, [])

  useEffect(() => {
    let active = true
    fetchRoomProfile(gamePartyRoomMeta.roomId)
      .then((profile) => {
        if (!active) return
        setRoomProfile(profile)
        setIsRoomFollowed(profile.isFollowed)
      })
      .catch(() => {
        // Keep fallback metadata if backend is unreachable
      })
    return () => {
      active = false
    }
  }, [])

  const handleOpenRoomProfile = () => {
    setIsRoomProfileOpen(true)
    fetchRoomProfile(gamePartyRoomMeta.roomId)
      .then((profile) => {
        setRoomProfile(profile)
        setIsRoomFollowed(profile.isFollowed)
      })
      .catch(() => {})
  }

  const handleToggleRoomFollow = async () => {
    if (isFollowPending) return
    const next = !isRoomFollowed
    setIsRoomFollowed(next)
    setRoomProfile((prev) =>
      prev
        ? {
            ...prev,
            isFollowed: next,
            followersCount: Math.max(0, prev.followersCount + (next ? 1 : -1)),
          }
        : prev,
    )
    setIsFollowPending(true)
    try {
      const result = next
        ? await followRoom(gamePartyRoomMeta.roomId)
        : await unfollowRoom(gamePartyRoomMeta.roomId)
      setIsRoomFollowed(result.isFollowed)
      setRoomProfile((prev) =>
        prev
          ? {
              ...prev,
              isFollowed: result.isFollowed,
              followersCount: result.followersCount,
            }
          : prev,
      )
      showToast(result.isFollowed ? 'Room followed' : 'Unfollowed room')
    } catch {
      setIsRoomFollowed(!next)
      setRoomProfile((prev) =>
        prev
          ? {
              ...prev,
              isFollowed: !next,
              followersCount: Math.max(0, prev.followersCount + (next ? -1 : 1)),
            }
          : prev,
      )
      showToast('Sign in to follow this room')
    } finally {
      setIsFollowPending(false)
    }
  }

  const handleConfirmClearChat = async () => {
    if (isClearingChat) return
    setIsClearingChat(true)
    try {
      await clearRoomChat(gamePartyRoomMeta.roomId)
      setMessages([])
      setShowClearChatModal(false)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to clear chat')
    } finally {
      setIsClearingChat(false)
    }
  }

  const handleShareRoom = async () => {
    const title = roomProfile?.title ?? gamePartyRoomMeta.title
    const shareUrl = window.location.href
    try {
      if (navigator.share) {
        await navigator.share({
          title,
          text: `Join ${title} (ID: ${gamePartyRoomMeta.roomId}) on OChat Live`,
          url: shareUrl,
        })
        return
      }
    } catch {
      // User cancelled share sheet or share unavailable; fall back to copy
    }
    try {
      await navigator.clipboard.writeText(shareUrl)
      showToast('Room link copied')
    } catch {
      showToast('Unable to share link')
    }
  }

  const { audioBlocked, activeSpeakerIds, unlockAudio } = useRoomVoice({
    roomCode: gamePartyRoomMeta.roomId,
    isSeated: Boolean(mySeat),
    isMicOn,
    isSpeakerOn,
    onMicError: (msg) => {
      setIsMicOn(false)
      socketRef.current?.emit('seat:mute', {
        roomCode: gamePartyRoomMeta.roomId,
        isMuted: true,
      })
      showToast(msg)
    },
  })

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

  // Connect to live Socket.IO /rooms namespace
  useEffect(() => {
    const token = getStoredAuthToken()
    const socket = io(`${API_BASE_URL}/rooms`, {
      auth: { token: token ?? '' },
      transports: ['websocket', 'polling'],
    })
    socketRef.current = socket

    const joinPayload = {
      roomCode: gamePartyRoomMeta.roomId,
      user: {
        id: currentUserId,
        name: currentUserName,
        avatar: currentUserAvatar,
        gender: currentUserSeatGender,
      },
    }

    socket.on('connect', () => {
      socket.emit('room:join', joinPayload)
    })

    socket.on(
      'room:state',
      (payload: {
        liveCount: number
        seats: ServerSeatSnapshot[]
        viewers?: RoomViewer[]
        messages: RoomChatMessage[]
      }) => {
        setLiveCount(Math.max(1, payload.liveCount))
        applyServerSeats(payload.seats)
        if (payload.viewers) setViewers(payload.viewers)
        setMessages(payload.messages ?? [])
      },
    )

    socket.on('room:seats_updated', (payload: { seats: ServerSeatSnapshot[]; viewers?: RoomViewer[] }) => {
      applyServerSeats(payload.seats)
      if (payload.viewers) setViewers(payload.viewers)
    })

    socket.on('room:presence', (payload: { liveCount: number; viewers?: RoomViewer[] }) => {
      setLiveCount(Math.max(1, payload.liveCount))
      if (payload.viewers) setViewers(payload.viewers)
    })

    socket.on('room:chat_message', (msg: RoomChatMessage) => {
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev
        return [...prev.slice(-39), msg]
      })
    })

    socket.on('room:chat_cleared', (payload: { clearedBy?: string }) => {
      setMessages([])
      showToast(payload?.clearedBy ? `Chat cleared by ${payload.clearedBy}` : 'Chat cleared by admin')
    })

    socket.on('room:reaction_burst', () => {
      spawnLocalReaction()
    })

    socket.on('room:seat_emoji_burst', (payload: { userId?: string; emoji?: string }) => {
      const uid = payload?.userId
      const emoji = payload?.emoji
      if (!uid || !emoji) return
      setSeatEmojis((prev) => ({ ...prev, [uid]: emoji }))
      const existingTimer = seatEmojiTimersRef.current[uid]
      if (existingTimer) window.clearTimeout(existingTimer)
      seatEmojiTimersRef.current[uid] = window.setTimeout(() => {
        setSeatEmojis((prev) => {
          const next = { ...prev }
          delete next[uid]
          return next
        })
        delete seatEmojiTimersRef.current[uid]
      }, 2000)
    })

    return () => {
      socket.emit('room:leave')
      socket.disconnect()
      socketRef.current = null
    }
  }, [currentUserId, currentUserName, currentUserAvatar, currentUserSeatGender])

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

  const handleSeatClick = useCallback(
    (seat: PartySeat) => {
      const socket = socketRef.current
      if (seat.occupant?.isCurrentUser) {
        socket?.emit('seat:leave', { roomCode: gamePartyRoomMeta.roomId })
        showToast('Stepped down to audience')
        return
      }

      if (!seat.occupant) {
        socket?.emit('seat:take', {
          roomCode: gamePartyRoomMeta.roomId,
          seatNumber: seat.seatNumber,
          isMuted: !isMicOnRef.current,
        })
        showToast(`Seated on Seat ${seat.seatNumber}!`)
      } else if (seat.occupant.userId) {
        openUserProfile(seat.occupant.userId, {
          name: seat.occupant.name,
          avatarUrl: seat.occupant.avatar,
        })
      }
    },
    [openUserProfile, showToast],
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

  const handleReactionBurst = () => {
    socketRef.current?.emit('room:reaction', {
      roomCode: gamePartyRoomMeta.roomId,
      emoji: '❤️',
    })
  }

  const handleConfirmExit = () => {
    socketRef.current?.emit('room:leave')
    socketRef.current?.disconnect()
    socketRef.current = null
    setShowExitModal(false)
    router.push('/dashboard/rooms')
  }

  return (
    <div className="bg-game-party-velvet fixed inset-0 z-50 flex flex-col overflow-hidden text-surface md:mx-auto md:max-w-md md:shadow-lavender">
      {/* Top Room Header — shared RoomTopNavbar */}
      <RoomTopNavbar
        title={roomProfile?.title ?? gamePartyRoomMeta.title}
        roomId={gamePartyRoomMeta.roomId}
        avatarUrl={roomProfile?.avatarUrl ?? gamePartyRoomMeta.avatar}
        liveCount={liveCount}
        isFollowed={isRoomFollowed}
        onProfileClick={handleOpenRoomProfile}
        onToggleFollow={() => void handleToggleRoomFollow()}
        onShare={() => void handleShareRoom()}
        onLeave={() => setShowExitModal(true)}
      />

      {/* Floating Status Toast */}
      {toastText && (
        <div
          role="status"
          aria-live="polite"
          className="animate-combo-pop pointer-events-none absolute top-16 left-1/2 z-40 -translate-x-1/2 rounded-full border border-amber-200/50 bg-night-deep/85 px-3.5 py-1 text-[11px] font-bold whitespace-nowrap text-amber-200 shadow-card backdrop-blur-md"
        >
          {toastText}
        </div>
      )}

      {/* Minimal Top-Right Audience Avatars (only shown when unseated viewers are present) */}
      {audioBlocked && (
        <div className="relative z-30 flex justify-center px-4 pb-1">
          <button
            type="button"
            onClick={unlockAudio}
            className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/90 px-3.5 py-1 text-[11px] font-extrabold text-ink shadow-md transition active:scale-95"
          >
            <Volume2 className="size-3.5" aria-hidden="true" />
            Tap to enable room audio
          </button>
        </div>
      )}
      {viewers.length > 0 && (
        <div className="relative z-20 flex justify-end px-3.5 pb-1">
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
        </div>
      )}

      {/* 20-Seat Royal Throne Grid (Always 20 Royal Thrones, + button when empty) */}
      <section aria-label="20 party seats" className="relative z-10 px-2 pt-1">
        <div className="grid grid-cols-5 gap-x-1 gap-y-1.5">
          {partySeats.map((seat) => (
            <ThroneSeat
              key={seat.id}
              seat={seat}
              onSelect={handleSeatClick}
              activeEmoji={seat.occupant?.userId ? seatEmojis[seat.occupant.userId] : null}
            />
          ))}
        </div>
      </section>

      {/* Compact Active Mini-Game Pill */}
      <div className="relative z-20 mt-2.5 px-3.5">
        <button
          type="button"
          onClick={() => setActiveSheet((prev) => (prev === 'games' ? 'none' : 'games'))}
          className="flex w-full items-center justify-between rounded-2xl border border-amber-300/35 bg-white/10 px-3.5 py-2 text-left backdrop-blur-md transition-colors hover:bg-white/15"
        >
          <span className="flex items-center gap-2 text-xs font-bold text-surface">
            <span aria-hidden="true" className="text-base">
              {activeGame.emoji}
            </span>
            <span>{activeGame.title}</span>
            <span className="rounded-full bg-amber-400/25 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
              {activeGame.status}
            </span>
          </span>
          <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-blush">
            Play
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </span>
        </button>
      </div>

      {/* Compact Translucent Glass Room Chat */}
      <section aria-label="Room chat" className="relative z-10 mt-2 flex min-h-0 flex-1 flex-col px-3.5 pb-2">
        <ul
          ref={chatListRef}
          className="flex flex-1 flex-col gap-1.5 overflow-y-auto pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {messages.map((msg) => (
            <li
              key={msg.id}
              className={cn(
                'w-fit max-w-[88%] rounded-xl px-2.5 py-1.5 text-[11px] leading-snug',
                msg.isSystem
                  ? 'border border-amber-300/30 bg-amber-950/75 font-semibold text-amber-100'
                  : 'border border-white/12 bg-night-deep/85 text-surface/95',
              )}
            >
              {!msg.isSystem && (
                <span
                  className={cn(
                    'mr-1.5 font-extrabold',
                    msg.gender === 'girl' ? 'text-pink-300' : 'text-lavender-light',
                  )}
                >
                  {msg.author}:
                </span>
              )}
              <span>{msg.text}</span>
            </li>
          ))}
        </ul>

        {/* Floating Reaction Hearts on right */}
        <div aria-hidden="true" className="pointer-events-none absolute right-5 bottom-2 z-30">
          {reactionBursts.map((id) => (
            <Heart
              key={id}
              className="animate-heart-launch absolute right-0 bottom-0 size-6 fill-rose-500 text-rose-400 drop-shadow-sm"
            />
          ))}
        </div>
      </section>

      {/* Streamlined Bottom Control Dock */}
      <footer className="relative z-20 border-t border-white/10 bg-night-deep/90 px-3 pt-2.5 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
        <div className="flex items-center gap-2">
          <RoomChatComposer
            onSend={handleSendChatText}
            placeholder="Say something..."
            wrapperClassName="gap-1.5 py-1.5 pr-1.5 pl-3.5"
            sendButtonClassName="size-7 bg-lavender text-surface"
          />

          {isRoomAdmin && (
            <button
              type="button"
              onClick={() => setShowClearChatModal(true)}
              aria-label="Clear room chat"
              title="Clear chat (Admin)"
              className="grid size-10 shrink-0 place-items-center rounded-full border border-rose-300/35 bg-rose-500/20 text-rose-200 transition-all active:scale-90"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleMic}
            aria-label={isMicOn ? 'Mute microphone' : 'Unmute microphone'}
            aria-pressed={isMicOn}
            className={cn(
              'grid size-10 shrink-0 place-items-center rounded-full border transition-all active:scale-90',
              isMicOn
                ? 'border-emerald-300/60 bg-emerald-500/30 text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.45)]'
                : 'border-white/15 bg-white/10 text-surface/80',
            )}
          >
            {isMicOn ? <Mic className="size-4.5" /> : <MicOff className="size-4.5" />}
          </button>

          <button
            type="button"
            onClick={() => setShowEmojiPicker(true)}
            aria-label="Send seat emoji"
            aria-expanded={showEmojiPicker}
            className={cn(
              'grid size-10 shrink-0 place-items-center rounded-full border transition-all active:scale-90',
              showEmojiPicker
                ? 'border-amber-300/60 bg-amber-400/25 text-amber-200'
                : 'border-white/15 bg-white/10 text-surface/80',
            )}
          >
            <Smile className="size-4.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !isSpeakerOn
              setIsSpeakerOn(next)
              showToast(next ? 'Room speaker on' : 'Room speaker muted')
            }}
            aria-label={isSpeakerOn ? 'Mute room speaker' : 'Unmute room speaker'}
            aria-pressed={isSpeakerOn}
            className={cn(
              'grid size-10 shrink-0 place-items-center rounded-full border transition-all active:scale-90',
              isSpeakerOn
                ? 'border-white/15 bg-white/10 text-surface/85'
                : 'border-rose-400/50 bg-rose-500/25 text-rose-200',
            )}
          >
            {isSpeakerOn ? <Volume2 className="size-4.5" /> : <VolumeX className="size-4.5" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet((prev) => (prev === 'games' ? 'none' : 'games'))}
            aria-label="Open party games"
            className="grid size-10 shrink-0 place-items-center rounded-full border border-white/15 bg-white/10 text-amber-200 transition-transform active:scale-90"
          >
            <Gamepad2 className="size-4.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet((prev) => (prev === 'gifts' ? 'none' : 'gifts'))}
            aria-label="Send a room gift"
            className="btn-gem-gift grid size-10 shrink-0 place-items-center rounded-[14px] text-surface transition-transform active:scale-90"
          >
            <Gift className="size-4.5 stroke-[2.3]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleReactionBurst}
            aria-label="Send heart reaction"
            className="btn-gem-heart grid size-10 shrink-0 place-items-center rounded-[14px] text-surface transition-transform active:scale-90"
          >
            <Heart className="size-4.5 fill-surface" aria-hidden="true" />
          </button>
        </div>
      </footer>

      {/* Bottom Sheet: Mini Games Picker */}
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
              <h2 className="text-base font-extrabold">Party Games</h2>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Close"
                className="grid size-8 place-items-center rounded-full bg-white/10 text-surface/80"
              >
                <X className="size-4" />
              </button>
            </div>

            <ul className="mt-4 flex flex-col gap-2.5">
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
                          <span className="block text-[11px] text-surface/70">{game.players}</span>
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

      {/* Bottom Sheet: Gift Tray */}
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
              <h2 className="text-base font-extrabold">Send a Gift</h2>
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
                    <li
                      key={v.userId}
                      className="flex items-center gap-3 rounded-2xl border border-white/12 bg-white/8 px-3 py-2.5"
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
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Exit Room Confirmation Popup */}
      <AnimatePresence>
        {showExitModal && (
          <motion.div
            key="exit-room-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Leave room confirmation"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-night-deep/75 p-5 backdrop-blur-sm"
            onClick={() => setShowExitModal(false)}
          >
            <motion.div
              key="exit-room-card"
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 12 }}
              transition={{ type: 'spring', damping: 26, stiffness: 360 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xs rounded-[24px] border border-white/20 bg-[#25153D] p-5 text-center text-surface shadow-2xl"
            >
              <span className="mx-auto grid size-12 place-items-center rounded-full bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/35">
                <LogOut className="size-5" aria-hidden="true" />
              </span>
              <h2 className="mt-3 font-serif text-xl font-semibold text-white">Exit Room?</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-purple-100/80">
                {mySeat
                  ? `You're currently on Seat ${mySeat.seatNumber}. Leaving will free your throne for other players.`
                  : 'Are you sure you want to leave Game Party Room?'}
              </p>

              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowExitModal(false)}
                  className="rounded-full border border-white/20 bg-white/10 py-2.5 text-xs font-bold text-white transition-colors hover:bg-white/15 active:scale-95"
                >
                  Stay
                </button>
                <button
                  type="button"
                  onClick={handleConfirmExit}
                  className="rounded-full bg-linear-to-r from-rose-500 to-pink-600 py-2.5 text-xs font-extrabold text-white shadow-md transition-transform active:scale-95"
                >
                  Exit Room
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
            level: 10,
            xp: 0,
            nextLevelXp: 1000,
            followersCount: 0,
            liveCount,
            maxSeats: 20,
            isLive: true,
            isFollowed: Boolean(isRoomFollowed),
            canEdit: isRoomAdmin,
            host: null,
            events: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }
        }
        liveCountFallback={liveCount}
        isFollowed={Boolean(isRoomFollowed)}
        isFollowPending={isFollowPending}
        onClose={() => setIsRoomProfileOpen(false)}
        onToggleFollow={() => void handleToggleRoomFollow()}
        onShare={() => void handleShareRoom()}
        onRoomUpdated={(updated) => {
          setRoomProfile(updated)
          setIsRoomFollowed(updated.isFollowed)
        }}
        onNotify={showToast}
      />

      {/* Seat Emoji Bottom Sheet */}
      <AnimatePresence>
        {showEmojiPicker && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            role="dialog"
            aria-modal="true"
            aria-label="Send seat emoji"
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] md:mx-auto md:max-w-md"
            onClick={() => setShowEmojiPicker(false)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full rounded-t-3xl border-t border-white/15 bg-[#1b142d] px-4 pt-3 pb-[max(env(safe-area-inset-bottom),1.25rem)] shadow-2xl"
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" aria-hidden="true" />
              <div className="flex items-center justify-between">
                <p className="text-sm font-black text-white">Seat Reactions</p>
                <button
                  type="button"
                  onClick={() => setShowEmojiPicker(false)}
                  aria-label="Close emoji sheet"
                  className="grid size-7 place-items-center rounded-full bg-white/10 text-white/80"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
              <p className="mt-0.5 text-[11px] text-white/60">
                Tap an emoji to display it on your seat avatar
              </p>

              <div className="mt-3.5 grid grid-cols-4 gap-2.5">
                {SEAT_EMOJI_OPTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      setShowEmojiPicker(false)
                      if (!mySeat) {
                        showToast('Take a seat to send an emoji')
                        return
                      }
                      socketRef.current?.emit('room:seat_emoji', {
                        roomCode: gamePartyRoomMeta.roomId,
                        emoji,
                      })
                    }}
                    className="grid h-13 place-items-center rounded-2xl border border-white/10 bg-white/[0.06] text-3xl transition-transform hover:bg-white/12 active:scale-90"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Admin Clear Chat Confirmation */}
      <AnimatePresence>
        {showClearChatModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            role="dialog"
            aria-modal="true"
            aria-label="Clear room chat confirmation"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-5 backdrop-blur-xs md:mx-auto md:max-w-md"
            onClick={() => setShowClearChatModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xs rounded-3xl border border-rose-300/30 bg-gradient-to-b from-[#2f1d4c] to-[#1a102e] p-5 text-center shadow-[0_24px_56px_rgba(0,0,0,0.6)]"
            >
              <span className="mx-auto grid size-11 place-items-center rounded-2xl border border-rose-300/35 bg-rose-500/20 text-rose-200">
                <Trash2 className="size-5" aria-hidden="true" />
              </span>
              <h2 className="mt-3 text-base font-black text-white">Clear Room Chat?</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-purple-100/80">
                This will clear the chat history for everyone currently in this room.
              </p>
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowClearChatModal(false)}
                  className="rounded-full border border-white/20 bg-white/10 py-2.5 text-xs font-bold text-white transition-colors hover:bg-white/15 active:scale-95"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isClearingChat}
                  onClick={() => void handleConfirmClearChat()}
                  className="rounded-full bg-linear-to-r from-rose-500 to-pink-600 py-2.5 text-xs font-extrabold text-white shadow-md transition-transform active:scale-95 disabled:opacity-60"
                >
                  {isClearingChat ? 'Clearing...' : 'Clear Chat'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
