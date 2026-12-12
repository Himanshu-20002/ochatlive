'use client'

import {
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Gift,
  Heart,
  LogOut,
  Mic,
  MicOff,
  Send,
  Users,
  X,
} from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'

import {
  gamePartyRoomMeta,
  initialPartySeats,
  initialRoomChatMessages,
  roomGifts,
  roomMiniGames,
  type PartySeat,
  type RoomChatMessage,
  type RoomGiftItem,
  type SeatGender,
} from '@/Data/game-party-dummy-data'
import { cn } from '@/lib/utils'
import { useDashboardSession } from '../../dashboard-session-provider'
import { ThroneSeat } from './throne-seat'

export function GamePartyRoom() {
  const { user } = useDashboardSession()
  const currentUserName = user?.name ?? 'Amara'
  const currentUserAvatar = user?.avatarUrl || '/images/stories/amara.jpg'
  const currentUserSeatGender: SeatGender = user?.gender === 'BOY' ? 'boy' : 'girl'
  const [partySeats, setPartySeats] = useState<PartySeat[]>(initialPartySeats)
  const [isMicOn, setIsMicOn] = useState(false)
  const [messages, setMessages] = useState<RoomChatMessage[]>(initialRoomChatMessages)
  const [chatInput, setChatInput] = useState('')
  const [activeSheet, setActiveSheet] = useState<'none' | 'games' | 'gifts' | 'pick-throne'>('none')
  const [pendingSeatId, setPendingSeatId] = useState<string | null>(null)
  const [activeGameId, setActiveGameId] = useState(roomMiniGames[0].id)
  const [toastText, setToastText] = useState<string | null>(null)
  const [reactionBursts, setReactionBursts] = useState<number[]>([])

  const chatListRef = useRef<HTMLUListElement>(null)
  const toastTimerRef = useRef<number | null>(null)

  const activeGame = roomMiniGames.find((g) => g.id === activeGameId) ?? roomMiniGames[0]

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

  const handleSeatClick = (seat: PartySeat) => {
    if (seat.occupant?.isCurrentUser) {
      setPartySeats((prev) =>
        prev.map((s) => (s.id === seat.id ? { ...s, occupant: undefined } : s)),
      )
      showToast('Stepped down to audience')
      return
    }

    if (!seat.occupant) {
      setPendingSeatId(seat.id)
      setActiveSheet('pick-throne')
    } else {
      showToast(`${seat.occupant.name} is on Seat ${seat.seatNumber}`)
    }
  }

  const handleConfirmThrone = (gender: SeatGender) => {
    if (!pendingSeatId) return
    setPartySeats((prev) =>
      prev.map((seat) => {
        const cleared = seat.occupant?.isCurrentUser ? { ...seat, occupant: undefined } : seat
        if (cleared.id !== pendingSeatId) return cleared
        return {
          ...cleared,
          occupant: {
            name: currentUserName,
            avatar: currentUserAvatar,
            gender,
            isSpeaking: isMicOn,
            isMuted: !isMicOn,
            isCurrentUser: true,
          },
        }
      }),
    )
    setActiveSheet('none')
    setPendingSeatId(null)
    showToast(`Seated on ${gender === 'boy' ? 'Purple' : 'Pink'} Royal Throne!`)
  }

  const handleSendMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = chatInput.trim()
    if (!trimmed) return
    setMessages((prev) => [
      ...prev.slice(-24),
      { id: `msg-${Date.now()}`, author: currentUserName, text: trimmed, gender: currentUserSeatGender },
    ])
    setChatInput('')
  }

  const handleSendGift = (gift: RoomGiftItem) => {
    setActiveSheet('none')
    setMessages((prev) => [
      ...prev.slice(-24),
      {
        id: `gift-${Date.now()}`,
        author: currentUserName,
        text: `sent ${gift.emoji} ${gift.name} to the stage!`,
        isSystem: true,
      },
    ])
    showToast(`${gift.emoji} Sent ${gift.name}!`)
  }

  const handleReactionBurst = () => {
    const id = Date.now() + Math.random()
    setReactionBursts((prev) => [...prev.slice(-6), id])
    window.setTimeout(() => {
      setReactionBursts((prev) => prev.filter((item) => item !== id))
    }, 1500)
  }

  return (
    <div className="bg-game-party-velvet fixed inset-0 z-50 flex flex-col overflow-hidden text-surface md:mx-auto md:max-w-md md:shadow-lavender">
      {/* Top Minimal Header */}
      <header className="relative z-20 flex items-center justify-between gap-2 px-3.5 pt-[max(env(safe-area-inset-top),0.75rem)] pb-2">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href="/dashboard/rooms"
            aria-label="Back to rooms"
            className="grid size-9 shrink-0 place-items-center rounded-full border border-white/15 bg-white/10 text-surface backdrop-blur-md transition-transform active:scale-95"
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-black tracking-tight text-surface">{gamePartyRoomMeta.title}</h1>
            <p className="text-[10px] font-semibold text-surface/70">ID {gamePartyRoomMeta.roomId}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-night-deep/60 px-2.5 py-1 text-[10px] font-bold text-surface backdrop-blur-md">
            <Users className="size-3 text-amber-300" aria-hidden="true" />
            {gamePartyRoomMeta.liveCount}
          </span>

          <Link
            href="/dashboard/rooms"
            aria-label="Leave room"
            className="grid size-8 place-items-center rounded-full border border-white/15 bg-rose-500/25 text-rose-200 backdrop-blur-md transition-transform active:scale-95"
          >
            <LogOut className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </header>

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

      {/* 20-Seat Royal Throne Grid (5 Columns x 4 Rows, no separate host seat) */}
      <section aria-label="20 party seats" className="relative z-10 px-2 pt-1">
        <div className="grid grid-cols-5 gap-x-1 gap-y-1.5">
          {partySeats.map((seat) => (
            <ThroneSeat key={seat.id} seat={seat} onSelect={handleSeatClick} />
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
                'w-fit max-w-[88%] rounded-xl px-2.5 py-1.5 text-[11px] leading-snug backdrop-blur-md',
                msg.isSystem
                  ? 'border border-amber-300/30 bg-amber-400/15 font-semibold text-amber-100'
                  : 'border border-white/12 bg-night-deep/45 text-surface/95',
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
      <footer className="relative z-20 border-t border-white/10 bg-night-deep/65 px-3 pt-2.5 pb-[max(env(safe-area-inset-bottom),0.75rem)] backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <form
            onSubmit={handleSendMessage}
            className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 py-1.5 pr-1.5 pl-3.5"
          >
            <label htmlFor="party-chat-input" className="sr-only">
              Message the room
            </label>
            <input
              id="party-chat-input"
              type="text"
              value={chatInput}
              onChange={(event) => setChatInput(event.target.value)}
              placeholder="Say something..."
              className="min-w-0 flex-1 bg-transparent text-xs text-surface outline-none placeholder:text-surface/50"
            />
            <button
              type="submit"
              disabled={!chatInput.trim()}
              aria-label="Send message"
              className="grid size-7 shrink-0 place-items-center rounded-full bg-lavender text-surface disabled:opacity-35"
            >
              <Send className="size-3.5" aria-hidden="true" />
            </button>
          </form>

          <button
            type="button"
            onClick={() => setIsMicOn((prev) => !prev)}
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

      {/* Bottom Sheet: Pick Purple (Boy) or Pink (Girl) Throne */}
      {activeSheet === 'pick-throne' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choose your throne"
          className="absolute inset-0 z-40 flex items-end bg-night-deep/65 backdrop-blur-xs"
          onClick={() => setActiveSheet('none')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-[26px] border-t border-white/20 bg-[#25153D] p-5 pb-8 text-surface shadow-phone"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold">Choose Your Royal Throne</h2>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Close"
                className="grid size-8 place-items-center rounded-full bg-white/10 text-surface/80"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-surface/70">Purple throne for boys, pink throne for girls.</p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleConfirmThrone('boy')}
                className="flex flex-col items-center gap-2 rounded-2xl border border-purple-400/40 bg-purple-500/20 p-4 transition-transform active:scale-95"
              >
                <span className="text-xs font-extrabold text-purple-200">Purple Throne</span>
                <span className="text-[11px] text-surface/75">Boys Seat</span>
              </button>
              <button
                type="button"
                onClick={() => handleConfirmThrone('girl')}
                className="flex flex-col items-center gap-2 rounded-2xl border border-pink-400/40 bg-pink-500/20 p-4 transition-transform active:scale-95"
              >
                <span className="text-xs font-extrabold text-pink-200">Pink Throne</span>
                <span className="text-[11px] text-surface/75">Girls Seat</span>
              </button>
            </div>
          </div>
        </div>
      )}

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
    </div>
  )
}
