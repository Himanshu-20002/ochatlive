'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDownToLine, Lock, Mic, MicOff, Unlock, User, UserX, X } from 'lucide-react'
import { memo } from 'react'

import { PRESET_AVATARS } from '@/Data/onboarding-data'

export type ModerationTarget = {
  userId: string
  name: string
  avatar: string
  seatNumber?: number
  isMuted?: boolean
}

export type ModerationAction = 'mute' | 'unmute' | 'remove_seat' | 'kick'

type RoomModerationSheetProps = {
  target: ModerationTarget | null
  isSeatLocked?: boolean
  onToggleSeatLock?: (seatNumber: number, nextLocked: boolean) => void
  onClose: () => void
  onViewProfile: (target: ModerationTarget) => void
  onModerate: (target: ModerationTarget, action: ModerationAction) => void
}

export const RoomModerationSheet = memo(function RoomModerationSheet({
  target,
  isSeatLocked = false,
  onToggleSeatLock,
  onClose,
  onViewProfile,
  onModerate,
}: RoomModerationSheetProps) {
  const isSeated = Boolean(target?.seatNumber)
  const isMuted = Boolean(target?.isMuted)

  return (
    <AnimatePresence>
      {target && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          role="dialog"
          aria-modal="true"
          aria-label={`Moderate ${target.name}`}
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 md:mx-auto md:max-w-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 340 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-3xl border-t border-white/15 bg-[#1b142d] px-4 pt-3 pb-[max(env(safe-area-inset-bottom),1.25rem)] text-surface shadow-2xl will-change-transform"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" aria-hidden="true" />

            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src={target.avatar || PRESET_AVATARS[0].src}
                  alt={target.name}
                  className="size-11 shrink-0 rounded-full border border-amber-300/40 object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-black text-white">{target.name}</p>
                  <p className="text-[11px] font-semibold text-white/60">
                    {isSeated ? `Seated at #${target.seatNumber}` : 'In Audience'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close moderation menu"
                className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10 text-white/80"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={() => onViewProfile(target)}
                className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-3 text-left text-xs font-bold text-white transition-colors hover:bg-white/10 active:scale-[0.99]"
              >
                <User className="size-4 text-sky-300" aria-hidden="true" />
                <span>View Profile</span>
              </button>

              {isSeated && (
                <>
                  <button
                    type="button"
                    onClick={() => onModerate(target, isMuted ? 'unmute' : 'mute')}
                    className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-3 text-left text-xs font-bold text-white transition-colors hover:bg-white/10 active:scale-[0.99]"
                  >
                    {isMuted ? (
                      <>
                        <Mic className="size-4 text-emerald-300" aria-hidden="true" />
                        <span>Request Unmute</span>
                      </>
                    ) : (
                      <>
                        <MicOff className="size-4 text-amber-300" aria-hidden="true" />
                        <span>Mute Mic</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onModerate(target, 'remove_seat')}
                    className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-3 text-left text-xs font-bold text-white transition-colors hover:bg-white/10 active:scale-[0.99]"
                  >
                    <ArrowDownToLine className="size-4 text-violet-300" aria-hidden="true" />
                    <span>Leave Seat (Move to Audience)</span>
                  </button>

                  {onToggleSeatLock && target?.seatNumber && (
                    <button
                      type="button"
                      onClick={() => {
                        onToggleSeatLock(target.seatNumber!, !isSeatLocked)
                        onClose()
                      }}
                      className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-3 text-left text-xs font-bold text-white transition-colors hover:bg-white/10 active:scale-[0.99]"
                    >
                      {isSeatLocked ? (
                        <>
                          <Unlock className="size-4 text-emerald-300" aria-hidden="true" />
                          <span>Unlock Seat #{target.seatNumber}</span>
                        </>
                      ) : (
                        <>
                          <Lock className="size-4 text-amber-300" aria-hidden="true" />
                          <span>Lock Seat #{target.seatNumber}</span>
                        </>
                      )}
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() => onModerate(target, 'kick')}
                className="flex w-full items-center gap-3 rounded-2xl border border-rose-300/25 bg-rose-500/15 px-3.5 py-3 text-left text-xs font-bold text-rose-200 transition-colors hover:bg-rose-500/25 active:scale-[0.99]"
              >
                <UserX className="size-4 text-rose-300" aria-hidden="true" />
                <span>Kick from Room</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
})
