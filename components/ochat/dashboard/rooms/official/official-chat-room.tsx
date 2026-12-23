'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { VerifiedTick } from '@/components/ochat/verified-tick'
import {
  Crown,
  Eye,
  Gamepad2,
  Gift,
  Heart,
  LogOut,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { type CSSProperties, type FormEvent, useEffect, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'

import {
  officialChatRoomMeta,
  officialRoomGifts,
  type OfficialChatMessage,
  type OfficialGiftItem,
  type OfficialSeat,
} from '@/Data/official-chat-dummy-data'
import { PRESET_AVATARS } from '@/Data/onboarding-data'
import { API_BASE_URL, getStoredAuthToken } from '@/lib/auth-client'
import { useRoomVoice } from '@/lib/use-room-voice'
import { cn } from '@/lib/utils'
import { useDashboardSession } from '../../dashboard-session-provider'
import { useUserProfileSheet } from '../../user-profile-sheet'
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

const QUICK_CHAT_CHIPS = ['👋 Hi!', '🔥 Vibe', '👑 Royal', '👏 Clap'] as const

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
  const currentUserAvatar = user?.avatarUrl || PRESET_AVATARS[0].src
  const currentUserGender: 'boy' | 'girl' = user?.gender === 'GIRL' ? 'girl' : 'boy'
  const isCurrentUserHost = Boolean(user?.isHost)

  const [seats, setSeats] = useState<OfficialSeat[]>(createEmptyOfficialSeats)
  const [seatedSocketIds, setSeatedSocketIds] = useState<string[]>([])
  const [speakingUsers, setSpeakingUsers] = useState<Record<string, boolean>>({})
  const [roomSocket, setRoomSocket] = useState<Socket | null>(null)
  const [viewers, setViewers] = useState<RoomViewer[]>([])
  const [liveCount, setLiveCount] = useState(1)
  const [isMicOn, setIsMicOn] = useState(false)
  const [isAudioOn, setIsAudioOn] = useState(true)
  const [messages, setMessages] = useState<OfficialChatMessage[]>([])
  const [chatInput, setChatInput] = useState('')
  const [activeSheet, setActiveSheet] = useState<'none' | 'gifts' | 'games' | 'viewers'>('none')
  const [showExitModal, setShowExitModal] = useState(false)
  const [toastText, setToastText] = useState<string | null>(null)
  const [reactionBursts, setReactionBursts] = useState<number[]>([])
  const [isExiting, setIsExiting] = useState(false)

  const socketRef = useRef<Socket | null>(null)
  const chatListRef = useRef<HTMLUListElement>(null)
  const toastTimerRef = useRef<number | null>(null)
  const exitTimerRef = useRef<number | null>(null)

  const applyServerSeats = (serverSeats: ServerSeatSnapshot[]) => {
    const base = createEmptyOfficialSeats()
    const map = new Map(serverSeats.map((s) => [s.seatNumber, s.occupant]))
    setSeatedSocketIds(
      serverSeats
        .map((s) => s.occupant?.socketId)
        .filter((id): id is string => Boolean(id)),
    )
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
            isMuted: occ.isMuted,
            isSpeaking: !occ.isMuted && Boolean(speakingUsers[occ.userId]),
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

  useEffect(() => {
    const token = getStoredAuthToken()
    const socket = io(`${API_BASE_URL}/rooms`, {
      auth: { token: token ?? '' },
      transports: ['websocket', 'polling'],
    })
    socketRef.current = socket
    setRoomSocket(socket)

    socket.on('connect', () => {
      socket.emit('room:join', {
        roomCode: officialChatRoomMeta.roomId,
        user: {
          id: currentUserId,
          name: currentUserName,
          avatar: currentUserAvatar,
          gender: currentUserGender,
        },
      })
    })

    socket.on(
      'room:state',
      (payload: {
        liveCount: number
        seats: ServerSeatSnapshot[]
        viewers?: RoomViewer[]
        messages: { id: string; author: string; text: string; isSystem?: boolean }[]
      }) => {
        setLiveCount(Math.max(1, payload.liveCount))
        applyServerSeats(payload.seats)
        if (payload.viewers) setViewers(payload.viewers)
        setMessages(
          (payload.messages ?? []).map((m) => ({
            id: m.id,
            sender: m.author,
            text: m.text,
            isSystem: m.isSystem,
          })),
        )
      },
    )

    socket.on('room:seats_updated', (payload: { seats: ServerSeatSnapshot[]; viewers?: RoomViewer[] }) => {
      applyServerSeats(payload.seats)
      if (payload.viewers) setViewers(payload.viewers)
    })

    socket.on('seat:speaking', (payload: { userId?: string; isSpeaking?: boolean }) => {
      if (!payload?.userId) return
      const uid = payload.userId
      const speaking = Boolean(payload.isSpeaking)
      setSpeakingUsers((prev) => ({ ...prev, [uid]: speaking }))
      setSeats((prev) =>
        prev.map((seat) =>
          seat.occupant?.userId === uid
            ? {
                ...seat,
                occupant: {
                  ...seat.occupant,
                  isSpeaking: !seat.occupant.isMuted && speaking,
                },
              }
            : seat,
        ),
      )
    })

    socket.on('room:presence', (payload: { liveCount: number; viewers?: RoomViewer[] }) => {
      setLiveCount(Math.max(1, payload.liveCount))
      if (payload.viewers) setViewers(payload.viewers)
    })

    socket.on('room:chat_message', (m: { id: string; author: string; text: string; isSystem?: boolean }) => {
      setMessages((prev) => {
        if (prev.some((item) => item.id === m.id)) return prev
        return [...prev.slice(-39), { id: m.id, sender: m.author, text: m.text, isSystem: m.isSystem }]
      })
    })

    socket.on('room:reaction_burst', () => {
      spawnLocalReaction()
    })

    socket.on('room:error', (payload: { message?: string }) => {
      if (payload?.message) showToast(payload.message)
    })

    return () => {
      socket.emit('room:leave')
      socket.disconnect()
      socketRef.current = null
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current)
    }
  }, [currentUserId, currentUserName, currentUserAvatar, currentUserGender])

  const handleConfirmExit = () => {
    if (isExiting) return
    setShowExitModal(false)
    setIsExiting(true)
    socketRef.current?.emit('room:leave')
    socketRef.current?.disconnect()
    socketRef.current = null
    exitTimerRef.current = window.setTimeout(() => {
      router.push('/dashboard/rooms')
    }, 200)
  }

  const vipSeats = seats.filter((s) => s.tier === 'vip')
  const guestSeats = seats.filter((s) => s.tier === 'guest')
  const mySeat = seats.find((s) => s.occupant?.isCurrentUser) ?? null
  const isUserSeated = Boolean(mySeat)

  const { audioBlocked, unlockAudio } = useRoomVoice({
    socket: roomSocket,
    roomCode: officialChatRoomMeta.roomId,
    isSeated: isUserSeated,
    isMicOn,
    isSpeakerOn: isAudioOn,
    seatedSocketIds,
    onMicError: (msg) => {
      setIsMicOn(false)
      socketRef.current?.emit('seat:mute', {
        roomCode: officialChatRoomMeta.roomId,
        isMuted: true,
      })
      showToast(msg)
    },
  })

  const showToast = (text: string) => {
    setToastText(text)
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToastText(null), 2200)
  }

  useEffect(() => {
    const list = chatListRef.current
    if (!list) return
    list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' })
  }, [messages.length])

  const handleSeatClick = (seat: OfficialSeat) => {
    if (seat.occupant?.isCurrentUser) {
      socketRef.current?.emit('seat:leave', { roomCode: officialChatRoomMeta.roomId })
      showToast('Stepped down to audience')
      return
    }

    if (seat.occupant) {
      if (seat.occupant.userId) {
        openUserProfile(seat.occupant.userId, {
          name: seat.occupant.name,
          avatarUrl: seat.occupant.avatar,
        })
      }
      return
    }

    if (seat.tier === 'vip' && !isCurrentUserHost) {
      showToast('🔒 Only Hosts can sit on the Host throne')
      return
    }

    socketRef.current?.emit('seat:take', {
      roomCode: officialChatRoomMeta.roomId,
      seatNumber: seat.seatNumber,
      isMuted: !isMicOn,
    })
    showToast(`Took ${seat.tier === 'vip' ? seat.label : `Seat ${seat.seatNumber}`}`)
  }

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

  const handleSendMessage = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = chatInput.trim()
    if (!trimmed) return
    socketRef.current?.emit('room:chat', {
      roomCode: officialChatRoomMeta.roomId,
      text: trimmed,
    })
    setChatInput('')
  }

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
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,#261847_0%,#583889_34%,#9e69be_56%,#4b296b_76%,#24163e_100%)]"
      />

      {/* Clean Blinking & Moving Stars + Small Rising/Sideways Clouds */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-72 overflow-hidden">
        {TWINKLE_STARS.map((star, idx) => (
          <span
            key={idx}
            style={{ animationDelay: star.delay, animationDuration: star.duration }}
            className={cn(
              'animate-palace-star absolute size-[3px] rounded-full bg-amber-100/85 shadow-[0_0_6px_rgba(254,243,199,0.85)] will-change-transform',
              star.pos,
            )}
          />
        ))}

        {/* Small Soft Rising & Sideways Drifting Twilight Clouds */}
        {SKY_CLOUDS.map((cloud, idx) => (
          <svg
            key={idx}
            viewBox="0 0 120 46"
            style={{ animationDelay: cloud.delay, animationDuration: cloud.duration }}
            className={cn(
              'absolute h-auto blur-[1.5px] will-change-transform',
              cloud.mode === 'side' ? 'animate-palace-cloud-side' : 'animate-palace-cloud',
              cloud.pos,
            )}
            fill="rgba(243, 214, 252, 0.28)"
          >
            <path d="M20 38h80c10 0 17-6 17-14 0-8-6-14-14-15-4-5-10-7-16-6-5-7-16-8-24-3-6-4-14-4-20 1-8-1-16 3-19 11-7 1-13 7-13 14 0 7 6 12 19 12Z" />
          </svg>
        ))}
      </div>

      {/* Top Palace Header — fully transparent */}
      <header
        style={{ animationDelay: '50ms' }}
        className={cn(
          'animate-palace-drop relative z-20 flex items-center justify-between gap-2 bg-transparent px-3.5 pt-[max(env(safe-area-inset-top),0.75rem)] pb-1.5 transition-[opacity,transform] duration-200',
          isExiting && '-translate-y-3 opacity-0',
        )}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <Crown className="size-3.5 shrink-0 fill-amber-300 text-amber-300 drop-shadow-xs" aria-hidden="true" />
            <h1 className="truncate text-sm font-black tracking-tight text-surface drop-shadow-xs">
              {officialChatRoomMeta.title}
            </h1>
            <VerifiedTick className="size-4 drop-shadow-xs" label="Official" />
          </div>
          <p className="text-[10px] font-semibold text-amber-100/80 drop-shadow-xs">
            ID {officialChatRoomMeta.roomId}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-surface/95 tabular-nums drop-shadow-xs">
            <Users className="size-3.5 text-amber-300" aria-hidden="true" />
            {liveCount}
          </span>

          <button
            type="button"
            onClick={() => setShowExitModal(true)}
            aria-label="Leave room"
            className="grid size-8 place-items-center rounded-full text-rose-200 drop-shadow-xs transition-transform active:scale-95"
          >
            <LogOut className="size-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Minimal Top-Right Audience Avatars */}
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
        <div className="relative z-20 flex justify-end px-3.5 pb-0.5">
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
        </div>
      )}

      {/* Floating Toast */}
      {toastText && (
        <div
          role="status"
          className="pointer-events-none absolute top-16 left-1/2 z-40 -translate-x-1/2 rounded-full border border-amber-300/50 bg-[#24163e]/90 px-3.5 py-1 text-xs font-bold whitespace-nowrap text-amber-200 shadow-lg backdrop-blur-md"
        >
          {toastText}
        </div>
      )}

      {/* Layered Royal Palace Stage — seamless bottom fade into chat */}
      <section aria-label="Royal Palace Stage" className="relative z-10 mt-1 w-full shrink-0">
        <div className="relative mx-auto aspect-square w-full max-w-md overflow-hidden">
          {/* Layer 1: Marble Arches, Columns & Purple-Gold Carpet with smooth bottom fade */}
          <img
            src="/images/rooms/official-chat/palace-arches.webp"
            alt=""
            decoding="sync"
            className="animate-palace-arches pointer-events-none absolute inset-0 h-full w-full object-cover object-top [mask-image:linear-gradient(to_bottom,black_74%,transparent_100%)] will-change-transform select-none"
          />

          {/* Layer 2: Flanking Floral Urn Pedestals (left & mirrored right, tucked closer inside) */}
          <img
            src="/images/rooms/official-chat/urn-pedestal.webp"
            alt=""
            decoding="sync"
            style={{ '--wing-x': '-20px', '--wing-sx': 1, animationDelay: '90ms' } as CSSProperties}
            className="animate-palace-wing pointer-events-none absolute bottom-[13%] left-[3.5%] z-[5] w-[14.5%] object-contain drop-shadow-[0_6px_12px_rgba(24,14,42,0.45)] will-change-transform select-none"
          />
          <img
            src="/images/rooms/official-chat/urn-pedestal.webp"
            alt=""
            decoding="sync"
            style={{ '--wing-x': '20px', '--wing-sx': -1, animationDelay: '90ms' } as CSSProperties}
            className="animate-palace-wing pointer-events-none absolute right-[3.5%] bottom-[13%] z-[5] w-[14.5%] object-contain drop-shadow-[0_6px_12px_rgba(24,14,42,0.45)] will-change-transform select-none"
          />

          {/* Layer 3: Upper Royal Podium */}
          <img
            src="/images/rooms/official-chat/podium-upper.webp"
            alt=""
            decoding="sync"
            style={{ animationDelay: '130ms' }}
            className="animate-palace-rise pointer-events-none absolute bottom-[16.5%] left-1/2 z-10 w-[72%] -translate-x-1/2 object-contain drop-shadow-[0_8px_16px_rgba(24,14,42,0.45)] will-change-transform select-none"
          />

          {/* Layer 4A: Top Tier — 2 Host Thrones (Host-only) */}
          <div className="absolute bottom-[40.5%] left-1/2 z-15 flex -translate-x-1/2 items-end justify-center gap-3 sm:gap-5">
            {vipSeats.map((seat, idx) => (
              <PalaceSeat
                key={seat.id}
                seat={seat}
                locked={!isCurrentUserHost}
                onClick={handleSeatClick}
                entranceDelay={`${200 + idx * 60}ms`}
              />
            ))}
          </div>

          {/* Layer 5: Lower Royal Podium */}
          <img
            src="/images/rooms/official-chat/podium-lower.webp"
            alt=""
            decoding="sync"
            style={{ animationDelay: '170ms' }}
            className="animate-palace-rise pointer-events-none absolute bottom-[9.5%] left-1/2 z-20 w-[84%] -translate-x-1/2 object-contain drop-shadow-[0_8px_16px_rgba(24,14,42,0.5)] will-change-transform select-none"
          />

          {/* Layer 6: Bottom Tier — 6 Guest Mic Chairs */}
          <div className="absolute bottom-[16%] left-1/2 z-30 flex w-[82%] -translate-x-1/2 items-end justify-center gap-0.5 sm:gap-1">
            {guestSeats.map((seat, idx) => (
              <PalaceSeat
                key={seat.id}
                seat={seat}
                onClick={handleSeatClick}
                entranceDelay={`${260 + idx * 35}ms`}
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
        className="animate-palace-rise relative z-10 flex min-h-0 flex-1 flex-col justify-end px-3.5 pb-1.5"
      >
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

          <button
            type="button"
            onClick={() => setActiveSheet('games')}
            aria-label="Lounge activities"
            className="pointer-events-auto grid size-9 place-items-center rounded-full border border-purple-300/40 bg-[#2b194b]/85 text-purple-100 shadow-lg backdrop-blur-md transition-transform hover:scale-105 active:scale-95"
          >
            <Gamepad2 className="size-4 text-amber-300" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => showToast('🪙 Claimed +50 Daily Royal Chest!')}
            aria-label="Open daily royal chest"
            className="pointer-events-auto relative grid size-9 place-items-center rounded-full border border-amber-300/45 bg-gradient-to-b from-amber-300/30 to-amber-500/35 text-sm shadow-lg backdrop-blur-md transition-transform hover:scale-105 active:scale-95"
          >
            <span aria-hidden="true">🧰</span>
            <span className="absolute -top-1 -right-1 rounded-full bg-rose-500 px-1 text-[8px] font-black text-white">
              +50
            </span>
          </button>

          <button
            type="button"
            onClick={handleReactionBurst}
            aria-label="Send reaction"
            className="pointer-events-auto grid size-9 place-items-center rounded-full border border-pink-300/45 bg-pink-500/30 text-pink-200 shadow-lg backdrop-blur-md transition-transform hover:scale-105 active:scale-90"
          >
            <Sparkles className="size-4" aria-hidden="true" />
          </button>
        </div>

        <ul
          ref={chatListRef}
          aria-label="Room chat messages"
          className="relative z-10 flex max-h-full flex-col gap-1.5 overflow-y-auto pr-14 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {messages.map((msg) => (
            <li
              key={msg.id}
              className={cn(
                'w-fit max-w-[92%] rounded-2xl px-3 py-1.5 text-xs leading-snug backdrop-blur-md',
                msg.isSystem
                  ? 'border border-amber-300/30 bg-amber-400/15 text-amber-100'
                  : 'border border-white/10 bg-[#1a0f30]/75 text-white/95',
              )}
            >
              {!msg.isSystem && (
                <span className="mr-1.5 inline-flex items-center gap-1 font-extrabold text-amber-300">
                  {msg.badge && (
                    <span className="rounded bg-amber-400/20 px-1 py-[1px] text-[9px] font-black text-amber-200">
                      {msg.badge}
                    </span>
                  )}
                  {msg.sender}:
                </span>
              )}
              <span>{msg.text}</span>
            </li>
          ))}
        </ul>

        {/* Quick Reaction Chips */}
        <div className="relative z-10 mt-1.5 flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {QUICK_CHAT_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => handleQuickChip(chip)}
              className="shrink-0 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-white/90 backdrop-blur-sm transition-transform active:scale-95"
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
          'animate-palace-rise relative z-20 border-t border-white/10 bg-[#190e2e]/95 px-2.5 pt-2 pb-[max(env(safe-area-inset-bottom),0.75rem)] backdrop-blur-md transition-[opacity,transform] duration-200',
          isExiting && 'translate-y-4 opacity-0',
        )}
      >
        <form onSubmit={handleSendMessage} className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const next = !isAudioOn
              setIsAudioOn(next)
              showToast(next ? 'Room audio unmuted' : 'Room audio muted')
            }}
            aria-label={isAudioOn ? 'Mute room audio' : 'Unmute room audio'}
            className={cn(
              'grid size-9 shrink-0 place-items-center rounded-full border transition-transform active:scale-95',
              isAudioOn
                ? 'border-white/15 bg-white/10 text-white/90'
                : 'border-rose-300/40 bg-rose-500/20 text-rose-200',
            )}
          >
            {isAudioOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
          </button>

          <button
            type="button"
            onClick={handleToggleMic}
            aria-label={isMicOn ? 'Mute microphone' : 'Unmute microphone'}
            className={cn(
              'grid size-9 shrink-0 place-items-center rounded-full border transition-transform active:scale-95',
              isMicOn
                ? 'border-emerald-300/60 bg-emerald-500/25 text-emerald-200'
                : 'border-white/15 bg-white/10 text-white/80',
            )}
          >
            {isMicOn ? <Mic className="size-4" /> : <MicOff className="size-4" />}
          </button>

          <div className="flex min-w-0 flex-1 items-center rounded-full border border-white/15 bg-white/10 px-3 py-1">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Say hi..."
              className="min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-white/50 focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="ml-1 grid size-6.5 shrink-0 place-items-center rounded-full bg-amber-400 text-[#261844] transition-transform active:scale-90"
            >
              <Send className="size-3" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setActiveSheet('gifts')}
            aria-label="Open gifts"
            className="grid size-9 shrink-0 place-items-center rounded-full border border-amber-300/45 bg-gradient-to-b from-amber-300 to-amber-500 text-[#261844] shadow-sm transition-transform active:scale-95"
          >
            <Gift className="size-4" aria-hidden="true" />
          </button>
        </form>
      </footer>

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
              <h2 className="flex items-center gap-1.5 text-sm font-black text-amber-200">
                <Crown className="size-4 text-amber-300" aria-hidden="true" />
                Royal Palace Gifts
              </h2>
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
                  onClick={() => handleSendGift(gift)}
                  className="flex flex-col items-center gap-1 rounded-2xl border border-white/10 bg-white/5 p-2.5 text-center transition-transform hover:bg-white/10 active:scale-95"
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
                    <li
                      key={v.userId}
                      className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5"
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
            key="official-exit-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Leave official room confirmation"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-5 backdrop-blur-sm md:mx-auto md:max-w-md"
            onClick={() => setShowExitModal(false)}
          >
            <motion.div
              key="official-exit-card"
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
                  ? `You're currently on ${mySeat.tier === 'vip' ? mySeat.label : `Seat ${mySeat.seatNumber}`}. Leaving will free your seat.`
                  : 'Are you sure you want to leave OchatLive Official Room?'}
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
    </div>
  )
}
