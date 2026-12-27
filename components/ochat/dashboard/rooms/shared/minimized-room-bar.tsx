'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Maximize2, Mic, MicOff, Volume2, VolumeX, X } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { memo } from 'react'

import { cn } from '@/lib/utils'
import { useActiveRoom, useActiveRoomSpeakers } from './active-room-provider'

export const MinimizedRoomBar = memo(function MinimizedRoomBar() {
  const pathname = usePathname()
  const {
    activeRoom,
    voiceState,
    expandRoom,
    exitRoom,
    toggleMicFromBar,
    toggleSpeakerFromBar,
  } = useActiveRoom()
  const { activeSpeakerIds } = useActiveRoomSpeakers()

  const isVisible = Boolean(
    activeRoom && activeRoom.isMinimized && pathname !== activeRoom.href,
  )

  if (!activeRoom || !isVisible) return null

  const someoneSpeaking = activeSpeakerIds.length > 0

  return (
    <AnimatePresence>
      <motion.div
        key={`minimized-room-${activeRoom.roomCode}`}
        initial={{ opacity: 0, y: 18, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 18, scale: 0.96 }}
        transition={{ type: 'spring', damping: 24, stiffness: 320 }}
        className="fixed right-3 bottom-22 left-3 z-40 mx-auto max-w-[420px]"
      >
        <div className="flex items-center gap-2.5 rounded-2xl border border-fuchsia-300/35 bg-[#25153D]/95 p-2 pr-2.5 text-white shadow-2xl backdrop-blur-xl">
          <button
            type="button"
            onClick={expandRoom}
            aria-label={`Return to ${activeRoom.title}`}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <span
              className={cn(
                'relative size-10 shrink-0 overflow-hidden rounded-full ring-2 transition',
                someoneSpeaking
                  ? 'ring-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.65)]'
                  : 'ring-fuchsia-300/50',
              )}
            >
              <img
                src={activeRoom.avatarUrl}
                alt={activeRoom.title}
                className="h-full w-full object-cover"
              />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-emerald-400" />
                <p className="truncate text-xs font-extrabold text-white">{activeRoom.title}</p>
              </div>
              <p className="truncate text-[10px] font-semibold text-purple-200/80">
                {voiceState.isSeated
                  ? `${voiceState.seatLabel ?? 'Seated'} · ${
                      voiceState.isMutedByAdmin
                        ? 'Muted by admin'
                        : voiceState.isMicOn
                          ? 'Mic Live'
                          : 'Mic Muted'
                    }`
                  : 'Voice connected · Tap to return'}
              </p>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            {voiceState.isSeated ? (
              <button
                type="button"
                disabled={voiceState.isMutedByAdmin}
                onClick={toggleMicFromBar}
                aria-label={voiceState.isMicOn ? 'Mute mic' : 'Unmute mic'}
                className={cn(
                  'grid size-8 place-items-center rounded-full border transition active:scale-95 disabled:opacity-45',
                  voiceState.isMicOn
                    ? 'border-emerald-300/50 bg-emerald-500/25 text-emerald-200'
                    : 'border-white/20 bg-white/10 text-white/80',
                )}
              >
                {voiceState.isMicOn ? (
                  <Mic className="size-3.5" aria-hidden="true" />
                ) : (
                  <MicOff className="size-3.5" aria-hidden="true" />
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={toggleSpeakerFromBar}
                aria-label={voiceState.isSpeakerOn ? 'Mute speaker' : 'Unmute speaker'}
                className={cn(
                  'grid size-8 place-items-center rounded-full border transition active:scale-95',
                  voiceState.isSpeakerOn
                    ? 'border-white/20 bg-white/10 text-white/85'
                    : 'border-amber-300/45 bg-amber-500/20 text-amber-200',
                )}
              >
                {voiceState.isSpeakerOn ? (
                  <Volume2 className="size-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="size-3.5" aria-hidden="true" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={expandRoom}
              aria-label="Expand room"
              className="grid size-8 place-items-center rounded-full border border-violet-300/40 bg-violet-500/25 text-violet-100 transition hover:bg-violet-500/40 active:scale-95"
            >
              <Maximize2 className="size-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={exitRoom}
              aria-label="Leave room"
              className="grid size-8 place-items-center rounded-full border border-rose-300/35 bg-rose-500/20 text-rose-200 transition hover:bg-rose-500/35 active:scale-95"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  )
})
